import { useEffect, useMemo, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { rpc, token } from "./account";
import { fmtDate, fmtTime, t, tc, useT, type PlainKey } from "./i18n";
import { Modal, closeDialog } from "./views";

// The owner's Sign-in Log (Settings → About): the last day of Supabase's sign-in logs (supabase/functions/auth_log),
// one card per person per visit, each step in plain words and why it failed.
type Row = { id: string; at: number; path: string; status: number; action?: string; email?: string; name?: string; error?: string; code?: string; ip?: string; from?: string; grant?: string };
type Verdict = "ok" | "trouble" | "fail" | "existing" | "progress";

const WHY: Record<string, PlainKey> = {
  over_email_send_rate_limit: "signins.why.over_email_send_rate_limit",
  over_request_rate_limit: "signins.why.over_request_rate_limit",
  invalid_credentials: "signins.why.invalid_credentials",
  email_not_confirmed: "signins.why.email_not_confirmed",
  otp_expired: "signins.why.otp_expired",
  user_already_exists: "signins.why.user_already_exists",
  email_exists: "signins.why.email_exists",
  weak_password: "signins.why.weak_password",
  user_not_found: "signins.why.user_not_found",
  signup_disabled: "signins.why.signup_disabled",
};
const ACTIONS: Record<string, PlainKey> = {
  login: "signins.action.login",
  logout: "signins.action.logout",
  user_signedup: "signins.action.user_signedup",
  user_modified: "signins.action.user_modified",
  user_deleted: "signins.action.user_deleted",
  user_invited: "signins.action.user_invited",
  user_updated_password: "signins.action.user_updated_password",
  identity_linked: "signins.action.identity_linked",
};
const PATHS: Record<string, [PlainKey, PlainKey]> = {
  "/otp": ["signins.path.otp.ok", "signins.path.otp.tried"],
  "/signup": ["signins.path.signup.ok", "signins.path.signup.tried"],
  "/resend": ["signins.path.resend.ok", "signins.path.resend.tried"],
  "/verify": ["signins.path.verify.ok", "signins.path.verify.tried"],
  "/recover": ["signins.path.recover.ok", "signins.path.recover.tried"],
  "/token": ["signins.path.token.ok", "signins.path.token.tried"],
  "/authorize": ["signins.path.authorize.ok", "signins.path.authorize.tried"],
  "/callback": ["signins.path.callback.ok", "signins.path.callback.tried"],
  "/logout": ["signins.path.logout.ok", "signins.path.logout.tried"],
};
const VERDICT_KEYS: Record<Verdict, PlainKey> = {
  ok: "signins.verdictOk",
  trouble: "signins.verdictTrouble",
  fail: "signins.verdictFail",
  existing: "signins.verdictExisting",
  progress: "signins.verdictProgress",
};
const EMAILS = new Set(["/otp", "/signup", "/resend", "/recover"]);
const bad = (r: Row) => r.status >= 400;
// Coming back already signed in (a session refresh) isn't a sign-in, and a code sign-in finishes through /token too.
const back = (r: Row) => r.action === "token_refreshed" || r.grant === "refresh_token";
const step = (r: Row) => {
  const act = r.action && ACTIONS[r.action] ? t(ACTIONS[r.action]) : r.action;
  const [ok, tried] = back(r) ? [t("signins.stepRefreshed"), t("signins.stepRefreshFailed")] : r.path === "/token" && r.grant && r.grant !== "password" ? [t("signins.stepFinished"), t("signins.stepFinishFailed")] : PATHS[r.path] ? [t(PATHS[r.path][0]), t(PATHS[r.path][1])] : [act ?? r.path, r.path];
  return { text: r.status && bad(r) ? tried : !r.status && r.action ? act ?? r.action : r.path === "/otp" && r.action === "user_confirmation_requested" ? t("signins.stepConfirmCode") : ok, why: bad(r) ? (r.code && WHY[r.code] ? t(WHY[r.code]) : r.error ?? t("signins.failedStatus", { status: r.status })) : undefined };
};
const time = (ms: number) => fmtTime(ms, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const hostOf = (u: string) => { try { return new URL(u).hostname; } catch { return u; } };
const where = (from?: string) => (!from ? t("signins.whereApp") : /mixtaped\.tech/.test(from) ? t("signins.whereWebsite") : /localhost|tauri/.test(from) ? t("signins.whereApp") : hostOf(from));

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
  const out: { who?: string; name?: string; rows: Row[] }[] = [], last = new Map<string, (typeof out)[number]>();
  for (const r of [...rows].sort((a, b) => a.at - b.at)) {
    const known = r.email ? r : byIp.get(r.ip!), who = known?.email ?? r.ip, key = who ?? "__anon";
    let v = last.get(key);
    if (!v || r.at - v.rows.at(-1)!.at > 15 * 60e3) out.push((v = { who, name: known?.name, rows: [] })), last.set(key, v);
    v.rows.push(r);
  }
  return out.reverse().map((v) => {
    const sent = v.rows.filter((r) => EMAILS.has(r.path) && !bad(r)).length, fails = v.rows.filter(bad);
    const inside = v.rows.some((r) => !back(r) && (r.action === "login" || (/^\/(verify|token|callback)$/.test(r.path) && !bad(r))));
    const verdict: Verdict = inside ? (fails.length ? "trouble" : "ok") : fails.length ? "fail" : v.rows.every(back) ? "existing" : "progress";
    return { ...v, sent, fails, verdict };
  });
}

export default function SignIns() {
  const tr = useT();
  const [rows, setRows] = useState<Row[]>(), [error, setError] = useState(""), [q, setQ] = useState(""), [trouble, setTrouble] = useState(false);
  const load = () => (setError(""), token().then((tk) => fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/auth_log`, { headers: { Authorization: `Bearer ${tk}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string } }))
    .then(async (r) => (r.ok ? setRows(await r.json()) : setError(await r.text()))).catch((e) => setError(String(e?.message ?? e))));
  useEffect(() => void load(), []);
  const all = useMemo(() => visits(rows ?? []), [rows]);
  const shown = all.filter((v) => (!trouble || v.fails.length) && (!q || `${v.who ?? ""} ${v.name ?? ""}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <Modal label={tr("signins.title")} onClose={closeDialog} className="h-[min(760px,100%)] w-full max-w-[640px]">
      <div className="flex flex-col gap-3 border-b border-ink/10 p-5 pb-4">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[19px] leading-snug font-bold tracking-[-0.015em]">{tr("signins.title")}</p>
            <p className="text-[13px] text-muted">{tr("signins.subtitle")}</p>
          </div>
          <button onClick={() => (setRows(undefined), load())} className="press flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold ring-1 ring-ink/12 hover:bg-ink/5"><RefreshCw size={14} />{tr("common.refresh")}</button>
        </div>
        <div className="flex gap-2">
          <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg bg-ink/6 px-3 text-muted"><Search size={15} /><input id="signins-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("signins.searchPlaceholder")} className="min-w-0 flex-1 bg-transparent text-[14px] text-ink outline-none placeholder:text-muted" /></label>
          <button aria-pressed={trouble} onClick={() => setTrouble(!trouble)} className={`press h-9 rounded-lg px-3 text-[13px] font-semibold ${trouble ? "bg-accent text-paper" : "ring-1 ring-ink/12 hover:bg-ink/5"}`}>{tr("signins.onlyTrouble")}</button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-5">
        {error ? <p className="text-[14px] text-muted">{tr("signins.loadError", { error })}</p>
          : !rows ? <p className="text-[14px] text-muted">{tr("common.loadingEllipsis")}</p>
          : !shown.length ? <p className="text-[14px] text-muted">{all.length ? tr("signins.noMatches") : tr("signins.noSignIns")}</p>
          : shown.map((v) => {
            const who = v.who ?? tr("signins.someone");
            const reasons = [...new Set(v.fails.map((r) => step(r).why!))].map((w) => `${v.fails.filter((r) => step(r).why === w).length}× ${w}`);
            return (
              <section key={v.rows[0].id} className="rounded-xl bg-ink/[0.04] p-4 ring-1 ring-ink/8">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{v.name && v.name !== who ? v.name : who}</p>
                    <p className="truncate text-[12.5px] text-muted">{v.name && v.name !== who && `${who} · `}{where(v.rows.find((r) => r.from)?.from)} · {time(v.rows[0].at)}{v.rows.length > 1 && `–${time(v.rows.at(-1)!.at)}`}</p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold ${v.verdict === "ok" || v.verdict === "existing" ? "bg-[#3ecf6e]/15 text-[#2a9d55]" : v.verdict === "fail" ? "bg-[#ef4444]/15 text-[#e5484d]" : "bg-[#f5a524]/15 text-[#c98a1b]"}`}>{tr(VERDICT_KEYS[v.verdict])}</span>
                </div>
                {(v.sent > 1 || reasons.length > 0) && <p className="mt-2 text-[13px] leading-relaxed text-pretty">{[v.sent > 1 && tr("signins.emailsWentOut", { count: tc("email", v.sent) }), ...reasons].filter(Boolean).join(" · ")}</p>}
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
            );
          })}
      </div>
    </Modal>
  );
}

// The owner's Reports (Settings → About): every report anyone made, newest first (owner_reports in Supabase).
type Report = { id: string; reason: string; at: string; by_email: string; by_name?: string; by_handle?: string; email: string; name?: string; handle?: string; total: number };
const person = (email: string, name?: string, handle?: string) => [name && name !== handle ? name : undefined, handle && `@${handle}`, email].filter(Boolean).join(" · ");
export function Reports() {
  const tr = useT();
  const [list, setList] = useState<Report[]>(), [error, setError] = useState("");
  const load = () => (setError(""), token().then((tk) => rpc<Report[]>("owner_reports", {}, tk)).then(setList, (e) => setError(String(e?.message ?? e))));
  useEffect(() => void load(), []);
  return (
    <Modal label={tr("reports.title")} onClose={closeDialog} className="h-[min(760px,100%)] w-full max-w-[640px]">
      <div className="flex items-start gap-3 border-b border-ink/10 p-5 pb-4">
        <div className="min-w-0 flex-1">
          <p className="text-[19px] leading-snug font-bold tracking-[-0.015em]">{tr("reports.title")}</p>
          <p className="text-[13px] text-muted">{tr("reports.subtitle")}</p>
        </div>
        <button onClick={() => (setList(undefined), load())} className="press flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold ring-1 ring-ink/12 hover:bg-ink/5"><RefreshCw size={14} />{tr("common.refresh")}</button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-5">
        {error ? <p className="text-[14px] text-muted">{tr("reports.loadError", { error })}</p>
          : !list ? <p className="text-[14px] text-muted">{tr("common.loadingEllipsis")}</p>
          : !list.length ? <p className="text-[14px] text-muted">{tr("reports.empty")}</p>
          : list.map((r) => (
            <section key={r.id} className="rounded-xl bg-ink/[0.04] p-4 ring-1 ring-ink/8">
              <div className="flex items-start gap-3">
                <p className="min-w-0 flex-1 text-[15px] font-semibold">{r.reason}</p>
                {r.total > 1 && <span className="shrink-0 rounded-full bg-[#ef4444]/15 px-2.5 py-1 text-[12px] font-semibold text-[#e5484d]">{tr("reports.countBadge", { n: r.total })}</span>}
              </div>
              <p className="mt-2 text-[13px] leading-relaxed"><span className="text-muted">{tr("reports.reportedLabel")}</span>{person(r.email, r.name, r.handle)}</p>
              <p className="text-[13px] leading-relaxed"><span className="text-muted">{tr("reports.byLabel")}</span>{person(r.by_email, r.by_name, r.by_handle)}</p>
              <p className="mt-1 font-mono text-[12px] text-muted">{fmtDate(new Date(r.at), { dateStyle: "medium", timeStyle: "short" })}</p>
            </section>
          ))}
      </div>
    </Modal>
  );
}
