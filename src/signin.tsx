import { Logo } from "./done";
import { eqBars } from "./mark";
import { ArrowLeftRight, Eye, EyeOff, Globe } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cancelCheckup, cancelHandoff, sendCheckCode, claimHandle, cleanHandle, handleFree, cancelBrowserSignIn, enterCode, handBack, handingOff, resendSignUp, sendCode, signInInBrowser, signInWith, signInWithPassword, signOut, signUp, takeAuthError, useAccount, viaBrowser, inApp, legal } from "./account";
import { t, tc, useT, type PlainKey } from "./i18n";
import { rude } from "./rude";

// Signing in: email and password, or Google. Making an account then asks for the
// 6-digit code Supabase emails to confirm the address ({{ .Token }} in its "Confirm signup" template).
// The app with a website to go to signs in there instead (viaBrowser), and the website, opened by the app,
// sends you back once you've signed in, or when you press Continue if you already were (handingOff).
// poster: the welcome's look (hello.tsx), with its own heading; otherwise Settings → Account's.
type Mode = "in" | "up" | "code";
const HEADINGS: Record<Mode, PlainKey> = { in: "signin.headingIn", up: "signin.headingUp", code: "signin.headingCode" };
// GoTrue's wording, in ours.
export const say = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  if (/invalid login credentials/i.test(m)) return t("signin.errInvalidLogin");
  if (/already registered/i.test(m)) return t("signin.errAlreadyRegistered");
  if (/expired or is invalid/i.test(m)) return t("signin.errCodeExpired");
  if (/rate limit|too many|security purposes/i.test(m)) return t("signin.errRateLimit");
  if (/same_password|different from the old/i.test(m)) return t("signin.errSamePassword");
  if (/password should|weak password/i.test(m)) return t("signin.errWeakPassword");
  if (/valid email|invalid format/i.test(m)) return t("signin.errInvalidEmail");
  if (/failed to fetch|network|load failed/i.test(m)) return t("signin.errNetwork");
  if (/started again|cancelled/i.test(m)) return ""; // you pressed Cancel
  return m ? (/[.!?]$/.test(m) ? m : m + ".") : t("signin.errGeneric"); // say what actually happened
};

// A link that opens in your browser from the app, and in a new tab on the web.
const out = (url: string) => ({ href: url, target: "_blank", rel: "noopener", onClick: (e: { preventDefault(): void }) => void (inApp && (e.preventDefault(), import("@tauri-apps/plugin-opener").then((o) => o.openUrl(url)))) });

export function SignIn({ poster = false, shared }: { poster?: boolean; shared?: "playlist" | "profile" }) {
  const tr = useT();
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
  const { user, profile } = useAccount();
  const handoff = useAccount((s) => !!s.handoff);
  const named = useAccount((s) => (s.profile?.handle ? true : s.named)); // picked an @ yet (undefined: still asking)
  const check = useAccount((s) => s.checkup);
  const checkedOk = useAccount((s) => s.checked);
  const checkupError = useAccount((s) => s.checkupError);
  const busyRef = useRef(false);
  const oauthPending = useRef(false);
  const oauthTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const clearOAuthBusy = () => {
    clearTimeout(oauthTimer.current);
    oauthTimer.current = undefined;
    oauthPending.current = false;
    busyRef.current = false;
    setBusy(undefined);
    try { delete sessionStorage.oauthPending; } catch {}
  };
  useEffect(() => {
    if (inApp) return;
    const onShow = (e: PageTransitionEvent) => { if (e.persisted && oauthPending.current) clearOAuthBusy(); };
    const onVis = () => { if (!document.hidden && oauthPending.current) clearOAuthBusy(); };
    addEventListener("pageshow", onShow);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearTimeout(oauthTimer.current);
      removeEventListener("pageshow", onShow);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
  const run = (what: string, fn: () => Promise<unknown>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    const isWebOAuth = !inApp && (what === "google" || what === "discord");
    if (isWebOAuth) oauthPending.current = true;
    let keepBusy = false;
    if (handingOff() && ["password", "code", "email", "google", "discord"].includes(what)) sessionStorage.justIn = 1; // kept through OAuth's round trip
    setBusy(what), setError(""), setNote("");
    fn()
      .then(() => {
        if (isWebOAuth) {
          keepBusy = true;
          clearTimeout(oauthTimer.current);
          oauthTimer.current = setTimeout(clearOAuthBusy, 5_000);
        }
      })
      .catch((e) => (/email not confirmed/i.test(e?.message) ? (setSent(email.trim()), setByCode(false), setMode("code"), resendSignUp(email.trim()).then(() => setWait(60), (e) => setError(say(e))), setNote(tr("signin.confirmEmailNote"))) : setError(say(e))))
      .finally(() => {
        if (!keepBusy) {
          oauthPending.current = false;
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
  const to = (m: Mode) => (setMode(m), setError(""), setNote(""), poster && !inApp && useAccount.getState().out && useAccount.setState({ out: m === "up" ? "up" : true }));
  // Once per code: pasting or autofill can also submit the form, and a second check of a used code fails after the first signed you in.
  const checked = useRef("");
  const verify = (c: string) => sent && checked.current !== c && ((checked.current = c), run("code", () => enterCode(sent, c).catch((e) => (setCode(""), (checked.current = ""), Promise.reject(e)))));
  const submit = () =>
    mode === "in"
      ? run("password", () => signInWithPassword(email.trim(), password))
      : run("password", () => signUp(email.trim(), password).then(({ confirm }) => (confirm ? (setSent(email.trim()), setByCode(false), setWait(60), to("code")) : undefined)));

  const s = poster
    ? {
        label: "block text-[12.5px] font-medium text-white/70",
        field: "mt-1.5 h-10 w-full rounded-[10px] border border-white/[0.1] bg-[#1b1b1e] px-3.5 text-[14px] text-white outline-none transition-colors placeholder:text-white/30 hover:border-white/20 focus:border-white/65 focus:bg-[#202024] disabled:opacity-50",
        primary: "press h-10 w-full rounded-[10px] bg-[#ff6b00] text-[14px] font-semibold text-white transition-colors hover:bg-[#eb6300] active:bg-[#d95b00] disabled:opacity-50",
        secondary: "press flex h-10 w-full items-center justify-center gap-2 rounded-[10px] border border-white/[0.1] bg-[#1b1b1e] px-3 text-[13.5px] font-semibold text-white transition-colors hover:border-white/18 hover:bg-[#242428] disabled:opacity-50",
        action: "press inline-flex items-center justify-center gap-2 rounded-[10px] border border-white/[0.1] bg-[#1b1b1e] px-3 py-2 text-[13px] font-semibold text-white/85 transition-colors hover:border-white/18 hover:bg-[#242428] hover:text-white disabled:opacity-50",
        link: "font-semibold text-white underline decoration-white/30 underline-offset-4 transition-colors hover:decoration-white",
        quiet: "text-white/55",
        ink: "text-white",
        line: "bg-white/[0.09]",
        card: "bg-[#1b1b1e] ring-white/[0.09] text-white",
        error: "text-[#ff6b6b]",
      }
    : {
        label: "block text-sm font-semibold",
        field: "mt-1.5 h-11 w-full rounded-xl bg-ink/[0.07] px-4 outline-none placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50",
        primary: "press h-11 w-full rounded-xl bg-ink font-semibold text-paper disabled:opacity-50",
        secondary: "press flex h-11 w-full items-center justify-center gap-2.5 rounded-xl bg-ink/[0.07] font-semibold hover:bg-ink/[0.12] disabled:opacity-50",
        action: "press inline-flex items-center justify-center gap-2 rounded-xl bg-ink/[0.06] px-3 py-2.5 text-[13px] font-semibold text-ink/85 ring-1 ring-ink/10 transition-colors hover:bg-ink/[0.1] hover:text-ink disabled:opacity-50",
        link: "font-semibold text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink",
        quiet: "text-muted",
        ink: "text-ink",
        line: "bg-ink/10",
        card: "bg-ink/[0.04] ring-ink/10 text-ink",
        error: "text-[#ff375f]",
      };

  const wrap = poster ? "w-full max-w-[360px]" : "w-full max-w-sm";
  const sub = poster ? `mt-2 mb-6 text-[14px] leading-snug ${s.quiet}` : `mb-8 text-[17px] ${s.quiet}`;
  const heading = (text: string) =>
    poster && (
      <div>
        <Logo className="mb-4 size-9" />
        <h1 className="text-[clamp(28px,3vw,36px)] leading-[1.04] text-display tracking-[-0.035em] text-balance">{text}</h1>
      </div>
    );
  const bad = error ? { "aria-invalid": true, "aria-describedby": "said" } : {};
  const said = (error || note) && <p id="said" role={error ? "alert" : "status"} className={`mt-3.5 text-sm font-medium ${error ? s.error : s.quiet}`}>{error || note}</p>;
  if (user && check) return <Checkup s={s} wrap={wrap} sub={sub} heading={heading} why={check} email={user.email ?? ""} initialError={checkupError} />;
  if (user && (named === undefined || checkedOk === false)) return <span role="status" aria-label={tr("common.loading")} style={{ width: 24, height: 24 }} className={`eq loader ${poster ? "" : "mx-auto "} ${s.quiet}`}>{eqBars(24)}</span>;
  if (user && !named) return <NameYourself s={s} wrap={wrap} sub={sub} heading={heading} />;
  if (viaBrowser)
    return (
      <div className={wrap}>
        {heading(busy ? tr("signin.headingBrowser") : tr("hello.allYourMusic"))}
        <p className={`${sub} text-balance`}>{busy ? tr("signin.browserSub") : <>{tr("signin.freeLine1")}<br />{tr("signin.freeLine2")}</>}</p>
        {busy ? (
          <button onClick={cancelBrowserSignIn} className={s.secondary}>{tr("common.cancel")}</button>
        ) : (
          <button onClick={() => run("browser", signInInBrowser)} className={s.primary}>{tr("signin.signInOrCreate")}</button>
        )}
        {said}
      </div>
    );
  if (handoff && user) {
    const initial = (profile?.name?.trim() || user.email || "?")[0].toUpperCase();
    return (
      <div className={wrap}>
        {heading(tr("signin.headingBackToApp"))}
        <p className={`${sub} leading-relaxed`}>{tr("signin.backToAppSub")}</p>
        <div className={`mb-5 flex items-center gap-3.5 rounded-2xl p-3.5 ring-1 ${s.card}`}>
          {profile?.avatar ? (
            <img src={profile.avatar} alt="" className="size-11 shrink-0 rounded-full object-cover" />
          ) : (
            <span className={`grid size-11 shrink-0 place-items-center rounded-full text-[16px] font-bold ${poster ? "bg-white/12" : "bg-ink/10"}`}>{initial}</span>
          )}
          <div className="min-w-0 flex-1">
            {profile?.name && <p className="truncate text-[15px] font-semibold">{profile.name}</p>}
            <p className={`truncate text-[13px] ${profile?.name ? s.quiet : "font-semibold"}`}>{user.email}</p>
          </div>
        </div>
        <button onClick={() => run("back", handBack)} disabled={!!busy || checkedOk === false} className={s.primary}>
          {busy === "back" ? tr("signin.openingApp") : checkedOk === false ? tr("signin.checking") : tr("signin.continueToApp")}
        </button>
        <div className="mt-3 flex flex-wrap gap-2.5">
          <button onClick={() => run("out", signOut)} disabled={!!busy} className={`${s.action} flex-1 whitespace-nowrap`}>
            <ArrowLeftRight size={14} aria-hidden />
            <span>{busy === "out" ? tr("signin.signingOut") : tr("signin.useDifferentAccount")}</span>
          </button>
          <button onClick={cancelHandoff} disabled={!!busy} className={`${s.action} flex-1 whitespace-nowrap`}>
            <Globe size={14} aria-hidden />
            <span>{tr("signin.stayOnWeb")}</span>
          </button>
        </div>
        {said}
      </div>
    );
  }

  return (
    <div className={wrap}>
      {poster && (
        <div className="mb-6">
          {heading(mode === "code" && sent ? tr("signin.headingCheckEmail") : tr(HEADINGS[mode]))}
          <p className={`mt-1.5 text-[14px] leading-snug ${s.quiet}`}>
            {shared ? (
              <><b className="font-semibold text-white">{shared === "profile" ? tr("signin.sharedProfile") : tr("signin.sharedPlaylist")}</b> {tr("signin.sharedOpen")}</>
            ) : mode === "code" ? (
              sent ? tr("signin.enterCodeSub") : tr("signin.emailCodeSub")
            ) : mode === "up" ? (
              tr("signin.freeForeverSub")
            ) : (
              tr("signin.syncedEverywhereSub")
            )}
          </p>
        </div>
      )}
      {handoff && (
        <div className={`mb-4 flex items-center justify-between gap-3 rounded-xl px-3.5 py-2 text-[13px] ring-1 ${s.card}`}>
          <span className={s.quiet}>{tr("signin.handoffNotice")}</span>
          <button type="button" onClick={cancelHandoff} className={`press shrink-0 rounded-lg px-2.5 py-1 text-[12.5px] font-semibold transition-colors ${poster ? "bg-white/[0.1] text-white hover:bg-white/[0.18]" : "bg-ink/[0.08] text-ink hover:bg-ink/[0.14]"}`}>
            {tr("signin.stayOnWeb")}
          </button>
        </div>
      )}
      {!(mode === "code" && sent) && (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" onClick={() => run("google", () => signInWith("google"))} disabled={!!busy} className={s.secondary}>
              <svg viewBox="0 0 48 48" aria-hidden className="size-[17px] shrink-0">
                <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
                <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A11.9 11.9 0 0 1 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
              </svg>
              <span className="truncate">{busy === "google" ? (inApp ? tr("signin.inBrowser") : "Google…") : "Google"}</span>
            </button>
            <button type="button" onClick={() => run("discord", () => signInWith("discord"))} disabled={!!busy} className={s.secondary}>
              <svg viewBox="0 0 24 24" aria-hidden className="size-[17px] shrink-0" fill="#5865F2">
                <path d="M20.32 4.37a19.8 19.8 0 0 0-4.9-1.52.07.07 0 0 0-.08.04c-.21.38-.45.87-.61 1.26a18.3 18.3 0 0 0-5.46 0 12.6 12.6 0 0 0-.62-1.26.08.08 0 0 0-.08-.04 19.7 19.7 0 0 0-4.89 1.52.07.07 0 0 0-.03.03C.53 9.05-.32 13.58.1 18.06a.08.08 0 0 0 .03.05 19.9 19.9 0 0 0 5.99 3.03.08.08 0 0 0 .08-.03c.46-.63.87-1.3 1.22-2a.08.08 0 0 0-.04-.1 13.1 13.1 0 0 1-1.87-.9.08.08 0 0 1-.01-.12c.13-.1.25-.19.37-.29a.08.08 0 0 1 .08-.01c3.93 1.79 8.18 1.79 12.06 0a.08.08 0 0 1 .08.01c.12.1.25.2.37.29a.08.08 0 0 1 0 .13c-.6.35-1.22.65-1.87.9a.08.08 0 0 0-.04.1c.36.7.77 1.37 1.22 2a.08.08 0 0 0 .08.03 19.8 19.8 0 0 0 6-3.03.08.08 0 0 0 .03-.05c.5-5.18-.84-9.68-3.55-13.66a.06.06 0 0 0-.03-.03ZM8.02 15.33c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.96 2.42-2.16 2.42Zm7.97 0c-1.18 0-2.16-1.08-2.16-2.42 0-1.33.96-2.42 2.16-2.42 1.21 0 2.18 1.1 2.16 2.42 0 1.34-.95 2.42-2.16 2.42Z" />
              </svg>
              <span className="truncate">{busy === "discord" ? (inApp ? tr("signin.inBrowser") : "Discord…") : "Discord"}</span>
            </button>
          </div>
          {inApp && (busy === "google" || busy === "discord") && (
            <button type="button" onClick={cancelBrowserSignIn} className={`${s.quiet} mt-2.5 block text-xs hover:underline`}>{tr("common.cancel")}</button>
          )}
          <div className={`my-4 flex items-center gap-3 text-[11px] font-medium uppercase tracking-wider ${s.quiet}`}>
            <span className={`h-px flex-1 ${s.line}`} />
            <span>{tr("common.or")}</span>
            <span className={`h-px flex-1 ${s.line}`} />
          </div>
        </>
      )}
      {mode !== "code" ? (
        <form onSubmit={(e) => (e.preventDefault(), submit())} className="flex flex-col gap-3.5">
          <label className={s.label}>
            {tr("signin.email")}
            <input ref={field} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} name="email" autoComplete="email" spellCheck={false} placeholder={tr("signin.emailPlaceholder")} {...bad} className={s.field} />
          </label>
          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label htmlFor="password" className={s.label}>{tr("signin.password")}</label>
              <button type="button" onClick={() => to("code")} className={`text-[12px] ${s.link}`}>{tr("signin.emailMeCode")}</button>
            </div>
            <span className="relative block">
              <input id="password" {...bad} type={show ? "text" : "password"} required minLength={mode === "up" ? 8 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} name="password" autoComplete={mode === "up" ? "new-password" : "current-password"} placeholder={mode === "up" ? tr("signin.minCharsPlaceholder") : "••••••••"} className={`${s.field} pr-11`} />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? tr("signin.hidePassword") : tr("signin.showPassword")} aria-pressed={show} className={`absolute top-1.5 right-1 bottom-0 flex items-center px-2.5 ${s.quiet} transition-colors hover:text-current`}>
                {show ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </span>
            {mode === "up" && password && <Strength password={password} quiet={s.quiet} />}
          </div>
          <button disabled={!!busy} className={`${s.primary} mt-0.5`}>{busy === "password" ? tr("signin.oneMoment") : mode === "in" ? tr("signin.signIn") : tr("signin.createAccount")}</button>
        </form>
      ) : !sent ? (
        <form onSubmit={(e) => (e.preventDefault(), run("email", () => sendCode(email.trim()).then(() => (setSent(email.trim()), setByCode(true), setWait(60)))))} className="flex flex-col gap-3.5">
          <label className={s.label}>
            {tr("signin.email")}
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} name="email" autoComplete="email" spellCheck={false} placeholder={tr("signin.emailPlaceholder")} className={s.field} />
          </label>
          <button disabled={!!busy} className={`${s.primary} mt-0.5`}>{busy === "email" ? tr("signin.sending") : tr("signin.emailMeCode")}</button>
        </form>
      ) : (
        <form onSubmit={(e) => (e.preventDefault(), verify(code))} className="flex flex-col gap-2">
          <label className={s.label}>
            {tr("signin.codeSentTo", { email: sent })}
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
          <button type="button" onClick={() => (setSent(undefined), setCode(""), to(byCode ? "code" : "up"))} className={`${s.quiet} mt-1 self-start text-sm hover:underline`}>{tr("signin.useDifferentEmail")}</button>
        </form>
      )}

      {said}

      {mode === "code" && (
        <div className={`mt-3.5 flex flex-col gap-1.5 text-sm ${s.quiet}`}>
          {sent && (
            <p>{tr("signin.noEmailSpam")}{wait ? <span>{tr("signin.resendIn", { seconds: wait })}</span> : <button onClick={() => run("resend", () => (byCode ? sendCode(sent) : resendSignUp(sent)).then(() => (setWait(60), setNote(tr("signin.sentNewCode")))))} className={s.link}>{tr("signin.resendNow")}</button>}</p>
          )}
          <p>{tr("signin.orUsePasswordPrefix")}<button type="button" onClick={() => (to("in"), setSent(undefined))} className={s.link}>{tr("signin.usePassword")}</button></p>
        </div>
      )}

      <div className={`${poster ? "mt-4 border-t border-white/[0.08] pt-4 text-[13px]" : "mt-5 text-sm"} ${s.quiet}`}>
        {mode === "in" && <p>{tr("signin.newHere")}<button type="button" onClick={() => to("up")} className={s.link}>{tr("signin.createAccount")}</button></p>}
        {mode === "up" && <p>{tr("signin.haveAccount")}<button type="button" onClick={() => to("in")} className={s.link}>{tr("signin.signIn")}</button></p>}
        <p className="mt-2 text-[11.5px] leading-relaxed">{tr("signin.termsPrefix")}<a {...out(legal("terms"))} className={s.link}>{tr("signin.termsOfUse")}</a>{tr("signin.termsAnd")}<a {...out(legal("privacy"))} className={s.link}>{tr("signin.privacyPolicy")}</a>{tr("signin.termsSuffix")}</p>
      </div>
    </div>
  );
}

// A new account (or one from before @handles), on the app or the website: what to call you, and your @, like
// Spotify's last sign-up step. The name's yours to change any time; the @ is unique.
type Styles = Record<"label" | "field" | "primary" | "action" | "quiet" | "ink" | "error", string>;
function NameYourself({ s, wrap, sub, heading }: { s: Styles; wrap: string; sub: string; heading: (t: string) => React.ReactNode }) {
  const tr = useT();
  const { profile } = useAccount();
  const [name, setName] = useState(() => profile?.name?.trim() || "");
  const [handle, setHandle] = useState("");
  const free = useFree(handle);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ok = name.trim() && handle.length >= 3 && (free === true || free === "error");
  const save = () => {
    if (rude(name.trim()) || rude(handle)) return setError(tr("common.rudeBlocked"));
    setBusy(true), setError("");
    void claimHandle(handle, name.trim()).catch((e) => setError(say(e))).finally(() => setBusy(false));
  };
  return (
    <form onSubmit={(e) => (e.preventDefault(), ok && save())} className={wrap}>
      {heading(tr("signin.headingNameYourself"))}
      <p className={sub}>{tr("signin.nameYourselfSub")}</p>
      <div className="flex flex-col gap-4">
        <NameFields s={s} name={name} setName={setName} handle={handle} setHandle={setHandle} free={free} autoFocus />
        <button disabled={!ok || busy} className={`${s.primary} mt-1`}>{busy ? tr("signin.oneMoment") : tr("common.continue")}</button>
        {error && <p role="alert" className={`text-sm font-medium ${s.error}`}>{error}</p>}
      </div>
      <button type="button" onClick={() => void signOut()} disabled={busy} className={`${s.action} mt-4`}>
        <ArrowLeftRight size={14} aria-hidden />
        <span>{tr("signin.useDifferentAccount")}</span>
      </button>
    </form>
  );
}

// A security checkup (checkup() in supabase/migrations): this sign-in shows it's you with the code we emailed.
const WHY_KEYS: Record<string, PlainKey> = {
  device: "signin.whyDevice",
  place: "signin.whyPlace",
  country: "signin.whyCountry",
  attempts: "signin.whyAttempts",
  gap: "signin.whyGap",
  random: "signin.whyRandom",
};
function Checkup({ s, wrap, sub, heading, why, email, initialError }: { s: Styles & { link: string }; wrap: string; sub: string; heading: (t: string) => React.ReactNode; why: string; email: string; initialError?: string }) {
  const tr = useT();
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
  const resend = () => (setError(""), setNote(""), sendCheckCode().then(() => (setWait(60), setNote(tr("signin.sentNewCode"))), (e) => setError(say(e))));
  return (
    <form onSubmit={(e) => (e.preventDefault(), code.length === 6 && verify(code))} className={wrap}>
      {heading(tr("signin.headingCheckup"))}
      <p className={`${sub} text-balance`}>{tr(WHY_KEYS[why] ?? "signin.whyDefault")} {tr("signin.checkupPromptBefore")}<span className={`font-semibold ${s.ink}`}>{email}</span>{tr("signin.checkupPromptAfter")}</p>
      <label className={s.label}>
        {tr("signin.sixDigitCode")}
        <input value={code} onChange={(e) => { const c = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(c); if (c.length === 6) verify(c); }} readOnly={busy} autoFocus inputMode="numeric" autoComplete="one-time-code" placeholder="000000" name="code" {...(error && { "aria-invalid": true, "aria-describedby": "said" })} className={`${s.field} text-[22px] font-semibold tracking-[0.35em] tabular-nums`} />
      </label>
      <button disabled={busy || code.length < 6} className={`${s.primary} mt-5`}>{busy ? tr("signin.checking") : tr("common.continue")}</button>
      {(error || note) && <p id="said" role={error ? "alert" : "status"} className={`mt-4 text-sm font-medium ${error ? s.error : s.quiet}`}>{error || note}</p>}
      <div className={`mt-6 flex flex-col gap-2 text-sm ${s.quiet}`}>
        <p>{tr("signin.noEmailSpam")}{wait ? <span>{tr("signin.resendIn", { seconds: wait })}</span> : <button type="button" onClick={resend} className={s.link}>{tr("signin.resendNow")}</button>}</p>
        <p>{tr("signin.notYou")}<button type="button" onClick={() => void cancelCheckup()} className={s.link}>{tr("signin.cancelSignIn")}</button></p>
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
  const tr = useT();
  return (
    <>
      <label className={s.label}>
        {tr("signin.displayName")}
        <input autoFocus={autoFocus} required value={name} onChange={(e) => setName(e.target.value)} name="nickname" autoComplete="nickname" maxLength={40} className={s.field} />
      </label>
      <label className={s.label}>
        {tr("signin.username")}
        <span className="relative block">
          <span className="pointer-events-none absolute top-1/2 left-4 mt-[3px] -translate-y-1/2 text-[16px] opacity-40">@</span>
          <input required value={handle} onChange={(e) => setHandle(cleanHandle(e.target.value))} name="handle" autoComplete="off" spellCheck={false} minLength={3} className={`${s.field} pl-9`} />
        </span>
        <span className={`mt-2 block text-[13px] font-medium ${handle.length < 3 ? s.quiet : free === false ? s.error : free === true ? "text-[#3ddc84]" : s.quiet}`}>{handle.length < 3 ? tr("signin.handleTooShort") : free === false ? tr("signin.handleTaken") : free === true ? tr("signin.handleFree") : free === "error" ? tr("signin.handleCheckError") : tr("signin.checking")}</span>
      </label>
    </>
  );
}

// How strong a new password is: a bar that fills red, then yellow, then green, and the one thing that would
// make it stronger. ponytail: counts length and character kinds, not a dictionary check.
function Strength({ password, quiet }: { password: string; quiet: string }) {
  const tr = useT();
  const missing = [password.length >= 12 || tr("signin.tipLonger"), /[a-z]/.test(password) && /[A-Z]/.test(password) || tr("signin.tipCapitals"), /\d/.test(password) || tr("signin.tipNumber"), /[^a-zA-Z\d]/.test(password) || tr("signin.tipSymbol")].filter((m) => m !== true);
  const score = password.length < 8 ? 0 : 4 - missing.length; // 0–4
  const [word, colour, lit] = score < 2 ? [tr("signin.strengthWeak"), "#ff5a5f", 1] : score < 4 ? [tr("signin.strengthOkay"), "#ffc53d", 2] : [tr("signin.strengthStrong"), "#3ddc84", 3];
  const tip = password.length < 8 ? tc("moreChars", 8 - password.length) : missing[0];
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
