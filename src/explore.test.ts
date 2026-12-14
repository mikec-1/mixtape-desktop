import { describe, expect, it } from "vitest";
import { dedupeExploreTracks, deriveExploreArtists, GENRE_PROFILES, isChannelNoise, isLiveSet, isSpamTrack, profileFor, rankUnderground } from "./explore";
import type { ScSearchHit } from "./soundcloud";
import type { Track } from "./yt";

const mkTrack = (id: string, title: string, artist: string, duration = "3:30", thumb?: string): Track => ({
  id,
  title,
  artists: [{ name: artist }],
  duration,
  ...(thumb && { thumb }),
});

describe("genre explore", () => {
  it("keeps complete profiles, curated artist rosters, and adjacent genre links", () => {
    const ids = Object.keys(GENRE_PROFILES);
    expect(ids).toContain("House");
    for (const id of ids) {
      const p = profileFor(id)!;
      expect(p).toBeDefined();
      expect(p.popularArtists.length).toBeGreaterThanOrEqual(4);
      expect(p.sceneArtists.length).toBeGreaterThanOrEqual(4);
      expect(p.subgenres.length).toBeGreaterThanOrEqual(4);
      expect(p.adjacent.length).toBeGreaterThan(0);
      for (const adj of p.adjacent) {
        expect(adj).not.toBe(id);
        expect(GENRE_PROFILES[adj]).toBeDefined();
      }
      for (const s of p.subgenres) {
        expect(s.popularArtists.length).toBeGreaterThanOrEqual(4);
        expect(s.sceneArtists.length).toBeGreaterThanOrEqual(4);
        expect(s.playlistQuery.anthems.trim()).not.toBe("");
        expect(s.playlistQuery.scene.trim()).not.toBe("");
        expect(s.playlistQuery.underground.trim()).not.toBe("");
        expect(s.scQuery.trim()).not.toBe("");
      }
    }
    expect(profileFor("House")!.subgenres.some((s) => s.id === "afro-house")).toBe(true);
  });

  it("filters spam uploads, noisy channels, and distinguishes DJ sets from tracks", () => {
    expect(isSpamTrack(mkTrack("1", "Deep House Type Beat 2026 (Free Download)", "Producer"))).toBe(true);
    expect(isSpamTrack(mkTrack("2", "Serum Sample Pack Vol 3 Promo Snippet", "Maker"))).toBe(true);
    expect(isSpamTrack(mkTrack("3", "Midnight Groove (Original Mix)", "Chris Stussy"))).toBe(false);

    expect(isChannelNoise("Houseum")).toBe(true);
    expect(isChannelNoise("Boiler Room")).toBe(true);
    expect(isChannelNoise("Chris Stussy")).toBe(false);

    expect(isLiveSet(mkTrack("4", "Folamour | Boiler Room Paris DJ Set", "Folamour", "58:10"))).toBe(true);
    expect(isLiveSet(mkTrack("5", "Ben Böhmer Live Set", "Ben Böhmer", "42:00"))).toBe(true);
    expect(isLiveSet(mkTrack("6", "Long Vinyl Session", "DJ Seinfeld", "15:20"))).toBe(true);
    expect(isLiveSet(mkTrack("7", "Show Me Love", "Robin S", "4:12"))).toBe(false);
  });

  it("ranks underground SoundCloud cuts by resonance and drops spam and mainstream hits", () => {
    const hits: ScSearchHit[] = [
      { track: mkTrack("sc:1", "Huge Anthem", "BigDJ"), plays: 2_500_000, likes: 40_000, followers: 500_000 },
      { track: mkTrack("sc:2", "Empty Demo", "NoOne"), plays: 12, likes: 1, followers: 5 },
      { track: mkTrack("sc:spam", "House Type Beat Free Download", "SpamBeats"), plays: 5_000, likes: 450, followers: 1_000 },
      { track: mkTrack("sc:3", "Dusty Groove 1", "BedroomA"), plays: 4_000, likes: 380, followers: 1_200 },
      { track: mkTrack("sc:4", "Dusty Groove 2", "BedroomB"), plays: 15_000, likes: 90, followers: 4_000 },
      { track: mkTrack("sc:5", "Late Night Dub", "BedroomC"), plays: 12_000, likes: 950, followers: 8_000 },
      { track: mkTrack("sc:6", "Club Tool 04", "BedroomD"), plays: 8_000, likes: 400, followers: 3_000 },
      { track: mkTrack("sc:7", "Warehouse Edit", "BedroomE"), plays: 25_000, likes: 1_200, followers: 12_000 },
      { track: mkTrack("sc:8", "Tape House 99", "BedroomF"), plays: 6_000, likes: 350, followers: 2_500 },
      { track: mkTrack("sc:9", "Spare Cut", "BedroomC"), plays: 10_000, likes: 600, followers: 8_000 },
    ];
    const ranked = rankUnderground(hits, 1);
    expect(ranked.some((t) => t.id === "sc:1" || t.id === "sc:2" || t.id === "sc:spam")).toBe(false);
    expect(ranked[0].id).toBe("sc:5");
    expect(ranked.filter((t) => t.artists[0]?.name === "BedroomC")).toHaveLength(1);
  });

  it("deduplicates tracks and derives clean artists from discovered tracks", () => {
    const tracks = [
      mkTrack("1", "Sunbeams", "DJ One", "3:40", "https://example.com/1.jpg"),
      mkTrack("2", "Sunbeams", "DJ One", "3:40", "https://example.com/1b.jpg"),
      mkTrack("3", "Midnight Dub", "DJ One", "3:55", "https://example.com/2.jpg"),
      mkTrack("4", "Premiere Edit", "Houseum", "4:10", "https://example.com/noisy.jpg"),
      mkTrack("5", "Coastline", "DJ Two", "3:20", "https://example.com/3.jpg"),
    ];
    const deduped = dedupeExploreTracks(tracks, 2);
    expect(deduped.map((t) => t.id)).toEqual(["1", "3", "4", "5"]);

    const artists = deriveExploreArtists(deduped, [{ id: "UC1", name: "Existing Artist", thumb: "https://example.com/e.jpg" }]);
    expect(artists.map((a) => a.name)).toEqual(["Existing Artist", "DJ One", "DJ Two"]);
    expect(artists[1].thumb).toBe("https://example.com/1.jpg");
  });
});
