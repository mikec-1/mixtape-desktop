import React, { type ComponentType, type ReactNode } from "react";
import ReactDOM from "react-dom/client";
import "./index.css";

// Pause background GPU animations whenever the window or tab is hidden.
const syncHidden = () => document.documentElement.toggleAttribute("data-hidden", document.hidden);
syncHidden();
document.addEventListener("visibilitychange", syncHidden);

// Artwork that won't load (a moved file, a dead link) shows as no artwork (index.css), not a broken image.
addEventListener("error", (e) => e.target instanceof HTMLImageElement && e.target.removeAttribute("src"), true);

// No browser right-click menu (Reload, Inspect Element): only Mixtape's own, and Copy and Paste in text fields.
addEventListener("contextmenu", (e) => !(e.target as HTMLElement).closest?.("input, textarea, [contenteditable]") && e.preventDefault());

let Root: ComponentType;
try {
  // One page, three windows: the mini player (store.ts toggleMini) is labelled "mini" and draws only
  // mini.tsx, the menu bar player (startup.ts) "bar" and bar.tsx.
  const label = "__TAURI_INTERNALS__" in window && (await import("@tauri-apps/api/window")).getCurrentWindow().label;
  // The web's Spotify sign-in popup, back from Spotify: its opener reads the address and closes it.
  if (window.opener && /[?&]state=/.test(location.search)) Root = () => null;
  // Where a sign-in from the app sends the browser (done.tsx): no library, no sign-in wall.
  else if (label === false && (await import("./done")).isDone(location.pathname)) Root = (await import("./done")).default;
  // The privacy policy and terms (legal.tsx), the same way.
  else if (label === false && (await import("./legal")).isLegal(location.pathname)) Root = (await import("./legal")).default;
  // The front page, the first time someone opens the site (landing.tsx).
  else if (label === false && (await import("./landing")).isLanding()) Root = (await import("./landing")).default;
  else if (label === "mini") Root = (await import("./mini")).default;
  else if (label === "bar") Root = (await import("./bar")).default;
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

function Broken({ error, ask }: { error: unknown; ask?: boolean }) {
  const [sent, setSent] = React.useState(false);
  return (
    <div className="grid h-full place-items-center bg-paper p-10 text-center">
      <div className="max-w-lg">
        <h1 className="text-3xl font-extrabold tracking-[-0.03em]">Mixtape couldn’t start</h1>
        <p className="mt-3 break-words text-muted">{error instanceof Error ? error.message : String(error)}</p>
        {import.meta.env.DEV && <p className="mt-3 text-sm text-muted">Just updated? Run <code className="rounded bg-ink/[0.07] px-1.5 py-0.5">pnpm install</code>, then start Mixtape again. The details are in the console (⌥⌘I).</p>}
        <div className="mt-6 flex justify-center gap-2">
          {ask && <button onClick={() => void import("./crash").then((c) => (c.turnOn(error), setSent(true)))} disabled={sent} className="press h-9 rounded-full bg-ink/[0.07] px-4 text-sm font-semibold">{sent ? "Sent. Thank You" : "Send Crash Report"}</button>}
          <button onClick={() => location.reload()} className="press h-9 rounded-full bg-ink px-4 text-sm font-semibold text-paper">Try Again</button>
        </div>
        {ask && !sent && <p className="mt-3 text-xs text-muted">This also turns on crash reports, in Settings → Privacy.</p>}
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
