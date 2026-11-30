// auth_log: the last day of Supabase's sign-in logs, for the owner's Sign-in Log (Settings → About). Only an
// account in the owners table gets an answer. Secret: SB_PAT, a personal access token from
// supabase.com/dashboard/account/tokens (the logs only come through the Management API).

const BASE = Deno.env.get("SUPABASE_URL")!, ANON = Deno.env.get("SUPABASE_ANON_KEY")!, REF = new URL(BASE).hostname.split(".")[0];
// Refreshing a session and reading your own account happen all the time and say nothing about getting in.
const NOISE = /^\/(user|settings|health)$|^\/token$/;

Deno.serve(async (req) => {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info" };
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const owner = await fetch(`${BASE}/rest/v1/rpc/am_owner`, { method: "POST", headers: { apikey: ANON, Authorization: req.headers.get("authorization") ?? "", "content-type": "application/json" }, body: "{}" });
  if (!owner.ok || (await owner.json()) !== true) return new Response("owners only", { status: 403, headers: cors });
  const pat = Deno.env.get("SB_PAT");
  if (!pat) return new Response("Set the SB_PAT secret first", { status: 500, headers: cors });

  const end = new Date(), start = new Date(+end - 24 * 3600e3);
  const sql = "select id, timestamp, event_message from auth_logs order by timestamp desc limit 2000";
  const r = await fetch(`https://api.supabase.com/v1/projects/${REF}/analytics/endpoints/logs.all?${new URLSearchParams({ sql, iso_timestamp_start: start.toISOString(), iso_timestamp_end: end.toISOString() })}`, { headers: { Authorization: `Bearer ${pat}` } });
  if (!r.ok) return new Response(`Supabase said ${r.status}: ${await r.text()}`, { status: 502, headers: cors });
  const { result = [] } = await r.json() as { result?: { id: string; timestamp: number; event_message: string }[] };

  const rows = result.flatMap(({ id, timestamp, event_message }) => {
    let m: Record<string, any>;
    try { m = JSON.parse(event_message); } catch { return []; }
    const path = String(m.path ?? ""), ev = m.auth_event ?? {};
    // A plain token refresh is noise; a password or code sign-in through /token is kept (it has an auth event or fails).
    if (NOISE.test(path) && !(path === "/token" && (ev.action || +m.status >= 400))) return [];
    if (!path && !ev.action) return [];
    return [{ id, at: Math.round(timestamp / 1000), path, status: +m.status || 0, action: ev.action, email: ev.actor_username, name: ev.actor_name, error: m.error, code: m.error_code, ip: m.remote_addr, from: m.referer, grant: m.grant_type }];
  });
  return Response.json(rows, { headers: cors });
});
