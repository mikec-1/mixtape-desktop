import type { RealtimeChannel } from "@supabase/supabase-js";
import { create } from "zustand";
import { canSignIn, jamLink, useAccount } from "./account";
import { t as tr } from "./i18n";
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
export type JamState = { queue: JamTrack[]; index: number; playing: boolean; position: number; duration: number; updatedAt: number; receivedAt?: number; current?: JamTrack; speed?: number; wave?: number[] };

export const jamCurrent = (state?: JamState) => state?.current ?? state?.queue[state.index];

type JamCmd =
  | { type: "add"; track: JamTrack; soon?: boolean; playNow?: boolean; from: string; fromId?: string }
  | { type: "remove"; index: number; trackId?: string; from: string; fromId?: string }
  | { type: "move"; fromIndex: number; toIndex: number; trackId?: string; from: string; fromId?: string }
  | { type: "skip"; dir: "next" | "prev"; from: string; fromId?: string }
  | { type: "jump"; index: number; trackId?: string; from: string; fromId?: string }
  | { type: "toggle"; from: string; fromId?: string };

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

// A guest playing along follows the host's song and place using monotonic receipt time so device clock skew doesn't drift.
export const hostAt = (st: JamState) => {
  const elapsed = st.receivedAt !== undefined ? Math.max(0, performance.now() - st.receivedAt) / 1000 : Math.max(0, Date.now() - st.updatedAt) / 1000;
  return st.position + (st.playing ? elapsed * (st.speed ?? 1) : 0);
};
function follow() {
  const { role, here, state } = useJam.getState();
  if (role !== "guest" || !state) return;
  if (here === undefined) return pause(); // nothing plays, here or along, until they've picked a device
  if (here === false) return showAlong(jamCurrent(state), state.position, state.playing, state.duration, state.updatedAt, state.speed ?? 1);
  void playAlong(jamCurrent(state), hostAt(state), state.playing, state.speed ?? 1)?.then(() => { const st = useJam.getState().state; if (st && useJam.getState().here === true) void playAlong(jamCurrent(st), hostAt(st), st.playing, st.speed ?? 1); }); // the load took a moment: catch up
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
const catalogId = /^(?:[\w-]{11}|sp:[a-zA-Z0-9]{22}|dz:\d+|am:\d+|sc:\d+)$/;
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
const validTrack = (t: unknown): t is JamTrack => {
  if (!t || typeof t !== "object") return false;
  const x = t as JamTrack;
  if (!label(x.id) || !label(x.title) || !Array.isArray(x.artists) || x.artists.length > 64 || !x.artists.every(a => a && label(a.name))) return false;
  return x.file !== undefined ? signedAudio(x.file) && /^jam-file:[a-f0-9-]{36}$/.test(x.id) : catalogId.test(x.id);
};
function sanitizeState(raw: unknown): JamState | undefined {
  if (!raw || typeof raw !== "object") return;
  const s = raw as JamState;
  if (!Array.isArray(s.queue) || !Number.isFinite(s.updatedAt)) return;
  const rawQueue = s.queue.slice(0, 120);
  const queue: JamTrack[] = [];
  let remapped = -1;
  for (let i = 0; i < rawQueue.length; i++) {
    const t = rawQueue[i];
    if (!validTrack(t)) continue;
    if (i === s.index) remapped = queue.length;
    queue.push(slimTrack(t));
  }
  const index = remapped >= 0 ? remapped : Number.isInteger(s.index) && s.index >= 0 ? Math.min(s.index, Math.max(0, queue.length - 1)) : 0;
  const rawCurrent = s.current ?? (Number.isInteger(s.index) ? s.queue[s.index] : undefined);
  const current = rawCurrent && validTrack(rawCurrent) ? slimTrack(rawCurrent) : undefined;
  const speed = typeof s.speed === "number" && Number.isFinite(s.speed) ? Math.min(4, Math.max(0.25, s.speed)) : 1;
  const position = typeof s.position === "number" && Number.isFinite(s.position) && s.position >= 0 ? s.position : 0;
  const duration = typeof s.duration === "number" && Number.isFinite(s.duration) && s.duration >= 0 ? s.duration : 0;
  const wave = Array.isArray(s.wave) && s.wave.length <= 120 && s.wave.every(v => typeof v === "number" && Number.isFinite(v)) ? s.wave : undefined;
  return { queue, index, ...(current && { current }), playing: !!s.playing, position, duration, speed, ...(wave && { wave }), updatedAt: s.updatedAt, receivedAt: performance.now() };
}

let ch: RealtimeChannel | undefined;
let roomBackend: JamBackend | undefined;
let heartbeatTimer = 0;
let watchdogTimer = 0;
let driftTimer = 0;
let broadcastTimer = 0;
let dbSyncTimer = 0;
let lastHostBeat = 0;
const kicked = new Set<string>(); // removed by the host, so their leaving doesn't pause the Jam
const uploadedAudio: string[] = [];
let unsubStore: (() => void) | undefined;
let unsubAudio: (() => void) | undefined;
let unsubWake: (() => void) | undefined;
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
  const start = st.index >= 120 ? Math.max(0, st.index - 20) : 0;
  return {
    queue: st.queue.slice(start, start + 120).map((t) => slimTrack(t as JamTrack)),
    index: Math.max(0, st.index - start),
    ...(st.queue[st.index] && { current: slimTrack(st.queue[st.index]) }),
    playing: !a.paused && !!st.queue[st.index],
    position: a.time,
    speed: useSettings.getState().speed,
    duration: Number.isFinite(a.duration) ? Math.round(a.duration) : 0,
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
  kicked.clear();
  clearInterval(heartbeatTimer);
  clearInterval(watchdogTimer);
  clearInterval(driftTimer);
  clearTimeout(broadcastTimer);
  clearTimeout(dbSyncTimer);
  heartbeatTimer = watchdogTimer = driftTimer = broadcastTimer = dbSyncTimer = 0;
  unsubStore?.();
  unsubAudio?.();
  unsubWake?.();
  unsubStore = unsubAudio = unsubWake = undefined;
  const old = ch;
  const backend = roomBackend;
  const files = uploadedAudio.splice(0);
  roomBackend = undefined;
  ch = undefined;
  if (files.length && backend) void backend.client.storage.from("jam-audio").remove(files).catch(() => {});
  if (old && backend) void backend.client.removeChannel(old).catch(() => {});
  useJam.setState({ code: undefined, role: undefined, hostId: undefined, members: [], state: undefined, connecting: false, error: undefined, here: undefined });
}

async function connectRoom(channel: RealtimeChannel, person: JamMember) {
  await new Promise<void>((resolve, reject) => {
    channel.subscribe((status, error) => {
      if (status === "SUBSCRIBED") {
        void channel.track(person).then(result => result === "ok" ? resolve() : reject(new Error(tr("jam.errPresence"))), reject);
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        reject(error ?? new Error(tr("jam.errChannel")));
      }
    });
  });
}

function syncPresenceMembers(hostId: string) {
  if (!ch) return;
  const pres = ch.presenceState<JamMember>();
  const map = new Map<string, JamMember>();
  for (const [key, list] of Object.entries(pres)) {
    for (const m of list) {
      if (m?.user_id === key) map.set(m.user_id, { ...m, host: m.user_id === hostId });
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

async function applyGuestCmd(cmd: JamCmd, fromChannel = false) {
  if (!cmd || !label(cmd.from)) return;
  if (fromChannel) {
    if (!cmd.fromId || kicked.has(cmd.fromId)) return;
    if (!useJam.getState().members.some(m => m.user_id === cmd.fromId)) {
      const code = useJam.getState().code;
      if (!code || !roomBackend) return;
      const { data } = await roomBackend.client.from("jam_members").select("user_id").eq("code", code).eq("user_id", cmd.fromId).maybeSingle();
      if (!data || kicked.has(cmd.fromId)) return;
    }
  }
  const st = useStore.getState();
  if (cmd.type === "add") {
    const t = cmd.track;
    if (!validTrack(t)) return;
    if (st.queue.length >= 120) {
      const title = tr("jam.queueFull"), msg = tr("jam.queueFullDetail");
      if (!fromChannel) notify({ text: title, detail: msg, warn: true });
      else void ch?.send({ type: "broadcast", event: "notice", payload: { title, detail: msg } });
      return;
    }
    const track = slimTrack(t);
    if (!st.queue.length) play([track], 0);
    else {
      enqueue([track], cmd.playNow === true || !!cmd.soon, true);
      if (cmd.playNow === true && useStore.getState().queue[st.index + 1] === track) jump(st.index + 1);
    }
    notify({ text: cmd.playNow ? tr("jam.memberPlayedNow", { name: cmd.from }) : tr("jam.memberAdded", { name: cmd.from }), detail: cmd.track.title });
  } else if (cmd.type === "remove") {
    if (Number.isInteger(cmd.index) && cmd.index >= 0 && cmd.index < st.queue.length && cmd.index !== st.index && (!cmd.trackId || st.queue[cmd.index]?.id === cmd.trackId)) {
      removeFromQueue(cmd.index);
    }
  } else if (cmd.type === "move") {
    if (Number.isInteger(cmd.fromIndex) && Number.isInteger(cmd.toIndex) && cmd.fromIndex !== cmd.toIndex && cmd.fromIndex !== st.index && cmd.toIndex !== st.index && cmd.fromIndex >= 0 && cmd.toIndex >= 0 && cmd.fromIndex < st.queue.length && cmd.toIndex < st.queue.length && (!cmd.trackId || st.queue[cmd.fromIndex]?.id === cmd.trackId)) {
      moveInQueue(cmd.fromIndex, cmd.toIndex);
    }
  } else if (cmd.type === "skip") {
    if (cmd.dir === "next") next();
    else if (cmd.dir === "prev") prev();
  } else if (cmd.type === "jump") {
    if (Number.isInteger(cmd.index) && cmd.index >= 0 && cmd.index < st.queue.length && (!cmd.trackId || st.queue[cmd.index]?.id === cmd.trackId)) {
      jump(cmd.index);
    }
  } else if (cmd.type === "toggle") {
    toggle();
  }
  pushHostState(true);
}

// Host: start a new Jam session.
export async function startJam(): Promise<string> {
  if (!canSignIn) throw new Error(tr("jam.errNoAccounts"));
  const me = useAccount.getState().user;
  if (!me) throw new Error(tr("jam.errSignInStart"));
  if (useJam.getState().code) return useJam.getState().code!;
  if (useJam.getState().connecting) throw new Error(tr("jam.errAlreadyConnecting"));

  useJam.setState({ connecting: true, error: undefined });
  const code = makeCode();
  let created = false;
  try {
    const snap = hostSnapshot();
    const backend = await jamBackend();
    if (useAccount.getState().user?.id !== backend.accountId) throw new Error(tr("jam.errAccountChanged"));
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
          if (p?.user_id && p.user_id !== hostId) notify({ text: tr("jam.memberJoined", { name: p.name }) });
        }
        pushHostState(true);
      })
      .on("presence", { event: "leave" }, ({ leftPresences }) => {
        syncPresenceMembers(hostId);
        if (ending) return;
        const present = channel.presenceState<JamMember>();
        for (const p of leftPresences as unknown as JamMember[]) {
          if (p?.user_id && p.user_id !== hostId && !present[p.user_id]?.length && !kicked.delete(p.user_id)) {
            const wasPaused = audioSnapshot().paused;
            if (!wasPaused) pause();
            const msg = wasPaused ? tr("jam.memberLeft", { name: p.name }) : tr("jam.memberLeftPaused", { name: p.name });
            const title = wasPaused ? tr("jam.leftTitle") : tr("jam.pausedTitle");
            notify({ text: title, detail: msg });
            void channel.send({ type: "broadcast", event: "notice", payload: { title, detail: msg } });
            pushHostState(true);
          }
        }
      })
      .on("broadcast", { event: "cmd" }, ({ payload }) => void applyGuestCmd(payload as JamCmd, true));
    await connectRoom(channel, prof);
    if (useAccount.getState().user?.id !== backend.accountId) throw new Error(tr("jam.errAccountChanged"));
    setJamPlayback("host");
    useJam.setState({ code, role: "host", hostId, state: snap, connecting: false });
    void import("./stats").then((s) => s.track("jam_host"));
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
    // Keep guest clocks aligned after a seek, pause, duration resolve, or playback speed change.
    let last = audioSnapshot(), sampledAt = performance.now(), lastSpeed = useSettings.getState().speed;
    unsubAudio = subscribeAudio(() => {
      const current = audioSnapshot(), now = performance.now(), speed = useSettings.getState().speed;
      const expected = last.time + (last.paused ? 0 : (now - sampledAt) / 1000 * lastSpeed);
      if (current.paused !== last.paused || Math.abs(current.time - expected) > 1.5 || speed !== lastSpeed || Math.round(current.duration || 0) !== Math.round(last.duration || 0)) pushHostState(true);
      last = current; sampledAt = now; lastSpeed = speed;
    });
    const hostBeat = () => {
      if (document.visibilityState === "hidden" || ch !== channel) return;
      const s = hostSnapshot();
      void backend.client.from("jams").update({ state: s, heartbeat_at: new Date().toISOString() }).eq("code", code).then(() => {});
      void channel.send({ type: "broadcast", event: "state", payload: s });
    };
    addEventListener("visibilitychange", hostBeat);
    addEventListener("online", hostBeat);
    unsubWake = () => { removeEventListener("visibilitychange", hostBeat); removeEventListener("online", hostBeat); };

    notify({ text: tr("jam.startedTitle"), detail: tr("jam.startedDetail", { code }) });
    return code;
  } catch (e) {
    if (created) await roomBackend?.client.from("jams").update({ ended_at: new Date().toISOString() }).eq("code", code).then(() => {}, () => {});
    cleanup();
    const msg = e instanceof Error ? e.message : String(e);
    useJam.setState({ error: msg, connecting: false });
    throw e;
  }
}

// Guest: join an existing Jam by 6-character code or link.
export async function joinJam(raw: string): Promise<string> {
  if (!canSignIn) throw new Error(tr("jam.errNoAccounts"));
  const me = useAccount.getState().user;
  if (!me) throw new Error(tr("jam.errSignInJoin"));
  const code = parseJamCode(raw);
  if (!code) throw new Error(tr("jam.errEnterCode"));
  if (useJam.getState().connecting) throw new Error(tr("jam.errAlreadyConnecting"));
  if (useJam.getState().code === code) return code;
  useJam.setState({ connecting: true, error: undefined });
  if (useJam.getState().code) await leaveJam();
  useJam.setState({ connecting: true, error: undefined });
  let joined = false;
  try {
    const backend = await jamBackend();
    if (useAccount.getState().user?.id !== backend.accountId) throw new Error(tr("jam.errAccountChanged"));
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
    const acceptState = (raw?: JamState) => {
      if (ch !== channel) return;
      const state = sanitizeState(raw);
      if (!state) return;
      lastHostBeat = Date.now();
      const previous = useJam.getState().state;
      if (!previous || state.updatedAt > previous.updatedAt) useJam.setState({ state });
    };
    const confirmEnded = async (title: string, detail: string) => {
      const { data } = await backend.client.from("jams").select("ended_at, heartbeat_at, state").eq("code", code).maybeSingle();
      if (ch !== channel) return;
      const stale = data?.heartbeat_at ? Date.now() - Date.parse(data.heartbeat_at) > 90_000 : false;
      if (!data || data.ended_at || stale) {
        cleanup();
        notify({ text: title, detail });
      } else if (data.state) {
        lastHostBeat = Date.now();
        acceptState(data.state as JamState);
      }
    };
    channel
      .on("presence", { event: "sync" }, () => syncPresenceMembers(jam.host_id))
      .on("presence", { event: "leave" }, ({ leftPresences }) => {
        if (ch !== channel) return;
        syncPresenceMembers(jam.host_id);
        for (const p of leftPresences as unknown as JamMember[]) {
          if (p?.user_id === jam.host_id) {
            void confirmEnded(tr("jam.endedTitle"), tr("jam.hostLeft"));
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
        if (ch !== channel || !payload || typeof payload !== "object") return;
        const n = payload as { title?: unknown; detail?: unknown };
        if (typeof n.title !== "string" || !n.title || n.title.length > 120) return;
        notify({ text: n.title, ...(typeof n.detail === "string" && n.detail.length <= 240 && { detail: n.detail }) });
      })
      .on("broadcast", { event: "kick" }, ({ payload }) => {
        if (ch !== channel || payload?.user_id !== backend.userId) return;
        // Only the host's kick_jam_member drops this row, so a kick from anyone else is ignored.
        void backend.client.from("jam_members").select("user_id").eq("code", code).eq("user_id", backend.userId).maybeSingle().then(({ data, error }) => {
          if (ch !== channel || error || data) return;
          cleanup();
          notify({ text: tr("jam.removedTitle"), detail: tr("jam.hostRemovedYou") });
        });
      })
      .on("broadcast", { event: "ended" }, ({ payload }) => {
        if (ch !== channel) return;
        const rawReason = (payload as { reason?: unknown })?.reason;
        const reason = typeof rawReason === "string" && rawReason.length <= 160 ? rawReason : tr("jam.hostEnded");
        void confirmEnded(tr("jam.endedTitle"), reason);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "jams", filter: `code=eq.${code}` }, (payload) => {
        if (ch !== channel) return;
        const row = payload.new as { ended_at?: string | null; heartbeat_at?: string; state?: JamState };
        if (row.ended_at) {
          cleanup();
          notify({ text: tr("jam.endedTitle"), detail: tr("jam.hostEnded") });
          return;
        }
        lastHostBeat = Date.now();
        acceptState(row.state);
      });
    acceptState(jam.state);
    await connectRoom(channel, prof);
    if (useAccount.getState().user?.id !== backend.accountId) throw new Error(tr("jam.errAccountChanged"));
    if (ch !== channel) throw new Error(tr("jam.errEndedWhileJoining"));
    setJamPlayback({
      select: track => void jamAdd(track, false, true),
      enqueue: (tracks, soon) => { for (const t of tracks) void jamAdd(t, soon, false); },
      skip: jamSkip,
      toggle: jamToggle,
    });
    useJam.setState({ code, role: "guest", hostId: jam.host_id, connecting: false });
    void import("./stats").then((s) => s.track("jam_join"));
    syncPresenceMembers(jam.host_id);

    // 90 s host timeout watchdog: confirm with Postgres instead of kicking immediately after tab sleep.
    watchdogTimer = window.setInterval(() => {
      if (Date.now() - lastHostBeat > 90_000) void confirmEnded(tr("jam.endedTitle"), tr("jam.lostHost"));
    }, 15_000);
    // Keep guest playback tightly aligned across stalls & wakeups.
    driftTimer = window.setInterval(() => {
      const s = useJam.getState();
      if (s.role === "guest" && s.here === true && s.state?.playing) follow();
    }, 2500);
    const guestSync = () => {
      if (document.visibilityState !== "hidden" && ch === channel) void confirmEnded(tr("jam.endedTitle"), tr("jam.hostEnded"));
    };
    addEventListener("visibilitychange", guestSync);
    addEventListener("online", guestSync);
    unsubWake = () => { removeEventListener("visibilitychange", guestSync); removeEventListener("online", guestSync); };

    notify({ text: tr("jam.joinedTitle"), detail: tr("jam.joinedDetail", { code }) });
    return code;
  } catch (e) {
    if (joined && roomBackend) await roomBackend.client.from("jam_members").delete().eq("code", code).eq("user_id", roomBackend.userId).then(() => {}, () => {});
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
      const { error } = await backend.client.rpc("end_jam", { room: code });
      if (error) {
        await backend.client.from("jams").update({ ended_at: new Date().toISOString() }).eq("code", code).then(() => {}, () => {});
        void withdrawJamInvites(code);
      }
      await ch?.send({ type: "broadcast", event: "ended", payload: { reason: tr("jam.hostEnded") } }).catch(() => {});
      notify({ text: tr("jam.endedTitle") });
    } else {
      await backend.client.from("jam_members").delete().eq("code", code).eq("user_id", backend.userId).then(() => {}, () => {});
      notify({ text: tr("jam.leftTitle") });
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
  kicked.add(userId);
  const { error } = await roomBackend.client.rpc("kick_jam_member", { room: code, member: userId });
  if (error) {
    kicked.delete(userId);
    return notify({ text: tr("jam.couldntRemove"), detail: error.message, warn: true });
  }
  void ch?.send({ type: "broadcast", event: "kick", payload: { user_id: userId } });
}

const AUDIO_MIME: Record<string, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  mp4: "audio/mp4",
  aac: "audio/aac",
  webm: "audio/webm",
  ogg: "audio/ogg",
  opus: "audio/ogg",
  flac: "audio/flac",
  wav: "audio/wav",
};
const audioMime = (path: string) => AUDIO_MIME[path.split(".").pop()?.toLowerCase() ?? ""];

// Shared queue actions (work for both host and guests).
export async function jamAdd(track: Track, soon = false, playNow = false) {
  const { code, role } = useJam.getState();
  if (!code) return;
  const me = currentProfile();
  let shared: JamTrack = { ...slimTrack(track), by: { id: me.user_id, name: me.name, handle: me.handle } };
  // Local files travel as 24-hour signed links (Mixtape §17).
  if (track.file && !/^https?:\/\//.test(track.file)) {
    try {
      const contentType = audioMime(track.file);
      if (!contentType) throw new Error(tr("jam.errUnsupportedFile"));
      const backend = roomBackend;
      if (!backend) throw new Error(tr("jam.errHasEnded"));
      const bytes = await songBytes(track);
      if (bytes.byteLength > 52_428_800) throw new Error(tr("jam.errFileTooLarge"));
      const path = `${backend.userId}/${crypto.randomUUID()}`;
      const bucket = backend.client.storage.from("jam-audio");
      const upload = await bucket.upload(path, bytes, { contentType });
      if (upload.error) throw new Error(upload.error.message);
      if (roomBackend !== backend || useJam.getState().code !== code) {
        void bucket.remove([path]).catch(() => {});
        return;
      }
      uploadedAudio.push(path);
      const signed = await bucket.createSignedUrl(path, 86_400);
      if (signed.error) throw new Error(signed.error.message);
      if (roomBackend !== backend || useJam.getState().code !== code) return;
      shared = { ...shared, file: signed.data.signedUrl };
    } catch (e) {
      notify({ text: tr("jam.couldntShareFile"), detail: e instanceof Error ? e.message : undefined, warn: true });
      return;
    }
  }
  if (role === "host") {
    void applyGuestCmd({ type: "add", track: shared, soon, playNow, from: me.name, fromId: me.user_id });
  } else {
    const sent = await ch?.send({ type: "broadcast", event: "cmd", payload: { type: "add", track: shared, soon, playNow, from: me.name, fromId: me.user_id } satisfies JamCmd }).catch(() => "error");
    if (sent !== "ok") return notify({ text: tr("jam.couldntSendSong"), warn: true });
    notify({ text: playNow ? tr("jam.requestedPlayback") : tr("jam.addedToJam"), detail: track.title });
  }
}

function sendCmd(cmd: JamCmd) {
  const { code, role } = useJam.getState();
  if (!code) return;
  const full = { ...cmd, fromId: currentProfile().user_id } satisfies JamCmd;
  if (role === "host") void applyGuestCmd(full);
  else void ch?.send({ type: "broadcast", event: "cmd", payload: full }).then((r) => {
    if (r !== "ok") notify({ text: tr("jam.couldntReachHost"), warn: true });
  }, () => notify({ text: tr("jam.couldntReachHost"), warn: true }));
}
export const jamRemove = (index: number, trackId?: string) => sendCmd({ type: "remove", index, trackId, from: currentProfile().name });
export const jamMove = (fromIndex: number, toIndex: number, trackId?: string) => sendCmd({ type: "move", fromIndex, toIndex, trackId, from: currentProfile().name });
export const jamSkip = (dir: "next" | "prev") => sendCmd({ type: "skip", dir, from: currentProfile().name });
export const jamJump = (index: number, trackId?: string) => sendCmd({ type: "jump", index, trackId, from: currentProfile().name });
export const jamToggle = () => sendCmd({ type: "toggle", from: currentProfile().name });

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
