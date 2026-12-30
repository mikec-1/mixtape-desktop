import React, { type ComponentType, type ReactNode } from "react";
import ReactDOM from "react-dom/client";
import { version } from "../package.json";
import { useT } from "./i18n";
import "./index.css";

// Pause background GPU animations whenever the window or tab is hidden.
const syncHidden = () => document.documentElement.toggleAttribute("data-hidden", document.hidden);
syncHidden();
document.addEventListener("visibilitychange", syncHidden);

// Artwork that won't load (a moved file, a dead link) shows as no artwork (index.css), not a broken image.
addEventListener("error", (e) => e.target instanceof HTMLImageElement && e.target.removeAttribute("src"), true);

// No browser right-click menu (Reload, Inspect Element): only Mixtape's own, and Copy and Paste in text fields.
addEventListener("contextmenu", (e) => !(e.target as HTMLElement).closest?.("input, textarea, [contenteditable]") && e.preventDefault());
// On a phone a long press would pick up a song or playlist (they're draggable for the mouse): a finger never drags.
let finger = false;
addEventListener("pointerdown", (e) => (finger = e.pointerType === "touch"), true);
addEventListener("dragstart", (e) => finger && e.preventDefault(), true);
// Added to an iPhone's home screen, WebKit sizes the page a status bar short (100%, 100vh and dvh alike), so the app
// sat high with a gap under the tab bar: size it to the screen instead. Taking the larger keeps it right once Apple fixes it.
// The keyboard can also leave the page scrolled up after it closes, so it's put back.
if (/iPhone|iPod/.test(navigator.userAgent) && matchMedia("(display-mode: standalone)").matches) {
  const fit = () => document.documentElement.style.setProperty("--app-h", `${Math.max(innerHeight, innerWidth < innerHeight ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height))}px`);
  // Only when it runs under the status bar (index.html): with iOS's own bar on top the page is rightly a bar shorter.
  if (document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-status-bar-style"]')?.content === "black-translucent") fit(), addEventListener("resize", fit);
  addEventListener("focusout", () => setTimeout(() => scrollY && scrollTo(0, 0), 50));
}

let Root: ComponentType;
try {
  // One page, multiple windows: the mini player (store.ts toggleMini) is labelled "mini" and draws only
  // mini.tsx, the menu bar player (startup.ts) "bar" and bar.tsx, the notch player "notch" and notch.tsx.
  const label = "__TAURI_INTERNALS__" in window && (await import("@tauri-apps/api/window")).getCurrentWindow().label;
  // Web-only GA4 (strict opt-in: only loads gtag.js if the user previously clicked Allow).
  if (label === false) void import("./analytics").then((a) => a.initAnalytics()).catch(() => {});
  // The web's Spotify sign-in popup, back from Spotify: its opener reads the address and closes it.
  if (window.opener && /[?&]state=/.test(location.search)) Root = () => null;
  // Where a sign-in from the app sends the browser (done.tsx): no library, no sign-in wall.
  else if (label === false && (await import("./done")).isDone(location.pathname)) Root = (await import("./done")).default;
  // The privacy policy and terms (legal.tsx), the same way.
  else if (label === false && (await import("./legal")).isLegal(location.pathname)) Root = (await import("./legal")).default;
  // The front page, the first time someone opens the site (landing.tsx).
  else if (label === false && (await import("./landing")).isLanding()) Root = (await import("./landing")).default;
  // Unknown web paths (404): desktop never hits this since label !== false.
  else if (label === false && (await import("./routes")).classifyPath(location.pathname) === "not-found") Root = (await import("./notFound")).default;
  else if (label === "mini") Root = (await import("./mini")).default;
  else if (label === "bar") Root = (await import("./bar")).default;
  else if (label === "wallpaper") Root = (await import("./wallpaper")).default;
  else if (label === "notch") Root = (await import("./notch")).default; // the notch player (startup.ts), Mac only
  else if (label === "alert") Root = (await import("./alert")).default; // the new-release card (views.tsx tell)
  else {
    if (label !== false && /Mac/.test(navigator.userAgent)) document.documentElement.classList.add("mac"); // the glass window (index.css), set before the store reads it
    Root = (await import("./App")).default;
    if (label !== false) void import("./startup").catch(console.error); // never holds the window up
    if (label !== false && /Mac/.test(navigator.userAgent)) void import("./menubar").catch(console.error);
    void import("./crash").catch(console.error); // crash reports, once you turn them on
    void import("./yt").then((y) => y.tune()).catch(() => {}); // resolver overrides and remote notices, on desktop and web alike
    if (label === false && !import.meta.env.DEV && "serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => {});
    // Turning Repeat off or Autoplay on mid-song fills Next Up then, not when the next song starts (main window only, web too).
    void import("./store").then(({ useStore, useSettings, fillUpNext }) => (useStore.subscribe((s, p) => s.repeat !== p.repeat && fillUpNext()), useSettings.subscribe((s, p) => s.autoplay && !p.autoplay && fillUpNext())));
    // Draw once the library, your own lyrics, what's downloaded and your files are read (a few ms), so none
    // flashes in late, and offline the first covers come from disk. A store that can't be read (it never
    // says it's done) doesn't hold the window up past a second.
    const [{ useLibrary }, { useMine }, { useOffline, ready }, { useLocal }] = await Promise.all([import("./store"), import("./lyrics"), import("./offline"), import("./local")]);
    const read = Promise.all([useLibrary, useMine, useOffline, useLocal].map(({ persist }) => persist.hasHydrated() || new Promise((r) => persist.onFinishHydration(r))).concat(ready));
    await Promise.race([read, new Promise((r) => setTimeout(r, 1000))]);
    void read.then(() => import("./import")).then((m) => m.swapVideos()).catch(console.error); // music videos in your library become their songs
  }
} catch (e) {
  // Never a blank window: say what went wrong. On the web, a page opened before a deploy asks for files that are gone: reload once for the new ones.
  console.error(e);
  try {
    if (/dynamically imported module|Importing a module script failed/.test(String(e)) && Date.now() - +(sessionStorage.reloaded ?? 0) > 1e4) {
      sessionStorage.reloaded = String(Date.now());
      location.reload(); // not again within 10s, so it never loops
    }
  } catch {}
  Root = () => <Broken error={e} />;
}

const clean = (text: string) =>
  text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
    .replace(/Bearer\s+[\w.~+/=-]+/gi, "Bearer [token]")
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[token]")
    .replace(/((?:access_|refresh_|id_)?token|code|key|secret|session|sk|api_?key)=[^&\s"\\]+/gi, "$1=[token]")
    .replace(/(?:file|asset):\/\/[^\s"']+|https?:\/\/asset\.localhost[^\s"']*|\/(?:Users|home|Volumes)\/[^\s"':]+|[A-Za-z]:\\[^\s"':]+/g, "[path]");

const openExternal = (url: string) => {
  if ("__TAURI_INTERNALS__" in window) void import("@tauri-apps/plugin-opener").then((o) => o.openUrl(url)).catch(() => {});
  else if (url.startsWith("mailto:")) location.href = url;
  else window.open(url, "_blank", "noopener,noreferrer");
};

function Broken({ error, ask }: { error: unknown; ask?: boolean }) {
  const t = useT();
  const [sent, setSent] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const inApp = "__TAURI_INTERNALS__" in window;
  const platform = inApp ? (/Mac/.test(navigator.userAgent) ? "Mac" : /Win/.test(navigator.userAgent) ? "Windows" : "Linux") : "Web";
  const message = error instanceof Error ? error.message || error.name : String(error);
  const stack = error instanceof Error ? error.stack : undefined;
  const scrubbedStack = stack ? clean(stack).slice(0, 1500) : undefined;
  const reportBody = [
    `Mixtape v${version} (${platform})`,
    `Route: ${location.pathname}`,
    "",
    `Error: ${clean(message)}`,
    ...(scrubbedStack ? ["", "```", scrubbedStack, "```"] : []),
  ].join("\n");
  const issueUrl = `https://github.com/mikec-1/mixtape-desktop/issues/new?title=${encodeURIComponent(`Startup error: ${clean(message).slice(0, 80)}`)}&body=${encodeURIComponent(reportBody)}`;
  const mailUrl = `mailto:feedback@mixtaped.tech?subject=${encodeURIComponent(`Mixtape v${version} couldn't start`)}&body=${encodeURIComponent(reportBody)}`;
  const copy = () => {
    try {
      void navigator.clipboard.writeText(reportBody).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    } catch {}
  };
  return (
    <div className="grid min-h-dvh place-items-center bg-paper px-5 py-10 text-ink select-text">
      <div className="w-full max-w-[440px] rounded-[18px] border border-ink/10 bg-ink/[0.03] p-6 sm:p-7">
        <svg viewBox="18 18 64 64" role="img" aria-label="Mixtape" className="size-9 fill-[#ff6b00]"><path d="M21.32 45.57a3.05 3.05 0 0 1 6.1 0v8.85a3.05 3.05 0 0 1 -6.1 0ZM31.57 36.94a3.05 3.05 0 0 1 6.1 0v26.11a3.05 3.05 0 0 1 -6.1 0ZM41.82 25.09a3.05 3.05 0 0 1 6.1 0v49.83a3.05 3.05 0 0 1 -6.1 0ZM52.07 41.55a3.05 3.05 0 0 1 6.1 0v16.89a3.05 3.05 0 0 1 -6.1 0ZM62.32 32.12a3.05 3.05 0 0 1 6.1 0v35.76a3.05 3.05 0 0 1 -6.1 0ZM72.57 43.54a3.05 3.05 0 0 1 6.1 0v12.92a3.05 3.05 0 0 1 -6.1 0Z" /></svg>
        <h1 className="mt-4 text-[22px] leading-tight text-display tracking-[-0.03em]">{t("broken.title")}</h1>
        <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{t("broken.body")}</p>
        <div className="mt-5 overflow-hidden rounded-[10px] border border-ink/10 bg-ink/[0.04]">
          <div className="flex items-center justify-between gap-2 border-b border-ink/[0.08] px-3 py-2 text-[11.5px] font-medium text-muted">
            <span>{t("broken.errorDetails")} <span className="opacity-65">· v{version} · {platform}</span></span>
            <button type="button" onClick={copy} className="press rounded px-1.5 py-0.5 text-[11.5px] font-medium text-ink/75 transition-colors hover:bg-ink/[0.08] hover:text-ink">{copied ? t("broken.copied") : t("broken.copy")}</button>
          </div>
          <div className="max-h-32 overflow-auto px-3 py-2.5 font-mono text-[12.5px] leading-relaxed break-words text-ink/90">{message}</div>
          {stack && (
            <details className="border-t border-ink/[0.08]">
              <summary className="cursor-pointer px-3 py-2 text-[11.5px] font-medium text-muted transition-colors hover:text-ink">{t("broken.showStack")}</summary>
              <pre className="max-h-40 overflow-auto border-t border-ink/[0.08] px-3 py-2.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-words text-muted">{stack}</pre>
            </details>
          )}
        </div>
        {import.meta.env.DEV && <p className="mt-3.5 text-[12.5px] leading-relaxed text-muted">{t("broken.devHintBefore")}<code className="rounded bg-ink/[0.08] px-1.5 py-0.5 font-mono text-[12px]">pnpm install</code>{t("broken.devHintAfter")}</p>}
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <button onClick={() => location.reload()} className="press h-10 flex-1 rounded-[10px] bg-[#ff6b00] px-4 text-[14px] font-semibold text-white transition-colors hover:bg-[#eb6300] active:bg-[#d95b00]">{t("broken.reload")}</button>
          {ask ? (
            <button onClick={() => void import("./crash").then((c) => (c.turnOn(error), setSent(true)))} disabled={sent} className="press h-10 rounded-[10px] border border-ink/12 bg-ink/[0.05] px-4 text-[13.5px] font-semibold transition-colors hover:bg-ink/[0.09] disabled:opacity-50">{sent ? t("broken.sentThanks") : t("broken.sendCrashReport")}</button>
          ) : (
            <button type="button" onClick={() => openExternal(issueUrl)} className="press h-10 rounded-[10px] border border-ink/12 bg-ink/[0.05] px-4 text-[13.5px] font-semibold transition-colors hover:bg-ink/[0.09]">{t("broken.reportIssue")}</button>
          )}
        </div>
        {ask && !sent && <p className="mt-3 text-[12px] text-muted">{t("broken.crashNote")}</p>}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-ink/[0.08] pt-3.5 text-[12.5px] text-muted">
          {ask ? (
            <p>{t("broken.orReportOn")}<a href={issueUrl} onClick={(e) => (e.preventDefault(), openExternal(issueUrl))} className="font-medium text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink">GitHub</a>{t("broken.or")}<a href={mailUrl} onClick={(e) => (e.preventDefault(), openExternal(mailUrl))} className="font-medium text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink">{t("broken.emailUs")}</a>.</p>
          ) : (
            <>
              <p>{t("broken.noGithub")}<a href={mailUrl} onClick={(e) => (e.preventDefault(), openExternal(mailUrl))} className="font-medium text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink">{t("broken.emailLink")}</a></p>
              {!inApp && location.pathname !== "/" && <a href="/?site" className="font-medium text-ink/80 hover:text-ink">{t("broken.backToSite")}</a>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// And one that breaks while drawing says so too, rather than leaving the window empty.
class Guard extends React.Component<{ children: ReactNode }, { error?: unknown; ask?: boolean }> {
  state: { error?: unknown; ask?: boolean } = {};
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  componentDidCatch(error: unknown) {
    void import("./crash").then((c) => this.setState({ ask: c.firstCrash() }, () => c.crashed(error)));
  }
  render() {
    return "error" in this.state ? <Broken error={this.state.error} ask={this.state.ask} /> : this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Guard>
      <Root />
    </Guard>
  </React.StrictMode>,
);
