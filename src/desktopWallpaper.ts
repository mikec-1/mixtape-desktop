import { emitTo, listen } from "@tauri-apps/api/event";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { useAccount } from "./account";
import { t } from "./i18n";
import { lyricsNow, subscribeLyrics, useMine, useTiming } from "./lyrics";
import { audioElements, calm, desktopClock, notify, onSysCalm, subscribeAudio, useSettings, useStore } from "./store";
import { art, type Track } from "./yt";
import { sameScene, wallpaperFrame, type Frame, type Scene, type Update } from "./wallpaperState";

const label = "wallpaper";
export async function startWallpaper() {
  let source: Track | undefined, sceneData: Scene | undefined;
  let last: Frame | undefined, sent: Frame | undefined, owner = "", seq = 0, stamp = 0;
  let ready = false, visible = true, wanted = false, failed = false;
  // Serialize destruction with creation, even for quick off/on and account switches.
  let work = Promise.resolve();
  function open(show: boolean) {
    if (wanted === show) return;
    wanted = show;
    ready = false;
    visible = true;
    sent = undefined;
    work = work.then(async () => {
      const existing = await WebviewWindow.getByLabel(label);
      if (!show) return existing?.destroy();
      if (!wanted) return;
      if (existing) return emitTo(label, "wallpaper-sync");
      const win = new WebviewWindow(label, { url: "/", title: "Mixtape", visible: false, focus: false, focusable: false,
        decorations: false, resizable: false, shadow: false, skipTaskbar: true, dragDropEnabled: false });
      await new Promise<void>((resolve, reject) => {
        void win.once("tauri://created", () => resolve());
        void win.once("tauri://error", e => reject(e.payload));
      });
    }).catch(fail);
  }
  function fail(error: unknown) {
    console.warn("Live Wallpaper", error);
    if (!failed) notify({ text: t("settings.wallpaperError"), warn: true });
    failed = true;
    open(false);
  }
  function update(force = false) {
    const id = useAccount.getState().user?.id ?? "local";
    const enabled = useSettings.getState().wallpaperFor.includes(id);
    if (owner !== id || !enabled) {
      owner = id;
      failed = false;
      last = source = sceneData = undefined;
      open(false);
    }
    if (!enabled || failed) return;
    const { queue, index, loading, error } = useStore.getState(), track = queue[index];
    const clock = { ...desktopClock(), calm: calm() };
    // Resolving the cover and hashing timed lyrics is expensive on every audio tick.
    if (track !== source || !sceneData || force) {
      source = track;
      const coverOnly = useSettings.getState().wallpaperLyricsOff.includes(id);
      const lyrics = track && !coverOnly ? lyricsNow(track) : undefined;
      sceneData = track && {
        coverOnly, id: track.id, title: track.title, artist: track.artists.map(a => a.name).join(", "),
        cover: art(track.thumb, 3000), fallback: art(track.thumb, 1920), lines: lyrics?.synced && !lyrics.instrumental ? lyrics.lines : undefined,
      };
    }
    last = wallpaperFrame(last, clock, loading || (!!error && clock.paused), sceneData);
    open(!!last);
    if (!last || !ready) return;
    const { scene, ...tick } = last, now = performance.now();
    const full = force || !sent || sent.generation !== last.generation || !sameScene(sent.scene, scene);
    // Visibility can lag behind Show Desktop. Only suppress clock ticks, never a track
    // change, a new set of lyrics, or the transition to/from pause.
    if (!full && sent && sent.paused === last.paused && sent.rate === last.rate && sent.calm === last.calm) {
      if (!visible || scene.coverOnly) return;
      const elapsed = (now - stamp) / 1000;
      const drift = last.time - sent.time - (last.paused ? 0 : elapsed * last.rate);
      if (Math.abs(drift) < .08 && (last.paused || elapsed < .6)) return;
    }
    sent = last;
    stamp = now;
    void emitTo<Update>(label, "wallpaper-frame", { ...tick, seq: ++seq, scene: full ? scene : undefined }).catch(console.warn);
  }
  await listen<boolean>("wallpaper-ready", e => {
    if (!wanted) return;
    ready = true;
    visible = e.payload;
    if (visible) update(true);
  });
  await listen<string>("wallpaper-error", e => fail(e.payload));
  // A main-page reload can leave a child from the previous session around.
  await (await WebviewWindow.getByLabel(label))?.destroy();
  let scheduled = false;
  const refresh = () => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => { scheduled = false; update(); });
  };
  const refreshScene = () => { sceneData = undefined; refresh(); };
  useSettings.subscribe(refreshScene);
  subscribeLyrics(refreshScene);
  useMine.subscribe(refreshScene);
  useTiming.subscribe(refreshScene);
  for (const deck of audioElements) deck.addEventListener("ended", refresh);
  useAccount.subscribe(refresh);
  useStore.subscribe(refresh);
  subscribeAudio(refresh);
  onSysCalm(refresh);
  update();
}
