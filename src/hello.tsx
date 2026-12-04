import { useEffect, useState } from "react";
import { ChevronLeft, Sparkles } from "lucide-react";
import { canSignIn, inApp, useAccount } from "./account";
import { Logo } from "./done";
import { eqBars } from "./mark";
import { SignIn } from "./signin";
import { calm, onSysCalm, useSettings, useStore } from "./store";
import { Wall } from "./wall";

// The first thing a new library shows: sign in, or carry on without (on the web; the app needs an account,
// so it has no skip and shows again whenever you're signed out). Behind it, a full-bleed wall of what the world is
// playing right now (Apple's top albums), drifting behind a compact matte card. leaving: you just signed in, so it
// says hi and fades into the app (App.tsx).
const macApp = inApp && typeof navigator !== "undefined" && /Mac/.test(navigator.userAgent);

export function Hello({ onSkip, leaving, greetingName }: { onSkip?: () => void; leaving?: false | "wait" | "hi" | "out"; greetingName?: string }) {
  const handoff = useAccount((s) => !!s.handoff);
  const name = greetingName ?? "";
  const reduceMotion = useSettings((s) => s.reduceMotion);
  const [reduced, setReduced] = useState(() => calm());
  useEffect(() => onSysCalm(() => setReduced(calm())), []);
  useEffect(() => { setReduced(calm()); }, [reduceMotion]);
  // Opened from a shared link: what waits behind the sign-in, so the link doesn't seem to have gone nowhere.
  const shared = useStore((s) => ({ shared: "playlist", profile: "profile" })[s.stack.at(-1)?.name as string]);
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
              <button
                type="button"
                aria-label={reduced ? "Turn animations on" : "Reduce animations"}
                aria-pressed={!reduced}
                title={reduced ? "Motion off — click to turn animations on" : "Motion on — click to reduce motion"}
                onClick={() => useSettings.setState({ reduceMotion: reduced ? "off" : "on" })}
                className={`press grid size-8 place-items-center rounded-lg border transition-colors ${!reduced ? "border-white/25 bg-white/[0.14] text-white" : "border-white/[0.1] bg-white/[0.05] text-white/60 hover:border-white/18 hover:bg-white/[0.1] hover:text-white"}`}
              >
                <Sparkles size={14} strokeWidth={2} />
              </button>
              {onSkip && (
                <button onClick={onSkip} className="press shrink-0 rounded-lg border border-white/[0.1] bg-white/[0.05] px-3 py-1.5 text-[12.5px] font-medium text-white/80 transition-colors hover:border-white/18 hover:bg-white/[0.1] hover:text-white">
                  {canSignIn ? "Not now" : "Continue"}
                </button>
              )}
            </div>
          </header>
        )}
        <div key={leaving ? leaving === "wait" ? "wait" : "hi" : "in"} className="my-auto animate-rise py-8">
          {leaving === "wait" ? (
            <span role="status" aria-label="Loading" style={{ width: 24, height: 24 }} className="eq loader text-white/55">{eqBars(24)}</span>
          ) : leaving ? (
            // A long name shrinks to fit its line and keeps "Hi," separate from the name so a short name never splits mid-word.
            <h1 style={name ? { fontSize: `min(clamp(48px,6vw,84px), ${145 / Math.max(6, name.length + 1)}cqi)` } : undefined} className="text-[clamp(48px,6vw,84px)] leading-[0.95] text-display tracking-[-0.035em] text-balance">{name ? <>Hi, <span className="inline-block max-w-full [overflow-wrap:anywhere]">{name}.</span></> : "You’re in."}</h1>
          ) : canSignIn ? (
            <SignIn poster shared={shared} />
          ) : (
            <div>
              <Logo className="mb-4 size-9" />
              <h1 className="text-[clamp(28px,3vw,36px)] leading-[1.04] text-display tracking-[-0.035em]">All your music, free.</h1>
              <p className="mt-2 text-[14px] text-white/55">Your library stays {inApp ? "on this computer" : "in this browser"}.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
