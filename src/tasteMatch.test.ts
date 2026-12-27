import { expect, it } from "vitest";
import { tasteMatch } from "./tasteMatch";
import type { Profile } from "./account";

function profile(widgets = ["top", "repeat"]): Profile {
  return { name: "Listener", widgets, snap: {
    week: 0, songs: 5, artists: 3, hours: [], earned: [],
    top: [{ id: "a", name: "Artist" }],
    repeat: [{ id: "song", title: "Song", artists: [] }],
  } };
}

it("uses IDs despite aliases and suggests the first different visible pick", () => {
  const other = profile();
  const alias = { id: "a", name: "Alias" }, pick = { id: "b", name: "Artist" };
  other.snap!.top = [alias, alias, pick, { name: "Artist" }];
  const result = tasteMatch(profile(), { profile: other, playlists: [] }, true);
  expect(result?.top).toMatchObject({ shared: [alias], suggestion: pick });
  expect(result?.repeat?.shared).toEqual(other.snap!.repeat);
  expect(result?.repeat?.suggestion).toBeUndefined();
});

it("rechecks both widget lists even when the old snapshot remains", () => {
  const other = { profile: profile(["repeat"]), playlists: [] };
  expect(tasteMatch(profile(), other, true)?.top).toBeUndefined();
  expect(tasteMatch(profile(["top"]), other, true)).toBeUndefined();
  other.profile.widgets = [];
  expect(tasteMatch(profile(), other, true)).toBeUndefined();
});

it("returns nothing for blocked profiles, missing snapshots or disabled history", () => {
  const other = { profile: profile(), playlists: [] };
  expect(tasteMatch(profile(), { ...other, blocked: true }, true)).toBeUndefined();
  expect(tasteMatch(profile(), other, false)).toBeUndefined();
  expect(tasteMatch(profile(), null, true)).toBeUndefined();
  expect(tasteMatch(profile(), { ...other, profile: { name: "Empty" } }, true)).toBeUndefined();
});

it("ignores temporary recording IDs and entries past the visible five", () => {
  const other = profile(["repeat"]);
  other.snap!.repeat = [...Array(5).fill({ id: "jam-file:tmp", title: "Song", artists: [] }), ...other.snap!.repeat];
  expect(tasteMatch(profile(), { profile: other, playlists: [] }, true)).toBeUndefined();
});

it("scores both directions equally, counting unique visible picks only", () => {
  const a = profile(), b = profile();
  const score = (x: Profile, y: Profile) => tasteMatch(x, { profile: y, playlists: [] }, true)?.percent;
  expect(score(a, b)).toBeUndefined();
  a.snap!.top = ["a", "b", "c", "c"].map(id => ({ id, name: id }));
  b.snap!.top = ["a", "d"].map(id => ({ id, name: id }));
  expect(score(a, b)).toBe(57);
  expect(score(b, a)).toBe(57);
  expect(score(a, a)).toBe(100);
  b.widgets = ["top"];
  expect(score(a, b)).toBeUndefined();
  b.snap!.top = ["d", "e", "f"].map(id => ({ id, name: id }));
  expect(score(a, b)).toBe(0);
});
