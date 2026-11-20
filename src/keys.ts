import { listen } from "@tauri-apps/api/event";
import { inApp } from "./http";
import { back, seekBy, cycleRepeat, forward, go, next, nudgeVolume, prev, toggle, toggleLike, toggleShuffle, useSettings, useStore } from "./store";

// Every shortcut, in one table: App.tsx runs them, Settings → Shortcuts lists them and remaps them
// (useSettings keymap, by id; "" is none). Combos are "mod+" (⌘, Ctrl on Windows) and the key, lowercase.
// The Search tab's start, its field ready to type in (⌘K). top false: the tab as you left it (the sidebar's Search).
export const searchTab = (top = true) => (go("search", top), requestAnimationFrame(() => document.querySelector<HTMLInputElement>("input[name=q]")?.select()));
// Find on this page if it has a search field (or its button), else the Search tab (⌘F, as in Spotify).
export const findSearch = () => {
  // Every page in the stack stays mounted: the one showing is the one with a layout box.
  const el = [...document.querySelectorAll<HTMLElement>("[data-find]")].find((x) => x.offsetParent);
  if (el instanceof HTMLInputElement) el.select();
  else if (el) el.click();
  else searchTab();
};
// Old Mixtape's steps, 70% to 150%.
export const ZOOMS = [0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5];
// The step nearest a size saved under the old steps (125%).
export const zoomStep = (zoom: number) => ZOOMS.reduce((a, b) => (Math.abs(b - zoom) < Math.abs(a - zoom) ? b : a));
const zoomBy = (step: number) => useSettings.setState((s) => ({ zoom: ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, ZOOMS.indexOf(zoomStep(s.zoom)) + step))] }));
const toggleSidebar = () => useSettings.setState((s) => ({ sidebar: !s.sidebar }));

export const KEYS: { id: string; label: string; combo: string; run: () => unknown }[] = [
  { id: "play", label: "Play or pause", combo: " ", run: toggle },
  { id: "back5", label: "Back 5 seconds", combo: "arrowleft", run: () => seekBy(-5) },
  { id: "ahead5", label: "Forward 5 seconds", combo: "arrowright", run: () => seekBy(5) },
  { id: "prev", label: "Previous song", combo: "mod+arrowleft", run: prev },
  { id: "next", label: "Next song", combo: "mod+arrowright", run: next },
  { id: "quieter", label: "Volume down", combo: "arrowdown", run: () => nudgeVolume(-0.1) },
  { id: "louder", label: "Volume up", combo: "arrowup", run: () => nudgeVolume(0.1) },
  { id: "shuffle", label: "Shuffle, then Smart Shuffle", combo: "mod+s", run: toggleShuffle },
  { id: "repeat", label: "Repeat all, one or off", combo: inApp ? "mod+r" : "", run: cycleRepeat }, // the web keeps ⌘R for reloading
  { id: "like", label: "Like the playing song", combo: "mod+l", run: () => {
    const { queue, index } = useStore.getState();
    if (queue[index]) toggleLike(queue[index]);
  } },
  { id: "search", label: "Search", combo: "mod+k", run: () => searchTab() },
  { id: "find", label: "Find on This Page", combo: "mod+f", run: findSearch },
  { id: "goBack", label: "Go back", combo: "mod+[", run: back },
  { id: "goForward", label: "Go forward", combo: "mod+]", run: forward },
  { id: "home", label: "Home", combo: "mod+1", run: () => go("home") },
  { id: "searchTab", label: "Search tab", combo: "mod+2", run: () => searchTab(useStore.getState().stack[0].name === "search") },
  { id: "library", label: "Library", combo: "mod+3", run: () => go("library") },
  { id: "new", label: "New playlist", combo: "mod+n", run: () => useStore.setState({ dialog: { kind: "new" } }) },
  { id: "settings", label: "Settings", combo: "mod+,", run: () => go("settings") },
  { id: "sidebar", label: "Show or hide the sidebar", combo: "mod+b", run: toggleSidebar },
  { id: "zoomIn", label: "Bigger", combo: "mod+=", run: () => zoomBy(1) },
  { id: "zoomOut", label: "Smaller", combo: "mod+-", run: () => zoomBy(-1) },
  { id: "zoomReset", label: "Actual size", combo: "mod+0", run: () => useSettings.setState({ zoom: 1 }) },
  { id: "close", label: "Close full screen", combo: "escape", run: () => useStore.setState({ sheet: undefined }) },
];

export const comboOf = (id: string) => useSettings.getState().keymap[id] ?? KEYS.find((k) => k.id === id)!.combo;
export const actionFor = (combo: string) => KEYS.find((k) => comboOf(k.id) === combo);
// The combo a key press makes, or undefined with Shift or Option (left to the system and fields).
export const comboFrom = (e: KeyboardEvent) => (e.shiftKey || e.altKey ? undefined : (e.metaKey || e.ctrlKey ? "mod+" : "") + e.key.toLowerCase());

const mac = /Mac/.test(navigator.userAgent);
const names: Record<string, string> = { " ": "Space", arrowleft: "←", arrowright: "→", arrowup: "↑", arrowdown: "↓", escape: "Esc", enter: "Return", backspace: "⌫", tab: "Tab" };
export const showCombo = (combo: string) => {
  const key = combo.replace(/^mod\+/, "");
  return (combo.startsWith("mod+") ? (mac ? "⌘" : "Ctrl+") : "") + (names[key] ?? key.toUpperCase());
};

// Sets id's shortcut, taking it from whichever action had it. Returns that action's label.
export function bind(id: string, combo: string) {
  const taken = KEYS.find((k) => k.id !== id && comboOf(k.id) === combo);
  useSettings.setState((s) => ({ keymap: { ...s.keymap, [id]: combo, ...(taken && { [taken.id]: "" }) } }));
  return taken?.label;
}
export const resetKeys = () => useSettings.setState({ keymap: {} });
// The menu bar player (bar.tsx) sends its arrows and Space here, so they do what they do in this window.
if ("__TAURI_INTERNALS__" in window) void listen<string>("key", (e) => actionFor(e.payload)?.run());
// While Settings → Shortcuts waits for a new combo, presses go to it, not to the actions.
export let recording = false;
export const setRecording = (on: boolean) => void (recording = on);
