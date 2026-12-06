import type { SupabaseClient } from "@supabase/supabase-js";
import { token, useAccount } from "./account";
import { t } from "./i18n";

export type JamBackend = { client: SupabaseClient; userId: string; accountId: string };
let cached: { accountId: string; ready: Promise<JamBackend> } | undefined;

export async function jamBackend(): Promise<JamBackend> {
  const accountId = useAccount.getState().user?.id;
  if (!accountId) throw new Error(t("jam.signInToUse"));
  if (cached?.accountId === accountId) return cached.ready;
  const ready = (async () => {
    const { createClient } = await import("@supabase/supabase-js");
    const client = createClient(import.meta.env.VITE_SUPABASE_URL!, import.meta.env.VITE_SUPABASE_ANON_KEY!, {
      accessToken: () => useAccount.getState().user?.id === accountId ? token() : Promise.resolve(null),
    });
    // The socket's first join must carry the token, or postgres_changes subscribe as anon and RLS hides every row (no "followed you").
    await client.realtime.setAuth().catch(() => {});
    return { client, userId: accountId, accountId };
  })();
  cached = { accountId, ready };
  try { return await ready; } catch (error) { if (cached?.ready === ready) cached = undefined; throw error; }
}

useAccount.subscribe((s, was) => {
  if (s.user?.id === was.user?.id || !cached) return;
  cached = undefined;
});
