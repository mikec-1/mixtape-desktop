import { eqBars } from "./mark";
import { Eye, EyeOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cancelCheckup, cancelHandoff, sendCheckCode, claimHandle, cleanHandle, handleFree, cancelBrowserSignIn, enterCode, handBack, handingOff, resendSignUp, sendCode, signInInBrowser, signInWith, signInWithPassword, signOut, signUp, takeAuthError, useAccount, viaBrowser, inApp, legal } from "./account";
import { rude, RUDE } from "./rude";

// Signing in: email and password, or Google. Making an account then asks for the
// 6-digit code Supabase emails to confirm the address ({{ .Token }} in its "Confirm signup" template).
// The app with a website to go to signs in there instead (viaBrowser), and the website, opened by the app,
// sends you back once you've signed in, or when you press Continue if you already were (handingOff).
// poster: the welcome's look (hello.tsx), with its own heading; otherwise Settings → Account's.
type Mode = "in" | "up" | "code";
const HEADINGS: Record<Mode, string> = { in: "Sign in", up: "Create an account", code: "Check your email" };
// GoTrue's wording, in ours.
export const say = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  if (/invalid login credentials/i.test(m)) return "That email and password don’t match.";
  if (/already registered/i.test(m)) return "There’s already an account with this email. Sign in instead.";
  if (/expired or is invalid/i.test(m)) return "That code didn’t work. Check it, or send a new one.";
  if (/rate limit|too many|security purposes/i.test(m)) return "Too many tries. Wait a minute, then try again.";
  if (/same_password|different from the old/i.test(m)) return "That’s already your password.";
  if (/password should|weak password/i.test(m)) return "Pick a stronger password: at least 8 characters.";
  if (/valid email|invalid format/i.test(m)) return "That doesn’t look like an email address.";
  if (/failed to fetch|network|load failed/i.test(m)) return "Can’t reach Mixtape. Check your connection.";
  if (/started again|cancelled/i.test(m)) return ""; // you pressed Cancel
  return m ? (/[.!?]$/.test(m) ? m : m + ".") : "Something went wrong. Try again."; // say what actually happened
};

// A link that opens in your browser from the app, and in a new tab on the web.
const out = (url: string) => ({ href: url, target: "_blank", rel: "noopener", onClick: (e: { preventDefault(): void }) => void (inApp && (e.preventDefault(), import("@tauri-apps/plugin-opener").then((o) => o.openUrl(url)))) });

export function SignIn({ poster = false }: { poster?: boolean }) {
  const [mode, setMode] = useState<Mode>(() => (useAccount.getState().out === "up" ? "up" : "in"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [wait, setWait] = useState(0); // seconds before another code can be sent
  const field = useRef<HTMLInputElement>(null); // the email field, focused when the form changes
  useEffect(() => void (wait && setTimeout(() => setWait(wait - 1), 1000)), [wait]);
  useEffect(() => field.current?.focus(), [mode]);
  const [sent, setSent] = useState<string>();
  const [byCode, setByCode] = useState(false); // the code came from "email me a code", not a new password account
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState(() => takeAuthError() ?? "");
  const [note, setNote] = useState("");
  const { user } = useAccount();
  const named = useAccount((s) => (s.profile?.handle ? true : s.named)); // picked an @ yet (undefined: still asking)
  const check = useAccount((s) => s.checkup);
  const checkedOk = useAccount((s) => s.checked);
  const checkupError = useAccount((s) => s.checkupError);
  const busyRef = useRef(false);
  const run = (what: string, fn: () => Promise<unknown>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    let keepBusy = false;
    if (handingOff() && ["password", "code", "email", "google", "discord"].includes(what)) sessionStorage.justIn = 1; // kept through OAuth's round trip
    setBusy(what), setError(""), setNote("");
    fn()
      .then(() => {
        if (!inApp && (what === "google" || what === "discord")) {
          keepBusy = true;
          setTimeout(() => {
            busyRef.current = false;
            setBusy(undefined);
          }, 10_000);
        }
      })
      .catch((e) => (/email not confirmed/i.test(e?.message) ? (setSent(email.trim()), setByCode(false), setMode("code"), resendSignUp(email.trim()).then(() => setWait(60), (e) => setError(say(e))), setNote("Confirm your email first: we sent you a new code.")) : setError(say(e))))
      .finally(() => {
        if (!keepBusy) {
          busyRef.current = false;
          setBusy(undefined);
        }
      });
  };
  // Signed in just now, for the app: straight back to it once the checkup has cleared. Already signed in here, you confirm the account first.
  useEffect(() => {
    if (!sessionStorage.justIn || !handingOff() || !user || !named || checkedOk !== true || check) return;
    delete sessionStorage.justIn;
    run("back", handBack);
  }, [user?.id, named, checkedOk, check]);
  const to = (m: Mode) => (setMode(m), setError(""), setNote(""));
  // Once per code: pasting or autofill can also submit the form, and a second check of a used code fails after the first signed you in.
  const checked = useRef("");
  const verify = (c: string) => sent && checked.current !== c && ((checked.current = c), run("code", () => enterCode(sent, c).catch((e) => (setCode(""), (checked.current = ""), Promise.reject(e)))));
  const submit = () =>
    mode === "in"
      ? run("password", () => signInWithPassword(email.trim(), password))
      : run("password", () => signUp(email.trim(), password).then(({ confirm }) => (confirm ? (setSent(email.trim()), setByCode(false), setWait(60), to("code")) : undefined)));

  const s = poster
    ? {
        label: "block text-[13px] font-semibold text-white/70",
        field: "mt-1.5 h-12 w-full rounded-full bg-white/[0.08] px-5 text-[16px] outline-none ring-1 ring-white/10 transition-shadow placeholder:text-white/30 focus:ring-2 focus:ring-white disabled:opacity-50",
        primary: "press h-12 w-full rounded-full bg-white text-[15px] font-semibold text-black transition-colors hover:bg-white/90 disabled:opacity-50",
        secondary: "press flex h-12 w-full items-center justify-center gap-2.5 rounded-full text-[15px] font-semibold ring-1 ring-white/25 transition-colors hover:bg-white/[0.08] disabled:opacity-50",
        link: "font-semibold text-white underline decoration-white/30 underline-offset-4 hover:decoration-white",
        quiet: "text-white/55",
        error: "text-[#ff6b6b]",
      }
    : {
        label: "block text-sm font-semibold",
        field: "mt-1.5 h-11 w-full rounded-full bg-ink/[0.07] px-5 outline-none placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50",
        primary: "press h-11 w-full rounded-full bg-ink font-semibold text-paper disabled:opacity-50",
        secondary: "press flex h-11 w-full items-center justify-center gap-2.5 rounded-full bg-ink/[0.07] font-semibold hover:bg-ink/[0.12] disabled:opacity-50",
        link: "font-semibold text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink",
        quiet: "text-muted",
        error: "text-[#ff375f]",
      };

  const heading = (text: string) => poster && <h1 className="mb-5 text-[clamp(48px,6vw,84px)] leading-[0.9] text-display tracking-[-0.035em] text-balance">{text}</h1>;
  const bad = error ? { "aria-invalid": true, "aria-describedby": "said" } : {};
  const said = (error || note) && <p id="said" role={error ? "alert" : "status"} className={`mt-4 text-sm font-medium ${error ? s.error : s.quiet}`}>{error || note}</p>;
  if (user && check) return <Checkup s={s} heading={heading} why={check} email={user.email ?? ""} initialError={checkupError} />;
  if (user && (named === undefined || checkedOk === false)) return <span role="status" aria-label="Loading" style={{ width: 24, height: 24 }} className={`eq loader mx-auto ${s.quiet}`}>{eqBars(24)}</span>;
  if (user && !named) return <NameYourself s={s} heading={heading} />;
  if (viaBrowser)
    return (
      <div className="w-full max-w-sm">
        {heading(busy ? "Over to your browser." : "All your music, free.")}
        <p className={`mb-8 text-[17px] text-balance ${s.quiet}`}>{busy ? "Sign in there and you’ll land right back here." : <>No ads. No subscription. Just music.<br />Bring your library from anywhere.</>}</p>
        {busy ? (
          <button onClick={cancelBrowserSignIn} className={s.secondary}>Cancel</button>
        ) : (
          <button onClick={() => run("browser", signInInBrowser)} className={s.primary}>Sign in or create an account</button>
        )}
        {said}
      </div>
    );
  if (handingOff() && user)
    return (
      <div className="w-full max-w-sm">
        {heading("Back to the app")}
        <p className={`mb-7 ${s.quiet}`}>Signed in as <span className={`font-semibold ${poster ? "text-white" : "text-ink"}`}>{user.email}</span>. Continue to sign in to Mixtape on this computer.</p>
        <button onClick={() => run("back", handBack)} disabled={!!busy || checkedOk === false} className={s.primary}>{busy ? "Opening the app…" : checkedOk === false ? "Checking…" : "Continue to the app"}</button>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <button onClick={() => run("out", signOut)} disabled={!!busy} className={`${s.quiet} hover:underline`}>Use a different account</button>
          <button onClick={cancelHandoff} disabled={!!busy} className={`${s.quiet} hover:underline`}>Stay on web</button>
        </div>
        {said}
      </div>
    );

  return (
    <div className="w-full max-w-sm">
      {heading(HEADINGS[mode])}
      {handingOff() && (
        <p className={`mb-5 text-sm font-medium ${s.quiet}`}>
          Signing in here will open Mixtape on this computer.{" "}
          <button type="button" onClick={cancelHandoff} className={s.link}>Stay on web</button>
        </p>
      )}
      {mode !== "code" ? (
        <form onSubmit={(e) => (e.preventDefault(), submit())} className="flex flex-col gap-5">
          <label className={s.label}>
            Email
            <input ref={field} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} name="email" autoComplete="email" spellCheck={false} {...bad} className={s.field} />
          </label>
          <div>
            <label htmlFor="password" className={s.label}>Password</label>
            <span className="relative block">
              <input id="password" {...bad} type={show ? "text" : "password"} required minLength={mode === "up" ? 8 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} name="password" autoComplete={mode === "up" ? "new-password" : "current-password"} placeholder={mode === "up" ? "At least 8 characters" : undefined} className={`${s.field} pr-12`} />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} className={`absolute top-1.5 right-1.5 bottom-0 flex items-center px-2.5 ${s.quiet} transition-colors hover:text-current`}>
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
            {mode === "up" && password && <Strength password={password} quiet={s.quiet} />}
          </div>
          <button disabled={!!busy} className={`${s.primary} mt-2`}>{busy === "password" ? "One moment…" : mode === "in" ? "Sign in" : "Create account"}</button>
        </form>
      ) : !sent ? (
        <form onSubmit={(e) => (e.preventDefault(), run("email", () => sendCode(email.trim()).then(() => (setSent(email.trim()), setByCode(true), setWait(60)))))} className="flex flex-col gap-5">
          <label className={s.label}>
            Email
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} name="email" autoComplete="email" spellCheck={false} className={s.field} />
          </label>
          <button disabled={!!busy} className={`${s.primary} mt-2`}>{busy === "email" ? "Sending…" : "Email me a code"}</button>
        </form>
      ) : (
        <form onSubmit={(e) => (e.preventDefault(), verify(code))} className="flex flex-col gap-2">
          <label className={s.label}>
            The 6-digit code we sent to {sent}
            <input
              value={code}
              onChange={(e) => {
                const c = e.target.value.replace(/\D/g, "").slice(0, 6);
                setCode(c);
                if (c.length === 6) verify(c);
              }}
              readOnly={busy === "code"}
              {...bad}
              autoFocus
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="000000"
              name="code"
              className={`${s.field} text-[22px] font-semibold tracking-[0.35em] tabular-nums`}
            />
          </label>
          <button type="button" onClick={() => (setSent(undefined), setCode(""), to(byCode ? "code" : "up"))} className={`${s.quiet} mt-1 self-start text-sm hover:underline`}>Use a different email</button>
        </form>
      )}

      {said}

      <div className={`mt-6 flex flex-col gap-2 text-sm ${s.quiet}`}>
        {mode === "code" && sent && (
          <p>No email? Check your spam, or {wait ? <span>send a new code in {wait}s</span> : <button onClick={() => run("resend", () => (byCode ? sendCode(sent) : resendSignUp(sent)).then(() => (setWait(60), setNote("Sent a new code."))))} className={s.link}>send a new code</button>}</p>
        )}
        {mode === "in" && <p>New here? <button onClick={() => to("up")} className={s.link}>Create an account</button></p>}
        {mode === "up" && <p>Have an account? <button onClick={() => to("in")} className={s.link}>Sign in</button></p>}
        {mode === "code" ? (
          <p>Or <button onClick={() => (to("in"), setSent(undefined))} className={s.link}>use a password</button></p>
        ) : (
          <p>Or <button onClick={() => to("code")} className={s.link}>email me a code instead</button></p>
        )}
      </div>

      <button onClick={() => run("google", () => signInWith("google"))} disabled={!!busy} className={`${s.secondary} mt-7`}>
        <svg viewBox="0 0 48 48" aria-hidden className="size-[18px]">
          <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
          <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A11.9 11.9 0 0 1 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
        </svg>
        {busy === "google" ? (inApp ? "Finish in your browser…" : "Continuing to Google…") : "Continue with Google"}
      </button>
      <button onClick={() => run("discord", () => signInWith("discord"))} disabled={!!busy} className={`${s.secondary} mt-2.5`}>
        <svg viewBox="0 0 24 24" aria-hidden className="size-[18px]" fill="#5865F2">
          <path d="M20.32 4.37a19.8 19.8 0 0 0-4.9-1.52.07.07 0 0 0-.08.04c-.21.38-.45.87-.61 1.26a18.3 18.3 0 0 0-5.46 0 12.6 12.6 0 0 0-.62-1.26.08.08 0 0 0-.08-.04 19.7 19.7 0 0 0-4.89 1.52.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.05 19.9 19.9 0 0 0 5.99 3.03.08.08 0 0 0 .08-.03c.46-.63.87-1.3 1.22-2a.08.08 0 0 0-.04-.1 13.1 13.1 0 0 1-1.87-.9.08.08 0 0 1-.01-.12c.13-.1.25-.19.37-.29a.08.08 0 0 1 .08-.01c3.93 1.79 8.18 1.79 12.06 0a.08.08 0 0 1 .08.01c.12.1.25.2.37.29a.08.08 0 0 1 0 .13c-.6.35-1.22.65-1.87.9a.08.08 0 0 0-.04.1c.36.7.77 1.37 1.22 2a.08.08 0 0 0 .08.03 19.8 19.8 0 0 0 6-3.03.08.08 0 0 0 .03-.05c.5-5.18-.84-9.68-3.55-13.66a.06.06 0 0 0-.03-.03ZM8.02 15.33c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.96 2.42-2.16 2.42Zm7.97 0c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.95 2.42-2.16 2.42Z" />
        </svg>
        {busy === "discord" ? (inApp ? "Finish in your browser…" : "Continuing to Discord…") : "Continue with Discord"}
      </button>
      {inApp && (busy === "google" || busy === "discord") && (
        <button type="button" onClick={cancelBrowserSignIn} className={`${s.quiet} mt-3 block text-sm hover:underline`}>Cancel</button>
      )}
      <p className={`mt-5 text-xs leading-relaxed ${s.quiet}`}>By continuing, you agree to the <a {...out(legal("terms"))} className={s.link}>Terms of Use</a> and acknowledge the <a {...out(legal("privacy"))} className={s.link}>Privacy Policy</a>.</p>
    </div>
  );
}

// A new account (or one from before @handles), on the app or the website: what to call you, and your @, like
// Spotify's last sign-up step. The name's yours to change any time; the @ is unique.
type Styles = Record<"label" | "field" | "primary" | "quiet" | "error", string>;
function NameYourself({ s, heading }: { s: Styles; heading: (t: string) => React.ReactNode }) {
  const { profile, user } = useAccount();
  const given = profile?.name && !user?.email?.toLowerCase().startsWith(profile.name.toLowerCase()) ? profile.name : ""; // a real name from Google, not the start of your email
  const [name, setName] = useState(given);
  const [handle, setHandle] = useState(() => cleanHandle(given.replace(/\s+/g, "")));
  // The name from Google can land after this shows (the first sync makes the profile): filled in then, if still empty.
  useEffect(() => void (given && !name && !handle && (setName(given), setHandle(cleanHandle(given.replace(/\s+/g, ""))))), [given]);
  const free = useFree(handle);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ok = name.trim() && handle.length >= 3 && (free === true || free === "error");
  const save = () => {
    if (rude(name.trim()) || rude(handle)) return setError(RUDE);
    setBusy(true), setError("");
    void claimHandle(handle, name.trim()).catch((e) => setError(say(e))).finally(() => setBusy(false));
  };
  return (
    <form onSubmit={(e) => (e.preventDefault(), ok && save())} className="w-full max-w-sm">
      {heading("What should we call you?")}
      <p className={`mb-8 text-[17px] ${s.quiet}`}>This is how you show up to friends and on playlists you share.</p>
      <div className="flex flex-col gap-5">
        <NameFields s={s} name={name} setName={setName} handle={handle} setHandle={setHandle} free={free} autoFocus />
        <button disabled={!ok || busy} className={`${s.primary} mt-2`}>{busy ? "One moment…" : "Continue"}</button>
        {error && <p role="alert" className={`text-sm font-medium ${s.error}`}>{error}</p>}
      </div>
      <button type="button" onClick={() => void signOut()} disabled={busy} className={`${s.quiet} mt-5 text-sm hover:underline`}>Use a different account</button>
    </form>
  );
}

// A security checkup (checkup() in supabase/migrations): this sign-in shows it's you with the code we emailed.
const WHY: Record<string, string> = {
  device: "You’re signing in on a new device.",
  place: "You’re signing in from somewhere new.",
  country: "You’re signing in from a new country.",
  attempts: "There were a few wrong password tries on your account.",
  gap: "It’s been a while since you last signed in.",
  random: "Every now and then, we check it’s really you.",
};
function Checkup({ s, heading, why, email, initialError }: { s: Styles & { link: string }; heading: (t: string) => React.ReactNode; why: string; email: string; initialError?: string }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() => initialError ?? "");
  const [note, setNote] = useState("");
  const [wait, setWait] = useState(initialError ? 0 : 60); // one went out as this opened
  useEffect(() => void (wait && setTimeout(() => setWait(wait - 1), 1000)), [wait]);
  const verifiedRef = useRef("");
  const verify = (c: string) => {
    if (busy || verifiedRef.current === c) return;
    verifiedRef.current = c;
    setBusy(true), setError("");
    enterCode(email, c).catch((e) => (setCode(""), (verifiedRef.current = ""), setBusy(false), setError(say(e)))); // done: the new sign-in clears the checkup and this goes
  };
  const resend = () => (setError(""), setNote(""), sendCheckCode().then(() => (setWait(60), setNote("Sent a new code.")), (e) => setError(say(e))));
  return (
    <form onSubmit={(e) => (e.preventDefault(), code.length === 6 && verify(code))} className="w-full max-w-sm">
      {heading("Confirm it’s you")}
      <p className={`mb-8 text-[17px] text-balance ${s.quiet}`}>{WHY[why] ?? "We just need to check it’s you."} To keep your account safe, enter the code we emailed to <span className="font-semibold text-current">{email}</span>.</p>
      <label className={s.label}>
        6-digit code
        <input value={code} onChange={(e) => { const c = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(c); if (c.length === 6) verify(c); }} readOnly={busy} autoFocus inputMode="numeric" autoComplete="one-time-code" placeholder="000000" name="code" {...(error && { "aria-invalid": true, "aria-describedby": "said" })} className={`${s.field} text-[22px] font-semibold tracking-[0.35em] tabular-nums`} />
      </label>
      <button disabled={busy || code.length < 6} className={`${s.primary} mt-5`}>{busy ? "Checking…" : "Continue"}</button>
      {(error || note) && <p id="said" role={error ? "alert" : "status"} className={`mt-4 text-sm font-medium ${error ? s.error : s.quiet}`}>{error || note}</p>}
      <div className={`mt-6 flex flex-col gap-2 text-sm ${s.quiet}`}>
        <p>No email? Check your spam, or {wait ? <span>send a new code in {wait}s</span> : <button type="button" onClick={resend} className={s.link}>send a new code</button>}</p>
        <p>Not you? <button type="button" onClick={() => void cancelCheckup()} className={s.link}>Cancel sign-in</button></p>
      </div>
    </form>
  );
}

// Whether an @ is free, checked 300ms after you stop typing (undefined while checking).
export function useFree(handle: string) {
  const [free, setFree] = useState<boolean | "error">();
  useEffect(() => {
    setFree(undefined);
    if (handle.length < 3) return;
    let stale = false;
    const t = setTimeout(() => {
      handleFree(handle).then(
        (ok) => !stale && setFree(ok),
        () => !stale && setFree("error"),
      );
    }, 300);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [handle]);
  return free;
}

function NameFields({ s, name, setName, handle, setHandle, free, autoFocus }: { s: Styles; name: string; setName: (v: string) => void; handle: string; setHandle: (v: string) => void; free?: boolean | "error"; autoFocus?: boolean }) {
  return (
    <>
      <label className={s.label}>
        Display name
        <input autoFocus={autoFocus} required value={name} onChange={(e) => setName(e.target.value)} name="nickname" autoComplete="nickname" maxLength={40} className={s.field} />
      </label>
      <label className={s.label}>
        Username
        <span className="relative block">
          <span className="pointer-events-none absolute top-1/2 left-4 mt-[3px] -translate-y-1/2 text-[16px] opacity-40">@</span>
          <input required value={handle} onChange={(e) => setHandle(cleanHandle(e.target.value))} name="handle" autoComplete="off" spellCheck={false} minLength={3} className={`${s.field} pl-9`} />
        </span>
        <span className={`mt-2 block text-[13px] font-medium ${handle.length < 3 ? s.quiet : free === false ? s.error : free === true ? "text-[#3ddc84]" : s.quiet}`}>{handle.length < 3 ? "At least 3 letters or numbers." : free === false ? "Someone already has that one." : free === true ? "It’s yours." : free === "error" ? "Couldn’t check right now." : "Checking…"}</span>
      </label>
    </>
  );
}

// How strong a new password is: a bar that fills red, then yellow, then green, and the one thing that would
// make it stronger. ponytail: counts length and character kinds, not a dictionary check.
function Strength({ password, quiet }: { password: string; quiet: string }) {
  const missing = [password.length >= 12 || "Make it longer", /[a-z]/.test(password) && /[A-Z]/.test(password) || "Mix in capitals", /\d/.test(password) || "Add a number", /[^a-zA-Z\d]/.test(password) || "Add a symbol"].filter((m) => m !== true);
  const score = password.length < 8 ? 0 : 4 - missing.length; // 0–4
  const [word, colour, lit] = score < 2 ? ["Weak", "#ff5a5f", 1] : score < 4 ? ["Okay", "#ffc53d", 2] : ["Strong", "#3ddc84", 3];
  const tip = password.length < 8 ? `${8 - password.length} more character${8 - password.length > 1 ? "s" : ""}` : missing[0];
  // The bar carries the colour; the words underneath stay quiet: how strong it is, then the one thing that'd help.
  return (
    <span className="mt-2.5 block text-[13px]">
      <span className="flex gap-1">
        {[1, 2, 3].map((i) => <span key={i} className="h-[3px] flex-1 rounded-full bg-current/12 transition-colors duration-300" style={i <= lit ? { background: colour } : undefined} />)}
      </span>
      <span className={`mt-2 flex justify-between ${quiet}`}><span className="font-medium text-ink">{word}</span>{tip && <span>{tip}</span>}</span>
    </span>
  );
}
