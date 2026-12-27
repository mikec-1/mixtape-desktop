import { appendVaultTrack, notify, play, setVaultTail, useStore } from "../store";
import type { Track } from "../yt";
import { rejectedTrack, resolvePlayableSourceId, toVaultTrack, useVault } from "./engine";
import { inApp } from "../http";
import type { VaultRecord } from "./types";

export function albumOrder(records: VaultRecord[], shuffle: boolean) {
  const list = [...records];
  if (shuffle) for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

async function resolveTrack(record: VaultRecord, signal: AbortSignal) {
  const res = await useVault.getState().resolveRecording(record, { signal });
  if (!res?.choice || signal.aborted || (!inApp && res.choice.source.startsWith("sc:"))) return;
  const id = await resolvePlayableSourceId(res.choice.source);
  const t = toVaultTrack(record, res.choice, res.mode, res.verification, id);
  if (!rejectedTrack(t)) return t;
}

// Resolve in playback order and skip unavailable entries and duplicate uploads, without changing the catalogue.
export function albumReader(records: VaultRecord[], signal: AbortSignal, resolve = resolveTrack, versions?: Map<string, VaultRecord[]>) {
  const seen = new Set<string>();
  let i = 0;
  return async (): Promise<Track | undefined> => {
    while (!signal.aborted && i < records.length) {
      const primary = records[i++];
      const options = versions?.get(primary.recording) ?? [];
      for (const record of [primary, ...options.filter(r => r !== primary)]) {
        if (signal.aborted) return;
        const track = await resolve(record, signal).catch(() => undefined);
        if (!signal.aborted && track && !seen.has(track.id)) {
          seen.add(track.id);
          return track;
        }
      }
    }
  };
}

let cancel: (() => void) | undefined;
export function cancelAlbum() { cancel?.(); }

export async function playAlbum(records: VaultRecord[], shuffle = false, versions?: Map<string, VaultRecord[]>) {
  cancelAlbum();
  if (!records.length) return;
  useVault.getState().selectRecording(null);
  const controller = new AbortController();
  const { signal } = controller;
  const source = "vault:album:" + crypto.randomUUID();
  const read = albumReader(albumOrder(records, shuffle), signal, resolveTrack, versions);
  const mode = useVault.getState().mode;
  let started = false;
  const offMode = useVault.subscribe(s => { if (s.mode !== mode) stop(); });
  const off = useStore.subscribe((s, old) => {
    if (s.source !== source && (started || s.source !== old.source || s.index !== old.index)) stop();
    else if (started && (s.index !== old.index || s.queue.length < old.queue.length)) void fill();
  });
  function stop() {
    if (signal.aborted) return;
    controller.abort();
    off();
    offMode();
    setVaultTail();
    cancel = undefined;
  }
  cancel = stop;
  let pending: Promise<void> | undefined;
  function more() {
    pending ??= read().then(t => {
      if (signal.aborted) return;
      if (!t) return stop();
      appendVaultTrack(source, t);
    }).finally(() => { pending = undefined; });
    return pending;
  }
  async function fill() {
    while (!signal.aborted) {
      const { queue, index } = useStore.getState();
      if (queue.length - index > 3) break;
      await more();
    }
  }
  notify({ text: "Finding unreleased tracks…" });
  const first = await read();
  if (signal.aborted) return;
  if (!first) {
    stop();
    notify({ text: "No playable uploads found", warn: true });
    return;
  }
  void play([first], 0, source, false);
  if (signal.aborted || useStore.getState().source !== source) return stop();
  started = true;
  setVaultTail({ source, next: more });
  void fill();
}
