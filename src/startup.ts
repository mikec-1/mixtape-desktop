import { defaultWindowIcon } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { Image } from "@tauri-apps/api/image";
import { Menu } from "@tauri-apps/api/menu";
import { resolveResource } from "@tauri-apps/api/path";
import { TrayIcon } from "@tauri-apps/api/tray";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { getCurrentWindow, monitorFromPoint, PhysicalPosition, type PhysicalSize } from "@tauri-apps/api/window";
import { useAccount } from "./account";
import { getLang, subscribeLang, t } from "./i18n";
import { lyricPart } from "./lyrics";
import { audioSnapshot, cycleRepeat, onSysCalm, fillUpNext, next, prev, follower, calm, LOGO, subscribeAudio, toggle, likedAs, toggleLike, toggleMini, toggleShuffle, useLibrary, useSettings, useStore, setWindowActive } from "./store";

// Settings → Startup, for the main window. Opened at login the window starts hidden (lib.rs), and shows
// unless you'd rather it stayed in the background. Close to Tray hides the window on close, and keeps
// the menu-bar (or tray) icon, with the menu bar player and a menu like the Music app's Dock menu.
const win = getCurrentWindow();
if (!(await win.isVisible()) && !useSettings.getState().loginHidden) void win.show();

// A new version, looked for immediately on every launch, when back online, and every 6 hours after (update.ts). Not in dev, which has no release to compare.
if (!import.meta.env.DEV) {
  let checked = false;
  const look = () => void import("./update").then((u) => u.checkForUpdate()).then(() => { checked = true; }, () => {});
  look();
  addEventListener("online", () => { if (!checked) void look(); });
  setInterval(look, 6 * 3600_000);
  void import("./update").then((u) => u.sayUpdated());
}

const show = () => void win.show().then(() => win.setFocus());
const isMac = /Mac/.test(navigator.userAgent);

// The menu, as it should look right now. key says when it needs remaking.
function now() {
  const { queue, index, shuffle, repeat } = useStore.getState();
  const t = queue[index];
  const liked = !!t && !!likedAs(t);
  const paused = audioSnapshot().paused; // a Jam on the host's device runs on the host's clock
  return { t, liked, shuffle, repeat, paused, key: [t?.id, liked, shuffle, repeat, paused, getLang()].join() };
}
function menu({ t: track, liked, shuffle, repeat, paused }: ReturnType<typeof now>) {
  const mode = repeat === "one" ? t("common.repeatModeOne") : repeat === "all" ? t("common.repeatModeAll") : t("common.repeatModeOff");
  return Menu.new({
    items: [
      ...(track
        ? [
            { text: track.title, enabled: false },
            { text: track.artists.map((a) => a.name).join(", "), enabled: false },
            { text: liked ? t("common.removeFromLiked") : t("common.addToLiked"), action: () => void toggleLike(track) },
            { item: "Separator" as const },
          ]
        : []),
      { text: paused ? t("common.play") : t("common.pause"), action: () => void toggle() },
      { text: t("common.next"), action: next },
      { text: t("common.previous"), action: prev },
      { item: "Separator" },
      { text: t("common.shuffle"), checked: !!shuffle, action: () => void toggleShuffle() },
      { text: t("tray.repeatStatus", { mode }), action: cycleRepeat },
      { item: "Separator" },
      { text: t("common.miniPlayer"), action: () => void toggleMini() },
      { text: t("tray.showMixtape"), action: show },
      { text: t("settings.checkUpdates"), action: () => { show(); void import("./update").then((u) => u.checkForUpdateAndNotify()); } },
      { item: "Separator" },
      { text: t("tray.quitMixtape"), action: () => void win.destroy() }, // lib.rs exits once main is gone
    ],
  });
}

// While something plays, the logo's six bars in the menu bar move with the music (bass on the left, treble
// on the right), rising out of the logo when it starts and settling back into it on a pause, or holding still
// with Reduce Motion (Settings → Appearance). Drawn where the logo's are (icons/tray.png), black on clear: a template image the menu bar colours.
let trayCanvas: OffscreenCanvas | undefined, trayCtx: OffscreenCanvasRenderingContext2D | null | undefined;
const draw = (levels: number[]) => {
  if (!trayCanvas) {
    trayCanvas = new OffscreenCanvas(44, 44);
    trayCtx = trayCanvas.getContext("2d");
  }
  const c = trayCanvas, g = trayCtx!;
  g.clearRect(0, 0, 44, 44);
  for (let i = 0; i < levels.length; i++) {
    const h = 4.2 + 35.8 * levels[i];
    g.beginPath();
    g.roundRect(2.28 + i * 7.05, 22 - h / 2, 4.2, h, 2.1);
    g.fill();
  }
  return c;
};

// What shows beside the icon (Mac only): the song, or the line being sung while it plays (paused, the song). Nothing while
// the notch player is on, which already shows both a moment's glance away; the icon still opens the player and search.
function title(paused: boolean) {
  const { queue, index } = useStore.getState(), t = queue[index], { menuBar: mode, notchFor } = useSettings.getState();
  if (!isMac || !t || (mode !== "song" && mode !== "lyrics") || notchFor.includes(useAccount.getState().user?.id ?? "local")) return "";
  const line = mode === "lyrics" && !paused && lyricPart(34); // a long line comes in parts as it's sung, never cut off
  if (line) return line;
  const text = `${t.title} · ${t.artists.map((a) => a.name).join(", ")}`;
  return text.length > 36 ? `${text.slice(0, 35).trimEnd()}…` : text;
}

// The menu bar player (bar.tsx): a click on the icon opens it under the icon (above it, in a taskbar at the
// bottom of the screen), and it hides when you click anywhere else. Made once, hidden, so it opens at once.
let bar: WebviewWindow | undefined;
let hid = 0;
async function pop({ position: p, size }: { position: PhysicalPosition; size: PhysicalSize }) {
  // The click that hid it (by taking its focus away) shouldn't open it again.
  if (!bar || Date.now() - hid < 300) return;
  if (await bar.isVisible()) return setWindowActive("bar", false), void bar.hide();
  const m = await monitorFromPoint(p.x, p.y), k = m?.scaleFactor ?? 1, area = m?.workArea ?? { position: p, size };
  const w = 340 * k, h = (await bar.outerSize()).height, gap = 6 * k; // it sizes itself to fit (bar.tsx fit)
  const x = Math.min(Math.max(p.x + size.width / 2 - w / 2, area.position.x + gap), area.position.x + area.size.width - w - gap);
  const y = p.y < area.position.y + area.size.height / 2 ? p.y + size.height + gap : p.y - h - gap;
  await bar.setPosition(new PhysicalPosition(Math.round(x), Math.round(y)));
  setWindowActive("bar", true);
  await bar.show();
}

let tray: Promise<TrayIcon | undefined> | undefined;
let stop: (() => void) | undefined;
let trayGen = 0;
async function makeTray(player: boolean, gen: number) {
  let state = now();
  // On a Mac, a black-and-white template icon, so it matches the other menu-bar icons in light and dark.
  const icon = isMac ? await Image.fromPath(await resolveResource("icons/tray.png")) : ((await defaultWindowIcon()) ?? undefined);
  if (gen !== trayGen) return undefined;
  // A page reload (Show the Welcome Again, Try Again, or a dev reload) loses this code but not the icon, which then
  // sits frozen and deaf to clicks; so the one left over is taken away first, and its player window reused.
  await TrayIcon.removeById("mixtape").catch(() => {});
  if (gen !== trayGen) return undefined;
  let shown = await menu(state);
  if (gen !== trayGen) return void shown.close(), undefined;
  // A left click opens the player (on a Mac as the button goes down, like the menu bar's own), a right click the
  // menu. With the player off, any click opens the menu.
  const made = await TrayIcon.new({
    id: "mixtape", icon, iconAsTemplate: isMac, tooltip: "Mixtape", menu: shown, showMenuOnLeftClick: !player,
    action: (e) => player && e.type === "Click" && e.button === "Left" && e.buttonState === (isMac ? "Down" : "Up") && void pop(e.rect),
  });
  if (gen !== trayGen) return void shown.close(), void made.close(), undefined;
  if (player) bar = (await WebviewWindow.getByLabel("bar")) ?? new WebviewWindow("bar", { title: "Mixtape", url: "/", visible: false, focus: false, width: 340, height: 548, resizable: false, decorations: false, transparent: true, alwaysOnTop: true, skipTaskbar: true, shadow: true });
  if (gen !== trayGen) return void shown.close(), void made.close(), void bar?.close(), (bar = undefined), undefined;
  const offBlur = bar?.onFocusChanged(({ payload }) => !payload && ((hid = Date.now()), setWindowActive("bar", false), void bar?.hide()));
  // Up to 20 a second, each frame drawn here and shown by lib.rs's dance (Tauri's set_icon stuttered and lost
  // clicks), and only when a bar moves a pixel, so the icon is left alone to take clicks as much as it can.
  let said = "", dance: ReturnType<typeof setInterval> | undefined, busy = 0, moving = false, levels = [...LOGO], drawn = "", menuSeq = 0;
  const follow = follower();
  // Paused, the song stays beside the bars a while; only after 5 minutes (or at quit) does it go.
  let nap: ReturnType<typeof setTimeout> | undefined, napping = false;
  const beat = () => {
    if (busy && Date.now() - busy > 1000) busy = 0; // a frame that never came back mustn't stop the rest
    let still;
    ({ levels, still } = follow(moving));
    // Back in the logo's shape after a pause: the logo itself again, and the icon left alone. Not while a frame is on its way, or it would land after.
    if (still && !busy) return void (hold(), made.setIconWithAsTemplate(icon!, true));
    const key = levels.map((v) => Math.round(v * 36)).join();
    if (busy || key === drawn) return;
    (busy = Date.now()), (drawn = key);
    void draw(levels).convertToBlob().then((b) => b.arrayBuffer()).then((b) => dance && invoke("dance", new Uint8Array(b), { headers: { "x-tray-id": made.id } })).catch(() => {}).finally(() => (busy = 0));
  };
  const hold = () => (clearInterval(dance), (dance = undefined), (drawn = ""));
  const update = () => {
    const was = state;
    state = now();
    if (!state.paused) clearTimeout(nap), (nap = undefined), (napping = false);
    else if (!nap && !napping) nap = setTimeout(() => ((napping = true), (nap = undefined), (state = { ...state, key: "" }), update()), 5 * 60_000);
    const text = napping ? "" : title(state.paused);
    if (text !== said) void made.setTitle((said = text) && ` ${text}`);
    // Bars while playing, settling into the logo when not or with Reduce Motion, like the playing bars in lists.
    moving = isMac && !state.paused && !calm();
    if (moving && !dance) dance = setInterval(beat, 1000 / 20);
    if (state.key === was.key) return;
    const seq = ++menuSeq;
    void menu(state).then(async (m) => {
      if (seq !== menuSeq || gen !== trayGen) return void m.close();
      await made.setMenu(m), void shown.close(), (shown = m);
    }).catch(() => {});
    void made.setTooltip(state.t ? `${state.t.title} · ${state.t.artists.map((a) => a.name).join(", ")}` : "Mixtape");
  };
  update();
  const offs = [useStore.subscribe(update), useLibrary.subscribe(update), useSettings.subscribe(update), subscribeAudio(update), onSysCalm(update), subscribeLang(update)];
  stop = () => (offs.forEach((off) => off()), hold(), clearTimeout(nap), void offBlur?.then((off) => off()), void bar?.close(), (bar = undefined));
  return made;
}
// There's an icon when the account signed in (or this computer, signed out) turned the menu bar player on, or closing the window leaves Mixtape playing (then just the menu).
let made = "";
const applyTray = () => {
  const { menuBar, menuBarFor, closeToTray } = useSettings.getState(), id = useAccount.getState().user?.id ?? "local";
  const want = menuBar !== "off" && menuBarFor.includes(id) ? "player" : closeToTray ? "menu" : "";
  if (want === made) return;
  const gen = ++trayGen;
  if (tray) stop?.(), void tray.then((t) => t?.close()), (tray = undefined);
  if ((made = want)) tray = makeTray(want === "player", gen);
};
applyTray();
useSettings.subscribe(applyTray);
useAccount.subscribe(applyTray);

// The notch player (notch.tsx), Mac only: its window lives while the account signed in (or this computer) has it on.
// It sizes, places and shows itself (lib.rs float_notch), so it's made hidden and never takes focus.
let notch: Promise<WebviewWindow | null> | undefined;
let notchGen = 0;
let notchActive = false;
const applyNotch = () => {
  const { notchFor } = useSettings.getState(), want = isMac && notchFor.includes(useAccount.getState().user?.id ?? "local");
  if (want === notchActive) return;
  notchActive = want;
  const gen = ++notchGen;
  if (want) {
    notch = WebviewWindow.getByLabel("notch").then(async (existing) => {
      if (gen !== notchGen) { void existing?.close(); return null; }
      if (existing) return existing;
      const created = new WebviewWindow("notch", { title: "Mixtape", url: "/", visible: false, focus: false, width: 300, height: 40, resizable: false, decorations: false, transparent: true, alwaysOnTop: true, skipTaskbar: true, shadow: false, acceptFirstMouse: true, visibleOnAllWorkspaces: true });
      if (gen !== notchGen) { void created.close(); return null; }
      return created;
    });
  } else {
    void notch?.then((w) => w?.close());
    notch = undefined;
    setWindowActive("notch", false);
  }
};
applyNotch();
if (isMac) void import("./desktopWallpaper").then(m => m.startWallpaper()).catch(console.error);
useSettings.subscribe(applyNotch);
useAccount.subscribe(applyNotch);

void win.onCloseRequested((e) => {
  if (!useSettings.getState().closeToTray) return;
  e.preventDefault();
  void win.hide();
});

fillUpNext();
