import type { RealtimeChannel } from "@supabase/supabase-js";
import { create } from "zustand";
import { canSignIn, jamLink, useAccount } from "./account";
import { withdrawJamInvites } from "./friends";
import { jamBackend, type JamBackend } from "./jamBackend";
import { audioSnapshot, shapes, enqueue, playAlong, showAlong, jump, moveInQueue, next, notify, pause, play, prev, removeFromQueue, setJamPlayback, songBytes, follower, subscribeAudio, toggle, toggleLike, useSettings, useStore } from "./store";
import type { Track } from "./yt";

// Jam: listen together (Mixtape §17).
// Anyone hosts; others join with a 6-character code, a QR code, or a link.
// Host-only audio; one shared queue (guests add, reorder, skip, and like).
// Host heartbeat 30 s, timeout 90 s; host leaving ends it; any participant leaving pauses and says why.
// Local files travel as 24-hour signed links via Supabase Storage.

export type JamMember = { user_id: string; name: string; handle?: string; avatar?: string; host?: boolean };
export type JamTrack = Track & { by?: { id: string; name: string; handle?: string } };
export type JamState = { queue: JamTrack[]; index: number; playing: boolean; position: number; duration: number; updatedAt: number; current?: JamTrack; speed?: number; wave?: number[] };

export const jamCurrent = (state?: JamState) => state?.current ?? state?.queue[state.index];

type JamCmd =
  | { type: "add"; track: JamTrack; soon?: boolean; playNow?: boolean; from: string }
  | { type: "remove"; index: number; from: string }
  | { type: "move"; fromIndex: number; toIndex: number; from: string }
  | { type: "skip"; dir: "next" | "prev"; from: string }
  | { type: "jump"; index: number; from: string }
  | { type: "toggle"; from: string };

type JamStore = {
  code?: string;
  role?: "host" | "guest";
  hostId?: string;
  members: JamMember[];
  state?: JamState;
  connecting?: boolean;
  error?: string;
  here?: boolean; // a guest's choice: hear it on this device too, or only on the host's
};

export const useJam = create<JamStore>()(() => ({ members: [] }));

// A guest playing along follows the host's song and place. ponytail: positions use the host's clock, so devices' clocks a few seconds apart drift that much.
export const hostAt = (st: JamState) => st.position + (st.playing ? Math.max(0, Date.now() - st.updatedAt) / 1000 * (st.speed ?? 1) : 0);
function follow() {
  const { role, here, state } = useJam.getState();
  if (role !== "guest" || !state) return;
  if (here === undefined) return pause(); // nothing plays, here or along, until they've picked a device
  if (here === false) return showAlong(jamCurrent(state), state.position, state.playing, state.duration, state.updatedAt, state.speed ?? 1);
  void playAlong(jamCurrent(state), hostAt(state), state.playing)?.then(() => { const st = useJam.getState().state; if (st && useJam.getState().here !== false) playAlong(jamCurrent(st), hostAt(st), st.playing); }); // the load took a moment: catch up
}
useJam.subscribe((s, was) => { if (s.state !== was.state || s.here !== was.here || s.role !== was.role) follow(); });
export const jamHere = (here: boolean) => useJam.setState({ here });

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const makeCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => ALPHABET[b % ALPHABET.length]).join("");
export const parseJamCode = (input: string): string | undefined => {
  const s = input.trim();
  const fromUrl = /jam\/([A-Za-z0-9]{6})(?![A-Za-z0-9])/i.exec(s)?.[1];
  if (fromUrl) return fromUrl.toUpperCase();
  const clean = s.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return clean.length === 6 ? clean : undefined;
};
export { jamLink };

const projectUrl = import.meta.env.VITE_SUPABASE_URL;
const catalogId = /^(?:[\w-]{11}|sp:[a-zA-Z0-9]{22}|dz:\d+|am:\d+)$/;
const localIds = new Map<string, string>();
function publicId(id: string) {
  if (!id.startsWith("file:")) return id;
  if (!localIds.has(id)) localIds.set(id, `jam-file:${crypto.randomUUID()}`);
  return localIds.get(id)!;
}
function signedAudio(file?: string) {
  if (!file || !projectUrl) return false;
  try {
    const u = new URL(file);
    return u.protocol === "https:" && u.origin === new URL(projectUrl).origin && !u.username && !u.password
      && /^\/storage\/v1\/object\/sign\/jam-audio\/[a-f0-9-]{36}\/[a-f0-9-]{36}$/.test(u.pathname)
      && !!u.searchParams.get("token");
  } catch { return false; }
}
const label = (value: unknown): value is string => typeof value === "string" && value.length <= 512;
export const slimTrack = (t: JamTrack): JamTrack => ({
  id: publicId(t.id),
  title: t.title,
  artists: t.artists.map(a => ({ name: a.name, ...(label(a.id) && { id: a.id }) })),
  ...(label(t.album) && { album: t.album }),
  ...(label(t.albumId) && { albumId: t.albumId }),
  ...(label(t.thumb) && /^https:\/\//.test(t.thumb) && { thumb: t.thumb }),
  ...(label(t.duration) && { duration: t.duration }),
  ...(t.explicit && { explicit: true }),
  ...(signedAudio(t.file) && { file: t.file }),
  ...(t.by && label(t.by.name) && label(t.by.id) && { by: { name: t.by.name, id: t.by.id, ...(label(t.by.handle) && { handle: t.by.handle }) } }),
});

let ch: RealtimeChannel | undefined;
let roomBackend: JamBackend | undefined;
let heartbeatTimer = 0;
let watchdogTimer = 0;
let broadcastTimer = 0;
let dbSyncTimer = 0;
let lastHostBeat = 0;
const kicked = new Set<string>(); // removed by the host, so their leaving doesn't pause the Jam
let unsubStore: (() => void) | undefined;
let unsubAudio: (() => void) | undefined;
let ending = false;

// Guests have no playing audio element. Share only the six measured levels on the live room channel.
let meterTimer = 0;
const hostFollow = follower();
let guestMeter: { track: string; levels: number[]; at: number } | undefined;
export function jamSpectrum(track: string) {
  const { role, state } = useJam.getState();
  if (!state?.playing || jamCurrent(state)?.id !== track) return [];
  if (role === "host") return hostFollow(!audioSnapshot().paused).levels; // the logo bars' easing, swaying until the song's been heard
  return guestMeter?.track === track && performance.now() - guestMeter.at < 650 ? guestMeter.levels : [];
}

function currentProfile(): JamMember {
  const { user, profile } = useAccount.getState();
  return {
    user_id: roomBackend?.userId ?? user!.id,
    name: profile?.name || profile?.handle || "Mixtape Listener",
    handle: profile?.handle,
    avatar: profile?.avatar,
  };
}

let lastSnapshotAt = 0;
function hostSnapshot(): JamState {
  const st = useStore.getState();
  const a = audioSnapshot();
  return {
    queue: st.queue.slice(0, 120).map((t) => slimTrack(t as JamTrack)),
    index: st.index,
    ...(st.index >= 120 && st.queue[st.index] && { current: slimTrack(st.queue[st.index]) }),
    playing: !a.paused && !!st.queue[st.index],
    position: a.time,
    speed: useSettings.getState().speed,
    duration: Math.round(a.duration),
    wave: shapes[st.queue[st.index]?.id ?? ""],
    updatedAt: lastSnapshotAt = Math.max(Date.now(), lastSnapshotAt + 1),
  };
}

function cleanup() {
  if (useJam.getState().here !== false) playAlong();
  setJamPlayback(undefined);
  clearInterval(meterTimer);
  guestMeter = undefined;
  localIds.clear();
  clearInterval(heartbeatTimer);
  clearInterval(watchdogTimer);
  clearTimeout(broadcastTimer);
  clearTimeout(dbSyncTimer);
  heartbeatTimer = watchdogTimer = broadcastTimer = dbSyncTimer = 0;
  unsubStore?.();
  unsubAudio?.();
  unsubStore = unsubAudio = undefined;
  const old = ch;
  const backend = roomBackend;
  roomBackend = undefined;
  ch = undefined;
  if (old && backend) void backend.client.removeChannel(old).catch(() => {});
  useJam.setState({ code: undefined, role: undefined, hostId: undefined, members: [], state: undefined, connecting: false, error: undefined, here: undefined });
}

async function connectRoom(channel: RealtimeChannel, person: JamMember) {
  await new Promise<void>((resolve, reject) => {
    channel.subscribe((status, error) => {
      if (status === "SUBSCRIBED") {
        void channel.track(person).then(result => result === "ok" ? resolve() : reject(new Error("Couldn’t join Jam presence")), reject);
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        reject(error ?? new Error("Couldn’t connect to the live Jam channel"));
      }
    });
  });
}

function syncPresenceMembers(hostId: string) {
  if (!ch) return;
  const pres = ch.presenceState<JamMember>();
  const map = new Map<string, JamMember>();
  for (const list of Object.values(pres)) {
    for (const m of list) {
      if (m?.user_id) map.set(m.user_id, { ...m, host: m.user_id === hostId });
    }
  }
  const members = [...map.values()].sort((a, b) => Number(!!b.host) - Number(!!a.host) || a.name.localeCompare(b.name));
  useJam.setState({ members });
}

function pushHostState(immediate = false) {
  const { code, role } = useJam.getState();
  if (!code || role !== "host" || !ch) return;
  const send = () => {
    if (useStore.getState().loading) return;
    const snap = hostSnapshot();
    useJam.setState({ state: snap });
    void ch?.send({ type: "broadcast", event: "state", payload: snap });
    clearTimeout(dbSyncTimer);
    dbSyncTimer = window.setTimeout(() => {
      const c = useJam.getState().code;
      if (c === code && useJam.getState().role === "host") {
        void roomBackend?.client.from("jams").update({ state: snap, heartbeat_at: new Date().toISOString() }).eq("code", code).then(() => {});
      }
    }, 1500);
  };
  if (immediate) return send();
  clearTimeout(broadcastTimer);
  broadcastTimer = window.setTimeout(send, 120);
}

function applyGuestCmd(cmd: JamCmd) {
  if (!cmd || !label(cmd.from)) return;
  const st = useStore.getState();
  if (cmd.type === "add") {
    const t = cmd.track;
    if (!t || !label(t.id) || !label(t.title) || !Array.isArray(t.artists) || t.artists.length > 64
      || !t.artists.every(a => a && label(a.name)) || st.queue.length >= 120) return;
    if (t.file !== undefined ? !signedAudio(t.file) || !/^jam-file:[a-f0-9-]{36}$/.test(t.id) : !catalogId.test(t.id)) return;
    const track = slimTrack(t);
    if (!st.queue.length) play([track], 0);
    else {
      enqueue([track], cmd.playNow === true || !!cmd.soon);
      if (cmd.playNow === true && useStore.getState().queue[st.index + 1] === track) jump(st.index + 1);
    }
    notify({ text: `${cmd.from} ${cmd.playNow ? "played now" : "added to Jam"}`, detail: cmd.track.title });
  } else if (cmd.type === "remove") {
    if (Number.isInteger(cmd.index) && cmd.index >= 0 && cmd.index < st.queue.length && cmd.index !== st.index) removeFromQueue(cmd.index);
  } else if (cmd.type === "move") {
    if (Number.isInteger(cmd.fromIndex) && Number.isInteger(cmd.toIndex) && cmd.fromIndex !== cmd.toIndex && cmd.fromIndex >= 0 && cmd.toIndex >= 0 && cmd.fromIndex < st.queue.length && cmd.toIndex < st.queue.length) {
      moveInQueue(cmd.fromIndex, cmd.toIndex);
    }
  } else if (cmd.type === "skip") {
    if (cmd.dir === "next") next();
    else if (cmd.dir === "prev") prev();
  } else if (cmd.type === "jump") {
    if (Number.isInteger(cmd.index) && cmd.index >= 0 && cmd.index < st.queue.length) jump(cmd.index);
  } else if (cmd.type === "toggle") {
    toggle();
  }
  pushHostState(true);
}

// Host: start a new Jam session.
export async function startJam(): Promise<string> {
  if (!canSignIn) throw new Error("Accounts aren’t set up");
  const me = useAccount.getState().user;
  if (!me) throw new Error("Sign in to start a Jam");
  if (useJam.getState().code) return useJam.getState().code!;
  if (useJam.getState().connecting) throw new Error("A Jam is already connecting");

  useJam.setState({ connecting: true, error: undefined });
  const code = makeCode();
  let created = false;
  try {
    const snap = hostSnapshot();
    const backend = await jamBackend();
    if (useAccount.getState().user?.id !== backend.accountId) throw new Error("Account changed");
    roomBackend = backend;
    const hostId = backend.userId;
    const prof = { ...currentProfile(), host: true };
    const { error } = await backend.client.rpc("start_jam", { room: code, initial_state: snap, display_name: prof.name });
    if (error) throw new Error(error.message);
    created = true;
    const channel = backend.client.channel(`jam:${code}`, { config: { private: true, presence: { key: hostId }, broadcast: { self: false } } });
    ch = channel;

    channel
      .on("presence", { event: "sync" }, () => syncPresenceMembers(hostId))
      .on("presence", { event: "join" }, ({ newPresences }) => {
        syncPresenceMembers(hostId);
        for (const p of newPresences as unknown as JamMember[]) {
          if (p?.user_id && p.user_id !== hostId) notify({ text: `${p.name} joined the Jam` });
        }
        pushHostState(true);
      })
      .on("presence", { event: "leave" }, ({ leftPresences }) => {
        syncPresenceMembers(hostId);
        if (ending) return;
        for (const p of leftPresences as unknown as JamMember[]) {
          if (p?.user_id && p.user_id !== hostId && !kicked.delete(p.user_id)) {
            // Mixtape §17: any device leaving pauses and says why.
            if (!audioSnapshot().paused) pause();
            const msg = `${p.name} left the Jam — playback paused`;
            notify({ text: "Jam Paused", detail: msg });
            void channel.send({ type: "broadcast", event: "notice", payload: { title: "Jam Paused", detail: msg } });
            pushHostState(true);
          }
        }
      })
      .on("broadcast", { event: "cmd" }, ({ payload }) => applyGuestCmd(payload as JamCmd));
    await connectRoom(channel, prof);
    if (useAccount.getState().user?.id !== backend.accountId) throw new Error("Account changed");
    setJamPlayback("host");
    useJam.setState({ code, role: "host", hostId, state: snap, connecting: false });
    syncPresenceMembers(hostId);
    pushHostState(true);

    meterTimer = window.setInterval(() => {
      const { state, members } = useJam.getState();
      if (ch !== channel || !state?.playing || members.length < 2) return;
      const track = jamCurrent(state)?.id;
      if (!track) return;
      const levels = jamSpectrum(track);
      if (levels.length === 6) void channel.send({ type: "broadcast", event: "meter", payload: {
        track, levels: levels.map(v => Math.round(v * 255)),
      }}).catch(() => {});
    }, 200);

    // Host heartbeat every 30 s.
    heartbeatTimer = window.setInterval(() => {
      if (useStore.getState().loading) {
        void backend.client.from("jams").update({ heartbeat_at: new Date().toISOString() }).eq("code", code).then(() => {});
        return;
      }
      const s = hostSnapshot();
      void backend.client.from("jams").update({ state: s, heartbeat_at: new Date().toISOString() }).eq("code", code).then(() => {});
      void ch?.send({ type: "broadcast", event: "state", payload: s });
    }, 30_000);

    unsubStore = useStore.subscribe((s, was) => {
      if (s.queue !== was.queue || s.index !== was.index || s.loading !== was.loading) pushHostState();
    });
    // Keep guest clocks aligned after a seek, pause or playback speed change.
    let last = audioSnapshot(), sampledAt = performance.now(), lastSpeed = useSettings.getState().speed;
    unsubAudio = subscribeAudio(() => {
      const current = audioSnapshot(), now = performance.now(), speed = useSettings.getState().speed;
      const expected = last.time + (last.paused ? 0 : (now - sampledAt) / 1000 * lastSpeed);
      if (current.paused !== last.paused || Math.abs(current.time - expected) > 1.5 || speed !== lastSpeed) pushHostState(true);
      last = current; sampledAt = now; lastSpeed = speed;
    });

    notify({ text: "Jam Started", detail: `Share code ${code} with friends` });
    return code;
  } catch (e) {
    if (created) await roomBackend?.client.from("jams").update({ ended_at: new Date().toISOString() }).eq("code", code);
    cleanup();
    const msg = e instanceof Error ? e.message : String(e);
    useJam.setState({ error: msg, connecting: false });
    throw e;
  }
}

// Guest: join an existing Jam by 6-character code or link.
export async function joinJam(raw: string): Promise<string> {
  if (!canSignIn) throw new Error("Accounts aren’t set up");
  const me = useAccount.getState().user;
  if (!me) throw new Error("Sign in to join a Jam");
  const code = parseJamCode(raw);
  if (!code) throw new Error("Enter a 6-character Jam code");
  if (useJam.getState().connecting) throw new Error("A Jam is already connecting");
  if (useJam.getState().code === code) return code;
  if (useJam.getState().code) await leaveJam();

  useJam.setState({ connecting: true, error: undefined });
  let joined = false;
  try {
    const backend = await jamBackend();
    if (useAccount.getState().user?.id !== backend.accountId) throw new Error("Account changed");
    roomBackend = backend;
    const prof = currentProfile();
    const result = await backend.client.rpc("join_jam", { room: code, display_name: prof.name }).single();
    if (result.error) throw new Error(result.error.message);
    joined = true;
    const jam = result.data as { host_id: string; state: JamState };
    const channel = backend.client.channel(`jam:${code}`, { config: { private: true, presence: { key: backend.userId }, broadcast: { self: false, ack: true } } });
    ch = channel;
    lastHostBeat = Date.now();

    // A database echo can arrive after a newer broadcast, including while joining.
    const acceptState = (state?: JamState) => {
      if (ch !== channel || !state || !Array.isArray(state.queue) || !Number.isFinite(state.updatedAt)) return;
      lastHostBeat = Date.now();
      const previous = useJam.getState().state;
      if (!previous || state.updatedAt > previous.updatedAt) useJam.setState({ state });
    };
    channel
      .on("presence", { event: "sync" }, () => syncPresenceMembers(jam.host_id))
      .on("presence", { event: "leave" }, ({ leftPresences }) => {
        if (ch !== channel) return;
        syncPresenceMembers(jam.host_id);
        for (const p of leftPresences as unknown as JamMember[]) {
          if (p?.user_id === jam.host_id) {
            cleanup();
            notify({ text: "Jam Ended", detail: "The host left the Jam" });
            return;
          }
        }
      })
      .on("broadcast", { event: "meter" }, ({ payload }) => {
        if (ch !== channel || !label(payload?.track) || !Array.isArray(payload.levels) || payload.levels.length !== 6
          || !payload.levels.every((v: number) => Number.isInteger(v) && v >= 0 && v <= 255)) return;
        guestMeter = { track: payload.track, levels: payload.levels.map((v: number) => v / 255), at: performance.now() };
      })
      .on("broadcast", { event: "state" }, ({ payload }) => {
        acceptState(payload as JamState);
      })
      .on("broadcast", { event: "notice" }, ({ payload }) => {
        const n = payload as { title: string; detail?: string };
        notify({ text: n.title, detail: n.detail });
      })
      .on("broadcast", { event: "kick" }, ({ payload }) => {
        if (ch !== channel || payload?.user_id !== backend.userId) return;
        // Only the host's kick_jam_member drops this row, so a kick from anyone else is ignored.
        void backend.client.from("jam_members").select("user_id").eq("code", code).eq("user_id", backend.userId).maybeSingle().then(({ data, error }) => {
          if (ch !== channel || error || data) return;
          cleanup();
          notify({ text: "Removed from the Jam", detail: "The host removed you" });
        });
      })
      .on("broadcast", { event: "ended" }, ({ payload }) => {
        if (ch !== channel) return;
        const reason = (payload as { reason?: string })?.reason || "The host ended the Jam";
        cleanup();
        notify({ text: "Jam Ended", detail: reason });
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "jams", filter: `code=eq.${code}` }, (payload) => {
        if (ch !== channel) return;
        const row = payload.new as { ended_at?: string | null; heartbeat_at?: string; state?: JamState };
        if (row.ended_at) {
          cleanup();
          notify({ text: "Jam Ended", detail: "The host ended the Jam" });
          return;
        }
        lastHostBeat = Date.now();
        acceptState(row.state);
      });
    acceptState(jam.state);
    await connectRoom(channel, prof);
    if (useAccount.getState().user?.id !== backend.accountId) throw new Error("Account changed");
    if (ch !== channel) throw new Error("The Jam ended while joining");
    setJamPlayback({ select: track => void jamAdd(track, false, true), skip: jamSkip, toggle: jamToggle });
    useJam.setState({ code, role: "guest", hostId: jam.host_id, connecting: false });
    syncPresenceMembers(jam.host_id);

    // 90 s host timeout watchdog.
    watchdogTimer = window.setInterval(() => {
      if (Date.now() - lastHostBeat > 90_000) {
        cleanup();
        notify({ text: "Jam Ended", detail: "Lost connection to the host" });
      }
    }, 15_000);

    notify({ text: "Joined Jam", detail: `Listening with code ${code}` });
    return code;
  } catch (e) {
    if (joined && roomBackend) await roomBackend.client.from("jam_members").delete().eq("code", code).eq("user_id", roomBackend.userId);
    cleanup();
    const msg = e instanceof Error ? e.message : String(e);
    useJam.setState({ error: msg, connecting: false });
    throw e;
  }
}

export async function leaveJam() {
  const { code, role } = useJam.getState();
  const backend = roomBackend;
  if (!code || !backend) return;
  ending = true;
  try {
    if (role === "host") {
      await ch?.send({ type: "broadcast", event: "ended", payload: { reason: "The host ended the Jam" } }).catch(() => {});
      await backend.client.from("jams").update({ ended_at: new Date().toISOString() }).eq("code", code);
      void withdrawJamInvites(code);
      notify({ text: "Jam Ended" });
    } else {
      await backend.client.from("jam_members").delete().eq("code", code).eq("user_id", backend.userId);
      notify({ text: "Left Jam" });
    }
  } finally {
    cleanup();
    ending = false;
  }
}

export const jamSelf = () => roomBackend?.userId;
// Host: remove someone. The server checks it's the host and keeps them out for the rest of this Jam.
export async function jamKick(userId: string) {
  const { code, role } = useJam.getState();
  if (role !== "host" || !ch || !code || !roomBackend) return;
  const { error } = await roomBackend.client.rpc("kick_jam_member", { room: code, member: userId });
  if (error) return notify({ text: "Couldn’t remove them", detail: error.message, warn: true });
  kicked.add(userId);
  void ch?.send({ type: "broadcast", event: "kick", payload: { user_id: userId } });
}

// Shared queue actions (work for both host and guests).
export async function jamAdd(track: Track, soon = false, playNow = false) {
  const { code, role } = useJam.getState();
  if (!code) return;
  const me = currentProfile();
  let shared: JamTrack = { ...slimTrack(track), by: { id: me.user_id, name: me.name, handle: me.handle } };
  // Local files travel as 24-hour signed links (Mixtape §17).
  if (track.file && !/^https?:\/\//.test(track.file)) {
    try {
      const backend = roomBackend;
      if (!backend) throw new Error("The Jam has ended");
      const path = `${backend.userId}/${crypto.randomUUID()}`;
      const bucket = backend.client.storage.from("jam-audio");
      const upload = await bucket.upload(path, await songBytes(track), { contentType: "application/octet-stream" });
      if (upload.error) throw new Error(upload.error.message);
      const signed = await bucket.createSignedUrl(path, 86_400);
      if (signed.error) throw new Error(signed.error.message);
      if (roomBackend !== backend || useJam.getState().code !== code) return;
      shared = { ...shared, file: signed.data.signedUrl };
    } catch (e) {
      notify({ text: "Couldn’t share this file", detail: e instanceof Error ? e.message : undefined, warn: true });
      return;
    }
  }
  if (role === "host") {
    applyGuestCmd({ type: "add", track: shared, soon, playNow, from: me.name });
  } else {
    const sent = await ch?.send({ type: "broadcast", event: "cmd", payload: { type: "add", track: shared, soon, playNow, from: me.name } satisfies JamCmd }).catch(() => "error");
    if (sent !== "ok") return notify({ text: "Couldn’t send the song to the host", warn: true });
    notify({ text: playNow ? "Requested playback" : "Added to Jam", detail: track.title });
  }
}

export function jamRemove(index: number) {
  const { code, role } = useJam.getState();
  if (!code) return;
  const from = currentProfile().name;
  if (role === "host") applyGuestCmd({ type: "remove", index, from });
  else void ch?.send({ type: "broadcast", event: "cmd", payload: { type: "remove", index, from } satisfies JamCmd });
}

export function jamMove(fromIndex: number, toIndex: number) {
  const { code, role } = useJam.getState();
  if (!code) return;
  const from = currentProfile().name;
  if (role === "host") applyGuestCmd({ type: "move", fromIndex, toIndex, from });
  else void ch?.send({ type: "broadcast", event: "cmd", payload: { type: "move", fromIndex, toIndex, from } satisfies JamCmd });
}

export function jamSkip(dir: "next" | "prev") {
  const { code, role } = useJam.getState();
  if (!code) return;
  const from = currentProfile().name;
  if (role === "host") applyGuestCmd({ type: "skip", dir, from });
  else void ch?.send({ type: "broadcast", event: "cmd", payload: { type: "skip", dir, from } satisfies JamCmd });
}

export function jamJump(index: number) {
  const { code, role } = useJam.getState();
  if (!code) return;
  const from = currentProfile().name;
  if (role === "host") applyGuestCmd({ type: "jump", index, from });
  else void ch?.send({ type: "broadcast", event: "cmd", payload: { type: "jump", index, from } satisfies JamCmd });
}

export function jamToggle() {
  const { code, role } = useJam.getState();
  if (!code) return;
  const from = currentProfile().name;
  if (role === "host") applyGuestCmd({ type: "toggle", from });
  else void ch?.send({ type: "broadcast", event: "cmd", payload: { type: "toggle", from } satisfies JamCmd });
}

export function jamLike(track: Track) {
  toggleLike(track);
}

// End or leave Jam cleanly on sign-out or window close.
useAccount.subscribe((s, was) => {
  if (was.user && was.user.id !== s.user?.id && useJam.getState().code) void leaveJam();
});
addEventListener("beforeunload", () => {
  const { code, role } = useJam.getState();
  if (code && role === "host") void leaveJam();
});
