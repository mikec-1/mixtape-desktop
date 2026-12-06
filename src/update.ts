import { invoke } from "@tauri-apps/api/core";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { version } from "../package.json";
import { t } from "./i18n";
import { notify, useSettings, useStore } from "./store";
// New versions come from the latest GitHub release (release.yml), signed so only ours install. Checked quietly
// at launch, every few hours, and from Settings → About. A small update (only the last number changes) downloads
// while you listen and goes in as you quit (lib.rs stage_update), unless Update Automatically is off. New features
// still ask: they wait at the top of the window (App.tsx), not as a toast, so they never sit on the player.
let found: Update | undefined;
let staged = "";
const offer = (u: Update) => useStore.setState({ update: { version: u.version, notes: u.body?.trim(), run: () => install(u) } });
// Update shows how far the download has got, then that it's installing and restarting, so the click visibly does something.
const install = (u: Update) => {
  let total = 0, got = 0;
  const step = (s: "download" | "install" | "restart", part?: number) => useStore.setState({ update: { version: u.version, notes: u.body?.trim(), step: s, part } });
  step("download"), (localStorage.updateNotes = u.body?.trim() ?? "");
  return u.downloadAndInstall((e) => e.event === "Started" ? (total = e.data.contentLength ?? 0) : e.event === "Progress" ? step("download", total ? (got += e.data.chunkLength) / total : undefined) : step("install"))
    .then(() => (step("restart"), relaunch()), () => (offer(u), notify({ warn: true, text: t("update.downloadFailed") })));
};
const small = (v: string) => v.split(".").slice(0, 2).join() === version.split(".").slice(0, 2).join();
export async function checkForUpdate(): Promise<string> {
  found = (await check()) ?? found;
  if (!found) return t("update.upToDate");
  const v = found.version;
  if (staged === v) return t("update.installsOnQuit", { version: v });
  if (!small(v) || !useSettings.getState().autoUpdate) return offer(found), t("update.versionOut", { version: v });
  await invoke("stage_update", { version: v }).catch(() => (offer(found!), Promise.reject()));
  (staged = v), (localStorage.updateNotes = found.body?.trim() ?? "");
  return t("update.installsOnQuit", { version: v });
}
// The first launch after one went in.
export function sayUpdated() {
  const was = localStorage.ranVersion;
  localStorage.ranVersion = version;
  if (!was || was === version) return;
  const notes = localStorage.updateNotes as string | undefined;
  delete localStorage.updateNotes;
  notify({ text: t("update.updatedTo", { version }), ...(notes && { action: { label: t("update.whatsNew"), run: () => useStore.setState({ update: { version, notes, done: true }, dialog: { kind: "update" } }) } }) });
}
