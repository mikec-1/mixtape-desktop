import { describe, expect, it } from "vitest";
import { boostLibraryMatches, extractNeteaseSnippet, isTitleArtistMatch, looksLikeLyricQuery, mergeLyricMatches } from "./lyricSearch";
import type { Hit, Track } from "./yt";

const track = (id: string, title: string, artist: string): Track => ({
  id,
  title,
  artists: [{ name: artist }],
  duration: "3:00",
});

describe("lyric search", () => {
  it("detects lyric phrases and rejects short queries and links", () => {
    expect(looksLikeLyricQuery("she's holding the dipper i'm holding her waist")).toBe(true);
    expect(looksLikeLyricQuery("meine ganzen jungs sind drinne")).toBe(true);
    expect(looksLikeLyricQuery("я хочу быть с тобой")).toBe(true);
    expect(looksLikeLyricQuery("夢ならばどれほど")).toBe(true);
    expect(looksLikeLyricQuery("drake")).toBe(false);
    expect(looksLikeLyricQuery("drinne remix")).toBe(false);
    expect(looksLikeLyricQuery("https://youtu.be/Uhf2-uWfYsk")).toBe(false);
    expect(looksLikeLyricQuery("spotify:track:1234567890")).toBe(false);
  });

  it("recognizes when a query matches title or artist directly", () => {
    expect(isTitleArtistMatch("Summer Cem DRINNE Remix", "DRINNE (Remix)", ["Summer Cem"])).toBe(true);
    expect(isTitleArtistMatch("Fredo Funky Friday", "Funky Friday", ["Fredo", "Dave"])).toBe(true);
    expect(isTitleArtistMatch("whereever you are", "WHEREVER YOU ARE", ["Chase Atlantic"])).toBe(true);
    expect(isTitleArtistMatch("holding the dipper i'm holding her waist", "Funky Friday", ["Fredo", "Dave"])).toBe(false);
  });

  it("extracts highlighted NetEase lyric snippets and filters poor matches", () => {
    const hit = extractNeteaseSnippet("holding the dipper i'm holding her waist", [
      "with me and the missus be going on dates",
      "she's <b>holding the dipper</b>",
      "i'm <b>holding her waist</b>",
      "just see some pigs moving low in the mains",
    ]);
    expect(hit).toBeDefined();
    expect(hit!.snippet).toBe("she's holding the dipper · i'm holding her waist");
    expect(hit!.score).toBeGreaterThan(0.75);

    const german = extractNeteaseSnippet("meine ganzen jungs sind drinne", [
      "alles, was ich seh', aber du bist nicht mehr da",
      "und du weißt, <b>meine ganzen jungs sind drinne</b>",
      "ich hab' keine zeit",
    ]);
    expect(german?.snippet).toBe("und du weißt, meine ganzen jungs sind drinne");

    expect(extractNeteaseSnippet("meine ganzen jungs sind drinne", ["completely different english song lines here"])).toBeUndefined();
  });

  it("merges lyric matches into results without overriding genuine title hits", () => {
    const funky = track("funky-1", "Funky Friday", "Fredo");
    const other = track("other-2", "Other Song", "Someone");
    const unrelatedTop: Hit = { id: "other-2", title: "Random Word", sub: "Song • Someone", track: other };

    const promoted = mergeLyricMatches("holding the dipper i'm holding her waist", unrelatedTop, [other, funky], [
      { track: funky, snippet: "she's holding the dipper · i'm holding her waist" },
    ]);
    expect(promoted.top?.track?.id).toBe("funky-1");
    expect(promoted.songs[0].id).toBe("funky-1");
    expect(promoted.badges.get("funky-1")).toBe("she's holding the dipper · i'm holding her waist");

    const titleTop: Hit = { id: "funky-1", title: "Funky Friday", sub: "Song • Fredo", track: funky };
    const kept = mergeLyricMatches("Funky Friday Fredo", titleTop, [funky], [{ track: funky, snippet: "funky friday" }]);
    expect(kept.top).toBe(titleTop);
    expect(kept.badges.size).toBe(0);
  });

  it("never lets lyric matches displace exact or typoed title hits or hijack Top Result", () => {
    const chase = track("chase-1", "WHEREVER YOU ARE", "Chase Atlantic");
    const jamie = track("jamie-1", "Wherever You Are", "Jamie Webster");
    const oneOk = track("oneok-1", "Wherever you are", "ONE OK ROCK");
    const goSolo = track("gosolo-1", "Go Solo", "Tom Rosenthal");
    const luvSic = track("luvsic-1", "Luv(sic.), Pt. 3", "Nujabes, Shing02");
    const pleaseLove = track("bbking-1", "Please Love Me (Live)", "B.B. King");

    const oneOkTop: Hit = { id: "oneok-1", title: "Wherever you are", sub: "Song • ONE OK ROCK", track: oneOk };
    const merged = mergeLyricMatches(
      "whereever you are",
      oneOkTop,
      [oneOk, jamie],
      [
        { track: goSolo, snippet: "wherever you are" },
        { track: luvSic, snippet: "wherever you are" },
      ],
    );
    expect(merged.top).toBe(oneOkTop);
    expect(merged.songs.slice(0, 2).map((t) => t.id)).toEqual(["oneok-1", "jamie-1"]);

    // Even when YT only returned the wanted song in songs (not top), title matches stay ahead of lyric matches.
    const bbTop: Hit = { id: "bbking-1", title: "Please Love Me (Live)", sub: "Song • B.B. King", track: pleaseLove };
    const typoMerged = mergeLyricMatches(
      "whereever you are",
      bbTop,
      [chase, jamie],
      [{ track: pleaseLove, snippet: "drive me wherever you are" }],
    );
    expect(typoMerged.songs.slice(0, 2).map((t) => t.id)).toEqual(["chase-1", "jamie-1"]);
  });

  it("boosts matching library tracks on typoed searches without overriding artist Top Results", () => {
    const chase = track("chase-1", "WHEREVER YOU ARE", "Chase Atlantic");
    const oneOk = track("oneok-1", "Wherever you are", "ONE OK ROCK");
    const jamie = track("jamie-1", "Wherever You Are", "Jamie Webster");
    const topWrong: Hit = { id: "other", title: "Other Song", sub: "Song • Someone" };

    const boosted = boostLibraryMatches("whereever you are", topWrong, [oneOk, jamie], [chase]);
    expect(boosted.songs.map((t) => t.id)).toEqual(["chase-1", "oneok-1", "jamie-1"]);
    expect(boosted.top?.track?.id).toBe("chase-1");

    const artistTop: Hit = { id: "UC123", title: "Chase Atlantic", sub: "Artist" };
    const keepArtist = boostLibraryMatches("Chase Atlantic", artistTop, [chase], [chase]);
    expect(keepArtist.top).toBe(artistTop);
  });
});
