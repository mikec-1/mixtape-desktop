import type { SupabaseClient } from "@supabase/supabase-js";
import { canSignIn, token } from "./account";

// Lazy @supabase/supabase-js client for Realtime (Friend Activity & Jam) and Jam audio storage.
// Keeps auth persistence disabled so account.ts's GoTrueClient remains the single owner of sleeve-auth.
const BASE = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

let client: Promise<SupabaseClient> | undefined;

export async function realtime(): Promise<SupabaseClient> {
  if (!canSignIn || !BASE || !KEY) throw new Error("Accounts aren’t set up");
  const bearer = await token();
  const sb = await (client ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(BASE, KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { apikey: KEY } },
      realtime: { params: { eventsPerSecond: 10 } },
    }),
  ));
  sb.realtime.setAuth(bearer);
  return sb;
}

export async function resetRealtime() {
  if (!client) return;
  try {
    const sb = await client;
    await sb.removeAllChannels();
  } catch {}
}
