import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Track } from "../yt";

export const infoTags = ["Snippet", "Poor quality", "Demo", "Studio quality", "Alternate version", "Fan edit", "Extended"] as const;
export const reportTags = ["Wrong artist", "Wrong song", "Wrong version", "AI-generated", "Instrumental", "Unavailable"] as const;
export type Report = typeof reportTags[number];
type Tag = typeof infoTags[number];
type Tags = {
  bySource: Record<string, Tag[]>;
  toggle: (source: string, tag: Tag) => void;
};

// A different upload of the same recording can have completely different audio.
export const useSourceTags = create<Tags>()(persist((set) => ({
  bySource: {},
  toggle: (source, tag) => set((s) => {
    const bySource = { ...s.bySource };
    const old = bySource[source] ?? [];
    const opposite = tag === "Poor quality" ? "Studio quality" : tag === "Studio quality" ? "Poor quality" : undefined;
    const next = old.includes(tag) ? old.filter(t => t !== tag) : [...old.filter(t => t !== opposite), tag];
    if (next.length) bySource[source] = next;
    else delete bySource[source];
    return { bySource };
  }),
}), { name: "vault-tags-v1", storage: createJSONStorage(() => localStorage) }));

export const sourceOf = (t: Track) => t.vault?.source ?? t.id;
