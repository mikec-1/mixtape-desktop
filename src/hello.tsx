import { ChevronLeft } from "lucide-react";
import { canSignIn, handingOff, inApp, mustSignIn, useAccount } from "./account";
import { Logo } from "./done";
import { SignIn } from "./signin";
import { useStore } from "./store";
import { Wall } from "./wall";

// The first thing a new library shows: sign in, or carry on without (on the web; the app needs an account,
// so it has no skip and shows again whenever you're signed out). Behind it, a wall of what the world is
// playing right now (Apple's top albums), drifting in columns. leaving: you just signed in, so it says hi
// and fades into the app (App.tsx).
export function Hello({ onSkip, leaving, greetingName }: { onSkip?: () => void; leaving?: false | "wait" | "hi" | "out"; greetingName?: string }) {
  const fallbackName = useAccount((s) => s.profile?.name?.split(" ")[0]);
  const name = greetingName ?? fallbackName;
  // Opened from a shared link: what waits behind the sign-in, so the link doesn't seem to have gone nowhere.
  const shared = useStore((s) => ({ shared: "playlist", profile: "profile" })[s.stack.at(-1)?.name as string]);
  return (
    <div data-tauri-drag-region className={`dark fixed inset-0 z-[100] overflow-hidden bg-[#0b0b0c] text-white [color-scheme:dark] [--color-ink:#fff] [--color-muted:rgb(255_255_255/0.55)] [--color-paper:#0b0b0c] ${leaving ? "pointer-events-none" : ""} ${leaving === "out" ? "animate-[fade_450ms_var(--ease-out)_reverse_both]" : ""}`}>
      <Wall />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-linear-to-r from-[#0b0b0c] from-35% via-[#0b0b0c]/85 via-55% to-[#0b0b0c]/10" />
      <div data-tauri-drag-region className="@container relative flex h-full w-full max-w-[560px] flex-col overflow-y-auto px-[clamp(32px,6vw,88px)] pt-16 pb-10">
        {!inApp && !leaving && !handingOff() && (
          <a href="/" className="inline-flex w-fit items-center gap-2 text-sm font-semibold text-white/65 transition-colors hover:text-white">
            <ChevronLeft size={16} strokeWidth={2.2} aria-hidden />
            <Logo className="size-5" />
            <span>Back to website</span>
          </a>
        )}
        <div key={leaving ? leaving === "wait" ? "wait" : "hi" : "in"} className="my-auto animate-[rise_600ms_var(--ease-out)_both] py-8">
          {leaving === "wait" ? null : leaving ? (
            // A long name shrinks to fit its line (a black letter is about half as wide as it's tall), and breaks if it still can't.
            <h1 style={name ? { fontSize: `min(clamp(48px,6vw,84px), ${185 / (name.length + 1)}cqi)` } : undefined} className="text-[clamp(48px,6vw,84px)] leading-[0.9] text-display tracking-[-0.035em] [overflow-wrap:anywhere]">{name ? `Hi, ${name}.` : "You’re in."}</h1>
          ) : canSignIn ? (
            <SignIn poster />
          ) : (
            <h1 className="text-[clamp(48px,6vw,84px)] leading-[0.9] text-display tracking-[-0.035em]">All your music, free.</h1>
          )}
        </div>
        {!leaving && (
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 text-sm text-white/50">
            <p className="max-w-[36ch]">{shared && canSignIn ? <><b className="font-semibold text-white">Someone shared a {shared} with you.</b> Sign in and it opens.</> : !canSignIn ? `Your library stays ${inApp ? "on this computer" : "in this browser"}.` : mustSignIn ? "Your account keeps your library the same on every computer." : "A free account plays anything and keeps your library the same on every computer."}</p>
            {onSkip && <button onClick={onSkip} className="shrink-0 font-semibold text-white hover:underline">{canSignIn ? "Not now" : "Continue"}</button>}
          </div>
        )}
      </div>
    </div>
  );
}
