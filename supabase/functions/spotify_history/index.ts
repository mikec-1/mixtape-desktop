// spotify_history: copies everyone's recently played Spotify songs into spotify_plays, so History has them
// even when no device was open. Ported from Mixtape's, minus its monthly top list.
//
// Run every half hour by pg_cron, signed with the Vault secret job_secret. Spotify only returns the last 50
// plays, so anything older than that between runs is lost.

import { createClient } from "jsr:@supabase/supabase-js@2";

const CLIENT_ID = "0e312a528cc34744b92021bed3f6edc9";
const SCOPE = "user-read-recently-played";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

let cachedSecret: { value: string; at: number } | null = null;
const same = (a: string, b: string) => a.length === b.length && [...a].reduce((d, c, i) => d | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;

async function getJobSecret(): Promise<string | null> {
  if (cachedSecret && Date.now() - cachedSecret.at < 300_000) return cachedSecret.value;
  const { data, error } = await admin.rpc("job_secret");
  if (error || typeof data !== "string" || !data) {
    cachedSecret = null;
    return null;
  }
  cachedSecret = { value: data, at: Date.now() };
  return data;
}

Deno.serve(async (req) => {
  const expected = await getJobSecret();
  const given = req.headers.get("x-job-secret") ?? "";
  if (!expected || !same(given, expected)) return new Response("forbidden", { status: 403 });

  const due: { user_id: string; refresh_token: string; scope?: string | null }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data: rows, error } = await admin.from("spotify_connections").select("user_id, refresh_token, scope").eq("history_sync", true).range(from, from + 999);
    if (error) return Response.json({ error: error.message }, { status: 500 });
    if (!rows?.length) break;
    for (const r of rows) if ((r.scope ?? "").split(" ").includes(SCOPE)) due.push(r);
    if (rows.length < 1000) break;
  }

  let plays = 0;
  for (let i = 0; i < due.length; i += 10) {
    const chunk = due.slice(i, i + 10);
    const counts = await Promise.all(chunk.map((r) => sync(r.user_id, r.refresh_token).catch((e) => (console.error(`spotify_history ${r.user_id}: ${e}`), 0))));
    plays += counts.reduce((a, b) => a + b, 0);
  }
  return Response.json({ users: due.length, plays });
});

async function sync(userID: string, refreshToken: string): Promise<number> {
  const tokenRes = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: CLIENT_ID, grant_type: "refresh_token", refresh_token: refreshToken }),
    signal: AbortSignal.timeout(10_000),
  });
  // A 400 here usually means the grant is past Spotify's six months; the app asks to reconnect.
  if (!tokenRes.ok) throw new Error(`token ${tokenRes.status}`);
  const token = await tokenRes.json();

  // Only replace the token we used, so a device that refreshed meanwhile keeps its newer one.
  if (token.refresh_token && token.refresh_token !== refreshToken) {
    const patch: { refresh_token: string; updated_at: string; scope?: string } = { refresh_token: token.refresh_token, updated_at: new Date().toISOString() };
    if (typeof token.scope === "string" && token.scope.length > 0) patch.scope = token.scope;
    const { error: updErr } = await admin.from("spotify_connections").update(patch).eq("user_id", userID).eq("refresh_token", refreshToken);
    if (updErr) console.error(`spotify_history update ${userID}: ${updErr.message}`);
  }

  const res = await fetch("https://api.spotify.com/v1/me/player/recently-played?limit=50", {
    headers: { Authorization: `Bearer ${token.access_token}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`recently-played ${res.status}`);
  const { items } = await res.json();

  // Spotify's own song object, trimmed to what the app reads (spotify.ts track()).
  const plays = (items ?? []).filter((i: any) => i.track?.type === "track" && i.track.name && i.played_at).map(({ played_at, track: t }: any) => ({
    user_id: userID,
    played_at,
    track: { id: t.id, uri: t.uri, name: t.name, type: t.type, explicit: t.explicit, duration_ms: t.duration_ms, external_ids: t.external_ids, artists: (t.artists ?? []).map((a: any) => ({ name: a.name })), album: t.album && { name: t.album.name, images: t.album.images } },
  }));
  if (plays.length === 0) return 0;

  const { error } = await admin.from("spotify_plays").upsert(plays, { onConflict: "user_id,played_at", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  return plays.length;
}
