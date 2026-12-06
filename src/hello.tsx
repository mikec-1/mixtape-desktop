import { useEffect, useState } from "react";
import { ArrowRight, ChevronLeft, Download, Play, Sparkles } from "lucide-react";
import { version } from "../package.json";
import { canSignIn, inApp, useAccount } from "./account";
import { Logo } from "./done";
import { LANG_NAMES, LANGS, setLang, useLang, useT } from "./i18n";
import { eqBars } from "./mark";
import { SignIn } from "./signin";
import { calm, notify, onSysCalm, useSettings, useStore } from "./store";
import { Wall } from "./wall";

// The first thing a new library shows: sign in, or skip on desktop (where it plays locally without an account; on the web,
// playing tracks requires an account so it offers the desktop download or a link to look around first). Behind it, a full-bleed
// wall of what the world is playing right now (Apple's top albums), drifting behind a compact matte card. leaving: you just signed
// in, so it says hi and fades into the app (App.tsx).
const macApp = inApp && typeof navigator !== "undefined" && /Mac/.test(navigator.userAgent);
const desktopDownload = () => {
  const base = `https://github.com/mikec-1/mixtape-desktop/releases/download/v${version}`;
  if (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints < 2) return { url: `${base}/Mixtape_${version}_universal.dmg`, label: "macOS" as const };
  if (/Windows/.test(navigator.userAgent)) return { url: `${base}/Mixtape_${version}_x64-setup.exe`, label: "Windows" as const };
  return undefined;
};

export function Hello({ onSkip, leaving, greetingName }: { onSkip?: () => void; leaving?: false | "wait" | "hi" | "out"; greetingName?: string }) {
  const t = useT();
  const lang = useLang();
  const handoff = useAccount((s) => !!s.handoff);
  const name = greetingName ?? "";
  const reduceMotion = useSettings((s) => s.reduceMotion);
  const [reduced, setReduced] = useState(() => calm());
  useEffect(() => onSysCalm(() => setReduced(calm())), []);
  useEffect(() => { setReduced(calm()); }, [reduceMotion]);
  // Opened from a shared link: what waits behind the sign-in, so the link doesn't seem to have gone nowhere.
  const shared = useStore((s) => ({ shared: "playlist", profile: "profile" } as const)[s.stack.at(-1)?.name as string]);
  const dl = inApp ? undefined : desktopDownload();
  return (
    <div data-tauri-drag-region className={`dark fixed inset-0 z-[100] overflow-hidden bg-[#0b0b0c] text-white [color-scheme:dark] [--color-ink:#fff] [--color-muted:rgb(255_255_255/0.55)] [--color-paper:#0b0b0c] ${leaving ? "pointer-events-none" : ""} ${leaving === "out" ? "animate-[fade_450ms_var(--ease-out)_reverse_both]" : ""}`}>
      <Wall full />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#0b0b0c_0%,#0b0b0c_420px,rgb(11_11_12/0.84)_520px,rgb(11_11_12/0.12)_72%,rgb(11_11_12/0.02)_100%)]" />
      <div data-tauri-drag-region className="@container relative z-10 flex h-full w-full max-w-[480px] flex-col overflow-y-auto px-7 sm:px-12 max-md:max-w-none max-md:bg-[#0b0b0c]/88 max-md:backdrop-blur-md">
        {!leaving && (
          <header data-tauri-drag-region className={`flex shrink-0 items-center justify-between gap-4 ${macApp ? "pt-10 pb-2" : "pt-7 pb-2"}`}>
            {!inApp && !handoff ? (
              <a href="/?site" onClick={() => { try { delete sessionStorage.signIn; } catch {} }} className="inline-flex w-fit items-center gap-1.5 text-[13px] font-medium text-white/60 transition-colors hover:text-white">
                <ChevronLeft size={15} strokeWidth={2.2} aria-hidden />
                <span>Mixtape</span>
              </a>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <div role="group" aria-label={t("hello.switchLanguage")} className="flex h-8 items-center rounded-lg border border-white/[0.1] bg-white/[0.05] p-0.5 text-[11px] font-semibold">
                {LANGS.map((l) => (
                  <button
                    key={l}
                    type="button"
                    aria-label={LANG_NAMES[l]}
                    title={LANG_NAMES[l]}
                    aria-pressed={lang === l}
                    onClick={() => setLang(l)}
                    className={`press h-full rounded-[6px] px-2 uppercase transition-colors ${lang === l ? "bg-white/[0.16] text-white" : "text-white/55 hover:text-white"}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
              <button
                type="button"
                aria-label={reduced ? t("hello.motionOnLabel") : t("hello.motionOffLabel")}
                aria-pressed={!reduced}
                title={reduced ? t("hello.motionOnTitle") : t("hello.motionOffTitle")}
                onClick={() => useSettings.setState({ reduceMotion: reduced ? "off" : "on" })}
                className={`press grid size-8 place-items-center rounded-lg border transition-colors ${!reduced ? "border-white/25 bg-white/[0.14] text-white" : "border-white/[0.1] bg-white/[0.05] text-white/60 hover:border-white/18 hover:bg-white/[0.1] hover:text-white"}`}
              >
                <Sparkles size={14} strokeWidth={2} />
              </button>
            </div>
          </header>
        )}
        <div key={leaving ? leaving === "wait" ? "wait" : "hi" : "in"} className="my-auto animate-rise py-8">
          {leaving === "wait" ? (
            <span role="status" aria-label={t("common.loading")} style={{ width: 24, height: 24 }} className="eq loader text-white/55">{eqBars(24)}</span>
          ) : leaving ? (
            // A long name shrinks to fit its line and keeps "Hi," separate from the name so a short name never splits mid-word.
            <h1 style={name ? { fontSize: `min(clamp(48px,6vw,84px), ${145 / Math.max(6, name.length + 1)}cqi)` } : undefined} className="text-[clamp(48px,6vw,84px)] leading-[0.95] text-display tracking-[-0.035em] text-balance">{name ? <>{t("hello.hi")} <span className="inline-block max-w-full [overflow-wrap:anywhere]">{name}.</span></> : t("hello.youreIn")}</h1>
          ) : canSignIn ? (
            <SignIn poster shared={shared} />
          ) : (
            <div>
              <Logo className="mb-4 size-9" />
              <h1 className="text-[clamp(28px,3vw,36px)] leading-[1.04] text-display tracking-[-0.035em]">{t("hello.allYourMusic")}</h1>
              <p className="mt-2 text-[14px] text-white/55">{inApp ? t("hello.staysComputer") : t("hello.staysBrowser")}</p>
            </div>
          )}
        </div>
        {!leaving && onSkip && (
          <div className="w-full max-w-[360px] shrink-0 pt-2 pb-7">
            {inApp ? (
              <button
                type="button"
                onClick={onSkip}
                className="group press relative flex w-full items-center gap-3.5 overflow-hidden rounded-2xl border border-white/[0.12] bg-white/[0.045] p-3.5 pr-4 text-left transition-colors hover:border-[#ff6b00]/45 hover:bg-white/[0.075]"
              >
                <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_140%_at_0%_50%,rgb(255_107_0/0.16),transparent_60%)]" />
                <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-white text-[#0b0b0c] transition-colors group-hover:bg-[#ff6b00] group-hover:text-white">
                  <Play size={18} className="translate-x-[1px] fill-current" />
                </span>
                <span className="relative min-w-0 flex-1">
                  <span className="block font-display text-[16px] leading-tight font-extrabold tracking-[-0.015em] text-white">{t("hello.justPressPlay")}</span>
                  <span className="mt-0.5 block text-[12.5px] leading-snug text-white/60">{t("hello.noAccountComputer")}</span>
                </span>
                <ArrowRight size={17} className="relative shrink-0 text-white/45 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-white" />
              </button>
            ) : (
              <>
                <a
                  href={dl ? dl.url : "/?site#download"}
                  onClick={dl ? () => notify({ text: t("hello.downloadingFor", { platform: dl.label }), detail: dl.label === "macOS" ? t("hello.downloadMacDetail") : t("hello.downloadWinDetail"), ms: 6000 }) : undefined}
                  className="group press relative flex w-full items-center gap-3.5 overflow-hidden rounded-2xl border border-white/[0.12] bg-white/[0.045] p-3.5 pr-4 text-left transition-colors hover:border-[#ff6b00]/45 hover:bg-white/[0.075]"
                >
                  <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_140%_at_0%_50%,rgb(255_107_0/0.16),transparent_60%)]" />
                  <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-white text-[#0b0b0c] transition-colors group-hover:bg-[#ff6b00] group-hover:text-white">
                    <Download size={18} />
                  </span>
                  <span className="relative min-w-0 flex-1">
                    <span className="block font-display text-[16px] leading-tight font-extrabold tracking-[-0.015em] text-white">{t("hello.playWithoutAccount")}</span>
                    <span className="mt-0.5 block text-[12.5px] leading-snug text-white/60">{dl ? t("hello.downloadFor", { platform: dl.label }) : t("hello.downloadDesktop")}</span>
                  </span>
                  <ArrowRight size={17} className="relative shrink-0 text-white/45 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-white" />
                </a>
                <button type="button" onClick={onSkip} className="mt-3 block w-full text-center text-[12.5px] font-medium text-white/55 transition-colors hover:text-white">
                  {t("hello.lookAroundWeb")}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
