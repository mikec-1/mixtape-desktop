import { Menu, MenuItem, PredefinedMenuItem, Submenu } from "@tauri-apps/api/menu";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { openUrl } from "@tauri-apps/plugin-opener";
import { subscribeLang, t } from "./i18n";
import { comboOf, KEYS } from "./keys";
import { toggleMini, useSettings, useStore } from "./store";
import { pickPlaylists } from "./import";
import { addFolder } from "./local";

// The Mac menu bar, laid out like Mixtape's: every shortcut in keys.ts under a menu, with its combo as the
// menu's own (so a remapped one moves here too). Bare keys (Space, arrows) get none, or they'd stop working in text
// fields. Built again when you remap a shortcut.
const keyNames: Record<string, string> = { arrowleft: "Left", arrowright: "Right", arrowup: "Up", arrowdown: "Down", "[": "BracketLeft", "]": "BracketRight", "=": "Equal", "-": "Minus", ",": "Comma" };
const item = (id: string, text?: string) => {
  const k = KEYS.find((x) => x.id === id);
  if (!k) return MenuItem.new({ text: text ?? id, enabled: false });
  const combo = comboOf(id);
  const accelerator = combo.startsWith("mod+") ? `CmdOrCtrl+${keyNames[combo.slice(4)] ?? combo.slice(4).toUpperCase()}` : undefined;
  return MenuItem.new({ text: text ?? k.label, accelerator, action: () => void k.run() });
};
const run = (text: string, action: () => unknown, accelerator?: string) => MenuItem.new({ text, accelerator, action: () => void action() });
const line = () => PredefinedMenuItem.new({ item: "Separator" });
const sub = async (text: string, items: Promise<unknown>[]) => Submenu.new({ text, items: (await Promise.all(items)) as never });

let buildSeq = 0;
async function build() {
  const seq = ++buildSeq;
  const menu = await Menu.new({
    items: await Promise.all([
      sub("Mixtape", [PredefinedMenuItem.new({ item: { About: null } }), run(t("settings.checkUpdates"), () => void import("./update").then((u) => u.checkForUpdateAndNotify())), line(), item("settings", t("menubar.settings")), line(), PredefinedMenuItem.new({ item: "Services" }), line(), PredefinedMenuItem.new({ item: "Hide" }), PredefinedMenuItem.new({ item: "HideOthers" }), PredefinedMenuItem.new({ item: "ShowAll" }), line(), PredefinedMenuItem.new({ item: "Quit" })]),
      sub(t("menubar.file"), [item("new", t("menubar.newPlaylist")), line(), run(t("menubar.importSpotify"), () => useStore.setState({ dialog: { kind: "spotify" } })), run(t("menubar.importPlaylistFiles"), pickPlaylists), run(t("menubar.addMusicFolder"), addFolder), line(), PredefinedMenuItem.new({ item: "CloseWindow" })]),
      sub(t("menubar.edit"), [PredefinedMenuItem.new({ item: "Undo" }), PredefinedMenuItem.new({ item: "Redo" }), line(), PredefinedMenuItem.new({ item: "Cut" }), PredefinedMenuItem.new({ item: "Copy" }), PredefinedMenuItem.new({ item: "Paste" }), PredefinedMenuItem.new({ item: "SelectAll" }), line(), item("find", t("menubar.find"))]),
      sub(t("menubar.view"), [item("home", t("menubar.home")), item("searchTab", t("menubar.search")), item("library", t("menubar.library")), line(), item("goBack", t("menubar.back")), item("goForward", t("menubar.forward")), line(), item("sidebar", t("menubar.toggleSidebar")), line(), item("zoomReset", t("menubar.actualSize")), item("zoomIn", t("menubar.zoomIn")), item("zoomOut", t("menubar.zoomOut")), line(), PredefinedMenuItem.new({ item: "Fullscreen" })]),
      sub(t("menubar.controls"), [item("play", t("menubar.playPause")), item("next", t("common.next")), item("prev", t("common.previous")), line(), item("ahead5", t("menubar.ahead5")), item("back5", t("menubar.back5")), line(), item("shuffle", t("common.shuffle")), item("repeat", t("common.repeat")), line(), item("louder", t("menubar.volumeUp")), item("quieter", t("menubar.volumeDown")), line(), item("like", t("menubar.likeSong")), item("search", t("menubar.searchEllipsis"))]),
      sub(t("menubar.window"), [PredefinedMenuItem.new({ item: "Minimize" }), PredefinedMenuItem.new({ item: "Maximize" }), line(), run(t("common.miniPlayer"), toggleMini, "Alt+CmdOrCtrl+M"), line(), run(t("menubar.bringAllToFront"), () => getCurrentWindow().setFocus())]),
      sub(t("menubar.help"), [run(t("menubar.github"), () => openUrl("https://github.com/mikec-1/mixtape-desktop")), run(t("menubar.reportProblem"), () => openUrl("https://github.com/mikec-1/mixtape-desktop/issues/new"))]),
    ]),
  });
  if (seq !== buildSeq) return void menu.close();
  await menu.setAsAppMenu();
}

void build().catch(() => {});
useSettings.subscribe((s, was) => s.keymap !== was.keymap && void build().catch(() => {}));
subscribeLang(() => void build().catch(() => {}));
