import type { RealtimeChannel } from "@supabase/supabase-js";
import { create } from "zustand";
import { canSignIn, keepaliveDelete, publicProfile, rpc, table, token, useAccount, type PublicProfile } from "./account";
import { t } from "./i18n";
import { jamBackend } from "./jamBackend";
import { safeLsGet, safeLsSet } from "./storage";
import { audioSnapshot, notify, subscribeAudio, usePrivate, useSettings, useStore } from "./store";
import type { Track } from "./yt";

// Friends, Find People, and live Friend Activity (Mixtape §16).
// Private sessions and Settings → Privacy → Share Listening Activity hide your own presence immediately.

export type Person = { id: string; handle?: string; name: string; avatar?: string; following?: boolean };
export type FriendItem = Person & { track?: Track; playing: boolean; updated_at?: string };

export type JamInvite = { id: string; sender: string; code: string; created_at?: string; handle?: string; name?: string; avatar?: string };
export type InboxFollow = { id: string; at: string; handle?: string; name?: string; avatar?: string };
const jamProject = import.meta.env.VITE_SUPABASE_URL;

type FriendsState = {
  invites: JamInvite[];
  items: FriendItem[];
  loading: boolean;
  error?: string;
  following: Record<string, boolean>;
};

export const useFriends = create<FriendsState>()(() => ({ invites: [], items: [], loading: false, following: {} }));

const slim = (t: Track): Track => ({
  id: t.id.startsWith("file:") ? "local" : t.id,
  title: t.title,
  artists: t.artists,
  ...(t.album && { album: t.album }),
  ...(t.albumId && { albumId: t.albumId }),
  ...(t.thumb && /^https:\/\//.test(t.thumb) && { thumb: t.thumb }),
  ...(t.duration && { duration: t.duration }),
  ...(t.explicit && { explicit: true }),
});

export async function sendJamInvite(recipient: string, code: string) {
  try {
    await table("friend_jam_invites", { method: "POST", body: JSON.stringify({ recipient, code, project: jamProject }) });
  } catch (e) {
    if ((e as {code?: string}).code !== "23505") throw e;
  }
}

export async function dismissJamInvite(id: string) {
  await table(`friend_jam_invites?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
  useFriends.setState(s => ({ invites: s.invites.filter(i => i.id !== id) }));
}

// A Jam invite lasts half an hour: after that the Jam has usually ended, so it leaves Friends and the bell on its own, open or not.
const INVITE_FOR = 30 * 60e3;
// Ending a Jam takes back every invite to it, so friends don't get asked into a Jam that's over (the realtime DELETE below drops it from theirs).
export const withdrawJamInvites = (code: string) => table(`friend_jam_invites?code=eq.${encodeURIComponent(code)}&project=eq.${encodeURIComponent(jamProject ?? "")}`, { method: "DELETE" }).catch(() => {});

let inboxRequest = 0, expiry = 0;
const live = (i: JamInvite) => !i.created_at || Date.parse(i.created_at) > Date.now() - INVITE_FOR;
function setInvites(invites: JamInvite[]) {
  invites = invites.filter(live), useFriends.setState({ invites }), clearTimeout(expiry);
  const next = Math.min(...invites.map(i => i.created_at ? Date.parse(i.created_at) + INVITE_FOR : Infinity));
  if (next < Infinity) expiry = window.setTimeout(() => setInvites(useFriends.getState().invites), next - Date.now() + 1000);
}
function applyInvites(invites: JamInvite[]) {
  const fresh = invites.find((i) => !useFriends.getState().invites.some((old) => old.id === i.id));
  setInvites(invites);
  if (fresh) notify({ text: t("friends.jamInvite"), action: { label: t("common.view"), run: () => useSettings.setState({ friends: true, queue: false }) } });
}
async function refreshSocialInbox(userId: string) {
  const request = ++inboxRequest;
  useInbox.setState({ seen: safeLsGet(`inboxSeen:${userId}`) ?? "" });
  try {
    const data = await rpc<{ follows?: InboxFollow[]; invites?: JamInvite[] }>("social_inbox", { project_url: jamProject ?? null }, await token());
    if (request !== inboxRequest || useAccount.getState().user?.id !== userId || !data) return;
    applyInvites(data.invites ?? []);
    useInbox.setState({ follows: data.follows ?? [] });
  } catch (e) {
    if (request !== inboxRequest || useAccount.getState().user?.id !== userId) return;
    if ((e as { code?: string }).code !== "PGRST202") return;
    // Fallback for servers that predate social_inbox RPC.
    const params = new URLSearchParams({
      select: "id,sender,code,created_at",
      recipient: "eq." + userId,
      project: "eq." + jamProject,
      created_at: "gt." + new Date(Date.now() - INVITE_FOR).toISOString(),
      order: "created_at.desc",
      limit: "50",
    });
    void table<JamInvite[]>(`friend_jam_invites?${params}`)
      .then((invites) => request === inboxRequest && useAccount.getState().user?.id === userId && applyInvites(invites))
      .catch(() => {});
    void table<{ follower_id: string; created_at: string }[]>(
      `follows?select=follower_id,created_at&following_id=eq.${userId}&created_at=gt.${encodeURIComponent(new Date(Date.now() - 30 * 86400000).toISOString())}&order=created_at.desc&limit=30`,
    )
      .then((rows) => request === inboxRequest && useAccount.getState().user?.id === userId && useInbox.setState({ follows: rows.map((r) => ({ id: r.follower_id, at: r.created_at })) }))
      .catch(() => {});
  }
}

export async function refreshFriends() {
  const userId = useAccount.getState().user?.id;
  if (!canSignIn || !userId) return useFriends.setState({ items: [], loading: false, error: undefined, following: {} });
  void refreshSocialInbox(userId);
  useFriends.setState({ loading: true, error: undefined });
  try {
    const items = (await rpc<FriendItem[]>("friend_activity", {}, await token())) ?? [];
    if (useAccount.getState().user?.id !== userId) return;
    const following: Record<string, boolean> = {};
    for (const f of items) following[f.id] = true;
    useFriends.setState({ items, loading: false, following, error: undefined });
  } catch (e) {
    if (useAccount.getState().user?.id !== userId) return;
    const missingRpc = (e as {code?: string}).code === "PGRST202";
    if (missingRpc) {
      try {
        const follows = await table<{following_id: string}[]>(`follows?select=following_id&follower_id=eq.${userId}&limit=1`);
        if (useAccount.getState().user?.id !== userId) return;
        if (!follows.length) return useFriends.setState({items: [], following: {}, loading: false, error: undefined});
      } catch { /* This deployment may also predate follows. */ }
    }
    if (useAccount.getState().user?.id !== userId) return;
    useFriends.setState({loading: false, error: missingRpc ? t("friends.activityUnavailable") : t("friends.activityUnreachable")});
  }
}

export async function searchPeople(q: string): Promise<Person[]> {
  if (!canSignIn || !useAccount.getState().user || !q.trim()) return [];
  return (await rpc<Person[]>("search_people", { q: q.trim() }, await token())) ?? [];
}

// Someone's followers, or who they follow, for the lists behind a profile's counts.
export async function followList(id: string, which: "followers" | "following"): Promise<Person[]> {
  return (await rpc<Person[]>("follow_list", { owner: id, which }, await token())) ?? [];
}

export async function followUser(id: string, name?: string) {
  const me = useAccount.getState().user?.id;
  if (!me || me === id) return;
  useFriends.setState((s) => ({ following: { ...s.following, [id]: true } }));
  try {
    await table("follows", { method: "POST", headers: { prefer: "resolution=ignore-duplicates" }, body: JSON.stringify({ follower_id: me, following_id: id }) });
    if (name) notify({ text: t("friends.following", { name }) });
    void refreshFriends();
  } catch (e) {
    useFriends.setState((s) => { const f = { ...s.following }; delete f[id]; return { following: f }; });
    throw e;
  }
}

export async function unfollowUser(id: string, name?: string) {
  const me = useAccount.getState().user?.id;
  if (!me) return;
  useFriends.setState((s) => ({ following: { ...s.following, [id]: false }, items: s.items.filter((x) => x.id !== id) }));
  try {
    await table(`follows?follower_id=eq.${encodeURIComponent(me)}&following_id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
    if (name) notify({ text: t("friends.unfollowed", { name }) });
  } catch (e) {
    void refreshFriends();
    throw e;
  }
}

// Block ends follows both ways on the server (and stops new ones); here it just drops them from what's shown.
export async function blockUser(id: string, name: string) {
  const me = useAccount.getState().user?.id;
  if (!me || me === id) return;
  await table("blocks", { method: "POST", headers: { prefer: "resolution=ignore-duplicates" }, body: JSON.stringify({ blocker_id: me, blocked_id: id }) });
  useFriends.setState((s) => ({ following: { ...s.following, [id]: false }, items: s.items.filter((x) => x.id !== id), invites: s.invites.filter((i) => i.sender !== id) }));
  useInbox.setState((s) => ({ follows: s.follows.filter((f) => f.id !== id) }));
  useFollowers.setState((s) => ({ cards: s.cards.filter((c) => c.id !== id) }));
  void import("./jam").then((j) => {
    const st = j.useJam.getState();
    if (st.code && st.role === "host" && st.members.some((m) => m.user_id === id)) void j.jamKick(id);
  }).catch(() => {});
  notify({ text: t("friends.blocked", { name }) });
}
export async function unblockUser(id: string, name: string) {
  const me = useAccount.getState().user?.id;
  if (!me) return;
  await table(`blocks?blocker_id=eq.${encodeURIComponent(me)}&blocked_id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
  notify({ text: t("friends.unblocked", { name }) });
}
export async function blockedUsers(): Promise<Person[]> {
  if (!canSignIn || !useAccount.getState().user) return [];
  return (await rpc<Person[]>("blocked_users", {}, await token())) ?? [];
}
export async function reportUser(id: string, reason: string) {
  await table("reports", { method: "POST", headers: { prefer: "return=minimal" }, body: JSON.stringify({ reported: id, reason }) });
  notify({ text: t("friends.reportThanks") });
}

// Own live presence: published whenever track or play/pause changes; cleared in Private Session or when off in Privacy.
let lastSent = "";
let sendTimer = 0;
let published = false;
let presenceSeq = 0;

async function pushPresence(forceClear = false, beat = false, explicitHide = false) {
  const me = useAccount.getState().user?.id;
  if (!me || !canSignIn) return;
  const seq = ++presenceSeq;
  const hidden = forceClear || usePrivate.getState().on || !useSettings.getState().shareActivity;
  if (hidden) {
    if (!published && !explicitHide) return;
    published = false;
    lastSent = "";
    await table(`listening_now?user_id=eq.${encodeURIComponent(me)}`, { method: "DELETE" }).catch(() => {});
    return;
  }
  const st = useStore.getState();
  const track = st.queue[st.index];
  const paused = audioSnapshot().paused;
  audioPaused = paused;
  if (beat && (paused || (typeof document !== "undefined" && document.visibilityState === "hidden"))) return;
  const playing = !!track && !paused;
  const slimmed = track ? slim(track) : null;
  const payload = { user_id: me, track: slimmed, playing, updated_at: new Date().toISOString() };
  const sig = `${slimmed?.id ?? ""}:${slimmed?.title ?? ""}:${slimmed?.thumb ?? ""}:${playing ? 1 : 0}`;
  if (sig === lastSent && !beat) return;
  try {
    await table("listening_now", {
      method: "POST",
      headers: { prefer: "resolution=merge-duplicates" },
      body: JSON.stringify(payload),
    });
    if (seq === presenceSeq) {
      lastSent = sig;
      published = true;
    }
  } catch {}
}

export async function clearPresenceNow() {
  clearTimeout(sendTimer);
  await pushPresence(true, false, true);
}

let audioPaused = true;
const schedulePresence = (ms = 600) => {
  clearTimeout(sendTimer);
  sendTimer = window.setTimeout(() => void pushPresence(), ms);
};

// The bell's list: who followed you in the last 30 days (Jam invites come from useFriends), and when you last looked.
// Shared playlists and the rest join it here.
export const useInbox = create<{ follows: InboxFollow[]; seen: string }>()(() => ({ follows: [], seen: "" }));
export const markInboxSeen = (at: string) => { const me = useAccount.getState().user?.id; if (me && at > useInbox.getState().seen) safeLsSet(`inboxSeen:${me}`, at), useInbox.setState({ seen: at }); };

// "X followed you" cards, one at a time. Follows made while the app was closed or its socket was down show on the next look.
export const useFollowers = create<{ cards: { id: string; profile: PublicProfile["profile"]; back?: boolean }[] }>()(() => ({ cards: [] }));
const pending = new Set<string>(); // only skips a card that's already on its way or on screen, so following again after an unfollow shows a fresh one
async function followedBy(by: string) {
  if (pending.has(by) || useFollowers.getState().cards.some((c) => c.id === by)) return;
  pending.add(by);
  const p = await publicProfile(by).catch(() => null);
  pending.delete(by);
  if (p) {
    useFollowers.setState((s) => ({ cards: [...s.cards, { id: by, profile: p.profile, back: p.is_following }] }));
    useInbox.setState((s) => ({
      follows: s.follows.map((f) => (f.id === by ? { ...f, handle: p.profile.handle, name: p.profile.name, avatar: p.profile.avatar } : f)),
    }));
  }
}
async function catchUpFollowers(me: string) {
  const key = `followSeen:${me}`, since = safeLsGet(key);
  if (!since) return void safeLsSet(key, new Date().toISOString()); // a new sign-in starts from now, not every follower ever
  try {
    const rows = await table<{ follower_id: string; created_at: string }[]>(`follows?select=follower_id,created_at&following_id=eq.${me}&created_at=gt.${encodeURIComponent(since)}&order=created_at.asc&limit=5`);
    if (useAccount.getState().user?.id !== me || !rows?.length) return;
    safeLsSet(key, rows[rows.length - 1].created_at);
    for (const r of rows) void followedBy(r.follower_id);
  } catch {}
}

// Realtime subscription for followed friends' listening_now changes.
let channel: RealtimeChannel | undefined;
let rtClient: Awaited<ReturnType<typeof jamBackend>>["client"] | undefined;
let watchedUser: string | undefined;
let refreshTimer = 0;
let retryTimer = 0;
let retryAttempt = 0;

const readyUserId = (s: ReturnType<typeof useAccount.getState>) =>
  s.user?.id && s.checked !== false && !s.checkup ? s.user.id : undefined;

function scheduleRetry(userId: string) {
  clearTimeout(retryTimer);
  const delay = Math.min(30_000, 2000 * 2 ** retryAttempt);
  retryAttempt = Math.min(retryAttempt + 1, 4);
  retryTimer = window.setTimeout(() => {
    if (readyUserId(useAccount.getState()) !== userId) return;
    watchedUser = undefined;
    void watchRealtime(userId);
  }, delay);
}

async function watchRealtime(userId?: string) {
  if (watchedUser === userId) return;
  watchedUser = userId;
  clearTimeout(sendTimer);
  clearTimeout(refreshTimer);
  clearTimeout(retryTimer);
  clearTimeout(expiry);
  lastSent = "";
  published = false;
  pending.clear();
  useFriends.setState({ invites: [], items: [], loading: false, error: undefined, following: {} });
  useInbox.setState({ follows: [], seen: "" });
  useFollowers.setState({ cards: [] });
  if (channel) {
    const old = channel;
    channel = undefined;
    try { if (rtClient) await rtClient.removeChannel(old); else await old.unsubscribe(); } catch {}
  }
  if (!userId || !canSignIn) return;
  void refreshFriends();
  schedulePresence(300);
  try {
    const sb = (await jamBackend()).client;
    if (watchedUser !== userId) return;
    rtClient = sb;
    channel = sb
      .channel(`friends:${userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "friend_jam_invites", filter: `recipient=eq.${userId}` }, () => {
        if (watchedUser === userId) void refreshSocialInbox(userId);
      })
      // Deletes can't be filtered and only carry the id, so every one comes here and only ours change anything.
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "friend_jam_invites" }, ({ old }) => {
        if (watchedUser !== userId) return;
        const id = (old as { id?: string }).id;
        if (id && useFriends.getState().invites.some((i) => i.id === id)) setInvites(useFriends.getState().invites.filter((i) => i.id !== id));
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "follows", filter: `following_id=eq.${userId}` }, ({ new: row }) => {
        if (watchedUser !== userId) return;
        const by = (row as { follower_id?: string }).follower_id;
        const at = (row as { created_at?: string }).created_at;
        if (at) safeLsSet(`followSeen:${userId}`, at);
        if (by) useInbox.setState((s) => ({ follows: [{ id: by, at: at ?? new Date().toISOString() }, ...s.follows.filter((f) => f.id !== by)] }));
        if (by) void followedBy(by);
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "follows" }, () => {
        if (watchedUser !== userId) return;
        clearTimeout(refreshTimer);
        refreshTimer = window.setTimeout(() => watchedUser === userId && void refreshFriends(), 400);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "listening_now" }, (payload) => {
        if (watchedUser !== userId) return;
        const row = (payload.eventType === "DELETE" ? payload.old : payload.new) as { user_id?: string; track?: Track; playing?: boolean; updated_at?: string } | undefined;
        if (!row?.user_id || row.user_id === userId) return;
        if (payload.eventType === "DELETE") {
          useFriends.setState((s) => ({
            items: s.items.map((f) => (f.id === row.user_id ? { ...f, track: undefined, playing: false, updated_at: undefined } : f)),
          }));
          return;
        }
        const known = useFriends.getState().items.some((f) => f.id === row.user_id);
        if (known) {
          useFriends.setState((s) => ({
            items: s.items
              .map((f) => (f.id === row.user_id ? { ...f, track: row.track ?? undefined, playing: !!row.playing, updated_at: row.updated_at ?? new Date().toISOString() } : f))
              .sort((a, b) => Number(b.playing) - Number(a.playing) || (b.updated_at ?? "").localeCompare(a.updated_at ?? "")),
          }));
        } else {
          clearTimeout(refreshTimer);
          refreshTimer = window.setTimeout(() => watchedUser === userId && void refreshFriends(), 400);
        }
      })
      .subscribe((status) => {
        if (watchedUser !== userId) return;
        if (status === "SUBSCRIBED") {
          retryAttempt = 0;
          void refreshFriends();
          void catchUpFollowers(userId);
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          scheduleRetry(userId);
        }
      });
  } catch {
    if (watchedUser === userId) scheduleRetry(userId);
  }
}

let started = false;
export function startFriends() {
  if (started || !canSignIn) return;
  started = true;
  useAccount.subscribe((s) => void watchRealtime(readyUserId(s)));
  useStore.subscribe((s, was) => {
    if (s.queue[s.index]?.id !== was.queue[was.index]?.id) schedulePresence(400);
  });
  subscribeAudio(() => {
    const nextPaused = audioSnapshot().paused;
    if (nextPaused !== audioPaused) {
      audioPaused = nextPaused;
      schedulePresence(350);
    }
  });
  usePrivate.subscribe((s, was) => {
    if (s.on !== was.on) void pushPresence(false, false, s.on);
  });
  setInterval(() => void pushPresence(false, true), 60e3); // the online beat: friends count you online for 3 minutes after each
  useSettings.subscribe((s, was) => {
    if (s.shareActivity !== was.shareActivity) void pushPresence(false, false, !s.shareActivity);
  });
  const refreshOnReturn = () => {
    const me = readyUserId(useAccount.getState());
    if (!me) return;
    void refreshFriends();
    void catchUpFollowers(me);
    if (!channel) {
      watchedUser = undefined;
      void watchRealtime(me);
    }
  };
  addEventListener("focus", refreshOnReturn);
  addEventListener("online", refreshOnReturn);
  const flushUnload = () => {
    const me = useAccount.getState().user?.id;
    if (!published || !me) return;
    published = false;
    lastSent = "";
    presenceSeq++;
    keepaliveDelete(`listening_now?user_id=eq.${encodeURIComponent(me)}`);
  };
  addEventListener("pagehide", flushUnload);
  addEventListener("beforeunload", flushUnload);
  void watchRealtime(readyUserId(useAccount.getState()));
}

// Helper for Friend Activity timestamps ("Live", "2m", "1h", etc.).
export function ago(iso?: string): string {
  if (!iso) return "";
  const mins = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60_000));
  if (mins < 1) return t("core.justNow");
  if (mins < 60) return t("friends.agoMinutes", { n: mins });
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return t("friends.agoHours", { n: hrs });
  return t("friends.agoDays", { n: Math.floor(hrs / 24) });
}
