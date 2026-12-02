import { useEffect } from "react";

// The website page a sign-in from the app ends on (account.ts land): the app has what it needed, so this only
// says what just happened. Drawn without the rest of the site, so it shows at once and asks for nothing.
// Each page's title and line, then the same for when it didn't work (?error).
const PAGES: Record<string, [string, string, string, string]> = {
  "/signed-in": ["You’re signed in.", "Mixtape on this computer is signed in to your account. You can close this tab and go back to the app.", "Signing in didn’t finish.", "Nothing changed. Go back to Mixtape to see what happened, and try again."],
  "/signed-up": ["Welcome to Mixtape.", "Your account’s made, and Mixtape on this computer is signed in to it. You can close this tab and go back to the app.", "Signing up didn’t finish.", "Go back to Mixtape to see what happened, and try again."],
  "/spotify/connected": ["Spotify’s connected.", "Your Spotify account is linked to Mixtape. Go back to the app to pick what comes over.", "Spotify didn’t connect.", "Your Spotify account isn’t linked. Go back to Mixtape to see what happened, and try again."],
};
// Mixtape's waveform, in its orange (the landing page uses it too).
export const Logo = ({ className = "" }: { className?: string }) => <svg viewBox="18 18 64 64" role="img" aria-label="Mixtape" className={`fill-[#ff6b00] ${className}`}><path d="M21.32 45.57a3.05 3.05 0 0 1 6.1 0v8.85a3.05 3.05 0 0 1 -6.1 0ZM31.57 36.94a3.05 3.05 0 0 1 6.1 0v26.11a3.05 3.05 0 0 1 -6.1 0ZM41.82 25.09a3.05 3.05 0 0 1 6.1 0v49.83a3.05 3.05 0 0 1 -6.1 0ZM52.07 41.55a3.05 3.05 0 0 1 6.1 0v16.89a3.05 3.05 0 0 1 -6.1 0ZM62.32 32.12a3.05 3.05 0 0 1 6.1 0v35.76a3.05 3.05 0 0 1 -6.1 0ZM72.57 43.54a3.05 3.05 0 0 1 6.1 0v12.92a3.05 3.05 0 0 1 -6.1 0Z" /></svg>;

export const isDone = (path: string) => path.replace(/\/$/, "") in PAGES;

export default function Done() {
  const path = location.pathname.replace(/\/$/, "");
  const [title, says, sorry, why] = PAGES[path];
  const [shown, line] = new URLSearchParams(location.search).has("error") ? [sorry, why] : [title, says];
  document.title = `${shown.replace(/\.$/, "")} · Mixtape`;
  useEffect(() => {
    try {
      delete sessionStorage.handoff;
      delete sessionStorage.justIn;
    } catch {}
  }, []);
  return (
    <main className="dark grid min-h-screen place-items-center bg-[#0b0b0c] px-[clamp(32px,6vw,88px)] text-white [color-scheme:dark]">
      <div className="w-full max-w-[560px] animate-[rise_600ms_var(--ease-out)_both]">
        <Logo className="mb-10 size-10" />
        <h1 className="text-[clamp(48px,6vw,84px)] leading-[0.9] text-display tracking-[-0.035em]">{shown}</h1>
        <p className="mt-5 max-w-[40ch] text-[17px] text-white/55">{line}</p>
        {path.startsWith("/signed") && (
          <a href="/app" className="mt-7 inline-block text-sm font-semibold text-white/65 underline decoration-white/30 underline-offset-4 transition-colors hover:text-white">Open Mixtape on the web</a>
        )}
      </div>
    </main>
  );
}
