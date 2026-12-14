import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { genreOf } from "./deezer";
import { fetch } from "./http";
import { idb, plays } from "./store";

// Old Mixtape's genre buckets (genreBuckets.ts, StationBuilder.swift): a tag's first matching keyword names its
// bucket, so narrow ones come before the ones they contain ("reggaeton" before "reggae", "dancehall" before "dance").
const LANGS = ["German", "French", "Spanish", "Italian", "Portuguese", "Dutch", "Turkish", "Polish", "Russian"];
const SCENES = [["hip hop", "Rap", "Hip Hop"], ["pop", "Pop", "Pop"]];
const RULES: [string, string][] = [
  ["drill", "Drill"], ["grime", "Grime"],
  ["uk garage", "UK Garage"], ["2-step", "UK Garage"], ["speed garage", "UK Garage"], ["bassline", "UK Garage"],
  ["uk hip hop", "UK Rap"], ["british hip hop", "UK Rap"], ["uk rap", "UK Rap"], ["road rap", "UK Rap"],
  ...LANGS.flatMap((l) => SCENES.map(([tag, name]): [string, string] => [`${l.toLowerCase()} ${tag}`, `${l} ${name}`])), ["deutschrap", "German Rap"],
  ["afrobeat", "Afrobeats"], ["afropop", "Afrobeats"], ["afroswing", "Afrobeats"], ["afro-fusion", "Afrobeats"], ["amapiano", "Afrobeats"],
  ["k-pop", "K-Pop"],
  ["drum and bass", "Drum & Bass"], ["jungle", "Drum & Bass"], ["liquid funk", "Drum & Bass"], ["neurofunk", "Drum & Bass"],
  ["reggaeton", "Latin"], ["latin", "Latin"], ["bachata", "Latin"], ["salsa", "Latin"], ["cumbia", "Latin"], ["corrido", "Latin"], ["dembow", "Latin"],
  ["dancehall", "Reggae/Dancehall"], ["reggae", "Reggae/Dancehall"], ["ragga", "Reggae/Dancehall"],
  ["r&b", "R&B"], ["rhythm and blues", "R&B"], ["soul", "Soul"],
  ["trap", "Hip Hop"], ["hip hop", "Hip Hop"], ["hip-hop", "Hip Hop"], ["rap", "Hip Hop"], ["boom bap", "Hip Hop"],
  ["dance-pop", "Pop"], ["electropop", "Pop"],
  ["house", "Dance/House"], ["disco", "Dance/House"], ["dance", "Dance/House"], ["edm", "Dance/House"],
  ["techno", "Electronic"], ["dubstep", "Electronic"], ["trance", "Electronic"], ["ambient", "Electronic"], ["electro", "Electronic"], ["idm", "Electronic"], ["synthwave", "Electronic"],
  ["metal", "Metal"],
  ["indie", "Indie"], ["shoegaze", "Indie"], ["dream pop", "Indie"], ["bedroom pop", "Indie"], ["alternative", "Indie"],
  ["punk", "Rock"], ["rock", "Rock"], ["grunge", "Rock"],
  ["jazz", "Jazz"], ["bebop", "Jazz"],
  ["country", "Country"], ["americana", "Country"], ["bluegrass", "Country"],
  ["classical", "Classical"],
  ["pop", "Pop"],
];
// A narrow bucket beats its parent when both are among an artist's tags.
const PARENTS: Record<string, string> = { Drill: "Hip Hop", Grime: "Hip Hop", "UK Rap": "Hip Hop", "UK Garage": "Dance/House", "Drum & Bass": "Electronic", "K-Pop": "Pop", ...Object.fromEntries(LANGS.flatMap((l) => SCENES.map(([, name, parent]) => [`${l} ${name}`, parent]))) };
const bucketOf = (tag: string) => RULES.find(([k]) => tag.toLowerCase().includes(k))?.[1];
// An artist's buckets, best first: the top tag's, or a narrower one under it that's also among their tags.
export function bucketsFor(tags: string[]) {
  const bs = [...new Set(tags.map(bucketOf).filter((b): b is string => !!b))], narrow = bs.find((b) => PARENTS[b] === bs[0]);
  return narrow ? [narrow, ...bs.filter((b) => b !== narrow)] : bs;
}

// Every artist's genres and country, kept on the account (it syncs, tags:<name>) so each is asked about once.
type Info = { genres: string[]; country?: string; at: number };
export const useGenres = create<{ artists: Record<string, Info> }>()(persist(() => ({ artists: {} }), { name: "genres", storage: createJSONStorage(() => idb) }));
export const artistKey = (name = "") => name.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase().trim();
export const genresOf = (name?: string, all = useGenres.getState().artists) => all[artistKey(name)]?.genres ?? [];

// MusicBrainz's tags, most voted first, and Apple's genre when it has none. MusicBrainz allows one call a second.
type MbArtist = { name: string; country?: string; tags?: { name: string; count: number }[] };
async function lookUp(name: string): Promise<Info> {
  const r = await fetch(`https://musicbrainz.org/ws/2/artist/?${new URLSearchParams({ query: `artist:"${name.replace(/"/g, "")}"`, fmt: "json", limit: "5" })}`, { headers: { "user-agent": "Mixtape/0.5 ( https://github.com/mikec-1/mixtape-desktop )" } });
  if (!r.ok) throw new Error(`MusicBrainz ${r.status}`);
  // Of the ones with this exact name (there are many Daves), the best match that's tagged.
  const same = ((await r.json()).artists as MbArtist[] | undefined ?? []).filter((x) => artistKey(x.name) === artistKey(name)), a = same.find((x) => x.tags?.length) ?? same[0];
  let genres = bucketsFor((a?.tags ?? []).sort((x, y) => y.count - x.count).map((t) => t.name));
  if (!genres.length) { const g = await genreOf(name); genres = g ? [bucketOf(g) ?? g] : []; }
  return { genres, country: a?.country, at: Date.now() };
}
// Asks about the ones not known yet, one at a time. One that came back with nothing is asked again after a month.
let next: Promise<unknown> = Promise.resolve();
const asking = new Set<string>();
const ready = () =>
  useGenres.persist.hasHydrated()
    ? Promise.resolve()
    : new Promise<void>((ok) => {
        const off = useGenres.persist.onFinishHydration(() => {
          off();
          ok();
        });
      });
export function learn(names: string[]) {
  if (import.meta.env.MODE === "test" || (typeof navigator !== "undefined" && !navigator.onLine)) return;
  if (!useGenres.persist.hasHydrated()) {
    void ready().then(() => learn(names));
    return;
  }
  for (const name of names) {
    const k = artistKey(name), had = useGenres.getState().artists[k];
    if (!k || asking.has(k) || (had && (had.genres.length || Date.now() - had.at < 30 * 864e5))) continue;
    asking.add(k);
    next = next.then(() => lookUp(name)).then((i) => useGenres.setState((s) => ({ artists: { ...s.artists, [k]: i } })), () => {}).then(() => (asking.delete(k), new Promise((r) => setTimeout(r, 1100))));
  }
}
export async function prelearnHistory(limit = 80) {
  if (import.meta.env.MODE === "test" || (typeof navigator !== "undefined" && !navigator.onLine)) return;
  try {
    await ready();
    const counts = new Map<string, number>();
    await plays((p) => {
      for (const a of p.t.artists) counts.set(a.name, (counts.get(a.name) ?? 0) + 1);
      return true;
    });
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([name]) => name);
    if (top.length) learn(top);
  } catch {}
}
