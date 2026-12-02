import { useEffect, useMemo, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { rpc, token } from "./account";
import { Modal, closeDialog } from "./views";

// The owner's Sign-in Log (Settings → About): the last day of Supabase's sign-in logs (supabase/functions/auth_log),
// one card per person per visit, each step in plain words and why it failed.
type Row = { id: string; at: number; path: string; status: number; action?: string; email?: string; name?: string; error?: string; code?: string; ip?: string; from?: string; grant?: string };

const WHY: Record<string, string> = {
  over_email_send_rate_limit: "blocked: another email went out less than a minute ago",
  over_request_rate_limit: "blocked: too many tries in a short time",
  invalid_credentials: "wrong email or password",
  email_not_confirmed: "their email isn't confirmed yet",
  otp_expired: "the code was wrong or had expired",
  user_already_exists: "there's already an account with this email",
  email_exists: "there's already an account with this email",
  weak_password: "the password is too weak",
  user_not_found: "no account with this email",
  signup_disabled: "sign-ups are turned off",
};
const ACTIONS: Record<string, string> = { login: "Signed in", logout: "Signed out", user_signedup: "Account created", user_modified: "Changed their account details", user_deleted: "Deleted their account", user_invited: "Was invited", user_updated_password: "Changed their password", identity_linked: "Linked another sign-in" };
const PATHS: Record<string, [string, string]> = {
  "/otp": ["Got a sign-in code by email", "Asked for a sign-in code"],
  "/signup": ["Signed up, so a confirmation code went out", "Tried to sign up"],
  "/resend": ["Got a new code by email", "Asked for a new code"],
  "/verify": ["Entered the right code", "Entered a code"],
  "/recover": ["Got a password reset email", "Asked to reset their password"],
  "/token": ["Signed in with a password", "Tried signing in with a password"],
  "/authorize": ["Opened Google or Apple sign-in", "Tried Google or Apple sign-in"],
  "/callback": ["Came back from Google or Apple", "Came back from Google or Apple"],
  "/logout": ["Signed out", "Tried to sign out"],
};
const EMAILS = new Set(["/otp", "/signup", "/resend", "/recover"]);
const bad = (r: Row) => r.status >= 400;
// Coming back already signed in (a session refresh) isn't a sign-in, and a code sign-in finishes through /token too.
const back = (r: Row) => r.action === "token_refreshed" || r.grant === "refresh_token";
const step = (r: Row) => {
  const [ok, tried] = back(r) ? ["Came back, already signed in", "Couldn't refresh their session"] : r.path === "/token" && r.grant && r.grant !== "password" ? ["Finished signing in", "Couldn't finish signing in"] : PATHS[r.path] ?? [ACTIONS[r.action!] ?? r.action ?? r.path, r.path];
  return { text: r.status && bad(r) ? tried : !r.status && r.action ? ACTIONS[r.action] ?? r.action : r.path === "/otp" && r.action === "user_confirmation_requested" ? "Got a confirmation code by email" : ok, why: bad(r) ? WHY[r.code!] ?? r.error ?? `failed (${r.status})` : undefined };
};
const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const hostOf = (u: string) => { try { return new URL(u).hostname; } catch { return u; } };
const where = (from?: string) => (!from ? "App" : /mixtaped\.tech/.test(from) ? "Website" : /localhost|tauri/.test(from) ? "App" : hostOf(from));

// One visit: someone's steps with less than 15 minutes between them. A row without an email takes the email
// another row from the same address had.
function visits(all: Row[]) {
  // The auth server writes a request line and an event line for the same step; fold them into one.
  const rows: Row[] = [];
  for (const r of [...all].sort((a, b) => a.at - b.at)) {
    const twin = rows.find((o) => o.path === r.path && Math.floor(o.at / 1e3) === Math.floor(r.at / 1e3) && (!o.status || !r.status || o.status === r.status) && (!o.email || !r.email || o.email === r.email) && !(o.action && r.action));
    if (twin) for (const [k, v] of Object.entries(r)) (twin as Record<string, unknown>)[k] ??= v;
    else rows.push({ ...r });
  }
  const byIp = new Map(rows.filter((r) => r.email && r.ip).map((r) => [r.ip!, r]));
  const out: { who: string; name?: string; rows: Row[] }[] = [], last = new Map<string, (typeof out)[number]>();
  for (const r of [...rows].sort((a, b) => a.at - b.at)) {
    const known = r.email ? r : byIp.get(r.ip!), who = known?.email ?? r.ip ?? "Someone";
    let v = last.get(who);
    if (!v || r.at - v.rows.at(-1)!.at > 15 * 60e3) out.push((v = { who, name: known?.name, rows: [] })), last.set(who, v);
    v.rows.push(r);
  }
  return out.reverse().map((v) => {
    const sent = v.rows.filter((r) => EMAILS.has(r.path) && !bad(r)).length, fails = v.rows.filter(bad);
    const reasons = [...new Set(fails.map((r) => step(r).why!))].map((w) => `${fails.filter((r) => step(r).why === w).length}x ${w}`);
    const inside = v.rows.some((r) => !back(r) && (r.action === "login" || (/^\/(verify|token|callback)$/.test(r.path) && !bad(r))));
    return { ...v, sent, fails: fails.length, reasons, verdict: inside ? (fails.length ? "Got in, after trouble" : "Got in") : fails.length ? "Didn't get in" : v.rows.every(back) ? "Already signed in" : "In progress" };
  });
}

export default function SignIns() {
  const [rows, setRows] = useState<Row[]>(), [error, setError] = useState(""), [q, setQ] = useState(""), [trouble, setTrouble] = useState(false);
  const load = () => (setError(""), token().then((t) => fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/auth_log`, { headers: { Authorization: `Bearer ${t}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string } }))
    .then(async (r) => (r.ok ? setRows(await r.json()) : setError(await r.text()))).catch((e) => setError(String(e?.message ?? e))));
  useEffect(() => void load(), []);
  const all = useMemo(() => visits(rows ?? []), [rows]);
  const shown = all.filter((v) => (!trouble || v.fails) && (!q || `${v.who} ${v.name ?? ""}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <Modal label="Sign-in Log" onClose={closeDialog} className="h-[min(760px,100%)] w-full max-w-[640px]">
      <div className="flex flex-col gap-3 border-b border-ink/10 p-5 pb-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[19px] leading-snug font-bold tracking-[-0.015em]">Sign-in Log</p>
            <p className="text-[13px] text-muted">The last 24 hours from Supabase, one card per visit.</p>
          </div>
          <button onClick={() => (setRows(undefined), load())} className="press flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold ring-1 ring-ink/12 hover:bg-ink/5"><RefreshCw size={14} />Refresh</button>
        </div>
        <div className="flex gap-2">
          <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg bg-ink/6 px-3 text-muted"><Search size={15} /><input id="signins-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Email or name" className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-muted" /></label>
          <button aria-pressed={trouble} onClick={() => setTrouble(!trouble)} className={`press h-9 rounded-lg px-3 text-[13px] font-semibold ${trouble ? "bg-accent text-paper" : "ring-1 ring-ink/12 hover:bg-ink/5"}`}>Only trouble</button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-5">
        {error ? <p className="text-[14px] text-muted">Couldn't load the log: {error}</p>
          : !rows ? <p className="text-[14px] text-muted">Loading…</p>
          : !shown.length ? <p className="text-[14px] text-muted">{all.length ? "Nobody matches." : "No sign-ins in the last 24 hours."}</p>
          : shown.map((v) => (
            <section key={v.rows[0].id} className="rounded-xl bg-ink/[0.04] p-4 ring-1 ring-ink/8">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold">{v.name && v.name !== v.who ? v.name : v.who}</p>
                  <p className="truncate text-[12.5px] text-muted">{v.name && v.name !== v.who && `${v.who} · `}{where(v.rows.find((r) => r.from)?.from)} · {time(v.rows[0].at)}{v.rows.length > 1 && `–${time(v.rows.at(-1)!.at)}`}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold ${v.verdict === "Got in" || v.verdict === "Already signed in" ? "bg-[#3ecf6e]/15 text-[#2a9d55]" : v.verdict === "Didn't get in" ? "bg-[#ef4444]/15 text-[#e5484d]" : "bg-[#f5a524]/15 text-[#c98a1b]"}`}>{v.verdict}</span>
              </div>
              {(v.sent > 1 || v.reasons.length > 0) && <p className="mt-2 text-[13px] leading-relaxed text-pretty">{[v.sent > 1 && `${v.sent} emails went out`, ...v.reasons].filter(Boolean).join(" · ")}</p>}
              <ol className="mt-3 flex flex-col gap-1.5">
                {v.rows.map((r) => { const s = step(r); return (
                  <li key={r.id} className="flex gap-3 text-[13px] leading-snug">
                    <span className="w-[62px] shrink-0 font-mono text-[12px] text-muted tabular-nums">{time(r.at)}</span>
                    <i className={`mt-[5px] size-[7px] shrink-0 rounded-full ${s.why ? "bg-[#e5484d]" : "bg-[#3ecf6e]"}`} />
                    <span className="min-w-0">{s.text}{s.why && <span className="text-muted"> · {s.why}</span>}</span>
                  </li>
                ); })}
              </ol>
            </section>
          ))}
      </div>
    </Modal>
  );
}

// The owner's Reports (Settings → About): every report anyone made, newest first (owner_reports in Supabase).
type Report = { id: string; reason: string; at: string; by_email: string; by_name?: string; by_handle?: string; email: string; name?: string; handle?: string; total: number };
const person = (email: string, name?: string, handle?: string) => [name && name !== handle ? name : undefined, handle && `@${handle}`, email].filter(Boolean).join(" · ");
export function Reports() {
  const [list, setList] = useState<Report[]>(), [error, setError] = useState("");
  const load = () => (setError(""), token().then((t) => rpc<Report[]>("owner_reports", {}, t)).then(setList, (e) => setError(String(e?.message ?? e))));
  useEffect(() => void load(), []);
  return (
    <Modal label="Reports" onClose={closeDialog} className="h-[min(760px,100%)] w-full max-w-[640px]">
      <div className="flex items-start gap-3 border-b border-ink/10 p-5 pb-4">
        <div className="min-w-0 flex-1">
          <p className="text-[19px] leading-snug font-bold tracking-[-0.015em]">Reports</p>
          <p className="text-[13px] text-muted">Everyone who reported someone, newest first.</p>
        </div>
        <button onClick={() => (setList(undefined), load())} className="press flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold ring-1 ring-ink/12 hover:bg-ink/5"><RefreshCw size={14} />Refresh</button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-5">
        {error ? <p className="text-[14px] text-muted">Couldn't load reports: {error}</p>
          : !list ? <p className="text-[14px] text-muted">Loading…</p>
          : !list.length ? <p className="text-[14px] text-muted">No reports yet.</p>
          : list.map((r) => (
            <section key={r.id} className="rounded-xl bg-ink/[0.04] p-4 ring-1 ring-ink/8">
              <div className="flex items-start gap-3">
                <p className="min-w-0 flex-1 text-[15px] font-semibold">{r.reason}</p>
                {r.total > 1 && <span className="shrink-0 rounded-full bg-[#ef4444]/15 px-2.5 py-1 text-[12px] font-semibold text-[#e5484d]">Reported {r.total}x</span>}
              </div>
              <p className="mt-2 text-[13px] leading-relaxed"><span className="text-muted">Reported </span>{person(r.email, r.name, r.handle)}</p>
              <p className="text-[13px] leading-relaxed"><span className="text-muted">By </span>{person(r.by_email, r.by_name, r.by_handle)}</p>
              <p className="mt-1 font-mono text-[12px] text-muted">{new Date(r.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</p>
            </section>
          ))}
      </div>
    </Modal>
  );
}
