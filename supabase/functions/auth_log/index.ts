// auth_log: the last day of Supabase's sign-in logs, for the owner's Sign-in Log (Settings → About). Only an
// account in the owners table gets an answer. Secret: SB_PAT, a personal access token from
// supabase.com/dashboard/account/tokens (the logs only come through the Management API).

const BASE = Deno.env.get("SUPABASE_URL")!, ANON = Deno.env.get("SUPABASE_ANON_KEY")!, REF = new URL(BASE).hostname.split(".")[0];
const CF_SUB = Deno.env.get("CF_WORKERS_SUBDOMAIN");
const ORIGINS = new RegExp(
  `^https:\\/\\/(www\\.)?mixtaped\\.tech$${CF_SUB ? `|^https:\\/\\/[a-z0-9-]+\\.mixtape-desktop\\.${CF_SUB.replace(/[^a-z0-9-]/gi, "")}\\.workers\\.dev$` : ""}|^http:\\/\\/(localhost|127\\.0\\.0\\.1)(:\\d+)?$|^tauri:\\/\\/localhost$|^https?:\\/\\/tauri\\.localhost$`,
  "i",
);
// Refreshing a session and reading your own account happen all the time and say nothing about getting in.
const NOISE = /^\/(user|settings|health)$|^\/token$/;

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (origin && !ORIGINS.test(origin)) return new Response("not allowed", { status: 403 });
  const cors = { "Access-Control-Allow-Origin": origin ?? "https://www.mixtaped.tech", Vary: "Origin", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info" };
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });

  const owner = await fetch(`${BASE}/rest/v1/rpc/am_owner`, { method: "POST", headers: { apikey: ANON, Authorization: req.headers.get("authorization") ?? "", "content-type": "application/json" }, body: "{}" }).catch(() => null);
  if (!owner?.ok || (await owner.json().catch(() => false)) !== true) return new Response("owners only", { status: 403, headers: cors });
  const pat = Deno.env.get("SB_PAT");
  if (!pat) return new Response("Set the SB_PAT secret first", { status: 500, headers: cors });

  const end = new Date(), start = new Date(+end - 24 * 3600e3);
  // ClickHouse: every source sits in one logs table now, with its fields in the log_attributes map.
  const sql = "select id, toUnixTimestamp64Milli(timestamp) as at, event_message, log_attributes from logs where source = 'auth_logs' order by timestamp desc limit 2000";
  const r = await fetch(`https://api.supabase.com/v1/projects/${REF}/analytics/endpoints/logs?${new URLSearchParams({ sql, iso_timestamp_start: start.toISOString(), iso_timestamp_end: end.toISOString() })}`, { headers: { Authorization: `Bearer ${pat}` } }).catch(() => null);
  if (!r?.ok) return new Response(`Supabase said ${r?.status ?? 502}`, { status: 502, headers: cors });
  const body = await r.json().catch(() => null) as { result?: { id: string; at: number | string; event_message: string; log_attributes?: Record<string, string> }[]; error?: unknown } | null;
  if (!body || body.error) return new Response("Supabase log query failed", { status: 502, headers: cors });
  const result = body.result ?? [];

  const rows = result.flatMap(({ id, at, event_message, log_attributes: a = {} }) => {
    // The message is usually the auth server's own JSON line; the attributes fill in whatever it lacks.
    let m: Record<string, any> = {};
    try { m = JSON.parse(event_message); } catch { /* plain text */ }
    m = { ...a, ...m, error: m.error ?? m.msg ?? a.msg };
    const ev = m.auth_event ?? { action: a["auth_event.action"], actor_username: a["auth_event.actor_username"] ?? a["auth_event.traits.user_email"], actor_name: undefined };
    const path = String(m.path ?? "");
    // A plain token refresh is noise; a password or code sign-in through /token is kept (it has an auth event or fails).
    if (NOISE.test(path) && !(path === "/token" && (ev.action || +m.status >= 400))) return [];
    if ((!path || path === "/") && !ev.action) return [];
    return [{ id, at: +at, path, status: +m.status || 0, action: ev.action, email: ev.actor_username, name: ev.actor_name, error: m.error, code: m.error_code, ip: m.remote_addr, from: m.referer, grant: m.grant_type }];
  });
  return Response.json(rows, { headers: cors });
});
