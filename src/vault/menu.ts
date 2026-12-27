import { Check, Flag, Tags } from "lucide-react";
import type { Track } from "../yt";
import { notify } from "../store";
import { replaceVaultTrackFromMenu, useVault } from "./engine";
import { infoTags, reportTags, sourceOf, useSourceTags } from "./feedback";

export function vaultMenu(t: Track) {
  if (!t.vault || t.vault.mode === "test") return [];
  const source = sourceOf(t);
  const vault = t.vault;
  const confirmed = useVault.getState().localReviews.some(r => r.recording === vault.recording && r.source === source && r.confirmed);
  const selected = useSourceTags.getState().bySource[source] ?? [];
  return [
    { text: "Tags", icon: Tags, items: infoTags.map(tag => ({
      text: tag, icon: selected.includes(tag) ? Check : undefined,
      action: () => useSourceTags.getState().toggle(source, tag),
    })) },
    { text: "Correct recording", icon: confirmed ? Check : undefined, items: undefined, action: () => {
      useVault.getState().recordLocalReview({ recording: vault.recording, source, artist: vault.artist, uploaderId: vault.uploaderId,
        boundId: t.id === source ? undefined : t.id, verdict: "accepted", confirmed: !confirmed, reviewerKind: "listener", at: Date.now() });
      notify({ text: confirmed ? "Confirmation removed" : "Recording confirmed" });
    } },
    { text: "Replace upload", icon: Flag, items: reportTags.map(reason => ({
      text: reason, action: () => void replaceVaultTrackFromMenu(t, reason),
    })) },
  ];
}
