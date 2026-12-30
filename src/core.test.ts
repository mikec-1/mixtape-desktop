import { describe, expect, it } from "vitest";
import { demo, extractSpotifyTrackLinks, isLink, parseAppleLibrary, parseCsv, parseM3u, parsePlaylistCsv, parsePls, parseSpotifyListeners, parseSpotifyUser, parseXspf, pickSpotifyArtist, sameSong } from "./import";
import { readSpotifyData } from "./spotify";
import { readZipEntries } from "./zip";
import { diffGuest, fromLink, guestSig, mergeList, sessionId } from "./account";
import { asText, bestPart, editBaseQuery, fromMine, hasEnoughSectionCoverage, isOfficialTrack, layParts, lrcTime, lyricParts, matchTranscriptToSections, parseLrc, parseTtml, parseYrc, placeSections, sameVersion, shouldResequenceRemix, splitLyricSections, splitSyllables, stretched, syncLineTimes } from "./lyrics";
import { scrub } from "./crash";
import { clock, guessTags } from "./local";
import { fresh, isOriginal, lagOf, lengthOf, moveHandle, peaks, rateOf, remixLabel, remixName, tempoOf, cut, wav, WAVE_BARS, type Recipe } from "./remix";
import { stretch as stretchTime } from "./stretch";
import { bucketsFor } from "./genres";
import { edition, keepWeek, keepWeekCover, shuffled, useWeekly } from "./weekly";
import { fromCode, toCode } from "./short";
import { spelled } from "./deezer";
import { credits, featured, fromEmbed, isAlternateVersion, isCompilationAlbum, itemAlbum, newName, parseSecs, parseUploadMeta, sanitizeTrendingTrack, shownAs, stripVersion } from "./yt";
import { isLanding } from "./landing";
import { rude } from "./rude";
import { safeImageUrl } from "./avatar";
import { safeJson, safeLsDel, safeLsGet, safeLsSet } from "./storage";
import { blendGenreMix, filterArtistSeeds, filterYouTubeEdits, genreExploreTarget, isEditQuery, mixBandColor, orderRadioCoverTracks, pickFeaturingTracks, pickGenreSeeds, pickThisIsTracks, placeMenu, placeSubmenu, radioOtherArtists, visibleTrackRange } from "./views/core";
import { restore } from "./views";
import { CARD, chunkNear, CORNER, FALLBACK, IDLE, notchFrame, notchShows, splitLyricPieces, STACK } from "./notchLayout";
import { hexToHsv, hsvToHex } from "./views/profile";
import { addSeed, back, buildTrailTimeline, canBack, canForward, clearLibrary, deletePlaylist, dismissOnStation, files, forward, gate, go, gone, interleaveStation, isRediscoveredSong, keepOnStation, moveInQueue, newPlaylist, open, patchAll, renameStation, setDial, setNudge, stationMoodId, toggleLike, unavailable, uniqueCoverThumbs, useHistory, useLibrary, useNonstop, useStore, viewKey } from "./store";

describe("import matching and parsers", () => {
  it("passes all built-in import matching assertions", () => {
    expect(demo()).toBe("ok");
  });

  it("parses Apple Music Library XML playlists and loved songs", () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
  <key>Tracks</key><dict>
    <key>1</key><dict><key>Name</key><string>Nights</string><key>Artist</key><string>Frank Ocean</string><key>Album</key><string>Blonde</string><key>Total Time</key><integer>307000</integer><key>Loved</key><true/></dict>
    <key>2</key><dict><key>Name</key><string>Solo</string><key>Artist</key><string>Frank Ocean</string><key>Total Time</key><integer>257000</integer></dict>
  </dict>
  <key>Playlists</key><array>
    <dict><key>Name</key><string>Library</string><key>Master</key><true/><key>Playlist Items</key><array><dict><key>Track ID</key><integer>1</integer></dict></array></dict>
    <dict><key>Name</key><string>Folder</string><key>Folder</key><true/><key>Playlist Items</key><array><dict><key>Track ID</key><integer>1</integer></dict></array></dict>
    <dict><key>Name</key><string>Hidden</string><key>Visible</key><false/><key>Playlist Items</key><array><dict><key>Track ID</key><integer>1</integer></dict></array></dict>
    <dict><key>Name</key><string>Late Night</string><key>Playlist Items</key><array><dict><key>Track ID</key><integer>1</integer></dict><dict><key>Track ID</key><integer>2</integer></dict></array></dict>
  </array>
</dict></plist>`;
    const { playlists, loved } = parseAppleLibrary(xml);
    expect(playlists).toHaveLength(1);
    expect(playlists[0].name).toBe("Late Night");
    expect(playlists[0].rows).toHaveLength(2);
    expect(playlists[0].rows[0]).toMatchObject({ title: "Nights", artist: "Frank Ocean", album: "Blonde", secs: 307 });
    expect(loved).toHaveLength(1);
    expect(loved[0].title).toBe("Nights");
  });

  it("matches identical songs across scripts and rejects mismatched durations", () => {
    const ru = { id: "sp:1", title: "Она не я", artists: [{ name: "Artik & Asti" }], duration: "3:20" };
    const lat = { id: "yt:2", title: "Ona ne ya", artists: [{ name: "Artik & Asti" }], duration: "3:24" };
    const live = { id: "yt:3", title: "Ona ne ya", artists: [{ name: "Artik & Asti" }], duration: "4:10" };
    expect(sameSong(ru, lat)).toBe(true);
    expect(sameSong(ru, live)).toBe(false);
  });
});

describe("sync and links", () => {
  it("merges concurrent list edits keeping additions, deletions, and duplicate IDs", () => {
    const base = ["a", "b", "c"];
    const mine = ["a", "b", "x", "c"]; // added x after b
    const theirs = ["a", "c", "y", "a"]; // removed b, added y after c and second a
    expect(mergeList(base, mine, theirs, false, (s) => s)).toEqual(["a", "x", "c", "y", "a"]);
  });

  it("parses Mixtape share links and ignores YouTube @handles", () => {
    expect(fromLink("https://mixtaped.tech/p/0123456789A")).toEqual({ name: "shared", id: "~0123456789A" });
    expect(fromLink("https://www.mixtaped.tech/@Mike.1")).toEqual({ name: "profile", id: "@mike.1" });
    expect(fromLink("https://mixtaped.tech/#/list/12345678-1234-1234-1234-1234567890ab/my-list")).toEqual({ name: "shared", id: "12345678-1234-1234-1234-1234567890ab/my-list" });
    expect(fromLink("mixtape:u/12345678-1234-1234-1234-1234567890ab")).toEqual({ name: "profile", id: "12345678-1234-1234-1234-1234567890ab" });
    expect(fromLink("https://www.youtube.com/@someone")).toBeUndefined();
    // Songs, and albums and artists by a short code, open their own page too.
    expect(fromLink("https://www.mixtaped.tech/song/g6jX1iKtQD4")).toEqual({ name: "song", id: "g6jX1iKtQD4" });
    expect(fromLink("/song/3135556")).toEqual({ name: "song", id: "dz:3135556" });
    expect(fromLink("https://mixtaped.tech/album/0123456789A")).toEqual({ name: "collection", id: "~0123456789A" });
    expect(fromLink("https://mixtaped.tech/artist/0123456789A")).toEqual({ name: "artist", id: "~0123456789A" });
  });

  it("reads a song from YouTube's public embed details", () => {
    expect(fromEmbed({ title: "RondoNumbaNine", author_name: "Pashanim - Topic", author_url: "https://www.youtube.com/channel/UCZQd1fU9v7-jFOmOojsHXNw" })).toEqual({ title: "RondoNumbaNine", artists: [{ name: "Pashanim", id: "UCZQd1fU9v7-jFOmOojsHXNw" }] });
    expect(fromEmbed({ title: "A - B", author_name: "Someone", author_url: "https://www.youtube.com/@someone" }).artists).toEqual([{ name: "Someone", id: undefined }]);
  });

  it("round-trips short playlist codes and rejects invalid ones", () => {
    const uuid = "07bd9ac1-0f39-4155-9abc-1234567890ab";
    expect(fromCode(toCode(uuid))).toBe("07bd9ac1-0f39-4155");
    expect(fromCode("bad")).toBeUndefined();
  });
});

describe("lyrics, crash scrubbing, local, genres, weekly, yt helpers", () => {
  it("parses standard, multi-timestamp, offset, and enhanced LRC lines", () => {
    const lrc = [
      "[offset:500]",
      "[00:10.00][00:40.00]Chorus line",
      "[00:20.00]<00:20.00>Word <00:20.50>by <00:21.00>word<00:21.50>",
    ].join("\n");
    const lines = parseLrc(lrc);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toEqual({ time: 9.5, text: "Chorus line" });
    expect(lines[1]).toEqual({ time: 39.5, text: "Chorus line" });
    expect(lines[2].words?.map((w) => w.text)).toEqual(["Word ", "by ", "word"]);
    expect(lines[2].words?.[0].time).toBe(19.5);
    expect(lines[2].words?.[2].end).toBe(21.0);
  });

  it("scrubs secrets and song names safely without breaking JSON", () => {
    const list = ["A$AP Rocky", "Real Song", "Play"];
    const event = {
      ok: true,
      empty: null,
      message: "Error in Playback of Real Song and A$AP Rocky (Play) for user@example.com with Bearer secret_abc_12345 at /Users/mike/Music/song.mp3",
    };
    const cleaned = JSON.parse(JSON.stringify(event, (_, v) => (typeof v === "string" ? scrub(v, list) : v)));
    expect(cleaned.ok).toBe(true);
    expect(cleaned.empty).toBeNull();
    expect(cleaned.message).toBe("Error in Playback of [song] and [song] ([song]) for [email] with Bearer [token] at [path]");
  });

  it("formats durations cleanly and parses local file tags", () => {
    expect(clock(0)).toBe("0:00");
    expect(clock(59.7)).toBe("1:00");
    expect(clock(125.4)).toBe("2:05");
    expect(clock(-3)).toBe("0:00");
    expect(guessTags({ title: "Drake - Passionfruit (feat. Someone) [Official Audio]", artist: "", album: "" })).toEqual({
      title: "Passionfruit",
      artist: "Drake",
      feat: "Someone",
      album: "",
    });
  });

  it("maps genre buckets with narrow subgenres beating parents", () => {
    expect(bucketsFor(["hip hop", "uk drill", "reggaeton", "reggae"])).toEqual(["Drill", "Hip Hop", "Latin", "Reggae/Dancehall"]);
  });

  it("computes deterministic weekly editions and shuffles", () => {
    expect(edition(0)).toBe(0);
    expect(edition(4 * 864e5)).toBe(1); // Monday 1970-01-05 UTC rolls to week 1
    const items = [1, 2, 3, 4, 5, 6];
    expect(shuffled(items, "discover", 42)).toEqual(shuffled(items, "discover", 42));
    expect(shuffled(items, "discover", 42)).not.toEqual(shuffled(items, "discover", 43));
  });

  it("handles artist renames, credit splitting, duration parsing, and version stripping", () => {
    expect(newName("Santan Dave", ["Dave", "Santan Dave"])).toBe("Dave");
    expect(newName("Lanco Da Cartel", ["Lanco"])).toBe("Lanco Da Cartel");
    expect(spelled("Macan", { artistName: "MACAN", trackName: "Как же (feat. Kiliana)" })).toBe("MACAN");
    expect(spelled("Rem Digga", { artistName: "Рем Дигга", trackName: "Шмарина" })).toBe("Рем Дигга");
    expect(spelled("Ruki Vverh", { artistName: "Artik & Asti", trackName: "Песня (feat. Руки Вверх)" })).toBe("Руки Вверх");
    expect(spelled("Calvin Harris", { artistName: "Rihanna", trackName: "We Found Love (feat. Calvin Harris)" })).toBe("Calvin Harris");
    expect(spelled("Kino", { artistName: "KINOTEATR", trackName: "Song" })).toBeUndefined();
    expect(credits("Tyler, The Creator, Drake & 21 Savage")).toEqual(["Tyler, The Creator", "Drake", "21 Savage"]);
    expect(credits("Justice, SZA & King Gizzard & the Lizard Wizard")).toEqual(["Justice", "SZA", "King Gizzard & the Lizard Wizard"]);
    expect(credits("Daft Punk & The Weeknd")).toEqual(["Daft Punk", "The Weeknd"]);
    expect(parseSecs("1:02:15")).toBe(3735);
    expect(stripVersion("Song (Slowed & Reverb)")).toBe("Song");
    expect(sanitizeTrendingTrack({ id: "dQw4w9WgXcQ", title: "Never Gonna Give You Up", artists: [{ name: "Rick Astley", id: "UC123" }], thumb: "https://lh3.googleusercontent.com/art=w120", duration: "3:33", explicit: true, auto: true, isrc: "GB123" })).toEqual({
      id: "dQw4w9WgXcQ",
      title: "Never Gonna Give You Up",
      artists: [{ name: "Rick Astley", id: "UC123" }],
      thumb: "https://lh3.googleusercontent.com/art=w120",
      duration: "3:33",
      explicit: true,
    });
    expect(sanitizeTrendingTrack({ id: "dQw4w9WgXcQ", title: "Song", artists: [{ name: "Artist" }], thumb: "https://evil.example/x.jpg" })?.thumb).toBeUndefined();
    expect(sanitizeTrendingTrack({ id: "local-1", file: "/Users/mike/song.mp3", title: "Local", artists: [{ name: "Artist" }] })).toBeUndefined();
    expect(sanitizeTrendingTrack({ id: "short", title: "Bad ID", artists: [{ name: "Artist" }] })).toBeUndefined();
  });

  it("shows landing page on campaign URLs and section hashes, and skips app/auth routes", () => {
    const at = (url: string) => {
      history.replaceState(null, "", url);
      return isLanding();
    };
    localStorage.clear();
    sessionStorage.clear();
    expect(at("/")).toBe(true);
    expect(at("/?utm_source=tiktok&fbclid=123")).toBe(true);
    expect(at("/#features")).toBe(true);
    expect(at("/app")).toBe(false);
    expect(at("/?code=abc")).toBe(false);
    expect(at("/?app=53682&state=xyz")).toBe(false);
    expect(at("/#/list/123")).toBe(false);
    expect(at("/#@mikey")).toBe(false);
    localStorage.opened = "1";
    localStorage.onboarded = "1";
    expect(at("/")).toBe(true);
    localStorage.account = JSON.stringify({ state: { user: { id: "u1" } } });
    expect(at("/")).toBe(false);
    expect(at("/?site")).toBe(true);
    expect(at("/#download")).toBe(true);
    localStorage.removeItem("account");
    localStorage.setItem("sleeve-auth", JSON.stringify({ access_token: "tok" }));
    expect(at("/")).toBe(false);
    sessionStorage.handoff = "1";
    expect(at("/")).toBe(false);
    sessionStorage.removeItem("handoff");
    localStorage.clear();
    at("/");
  });
});

describe("audit regression tests", () => {
  it("detects obfuscated profanity without ReDoS and avoids false positives", () => {
    expect(rude("f\u200bu\u200bc\u200bk")).toBe(true);
    expect(rude("f\u00fc\u0308ck")).toBe(true);
    expect(rude("f_u_c_k")).toBe(true);
    expect(rude("f" + "u".repeat(500) + "c" + "k".repeat(500) + "!")).toBe(true);
    for (const ok of ["spices", "cocker spaniel", "pricked", "shiitake mushrooms", "fukuoka", "fukushima", "flame retardant"]) {
      expect(rude(ok)).toBe(false);
    }
  });

  it("validates avatar and cover image URLs strictly", () => {
    expect(safeImageUrl("https://cdn.example.com/art.jpg")).toBe("https://cdn.example.com/art.jpg");
    const jpeg = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
    expect(safeImageUrl(jpeg)).toBe(jpeg);
    for (const bad of [
      "javascript:alert(1)",
      "http://cdn.example.com/art.jpg",
      "https://localhost/art.jpg",
      "https://127.0.0.1/art.jpg",
      "https://192.168.1.1/art.jpg",
      "data:image/svg+xml,<svg/>",
      "data:image/png;base64," + "A".repeat(250_000),
    ]) {
      expect(safeImageUrl(bad)).toBeUndefined();
    }
  });

  it("scrubs Windows paths and large song lists efficiently", () => {
    const bigList = Array.from({ length: 1200 }, (_, i) => `Custom Track ${i}`);
    const out = scrub(String.raw`Missing file C:\Users\mike\Music\song.mp3 playing Custom Track 999 for a@b.com`, bigList);
    expect(out).toBe("Missing file [path] playing [song] for [email]");
  });

  it("parses CSV files with BOM, unquoted mid-field quotes, and escaped quotes", () => {
    const csv = '\uFEFFTrack Name,Artist Name(s)\r\n12" Mix,"DJ ""Ace"""\r\nNext Song,Someone';
    expect(parseCsv(csv)).toEqual([
      ["Track Name", "Artist Name(s)"],
      ['12" Mix', 'DJ "Ace"'],
      ["Next Song", "Someone"],
    ]);
    const rows = parsePlaylistCsv(csv);
    expect(rows.map((r) => [r.title, r.artist])).toEqual([
      ['12" Mix', 'DJ "Ace"'],
      ["Next Song", "Someone"],
    ]);
  });

  it("handles safe storage helpers gracefully on invalid JSON or round-trips", () => {
    expect(safeJson("{bad json", { ok: false })).toEqual({ ok: false });
    expect(safeJson('{"ok":true}', { ok: false })).toEqual({ ok: true });
    safeLsSet("audit:test", "hello");
    expect(safeLsGet("audit:test")).toBe("hello");
    safeLsDel("audit:test");
    expect(safeLsGet("audit:test")).toBeNull();
  });

  it("validates library export schemas in restore()", async () => {
    const prevGuest = gate.guest;
    gate.guest = () => false;
    try {
      const fileOf = (text: string, name = "export.json") => ({ name, size: text.length, text: async () => text }) as unknown as File;
      expect(await restore(fileOf("[]"))).toBe(false);
      expect(await restore(fileOf(JSON.stringify({ liked: [{ id: "1", title: "Missing Artists" }], saved: [], playlists: [] })))).toBe(false);
      expect(await restore(fileOf(JSON.stringify({ liked: [], saved: [], playlists: [{ id: "p1", name: "Bad", tracks: [{ id: "1" }] }] })))).toBe(false);
      const valid = {
        liked: [{ id: "yt1", title: "Valid Song", artists: [{ name: "Artist" }] }],
        saved: [],
        playlists: [{ id: "p1", name: "Mix", tracks: [{ id: "yt1", title: "Valid Song", artists: [{ name: "Artist" }] }] }],
      };
      expect(await restore(fileOf(JSON.stringify(valid)))).toBe(true);
      expect(useLibrary.getState().playlists[0]?.name).toBe("Mix");
      clearLibrary();
    } finally {
      gate.guest = prevGuest;
    }
  });

  it("extracts session_id from base64url JWTs and ignores malformed tokens", () => {
    const b64u = (obj: object) => btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    // Include bytes that produce base64url '-'/'_' and non-multiple-of-4 unpadded length
    const jwt = `${b64u({ alg: "HS256" })}.${b64u({ session_id: "sess-123_abc", sub: "u?>>" })}.sig`;
    expect(sessionId(jwt)).toBe("sess-123_abc");
    expect(sessionId(`${b64u({ alg: "HS256" })}.${b64u({ sub: "no-sid" })}.sig`)).toBeUndefined();
    expect(sessionId(`${b64u({ alg: "HS256" })}.${b64u({ session_id: 42 })}.sig`)).toBeUndefined();
    expect(sessionId(`${b64u({ alg: "HS256" })}.${b64u({ session_id: "" })}.sig`)).toBeUndefined();
    expect(sessionId("not-a-jwt")).toBeUndefined();
    expect(sessionId("a.!!!.c")).toBeUndefined();
    expect(sessionId(undefined)).toBeUndefined();
  });

  it("splits English words into syllables while preserving characters and spaces", () => {
    for (const w of ["beautiful ", "together,", "everything's ", "little ", "loved ", "wanted ", "good-bye ", "cat ", "東京"]) {
      const parts = splitSyllables(w);
      expect(parts.join("")).toBe(w);
    }
    expect(splitSyllables("beautiful ")).toEqual(["beau", "ti", "ful "]);
    expect(splitSyllables("together ")).toEqual(["to", "ge", "ther "]);
    expect(splitSyllables("little ")).toEqual(["lit", "tle "]);
    expect(splitSyllables("loved ")).toEqual(["loved "]);
    expect(splitSyllables("wanted ")).toEqual(["wan", "ted "]);
    expect(splitSyllables("good-bye ")).toEqual(["good-", "bye "]);
  });

  it("parses NetEase YRC syllable lines and filters credit headers", () => {
    const yrc = [
      '{"t":0,"c":[{"tx":"Credit"}]}',
      "[0,1000](0,500,0)作词 : (500,500,0)Someone",
      "[1200,1500](1200,300,0)Hel(1500,400,0)lo (1900,800,0)world",
    ].join("\n");
    const lines = parseYrc(yrc);
    expect(lines).toHaveLength(2);
    expect(lines[1].time).toBeCloseTo(1.2);
    expect(lines[1].end).toBeCloseTo(2.7);
    expect(lines[1].text).toBe("Hello world");
    expect(lines[1].words).toEqual([
      { time: 1.2, end: 1.5, text: "Hel" },
      { time: 1.5, end: 1.9, text: "lo " },
      { time: 1.9, end: 2.7, text: "world" },
    ]);
  });

  it("parses nested TTML syllables, multiple x-bg backing vocals, and partial multi-word spans", () => {
    const ttml = `<?xml version="1.0" encoding="utf-8"?>
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" xmlns:itunes="http://music.apple.com/lyric-ttml-internal" itunes:timing="Word">
  <body><div>
    <p begin="1.0s" end="4.0s">
      <span><span begin="1.0s" end="1.4s">beau</span><span begin="1.4s" end="1.8s">ty</span></span>
      <span begin="1.8s" end="2.8s">in the</span>
      <span ttm:role="x-bg"><span begin="2.8s" end="3.2s">ooh</span></span>
      <span ttm:role="x-bg"><span begin="3.3s" end="3.8s">yeah</span></span>
    </p>
  </div></body>
</tt>`;
    const parsed = parseTtml(ttml);
    expect(parsed).toBeDefined();
    expect(parsed!.lines).toHaveLength(1);
    const line = parsed!.lines[0];
    expect(line.text).toBe("beauty in the");
    expect(line.words?.map((w) => w.text)).toEqual(["beau", "ty ", "in ", "the"]);
    expect(line.bg).toBe("ooh yeah");
    expect(line.bgWords?.map((w) => w.text)).toEqual(["ooh ", "yeah"]);
  });

  it("keeps index aligned in moveInQueue and accepts HTTPS Jam audio URLs in gone/unavailable", () => {
    const t = (id: string) => ({ id, title: id, artists: [{ name: "Artist" }] });
    useStore.setState({ queue: [t("a"), t("b"), t("c"), t("d")], index: 1, added: 1 });
    // Moving current track is ignored
    moveInQueue(1, 2);
    expect(useStore.getState().index).toBe(1);
    expect(useStore.getState().queue.map((x) => x.id)).toEqual(["a", "b", "c", "d"]);
    // Moving a track from after index to before index shifts index right so "b" stays current
    moveInQueue(2, 0);
    expect(useStore.getState().index).toBe(2);
    expect(useStore.getState().queue[useStore.getState().index]?.id).toBe("b");
    // Moving a track from before index to after index shifts index left so "b" stays current
    moveInQueue(0, 3);
    expect(useStore.getState().index).toBe(1);
    expect(useStore.getState().queue[useStore.getState().index]?.id).toBe("b");
    useStore.setState({ queue: [], index: -1, added: 0 });

    const prevHas = files.has;
    files.has = () => false;
    try {
      expect(gone({ id: "jam-file:1", title: "Remote Jam File", artists: [], file: "https://example.supabase.co/storage/v1/object/sign/jam-audio/a/b?token=1" })).toBe(false);
      expect(unavailable({ id: "jam-file:1", title: "Remote Jam File", artists: [], file: "https://example.supabase.co/storage/v1/object/sign/jam-audio/a/b?token=1" })).toBe(false);
      expect(gone({ id: "file:/missing.mp3", title: "Local Missing", artists: [], file: "/missing.mp3" })).toBe(true);
    } finally {
      files.has = prevHas;
    }
  });

  it("parses CSV delimiters/units/explicit, Apple Smart Playlists, and stripped track numbers", () => {
    const semi = "Track Name;Artist Name;Duration (ms);Explicit;Track URI\nStarboy;The Weeknd;230453;True;https://open.spotify.com/track/7MXVkk9YMctZqd1Srtv4MB?si=abc123\n";
    const rows = parsePlaylistCsv(semi);
    expect(rows).toMatchObject([{ title: "Starboy", artist: "The Weeknd", secs: 230, explicit: true, id: "sp:7MXVkk9YMctZqd1Srtv4MB" }]);

    const tsv = "Title\tArtist\tDuration (s)\nNights\tFrank Ocean\t307\n";
    expect(parsePlaylistCsv(tsv)).toMatchObject([{ title: "Nights", artist: "Frank Ocean", secs: 307, explicit: false }]);

    const smartXml = `<?xml version="1.0"?><plist version="1.0"><dict>
      <key>Tracks</key><dict><key>1</key><dict><key>Name</key><string>Solo</string><key>Artist</key><string>Frank Ocean</string></dict></dict>
      <key>Playlists</key><array>
        <dict><key>Name</key><string>Recently Played</string><key>Smart Info</key><data></data><key>Playlist Items</key><array><dict><key>Track ID</key><integer>1</integer></dict></array></dict>
        <dict><key>Name</key><string>Real List</string><key>Playlist Items</key><array><dict><key>Track ID</key><integer>1</integer></dict></array></dict>
      </array>
    </dict></plist>`;
    const lib = parseAppleLibrary(smartXml);
    expect(lib.playlists.map((p) => p.name)).toEqual(["Real List"]);
    expect(parseAppleLibrary("<plist><broken").parseError).toBe(true);

    expect(guessTags({ title: "01. Drake - One Dance [Official Audio]", artist: "", album: "" })).toEqual({
      title: "One Dance",
      artist: "Drake",
      feat: "",
      album: "",
    });
  });

  it("parses M3U, PLS, XSPF, ListenBrainz links, standard Spotify history, and ZIP archives", async () => {
    const m3u = parseM3u("#EXTM3U\n#PLAYLIST:Night Drive\n#EXTINF:243,Kavinsky - Nightcall\nhttps://example.com/1.mp3\n/Music/02 - M83 - Midnight City.flac\n");
    expect(m3u.name).toBe("Night Drive");
    expect(m3u.rows).toEqual([
      { title: "Nightcall", artist: "Kavinsky", secs: 243 },
      { title: "Midnight City", artist: "M83" },
    ]);

    expect(parsePls("[playlist]\nFile1=/Music/a.mp3\nTitle1=Daft Punk - Voyager\nLength1=228\nNumberOfEntries=1\n")).toEqual([
      { title: "Voyager", artist: "Daft Punk", secs: 228 },
    ]);

    const xspf = parseXspf(`<?xml version="1.0" encoding="UTF-8"?>
<playlist version="1" xmlns="http://xspf.org/ns/0/">
  <title>Space Mix</title>
  <trackList><track><title>Time</title><creator>Pink Floyd</creator><album>DSOTM</album><duration>413000</duration></track></trackList>
</playlist>`);
    expect(xspf.name).toBe("Space Mix");
    expect(xspf.rows).toEqual([{ title: "Time", artist: "Pink Floyd", album: "DSOTM", secs: 413 }]);

    expect(isLink("https://listenbrainz.org/playlist/12345678-1234-1234-1234-1234567890ab")).toBe(true);

    const std = readSpotifyData([[
      { endTime: "2024-03-15 14:22", artistName: "Drake", trackName: "One Dance", msPlayed: 173986 },
      { endTime: "2024-03-15 14:25", artistName: "Drake", trackName: "Skipped", msPlayed: 5000 },
    ]]);
    expect(std.plays).toHaveLength(1);
    expect(std.plays[0].t.title).toBe("One Dance");
    expect(std.plays[0].t.artists[0].name).toBe("Drake");
    expect(std.plays[0].at).toBe(Date.parse("2024-03-15T14:22Z"));

    const deflate = async (data: Uint8Array) => {
      const cs = new CompressionStream("deflate-raw");
      const w = cs.writable.getWriter();
      const copy = new Uint8Array(data.byteLength);
      copy.set(data);
      void w.write(copy).then(() => w.close());
      return new Uint8Array(await new Response(cs.readable).arrayBuffer());
    };
    const buildZip = async (items: { name: string; data: Uint8Array; deflate?: boolean }[]) => {
      const parts: Uint8Array[] = [];
      const cds: Uint8Array[] = [];
      let off = 0;
      for (const it of items) {
        const nameBytes = new TextEncoder().encode(it.name);
        const comp = it.deflate ? await deflate(it.data) : it.data;
        const method = it.deflate ? 8 : 0;
        const lfh = new Uint8Array(30 + nameBytes.length);
        const lv = new DataView(lfh.buffer);
        lv.setUint32(0, 0x04034b50, true);
        lv.setUint16(4, 20, true);
        lv.setUint16(8, method, true);
        lv.setUint32(18, comp.length, true);
        lv.setUint32(22, it.data.length, true);
        lv.setUint16(26, nameBytes.length, true);
        lfh.set(nameBytes, 30);
        parts.push(lfh, comp);

        const cd = new Uint8Array(46 + nameBytes.length);
        const cv = new DataView(cd.buffer);
        cv.setUint32(0, 0x02014b50, true);
        cv.setUint16(4, 20, true);
        cv.setUint16(6, 20, true);
        cv.setUint16(10, method, true);
        cv.setUint32(20, comp.length, true);
        cv.setUint32(24, it.data.length, true);
        cv.setUint16(28, nameBytes.length, true);
        cv.setUint32(42, off, true);
        cd.set(nameBytes, 46);
        cds.push(cd);
        off += lfh.length + comp.length;
      }
      const cdSize = cds.reduce((n, b) => n + b.length, 0);
      const eocd = new Uint8Array(22);
      const ev = new DataView(eocd.buffer);
      ev.setUint32(0, 0x06054b50, true);
      ev.setUint16(8, items.length, true);
      ev.setUint16(10, items.length, true);
      ev.setUint32(12, cdSize, true);
      ev.setUint32(16, off, true);
      const out = new Uint8Array(off + cdSize + 22);
      let cur = 0;
      for (const p of [...parts, ...cds, eocd]) out.set(p, cur), (cur += p.length);
      return out;
    };
    const enc = new TextEncoder();
    const zipBytes = await buildZip([
      { name: "Spotify Account Data/YourLibrary.json", data: enc.encode('{"tracks":[]}'), deflate: true },
      { name: "__MACOSX/._YourLibrary.json", data: enc.encode("junk") },
      { name: "../evil.json", data: enc.encode("{}") },
      { name: "readme.txt", data: enc.encode("hi") },
    ]);
    const entries = await readZipEntries(zipBytes, /\.json$/i);
    expect(entries.map((e) => e.name)).toEqual(["Spotify Account Data/YourLibrary.json"]);
    expect(await entries[0].text()).toBe('{"tracks":[]}');
  });

  it("parses Spotify profile URLs, URIs, and usernames and extracts pasted track links", async () => {
    expect(await parseSpotifyUser("https://open.spotify.com/user/31abcXYZ_1?si=foo")).toBe("31abcXYZ_1");
    expect(await parseSpotifyUser("https://open.spotify.com/intl-de/user/mike.cole")).toBe("mike.cole");
    expect(await parseSpotifyUser("spotify:user:wizzler")).toBe("wizzler");
    expect(await parseSpotifyUser("wizzler")).toBe("wizzler");
    expect(await parseSpotifyUser("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M")).toBeUndefined();
    expect(await parseSpotifyUser("")).toBeUndefined();

    const pasted = [
      "https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=abc",
      "spotify:track:7MXVkk9YMctZqd1Srtv4MB",
      "https://open.spotify.com/intl-fr/episode/1A2B3C4D5E6F7G8H9I0J1K",
      "https://open.spotify.com/local/Artist/Album/Title/180",
    ].join("\n");
    expect(extractSpotifyTrackLinks(pasted)).toEqual([
      { kind: "track", id: "4cOdK2wGLETKBW3PvgPWqT" },
      { kind: "track", id: "7MXVkk9YMctZqd1Srtv4MB" },
      { kind: "episode", id: "1A2B3C4D5E6F7G8H9I0J1K" },
      { kind: "local", path: "Artist/Album/Title/180" },
    ]);
    expect(extractSpotifyTrackLinks("https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT")).toEqual([
      { kind: "track", id: "4cOdK2wGLETKBW3PvgPWqT" },
    ]);
  });

  it("diffs guest libraries against an account and builds order-independent signatures", () => {
    const guest = {
      items: new Map<string, unknown>([
        ["liked:yt1", { id: "yt1", title: "Midnight City" }],
        ["playlist:p1", { id: "p1", name: "Roadtrip", tracks: [{ id: "t1" }, { id: "t2" }] }],
        ["saved:alb1", { id: "alb1", title: "Hurry Up, We're Dreaming" }],
        ["followed:art1", { id: "art1", name: "M83" }],
      ]),
      local: { folders: [], files: { "/Music/demo.mp3": { title: "Demo Track" } }, edits: {} },
    };

    const fullAccount = new Map<string, unknown>([
      ["liked:yt1", { id: "yt1", title: "Midnight City" }],
      ["playlist:p1", { id: "p1", name: "Roadtrip", tracks: [{ id: "t1" }, { id: "t2" }, { id: "t3" }] }],
      ["saved:alb1", { id: "alb1", title: "Hurry Up, We're Dreaming" }],
      ["followed:art1", { id: "art1", name: "M83" }],
    ]);
    expect(diffGuest(guest, fullAccount, { "/Music/demo.mp3": { title: "Demo Track" } })).toEqual({
      songs: 0,
      lists: 0,
      onlySongTitle: undefined,
    });

    // Existing playlist gains a track present only in the guest playlist
    const partialPlaylistAccount = new Map(fullAccount);
    partialPlaylistAccount.set("playlist:p1", { id: "p1", name: "Roadtrip", tracks: [{ id: "t1" }] });
    expect(diffGuest(guest, partialPlaylistAccount, { "/Music/demo.mp3": { title: "Demo Track" } })).toEqual({
      songs: 0,
      lists: 1,
      onlySongTitle: undefined,
    });

    // Single new song extracts its title cleanly
    const singleSongGuest = {
      items: new Map<string, unknown>([["liked:yt1", { id: "yt1", title: "Midnight City" }]]),
      local: { folders: [], files: {}, edits: {} },
    };
    expect(diffGuest(singleSongGuest, new Map(), {})).toEqual({
      songs: 1,
      lists: 0,
      onlySongTitle: "Midnight City",
    });

    // Signature is deterministic across item insertion order and sensitive to changes
    const reordered = {
      items: new Map<string, unknown>([...guest.items].reverse()),
      local: guest.local,
    };
    expect(guestSig(guest)).toBe(guestSig(reordered));
    const modified = {
      items: new Map<string, unknown>([...guest.items, ["liked:yt2", { id: "yt2", title: "Outro" }]]),
      local: guest.local,
    };
    expect(guestSig(modified)).not.toBe(guestSig(guest));
  });

  it("round-trips theme colours through the colour picker", () => {
    expect(hsvToHex(...hexToHsv("#e8480c"))).toBe("#e8480c");
    expect(hsvToHex(...hexToHsv("#6b47ff"))).toBe("#6b47ff");
    expect(hsvToHex(...hexToHsv("#10c48a"))).toBe("#10c48a");
  });

  it("navigates with a single linear history across sidebar items and Back/Forward", () => {
    const prevGate = gate.guest;
    gate.guest = () => false;
    try {
      useStore.setState({ stack: [{ name: "home" }], ahead: [], sheet: undefined });

      // Exact repro: Home -> Browse -> History -> Home -> Browse must land on Browse
      go("home");
      go("browse");
      open({ name: "history" });
      go("home");
      go("browse");

      expect(useStore.getState().stack.map(viewKey)).toEqual(["home", "browse", "history", "home", "browse"]);
      expect(useStore.getState().ahead).toEqual([]);
      expect(canBack(useStore.getState())).toBe(true);
      expect(canForward(useStore.getState())).toBe(false);

      // Back / Forward walk the exact visited sequence
      back();
      expect(viewKey(useStore.getState().stack.at(-1)!)).toBe("home");
      expect(canForward(useStore.getState())).toBe(true);
      back();
      expect(viewKey(useStore.getState().stack.at(-1)!)).toBe("history");
      back();
      expect(viewKey(useStore.getState().stack.at(-1)!)).toBe("browse");
      back();
      expect(viewKey(useStore.getState().stack.at(-1)!)).toBe("home");
      expect(canBack(useStore.getState())).toBe(false);

      // Navigating to the current view is a no-op (keeps ahead, closes sheet)
      useStore.setState({ sheet: "lyrics" });
      go("home");
      expect(useStore.getState().stack.map(viewKey)).toEqual(["home"]);
      expect(useStore.getState().ahead.map(viewKey)).toEqual(["browse", "history", "home", "browse"]);
      expect(useStore.getState().sheet).toBeUndefined();

      forward();
      expect(viewKey(useStore.getState().stack.at(-1)!)).toBe("browse");
      // Opening a new view clears ahead
      open({ name: "settings" });
      expect(useStore.getState().ahead).toEqual([]);
      expect(useStore.getState().stack.map(viewKey)).toEqual(["home", "browse", "settings"]);

      // History caps at 50 entries
      for (let i = 0; i < 60; i++) open({ name: "artist", id: `art-${i}` });
      expect(useStore.getState().stack).toHaveLength(50);
      expect(viewKey(useStore.getState().stack.at(-1)!)).toBe("artist:art-59");

      // Deleting a playlist removes its pages, compacts consecutive duplicates, and falls back to home if empty
      const pid = newPlaylist([], undefined, "Temp Mix");
      expect(pid).toBeTruthy();
      useStore.setState({
        stack: [{ name: "home" }, { name: "playlist", id: pid }, { name: "home" }],
        ahead: [{ name: "playlist", id: pid }, { name: "home" }],
      });
      deletePlaylist(pid);
      expect(useStore.getState().stack.map(viewKey)).toEqual(["home"]);
      expect(useStore.getState().ahead).toEqual([]);

      const pid2 = newPlaylist([], undefined, "Only Mix");
      useStore.setState({ stack: [{ name: "playlist", id: pid2 }], ahead: [] });
      deletePlaylist(pid2);
      expect(useStore.getState().stack.map(viewKey)).toEqual(["home"]);
    } finally {
      gate.guest = prevGate;
      useStore.setState({ stack: [{ name: "home" }], ahead: [], sheet: undefined, toast: undefined });
      useLibrary.setState({ liked: [], saved: [], playlists: [], followed: [], folders: [], pinned: ["liked", "local"], hidden: [], blocked: [], genres: [] });
    }
  });
});

describe("nonstop engine", () => {
  const mk = (id: string, title: string, artist = "Artist", fresh?: true) => ({
    id,
    title,
    artists: [{ name: artist }],
    ...(fresh && { fresh }),
  });

  it("interleaves yours and new-to-you tracks according to the dial with pool fallback", () => {
    const mine = [mk("m1", "Mine 1"), mk("m2", "Mine 2"), mk("m3", "Mine 3"), mk("m4", "Mine 4")];
    const fresh = [mk("f1", "New 1", "NewA", true), mk("f2", "New 2", "NewB", true), mk("f3", "New 3", "NewC", true), mk("f4", "New 4", "NewD", true)];

    expect(interleaveStation(mine, fresh, 0).map((t) => t.id)).toEqual(["m1", "m2", "m3", "m4", "f1", "f2", "f3", "f4"]);
    expect(interleaveStation(mine, fresh, 1).map((t) => t.id)).toEqual(["f1", "f2", "f3", "f4", "m1", "m2", "m3", "m4"]);

    const mix = interleaveStation(mine, fresh, 1 / 3, 6);
    expect(mix).toHaveLength(6);
    expect(mix.filter((t) => t.fresh)).toHaveLength(2);
    expect(mix.filter((t) => !t.fresh)).toHaveLength(4);

    // Falls back to remaining pool when one is empty
    expect(interleaveStation([], fresh, 0, 3).map((t) => t.id)).toEqual(["f1", "f2", "f3"]);
    expect(interleaveStation(mine, [], 1, 3).map((t) => t.id)).toEqual(["m1", "m2", "m3"]);
  });

  it("keeps Found on Nonstop working even after a fresh station song enters recent plays", () => {
    const prevGate = gate.guest;
    gate.guest = () => false;
    try {
      useLibrary.setState({ liked: [], saved: [], playlists: [], followed: [], folders: [], pinned: ["liked", "local"], hidden: [], blocked: [], genres: [] });
      const freshSong = mk("yt_fresh_1", "Velvet Hours", "Juno Park", true);
      useHistory.setState({ recent: [freshSong] }); // simulates 30s playback logging to recent
      useNonstop.setState({
        stations: [{ id: "st1", name: "Late night", mood: "Late night", colour: "lilac", about: "Slow and warm", seeds: [freshSong], dial: 1 / 3, at: 1, notes: [], trail: [], dismissed: [] }],
        found: [],
        dial: 1 / 3,
      });
      useStore.setState({ source: "nonstop:st1", queue: [freshSong], index: 0 });

      toggleLike(freshSong);

      const ns = useNonstop.getState();
      expect(ns.found).toHaveLength(1);
      expect(ns.found[0].t.id).toBe("yt_fresh_1");
      expect(ns.found[0].on).toBe("st1");
      expect(ns.stations[0].notes.at(-1)).toMatchObject({ kind: "like", title: "Velvet Hours" });
    } finally {
      gate.guest = prevGate;
      useNonstop.setState(useNonstop.getInitialState());
      useHistory.setState({ recent: [] });
      useStore.setState({ source: undefined, queue: [], index: -1, toast: undefined });
      useLibrary.setState({ liked: [], saved: [], playlists: [], followed: [], folders: [], pinned: ["liked", "local"], hidden: [], blocked: [], genres: [] });
    }
  });

  it("handles dismiss, dial collapsing, keepOnStation, addSeed, rename, and buildTrailTimeline cleanly", () => {
    const prevGate = gate.guest;
    gate.guest = () => false;
    const t1 = mk("s1", "First Song", "Alpha");
    const t2 = mk("s2", "Skip Song", "Beta", true);
    const t3 = mk("s3", "Seed Song", "Gamma");
    const t4 = mk("s4", "Reflections", "The Neighbourhood", true);
    useNonstop.setState({
      stations: [{ id: "st2", name: "Run", mood: "Run", colour: "tomato", about: "Fast, then faster", seeds: [t1], dial: 0.5, at: 1, notes: [], trail: [], dismissed: [] }],
      found: [],
      dial: 0.5,
    });
    useStore.setState({ source: "nonstop:st2", queue: [t1, t2, t4], index: 0 });
    useLibrary.setState({ liked: [], saved: [], playlists: [], followed: [], folders: [], pinned: ["liked", "local"], hidden: [], blocked: [], genres: [] });

    try {
      // Dial changes before any song plays do not spam the Trail
      setDial("st2", 1);
      expect(useNonstop.getState().stations[0].notes.filter((n) => n.kind === "dial")).toHaveLength(0);

      // Simulate a song playing on the station
      useNonstop.setState((n) => ({
        stations: n.stations.map((s) => (s.id === "st2" ? { ...s, trail: [{ at: 1000, t: t1 }] } : s)),
      }));

      dismissOnStation("st2", 1, t2);
      expect(useStore.getState().queue.map((t) => t.id)).toEqual(["s1", "s4"]);
      expect(useNonstop.getState().stations[0].dismissed).toContain("s2");
      expect(useNonstop.getState().stations[0].notes.at(-1)).toMatchObject({ kind: "dismiss", title: "Skip Song" });

      setDial("st2", 0);
      setDial("st2", 1); // switching again before another song plays replaces the previous dial note
      const dialNotes = useNonstop.getState().stations[0].notes.filter((n) => n.kind === "dial");
      expect(dialNotes).toHaveLength(1);
      expect(dialNotes[0]).toMatchObject({ kind: "dial", dir: "new", dial: 1 });

      // keepOnStation likes + adds to found + adds seed + logs ONE merged note (no duplicate like pill)
      keepOnStation("st2", t4);
      expect(useNonstop.getState().found.map((f) => f.t.id)).toContain("s4");
      expect(useNonstop.getState().stations[0].seeds[0].id).toBe("s4");
      const lastTwo = useNonstop.getState().stations[0].notes.slice(-2);
      expect(lastTwo.filter((n) => n.kind === "like")).toHaveLength(0);
      expect(lastTwo.at(-1)).toMatchObject({ kind: "more", title: "Reflections", liked: true });

      addSeed("st2", t3);
      expect(useNonstop.getState().stations[0].seeds[0].id).toBe("s3");
      expect(useNonstop.getState().stations[0].notes.at(-1)).toMatchObject({ kind: "seed", title: "Seed Song" });

      renameStation("st2", "  Night Tempo  ");
      expect(useNonstop.getState().stations[0].name).toBe("Night Tempo");
      expect(useNonstop.getState().stations[0].mood).toBeUndefined();

      // buildTrailTimeline drops pre-play dial noise, collapses gaps, and attaches current-song actions onto Now (never dangling after Now)
      const timeline = buildTrailTimeline(
        [{ at: 1000, t: t1 }, { at: 2000, t: t3 }],
        [
          { at: 500, kind: "dial", dir: "new", dial: 1 }, // before first song -> dropped
          { at: 1200, kind: "dial", dir: "yours", dial: 0 },
          { at: 1300, kind: "dial", dir: "new", dial: 1 }, // collapses with 1200
          { at: 1400, kind: "skip", count: 1 },
          { at: 1500, kind: "skip", count: 2 }, // sums to 3
          { at: 2500, kind: "more", title: "Reflections", liked: true }, // during Now song
        ],
        t3,
      );
      expect(timeline).toHaveLength(2);
      expect(timeline[0].before).toEqual([]);
      expect(timeline[1].isNow).toBe(true);
      expect(timeline[1].before).toHaveLength(2);
      expect(timeline[1].before[0]).toMatchObject({ kind: "dial", dial: 1 });
      expect(timeline[1].before[1]).toMatchObject({ kind: "skip", count: 3 });
      expect(timeline[1].during).toHaveLength(1);
      expect(timeline[1].during[0]).toMatchObject({ kind: "more", title: "Reflections", liked: true });

      // Legacy persisted notes without `kind` normalize dial noise and merge old like+more pairs
      const legacyTimeline = buildTrailTimeline(
        [{ at: 1000, t: t1 }, { at: 2000, t: t3 }],
        [
          { at: 400, text: "Dial to more yours" }, // pre-play dial -> normalized & dropped
          { at: 500, text: "Dial to more new" },   // pre-play dial -> normalized & dropped
          { at: 1200, kind: "like", title: "Reflections" },
          { at: 1250, kind: "more", title: "Reflections" }, // merges with like within 5s
        ],
        t3,
      );
      expect(legacyTimeline[0].before).toEqual([]);
      expect(legacyTimeline[1].before).toHaveLength(1);
      expect(legacyTimeline[1].before[0]).toMatchObject({ kind: "more", title: "Reflections", liked: true });

      // Live DJ nudges set, collapse during the same track, and clear when toggled again
      setNudge("st2", "slower");
      expect(useNonstop.getState().stations[0].nudge).toBe("slower");
      expect(useNonstop.getState().stations[0].notes.at(-1)).toMatchObject({ kind: "nudge", nudge: "slower" });
      setNudge("st2", "faster");
      expect(useNonstop.getState().stations[0].nudge).toBe("faster");
      expect(useNonstop.getState().stations[0].notes.at(-1)).toMatchObject({ kind: "nudge", nudge: "faster" });
      setNudge("st2", "faster");
      expect(useNonstop.getState().stations[0].nudge).toBeUndefined();
      expect(useNonstop.getState().stations[0].notes.at(-1)).toMatchObject({ kind: "nudge", nudge: null });

      // Legacy mood stations without `mood` are still recognized by name
      expect(stationMoodId({ id: "m1", name: "Late night", colour: "lilac", about: "Slow and warm", seeds: [], dial: 0.5, at: 1, notes: [] })).toBe("Late night");
      expect(stationMoodId(useNonstop.getState().stations[0])).toBeUndefined();

      // Rediscovered only flags songs liked over 30 days ago that aren't in recent plays
      const dayMs = 86_400_000;
      const now = Date.now();
      const playlistOnly = mk("r-pl", "Top Hit", "Pop");
      const recentLike = { ...mk("r-new", "Fresh Like", "Pop"), at: now - 5 * dayMs };
      const oldRecent = { ...mk("r-played", "Old But Played", "Pop"), at: now - 45 * dayMs };
      const oldForgotten = { ...mk("r-old", "Forgotten Gem", "Pop"), at: now - 45 * dayMs };
      useLibrary.setState({
        ...useLibrary.getState(),
        liked: [recentLike, oldRecent, oldForgotten],
        playlists: [{ id: "pl-top", name: "Today's Top Hits", tracks: [playlistOnly] }],
      });
      useHistory.setState({ recent: [oldRecent] });
      expect(isRediscoveredSong(playlistOnly)).toBe(false);
      expect(isRediscoveredSong(recentLike)).toBe(false);
      expect(isRediscoveredSong(oldRecent)).toBe(false);
      expect(isRediscoveredSong(oldForgotten)).toBe(true);

      // Cover collages deduplicate same song, differently-sized image URLs, and same-album tracks
      expect(
        uniqueCoverThumbs([
          { ...mk("c1", "Friends", "Chase Atlantic"), thumb: "https://lh3.googleusercontent.com/abc=w60-h60-l90-rj", album: "PHASES", albumId: "alb1" },
          { ...mk("c2", "Friends", "Chase Atlantic"), thumb: "https://lh3.googleusercontent.com/abc=w544-h544-l90-rj", album: "PHASES" }, // same song + same base URL
          { ...mk("c3", "Friends", "Chase Atlantic"), thumb: "https://is1-ssl.mzstatic.com/other.jpg" }, // same song different artwork URL
          { ...mk("c4", "Stuck", "Chase Atlantic"), thumb: "https://lh3.googleusercontent.com/other=w120-h120", album: "PHASES" }, // different song, same album
          { ...mk("c5", "Reflections", "The Neighbourhood"), thumb: "https://lh3.googleusercontent.com/n1=w120-h120" },
          { ...mk("c6", "505", "Arctic Monkeys"), thumb: "https://cdn-images.dzcdn.net/images/cover/xyz/120x120-000.jpg" },
          { ...mk("c7", "505", "Arctic Monkeys"), thumb: "https://cdn-images.dzcdn.net/images/cover/xyz/500x500-000.jpg" }, // same deezer cover different size
          { ...mk("c8", "Sweater Weather", "The Neighbourhood"), thumb: "https://i.scdn.co/image/ab67616d00001e02abcd" },
          { ...mk("c9", "Starboy", "The Weeknd"), thumb: "https://i.scdn.co/image/ab67616d0000b273efgh" },
        ]),
      ).toEqual([
        "https://lh3.googleusercontent.com/abc=w60-h60-l90-rj",
        "https://lh3.googleusercontent.com/n1=w120-h120",
        "https://cdn-images.dzcdn.net/images/cover/xyz/120x120-000.jpg",
        "https://i.scdn.co/image/ab67616d00001e02abcd",
      ]);
    } finally {
      gate.guest = prevGate;
      useNonstop.setState(useNonstop.getInitialState());
      useHistory.setState({ recent: [] });
      useStore.setState({ source: undefined, queue: [], index: -1, toast: undefined });
      useLibrary.setState({ liked: [], saved: [], playlists: [], followed: [], folders: [], pinned: ["liked", "local"], hidden: [], blocked: [], genres: [] });
    }
  });

  it("syncLineTimes pulls late line timestamps earlier to word 1 while staying monotonic", () => {
    const unchanged = [
      { time: 1.0, text: "Already synced", words: [{ time: 1.1, end: 1.5, text: "Already " }, { time: 1.5, end: 2.0, text: "synced" }] },
      { time: 2.5, text: "No words" },
    ];
    expect(syncLineTimes(unchanged)).toBe(unchanged);

    const synced = syncLineTimes([
      { time: 1.0, text: "First bar", words: [{ time: 1.0, end: 1.6, text: "First " }, { time: 1.6, end: 2.0, text: "bar" }] },
      { time: 2.8, text: "Late bar", words: [{ time: 2.15, end: 2.4, text: "Late " }, { time: 2.4, end: 2.9, text: "bar" }] },
      { time: 3.1, text: "Squeezed bar", words: [{ time: 1.9, end: 2.3, text: "Squeezed " }, { time: 2.3, end: 3.0, text: "bar" }] },
    ]);
    expect(synced[0].time).toBe(1.0);
    expect(synced[1].time).toBe(2.15);
    expect(synced[2].time).toBeCloseTo(2.2, 5);
    expect(synced[2].time).toBeGreaterThan(synced[1].time);

    // A line stamped before the last word of the one before waits briefly for its own first word (capped so late words never snowball).
    const waited = syncLineTimes([
      { time: 1.0, text: "Lay low", words: [{ time: 1.0, end: 1.5, text: "Lay " }, { time: 2.2, end: 2.5, text: "low" }] },
      { time: 2.0, text: "Next", words: [{ time: 2.6, end: 3.0, text: "Next" }] },
      { time: 2.4, text: "After" },
    ]);
    expect(waited[1].time).toBe(2.6);
    expect(waited[2].time).toBe(2.6);

    const capped = syncLineTimes([
      { time: 10.0, text: "Repeat", words: [{ time: 10.1, end: 10.5, text: "Re" }, { time: 16.0, end: 16.5, text: "peat" }] },
      { time: 13.0, text: "Next", words: [{ time: 18.0, end: 18.5, text: "Next" }] },
      { time: 15.0, text: "Stay there" },
    ]);
    expect(capped[1].time).toBe(13.75);
    expect(capped[2].time).toBe(15.0);
  });

  it("identifies official Art Tracks by albumId or square art URL while excluding videos, files, and edits", () => {
    expect(isOfficialTrack({ id: "a", title: "WHEREVER YOU ARE", artists: [{ name: "Chase Atlantic" }], albumId: "MPRE1" })).toBe(true);
    expect(isOfficialTrack({ id: "b", title: "WHEREVER YOU ARE", artists: [{ name: "Chase Atlantic" }], thumb: "https://lh3.googleusercontent.com/abc=w120" })).toBe(true);
    expect(isOfficialTrack({ id: "c", title: "WHEREVER YOU ARE", artists: [{ name: "Chase Atlantic" }], thumb: "https://i.ytimg.com/vi/abc/hqdefault.jpg" })).toBe(false);
    expect(isOfficialTrack({ id: "d", title: "WHEREVER YOU ARE (Slowed)", artists: [{ name: "Chase Atlantic" }], albumId: "MPRE1" })).toBe(false);
    expect(isOfficialTrack({ id: "e", title: "Local", artists: [{ name: "Me" }], file: "/tmp/song.mp3" })).toBe(false);
  });

  it("extracts monthly listeners from Spotify artist page HTML", () => {
    expect(parseSpotifyListeners(`<meta property="og:description" content="Artist · 116.7K monthly listeners."/>`)).toBe("116.7K");
    expect(parseSpotifyListeners(`<meta content="Artist · 29M monthly listeners." name="description"/>`)).toBe("29M");
    expect(parseSpotifyListeners(`<meta property="og:description" content="Artist · 4 monthly listeners."/>`)).toBe("4");
    expect(parseSpotifyListeners(`<span>1,234,567 monthly listeners</span>`)).toBe("1,234,567");
    expect(parseSpotifyListeners(`<meta property="og:description" content="Artist · 0 monthly listeners."/>`)).toBeUndefined();
    expect(parseSpotifyListeners(`<html><body>Artist page</body></html>`)).toBeUndefined();
  });

  it("disambiguates Spotify artists using top tracks and follower count", () => {
    expect(
      pickSpotifyArtist(
        "Dave",
        ["Sprinter", "Starlight"],
        [
          { id: "wrong", name: "Dave", followers: { total: 500 }, popularity: 10 },
          { id: "uk-dave", name: "Dave", followers: { total: 5_000_000 }, popularity: 80 },
        ],
        [
          { name: "Other Song", artists: [{ id: "wrong", name: "Dave" }] },
          { name: "Sprinter", artists: [{ id: "uk-dave", name: "Dave" }, { id: "cench", name: "Central Cee" }] },
        ],
      ),
    ).toBe("uk-dave");

    expect(
      pickSpotifyArtist(
        "Yun Mufasa",
        ["DIENSTAG", "AIRBNBs"],
        [{ id: "muf", name: "YUN MUFASA", followers: { total: 20679 }, popularity: 40 }],
        [{ name: "DIENSTAG", artists: [{ id: "muf", name: "YUN MUFASA" }] }],
      ),
    ).toBe("muf");

    expect(
      pickSpotifyArtist(
        "Скриптонит",
        ["Положение"],
        [{ id: "skryp", name: "Skryptonite", followers: { total: 3_432_187 }, popularity: 63 }],
        [{ name: "Положение", artists: [{ id: "skryp", name: "Skryptonite" }] }],
      ),
    ).toBe("skryp");

    expect(
      pickSpotifyArtist(
        "Mufasa",
        ["Unknown Track"],
        [
          { id: "small", name: "Mufasa", followers: { total: 276 }, popularity: 24 },
          { id: "big", name: "Mufasa", followers: { total: 5643 }, popularity: 61 },
        ],
        [],
      ),
    ).toBe("big");

    expect(
      pickSpotifyArtist(
        "Completely Different",
        ["Song"],
        [{ id: "other", name: "Someone Else", followers: { total: 999999 } }],
        [{ name: "Song", artists: [{ id: "other", name: "Someone Else" }] }],
      ),
    ).toBeUndefined();
  });

  it("preserves cached weekly cover within the same week and resets on a new week", () => {
    const prev = useWeekly.getState().mixes;
    try {
      useWeekly.setState({ mixes: {} });
      const tracks = [{ id: "t1", title: "One", artists: [{ name: "Artist" }], duration: "3:00" }];
      keepWeek("daily-1", 100, tracks);
      keepWeekCover("daily-1", 100, "https://img.example/banner.jpg", 0.35);
      expect(useWeekly.getState().mixes["daily-1"]).toEqual({
        week: 100,
        tracks,
        cover: "https://img.example/banner.jpg",
        coverX: 0.35,
      });

      // Re-saving same week tracks preserves cover + coverX
      keepWeek("daily-1", 100, [...tracks]);
      expect(useWeekly.getState().mixes["daily-1"]?.cover).toBe("https://img.example/banner.jpg");
      expect(useWeekly.getState().mixes["daily-1"]?.coverX).toBe(0.35);

      // Mismatched week ignores keepWeekCover and resets on keepWeek
      keepWeekCover("daily-1", 101, "https://img.example/wrong.jpg", 0.9);
      expect(useWeekly.getState().mixes["daily-1"]?.cover).toBe("https://img.example/banner.jpg");
      keepWeek("daily-1", 101, tracks);
      expect(useWeekly.getState().mixes["daily-1"]).toEqual({ week: 101, tracks });
    } finally {
      useWeekly.setState({ mixes: prev });
    }
  });

  it("assigns deterministic mix band colors and builds featuring/radio metadata like old Mixtape", () => {
    const bandPalette = new Set([
      "#e84054",
      "#f27a24",
      "#339970",
      "#2970c7",
      "#8c47bf",
      "#e35c99",
      "#1a8c99",
      "#bf941f",
    ]);
    const drakeColor = mixBandColor("thisis:drake");
    expect(bandPalette.has(drakeColor)).toBe(true);
    expect(mixBandColor("thisis:drake")).toBe(drakeColor);
    expect(bandPalette.has(mixBandColor("thisis:"))).toBe(true);

    const sampleTracks = [
      { id: "1", title: "Own Song", artists: [{ name: "Drake" }, { name: "21 Savage" }] },
      { id: "2", title: "Feature One", artists: [{ name: "21 Savage" }, { name: "Drake" }] },
      { id: "3", title: "Feature One (feat. Drake)", artists: [{ name: "21 Savage" }, { name: "Drake" }] },
      { id: "4", title: "Feature Two", artists: [{ name: "Travis Scott" }, { name: "drake" }] },
      { id: "5", title: "Feature Three", artists: [{ name: "Future" }, { name: "Drake" }] },
      { id: "6", title: "Feature Four", artists: [{ name: "21 Savage" }, { name: "Drake" }] },
      { id: "7", title: "Unrelated", artists: [{ name: "Future" }, { name: "Metro Boomin" }] },
    ];

    const featTracks = pickFeaturingTracks("Drake", sampleTracks);
    expect(featTracks.map((t) => t.id)).toEqual(["2", "4", "5", "6"]);
    expect(pickFeaturingTracks("Drake", sampleTracks, 2).map((t) => t.id)).toEqual(["2", "4"]);

    expect(radioOtherArtists(sampleTracks, "Drake", 2)).toEqual(["21 Savage", "Future"]);
    expect(radioOtherArtists([{ id: "8", title: "Solo", artists: [{ name: "Drake" }] }], "Drake", 2)).toEqual([]);

    // pickThisIsTracks prefers primary artist tracks from primaryPool and falls back to fallbackPool when < 15
    const dzStylePrimary = [
      { id: "f1", title: "Guest Verse", artists: [{ name: "21 Savage" }, { name: "Drake" }], album: "Her Loss" },
      { id: "p1", title: "God's Plan", artists: [{ name: "Drake" }], album: "Scorpion" },
      { id: "p1b", title: "God's Plan (feat. Future)", artists: [{ name: "Drake" }], album: "Scorpion" },
      { id: "p2", title: "Hotline Bling", artists: [{ name: "Drake" }], album: "Views" },
    ];
    const ytFallback = [
      { id: "fb1", title: "God's Plan", artists: [{ name: "Drake" }] },
      { id: "fb2", title: "Passionfruit", artists: [{ name: "Drake" }] },
      { id: "fb3", title: "Other Song", artists: [{ name: "Future" }, { name: "Drake" }] },
    ];
    expect(pickThisIsTracks("Drake", dzStylePrimary, ytFallback).map((t) => t.id)).toEqual(["p1", "p2", "fb2", "fb3"]);

    // When primaryPool has >= 15 primary tracks, fallbackPool is not needed
    const richPrimary = Array.from({ length: 16 }, (_, i) => ({
      id: `d${i}`,
      title: `Track ${i}`,
      artists: [{ name: "Drake" }],
      album: `Album ${i}`,
    }));
    expect(pickThisIsTracks("Drake", richPrimary, ytFallback).map((t) => t.id)).toEqual(richPrimary.map((t) => t.id));

    // orderRadioCoverTracks puts non-seed artists first so 2x2 mosaics don't repeat the artist's own covers
    const radioMix = [
      { id: "r1", title: "Drake Song", artists: [{ name: "Drake" }], thumb: "a" },
      { id: "r2", title: "Partynextdoor Song", artists: [{ name: "PARTYNEXTDOOR" }], thumb: "b" },
      { id: "r3", title: "Drake Song 2", artists: [{ name: "drake" }], thumb: "c" },
      { id: "r4", title: "21 Savage Song", artists: [{ name: "21 Savage" }], thumb: "d" },
    ];
    expect(orderRadioCoverTracks(radioMix, "Drake").map((t) => t.id)).toEqual(["r2", "r4", "r1", "r3"]);
    expect(orderRadioCoverTracks(radioMix)).toEqual(radioMix);

    // featured() extracts guest credits from "(feat. Artist)" titles so pickFeaturingTracks matches them
    const dzRawFeature = featured({
      id: "dz:99",
      title: "WAIT FOR U (feat. Drake & Tems)",
      artists: [{ name: "Future" }],
      album: "I NEVER LIKED YOU",
    });
    expect(dzRawFeature.title).toBe("WAIT FOR U");
    expect(dzRawFeature.artists.map((a) => a.name)).toEqual(["Future", "Drake", "Tems"]);
    expect(pickFeaturingTracks("Drake", [dzRawFeature]).map((t) => t.id)).toEqual(["dz:99"]);

    // filterArtistSeeds drops unrelated tracks from another artist's stale page
    const calvinId = "UCZ0Aezmtk-S2l8A9Ln-2lKw";
    const mixedSeeds = [
      { id: "ZlYFFOjTcQA", title: "BLACK", artists: [{ name: "Bantu Nation" }, { name: "Jazeek", id: "UCjazeek" }] },
      { id: "akon1", title: "AKON", artists: [{ name: "Jazeek" }] },
      { id: "lMQH_xmx1zE", title: "Outside", artists: [{ name: "Calvin Harris" }] },
      { id: "n6N1_sxlBU8", title: "We Found Love", artists: [{ name: "Rihanna" }, { name: "calvin harris" }] },
      { id: "idOnly", title: "Summer", artists: [{ name: "Adam Wiles", id: calvinId }] },
    ];
    expect(filterArtistSeeds({ id: calvinId, name: "Calvin Harris" }, mixedSeeds).map((t) => t.id)).toEqual([
      "lMQH_xmx1zE",
      "n6N1_sxlBU8",
      "idOnly",
    ]);

    // itemAlbum reads shifted MPRE album runs when youtubei.js leaves s.album undefined (e.g. artist Top songs)
    expect(itemAlbum({ album: { name: "Talk That Talk", id: "MPRE1" } })).toEqual({ name: "Talk That Talk", id: "MPRE1" });
    expect(
      itemAlbum({
        flex_columns: [
          { title: { runs: [{ text: "Outside" }] } },
          { title: { runs: [{ text: "Calvin Harris", endpoint: { payload: { browseId: calvinId } } }] } },
          { title: { runs: [{ text: "1.3B plays" }] } },
          { title: { runs: [{ text: "Motion", endpoint: { payload: { browseId: "MPREb_ydMukcqI8Jw" } } }] } },
        ],
      }),
    ).toEqual({ name: "Motion", id: "MPREb_ydMukcqI8Jw" });
    expect(
      itemAlbum({
        flex_columns: [
          { title: { runs: [{ text: "Outside" }] } },
          { title: { runs: [{ text: "Calvin Harris", endpoint: { payload: { browseId: calvinId } } }] } },
          { title: { runs: [{ text: "1.3B plays" }] } },
        ],
      }),
    ).toBeUndefined();
  });

  it("clamps virtualized TrackList ranges and disables virtualization for short lists", () => {
    expect(visibleTrackRange(4, -3000, 800, 48)).toEqual([0, 4]);
    expect(visibleTrackRange(10, -3000, 800, 48)).toEqual([0, 10]);
    expect(visibleTrackRange(60, -5000, 800, 48)).toEqual([0, 60]);

    // Mid-list sliding window for large lists
    expect(visibleTrackRange(500, -2400, 800, 48)).toEqual([30, 90]);
    // Far past the bottom of a long list clamps cleanly to [total, total] so paddingTop never grows unbounded
    expect(visibleTrackRange(500, -40000, 800, 48)).toEqual([500, 500]);
  });

  it("parses YouTube upload metadata, detects edit queries, and extracts base lyric queries for remixes", () => {
    expect(parseUploadMeta('Summer Cem, CANEY030 & JURI - DRINNE (TIKTOK REMIX)(Lyrics) 🎧 "Ich hab\' ...', "GermanVibe")).toEqual({
      title: "DRINNE (TIKTOK REMIX)",
      artists: [{ name: "Summer Cem" }, { name: "CANEY030" }, { name: "JURI" }],
    });
    expect(parseUploadMeta("Chase Atlantic - Swim (Slowed + Reverb) [Official Audio]")).toEqual({
      title: "Swim (Slowed + Reverb)",
      artists: [{ name: "Chase Atlantic" }],
    });
    expect(parseUploadMeta("Future - WAIT FOR U (feat. Drake) [Official Video]")).toEqual({
      title: "WAIT FOR U",
      artists: [{ name: "Future" }, { name: "Drake" }],
    });
    expect(parseUploadMeta("Plain Song Without Dash")).toBeUndefined();

    expect(isEditQuery("drinne tiktok remix")).toBe(true);
    expect(isEditQuery("swim slowed reverb")).toBe(true);
    expect(isEditQuery("unreleased drake")).toBe(true);
    expect(isEditQuery("drake")).toBe(false);
    expect(isEditQuery("gods plan")).toBe(false);

    expect(
      editBaseQuery({
        id: "yt:1",
        title: "DRINNE (TIKTOK REMIX)",
        artists: [{ name: "Summer Cem" }, { name: "CANEY030" }, { name: "JURI" }],
      }),
    ).toEqual({
      title: "DRINNE",
      artists: [{ name: "Summer Cem" }, { name: "CANEY030" }, { name: "JURI" }],
      speedEdit: false,
    });
    expect(
      editBaseQuery({
        id: "yt:2",
        title: 'Summer Cem, CANEY030 & JURI - DRINNE (TIKTOK REMIX)(Lyrics) 🎧 "Ich hab\' ...',
        artists: [{ name: "GermanVibe" }],
      }),
    ).toEqual({
      title: "DRINNE",
      artists: [{ name: "Summer Cem" }, { name: "CANEY030" }, { name: "JURI" }],
      speedEdit: false,
    });
    expect(
      editBaseQuery({
        id: "yt:3",
        title: "Chase Atlantic ~ Swim / slowed + reverb /",
        artists: [{ name: "some uploader" }],
      }),
    ).toEqual({
      title: "Swim",
      artists: [{ name: "Chase Atlantic" }],
      speedEdit: true,
    });
    expect(
      editBaseQuery({
        id: "official-remix",
        title: "Don't Let Me Down - W&W Remix",
        artists: [{ name: "The Chainsmokers" }, { name: "Daya" }, { name: "W&W" }],
        albumId: "MPRE456",
      }),
    ).toEqual({
      title: "Don't Let Me Down",
      artists: [{ name: "The Chainsmokers" }, { name: "Daya" }, { name: "W&W" }],
      speedEdit: false,
    });
    expect(
      editBaseQuery({
        id: "yt-remix-suffix",
        title: "Don't Let Me Down - W&W Remix",
        artists: [{ name: "The Chainsmokers" }, { name: "W&W" }],
      }),
    ).toEqual({
      title: "Don't Let Me Down",
      artists: [{ name: "The Chainsmokers" }, { name: "W&W" }],
      speedEdit: false,
    });
    expect(
      editBaseQuery({
        id: "yt-slowed-suffix",
        title: "Don't Let Me Down - Slowed + Reverb",
        artists: [{ name: "The Chainsmokers" }],
      }),
    ).toEqual({
      title: "Don't Let Me Down",
      artists: [{ name: "The Chainsmokers" }],
      speedEdit: true,
    });
    expect(
      editBaseQuery({
        id: "yt-artist-title-remix",
        title: "The Chainsmokers - Don't Let Me Down - W&W Remix",
        artists: [{ name: "The Chainsmokers" }],
      }),
    ).toEqual({
      title: "Don't Let Me Down",
      artists: [{ name: "The Chainsmokers" }],
      speedEdit: false,
    });
    expect(
      editBaseQuery({
        id: "official",
        title: "God's Plan",
        artists: [{ name: "Drake" }],
        albumId: "MPRE123",
      }),
    ).toBeUndefined();

    expect(sameVersion("Don't Let Me Down", "Don't Let Me Down - W&W Remix")).toBe(false);
    expect(sameVersion("Don't Let Me Down (W&W Remix)", "Don't Let Me Down - W&W Remix")).toBe(true);
    expect(sameVersion("Don't Let Me Down (Illenium Remix)", "Don't Let Me Down - W&W Remix")).toBe(false);

    const officialRemix = { id: "off-remix", title: "Don't Let Me Down - W&W Remix", artists: [{ name: "The Chainsmokers" }], albumId: "MPRE456" };
    const spotifyRemix = { id: "sp:abc123", title: "Don't Let Me Down - W&W Remix", artists: [{ name: "The Chainsmokers" }], thumb: "https://i.scdn.co/image/xyz" };
    const ytNamedRemix = { id: "yt-ww", title: "Don't Let Me Down - W&W Remix", artists: [{ name: "The Chainsmokers" }, { name: "W&W" }], thumb: "https://i.ytimg.com/vi/abc/hqdefault.jpg" };
    const fanRemix = { id: "fan-remix", title: "DRINNE (TIKTOK REMIX)", artists: [{ name: "Uploader" }], thumb: "https://i.ytimg.com/vi/def/hqdefault.jpg" };
    const baseLyrics = { lines: [{ time: 10, text: "line" }], synced: true, source: "LRCLIB" };
    expect(shouldResequenceRemix(officialRemix, baseLyrics, false)).toBe(false);
    expect(shouldResequenceRemix(spotifyRemix, baseLyrics, false)).toBe(false);
    expect(shouldResequenceRemix(ytNamedRemix, baseLyrics, false)).toBe(false);
    expect(shouldResequenceRemix(ytNamedRemix, { ...baseLyrics, borrowed: 0 }, false)).toBe(true);
    expect(shouldResequenceRemix(officialRemix, { ...baseLyrics, borrowed: 0 }, false)).toBe(true);
    expect(shouldResequenceRemix(fanRemix, baseLyrics, false)).toBe(true);
    expect(shouldResequenceRemix(officialRemix, baseLyrics, true)).toBe(true);

    // Alternate versions stay protected from swap/shownAs, don't collide in sameSong, and filter out official video clutter
    const remix = { id: "vid-remix", title: "DRINNE (TIKTOK REMIX)", artists: [{ name: "Summer Cem" }], duration: "2:55" };
    const official = { id: "off-drinne", title: "DRINNE", artists: [{ name: "Juri" }, { name: "Summer Cem" }], albumId: "MPRE1", duration: "2:46" };
    expect(isAlternateVersion(remix.title)).toBe(true);
    expect(shownAs(remix, official)).toBe(remix);
    expect(sameSong(official, remix)).toBe(false);
    expect(sameSong({ ...remix, id: "vid-b" }, { id: "vid-c", title: "DRINNE (Remix)", artists: [{ name: "Summer Cem" }], duration: "2:55" })).toBe(false);
    expect(sameSong(official, { ...official, id: "off-2" })).toBe(true);

    const unfiltered = [
      { ...official },
      { id: "v-official", title: "SUMMER CEM - DRINNE (Official Video)", artists: [{ name: "Summer Cem" }], duration: "2:48" },
      remix,
      { id: "v-reverb", title: "SUMMER CEM - DRINNE (Official Audio Remix)", artists: [{ name: "Summer Cem" }], duration: "2:58" },
    ];
    expect(filterYouTubeEdits(unfiltered, [official]).map((t) => t.id)).toEqual(["vid-remix", "v-reverb"]);
  });
});

describe("remix sections", () => {
  const song = parseLrc(["[00:10.00] Ich will nicht mehr warten", "[00:13.00] Komm zurück zu mir", "[00:16.00] ", "[00:20.00] Я хочу быть с тобой", "[00:23.00] И я буду с тобой", "[00:30.00] Ich will nicht mehr warten", "[00:33.00] Komm zurück zu mir", "[00:40.00] Last words here", "[00:43.00] And done"].join("\n"));
  it("splits at breaks and long pauses, once per section unless asked for all", () => {
    const all = splitLyricSections(song, true);
    expect(all.map((s) => s.id)).toEqual([0, 1, 0, 2]);
    expect(all[0].end).toBe(16);
    expect(splitLyricSections(song).map((s) => s.lines[0].text)).toEqual(["Ich will nicht mehr warten", "Я хочу быть с тобой", "Last words here"]);
    expect(splitLyricSections([])).toEqual([]);
  });
  it("starts a first listen at the chorus, or a third in when nothing's sung twice", () => {
    expect(bestPart(song, 180, 15)).toBe(10);
    expect(bestPart(song.slice(0, 2), 180, 15)).toBe(60);
    expect(bestPart([], 12, 15)).toBe(0);
    expect(bestPart(song, 20, 15)).toBe(5);
  });
  it("lays sections out where they're sung, with a break between ones that don't meet", () => {
    const [hook, verse] = splitLyricSections(song);
    const lines = placeSections([hook, verse], [{ section_id: 0, offset: 50, score: 1 }, { section_id: 0, offset: 0, score: 1 }]);
    expect(lines.map((x) => [x.time, x.text])).toEqual([[0, "Ich will nicht mehr warten"], [3, "Komm zurück zu mir"], [6, ""], [50, "Ich will nicht mehr warten"], [53, "Komm zurück zu mir"], [56, ""]]);
    expect(verse.lines).toHaveLength(2);
    // A short pause between two sections is no break, so they sit as close as any two lines.
    expect(placeSections([hook, verse], [{ section_id: 0, offset: 0, score: 1 }, { section_id: verse.id, offset: 9, score: 1 }]).map((x) => x.text)).toEqual([...hook.lines, ...verse.lines].map((x) => x.text).concat(""));
    // Overlapping placements stay strictly monotonic and never push lines past the next section's start.
    const clipped = placeSections([hook, verse], [{ section_id: 0, offset: 0, score: 1 }, { section_id: verse.id, offset: 2, score: 1 }]);
    expect(clipped.slice(0, 3).map((x) => [x.time, x.text])).toEqual([[0, "Ich will nicht mehr warten"], [2, "Я хочу быть с тобой"], [5, "И я буду с тобой"]]);
    expect(clipped[3].text).toBe("");
    expect(clipped[3].time).toBeCloseTo(8.78, 2);
  });
  it("requires multi-section coverage before Whisper replaces a whole song", () => {
    const five = [0, 1, 2, 3, 4].map((id) => ({
      id,
      end: id * 10 + 6,
      lines: [
        { time: id * 10, text: `Line ${id}a` },
        { time: id * 10 + 3, text: `Line ${id}b` },
      ],
    }));
    expect(hasEnoughSectionCoverage(five, [{ section_id: 0, offset: 0, score: 1 }, { section_id: 0, offset: 30, score: 1 }, { section_id: 0, offset: 60, score: 1 }])).toBe(false);
    expect(hasEnoughSectionCoverage(five, [{ section_id: 0, offset: 0, score: 1 }, { section_id: 1, offset: 20, score: 1 }, { section_id: 2, offset: 40, score: 1 }])).toBe(true);
  });
  it("moves no section the editor leaves alone, however often it's edited", () => {
    const read = (text: string) => fromMine({ title: "", artist: "", text, at: 0 }).lines;
    const sung = (lines: typeof song) => lines.filter((x) => x.text).map((x) => [x.time, x.text]);
    const text = (ps: ReturnType<typeof lyricParts>) => asText({ lines: layParts(ps, ps[0].lines[0].time), synced: true, source: "you" });
    // Verse into hook without a pause, split only because the hook comes back.
    const lines = read("ABCD".split("").map((x, i) => `[00:${10 + i * 3}.00] Verse line ${x}`).concat("[00:22.00] Ich will nicht mehr warten", "[00:25.00] Komm zurück zu mir", "[00:28.00] Second verse goes", "[00:31.00] On for a while", "[00:34.00] Ich will nicht mehr warten", "[00:37.00] Komm zurück zu mir").join("\n"));
    const parts = lyricParts(lines);
    expect(parts).toHaveLength(4);
    let now = lines;
    for (let i = 0; i < 5; i++) now = read(text(lyricParts(now)));
    expect(sung(now)).toEqual(sung(lines));
    // The hook put in twice: what's before it stays, what's after moves by the hook's own length.
    const twice = read(text([...parts.slice(0, 2), parts[1], ...parts.slice(2)]));
    expect(sung(twice).map(([time]) => time)).toEqual([10, 13, 16, 19, 22, 25, 28, 31, 34, 37, 40, 43]);
    expect(lyricParts(twice)).toHaveLength(5);
  });
  it("matches what Whisper heard to the lyrics in any script, a hook twice in a row as two", () => {
    const sections = splitLyricSections(song);
    const heard = [
      { start: 1, end: 4, text: "ich will nicht mehr warten komm zurück" },
      { start: 5, end: 8, text: "ich will nicht mehr warten kommt zurück zu mir" },
      { start: 9, end: 12, text: "ya hochu byt s toboy" },
      { start: 12, end: 13, text: "yeah" },
      { start: 14, end: 16, text: "i ya budu s toboy" },
      { start: 20, end: 22, text: "something nobody wrote down" },
    ];
    expect(matchTranscriptToSections(heard, sections).map((p) => [p.section_id, p.offset])).toEqual([[0, 1], [0, 5], [1, 9]]);
    expect(matchTranscriptToSections(heard, [])).toEqual([]);

    const jp = parseLrc("[00:10.00] 夢ならばどれほど\n[00:13.00] よかったでしょう");
    expect(matchTranscriptToSections([{ start: 2, end: 5, text: "夢ならばどれほど" }], splitLyricSections(jp)).map((p) => [p.section_id, p.offset])).toEqual([[0, 2]]);
    expect(matchTranscriptToSections([{ start: 20, end: 23, text: "ich will nicht essen gestern hier" }], sections)).toEqual([{ section_id: 0, offset: 20, score: expect.any(Number) }]);
    expect(matchTranscriptToSections([{ start: 30, end: 33, text: "totally unrelated english phrase" }], sections)).toEqual([]);
    expect(lrcTime(-1)).toBe("00:00.00");
    expect(lrcTime(59.999)).toBe("01:00.00");
  });
  it("splits continuous rap lyrics without pauses by repeated blocks, TTML stanzas, and phrasing", () => {
    const pre = ["Mach viel weg mach viel weg", "Alle meine Youngins mit Kappen", "Ritz Keycard mattschwarze Class", "Sitz in Dubai schick mir USDT"];
    const hook = ["Ich hab keine Zeit doch vermiss dich", "Du bist meine Eins und nicht irgendeine Bitch", "Egal was passiert bitte bleib nur bei mir", "Alle meine Akhs sind streetsmart heute hier", "Und die Jungs schicken gute TP", "Kopf bis Fuß in Hermes Bruder push links", "Bricks aus Bogota ich zahl auf hundert K", "Was fuer Gangmember ich mach schnell Bela"];
    const v1 = Array.from({ length: 8 }, (_, i) => `Verse eins Zeile Nummer ${i + 1} mit Text`);
    const v2 = Array.from({ length: 8 }, (_, i) => `Verse zwei Zeile Nummer ${i + 1} mit Text`);
    const allTexts = [...v1, ...pre, ...hook, ...v2, ...pre, ...hook];
    const continuous = allTexts.map((text, i) => ({ time: 10 + i * 2, end: 11.8 + i * 2, text }));
    const all = splitLyricSections(continuous, true);
    expect(all.length).toBeGreaterThanOrEqual(6);
    expect(splitLyricSections(continuous).length).toBeLessThan(all.length);
    // Repeated pre+hook sections share section IDs between the two occurrences
    const preIndex = all.findIndex((s) => s.lines[0].text === pre[0]);
    const preRepeatIndex = all.findIndex((s, i) => i > preIndex && s.lines[0].text === pre[0]);
    expect(preIndex).toBeGreaterThan(0);
    expect(preRepeatIndex).toBeGreaterThan(preIndex);
    expect(all[preIndex].id).toBe(all[preRepeatIndex].id);

    // TTML <div> boundaries mark part: true and split continuous stanzas cleanly
    const ttml = `<tt xmlns="http://www.w3.org/ns/ttml" xmlns:itunes="http://music.apple.com/lyric-ttml-internal" itunes:timing="Word"><body><div><p begin="10s" end="12s"><span begin="10s" end="12s">Erste Zeile hier</span></p><p begin="12s" end="14s"><span begin="12s" end="14s">Zweite Zeile hier</span></p></div><div><p begin="14.5s" end="16s"><span begin="14.5s" end="16s">Dritte Zeile hier</span></p><p begin="16s" end="18s"><span begin="16s" end="18s">Vierte Zeile hier</span></p></div></body></tt>`;
    const parsed = parseTtml(ttml)!;
    expect(parsed.lines.find((l) => l.text.includes("Dritte"))?.part).toBe(true);
    expect(splitLyricSections(parsed.lines)).toHaveLength(2);
  });
});

describe("song editor", () => {
  const r = (x: Partial<Recipe> = {}): Recipe => ({ ...fresh(200), ...x });
  it("names an edit the way people search for it", () => {
    expect(remixLabel(r({ speed: 0.85, reverb: 0.35 }))).toBe("Slowed + Reverb");
    expect(remixLabel(r({ speed: 0.85 }))).toBe("Slowed");
    expect(remixLabel(r({ speed: 1.2 }))).toBe("Sped Up");
    expect(remixLabel(r({ speed: 1.2, reverb: 0.2 }))).toBe("Sped Up + Reverb");
    expect(remixLabel(r({ speed: 1.35 }))).toBe("Nightcore");
    expect(remixLabel(r({ reverb: 0.5 }))).toBe("Reverb");
    expect(remixLabel(r({ speed: 0.8, pitch: -3, bass: 0.4 }))).toBe("Slowed + Pitched Down + Bass Boosted");
    expect(remixLabel(r({ start: 10 }))).toBe("Edit");
    expect(remixName("Ivy", r({ speed: 0.85, reverb: 0.35 }))).toBe("Ivy (Slowed + Reverb)");
  });
  it("splits speed into resampling and stretching", () => {
    expect(rateOf(r({ speed: 0.8 }))).toBe(0.8), expect(tempoOf(r({ speed: 0.8 }))).toBe(1); // pitch follows: plain resampling
    expect(rateOf(r({ speed: 0.8, pitch: 0 }))).toBe(1), expect(tempoOf(r({ speed: 0.8, pitch: 0 }))).toBeCloseTo(0.8); // pitch held: all stretch
    expect(rateOf(r({ pitch: 12 }))).toBeCloseTo(2), expect(tempoOf(r({ pitch: 12 }))).toBeCloseTo(0.5);
    expect(lengthOf(r({ start: 20, end: 120, speed: 0.5 }))).toBe(200);
    expect(lagOf(r({ start: 30, speed: 0.75 }))).toBe(-40); // lyrics move back by the trim, at the edit's speed
  });
  it("only saves when something changed", () => {
    expect(isOriginal(fresh(200), 200)).toBe(true);
    for (const x of [{ speed: 0.9 }, { pitch: 2 }, { reverb: 0.1 }, { bass: 0.1 }, { start: 1 }, { end: 150 }, { fadeIn: 2 }, { fadeOut: 2 }]) expect(isOriginal(r(x), 200)).toBe(false);
  });
  it("draws 500 bars, the loudest full height", () => {
    const ch = Float32Array.from({ length: 10_000 }, (_, i) => (i < 5000 ? 0.1 : 0.5) * Math.sin(i));
    const p = peaks([ch]);
    expect(p).toHaveLength(WAVE_BARS), expect(Math.max(...p)).toBe(1), expect(p[10]).toBeLessThan(p[400]);
    expect(peaks([new Float32Array(0)])).toEqual(new Array(WAVE_BARS).fill(0));
  });
  it("trims and fades", () => {
    const out = cut([new Float32Array(1000).fill(1)], 100, r({ start: 2, end: 8, fadeIn: 1, fadeOut: 1 }))[0];
    expect(out).toHaveLength(600);
    expect(out[0]).toBe(0), expect(out[50]).toBeCloseTo(0.5), expect(out[300]).toBe(1), expect(out[599]).toBe(0), expect(out[549]).toBeCloseTo(0.5);
    expect(cut([new Float32Array(100)], 100, r({ start: 5, end: 9 }))[0]).toHaveLength(0); // past the end: nothing, not a crash
  });
  it("writes a playable WAV", () => {
    const out = wav([Float32Array.of(0, 1, -1), Float32Array.of(0.5, 2, -2)], 44100), h = new DataView(out);
    const at = (o: number) => String.fromCharCode(...new Uint8Array(out, o, 4));
    expect(at(0)).toBe("RIFF"), expect(at(8)).toBe("WAVE"), expect(at(36)).toBe("data");
    expect(out.byteLength).toBe(44 + 3 * 2 * 2), expect(h.getUint32(4, true)).toBe(out.byteLength - 8);
    expect(h.getUint16(22, true)).toBe(2), expect(h.getUint32(24, true)).toBe(44100), expect(h.getUint32(40, true)).toBe(12);
    expect([...new Int16Array(out, 44)]).toEqual([0, 16383, 32767, 32767, -32768, -32768]); // clipped, not wrapped
  });
  it("stretches time without changing the length's maths", () => {
    const tone = Float32Array.from({ length: 48_000 }, (_, i) => Math.sin((2 * Math.PI * 440 * i) / 48_000));
    for (const tempo of [0.75, 1.25]) expect(stretchTime([tone], tempo)[0].length).toBeCloseTo(48_000 / tempo, -3);
    const same = stretchTime([tone], 1)[0];
    expect(Math.abs(same.length - 48_000)).toBeLessThan(2048);
    expect(Math.max(...same.slice(4096, 40_000).map(Math.abs))).toBeCloseTo(1, 1); // no gain change in the middle
  });
  it("clamps trim and fade handles so fadeIn + fadeOut never cross", () => {
    const base = r({ start: 10, end: 50, fadeIn: 15, fadeOut: 15 });
    const nextStart = { ...base, ...moveHandle("start", 40, 200, base) };
    expect(nextStart.start).toBe(40);
    expect(nextStart.fadeIn + nextStart.fadeOut).toBeLessThanOrEqual(nextStart.end - nextStart.start);
    const nextEnd = { ...base, ...moveHandle("end", 20, 200, base) };
    expect(nextEnd.end).toBe(20);
    expect(nextEnd.fadeIn + nextEnd.fadeOut).toBeLessThanOrEqual(nextEnd.end - nextEnd.start);
  });
  it("drops pre-trim lyrics and aligns boundary lines when stretching remixes", () => {
    const sample = {
      synced: true,
      source: "apple",
      lines: [
        { time: 5, end: 8, text: "Cut intro" },
        { time: 19.99, end: 22, text: "Boundary line" },
        { time: 30, end: 34, text: "Post trim" },
      ],
    };
    const out = stretched(sample, 0.5, lagOf(r({ start: 20, speed: 0.5 }))); // lag = -40s, trims before 20s
    expect(out.lines.map((l) => [l.text, l.time])).toEqual([
      ["Boundary line", 0],
      ["Post trim", 20],
    ]);
    const postOnly = stretched(sample, 1, lagOf(r({ start: 22, speed: 1 })));
    expect(postOnly.lines.map((l) => [l.text, l.time])).toEqual([["Post trim", 8]]);
  });
});

describe("the notch player", () => {
  const mbp = { ...FALLBACK, hasNotch: true, notchWidth: 185, notchHeight: 32, screenWidth: 1512 };
  it("hugs the notch with an ear either side, opens into compact Canopy island tabs, and never resizes its window", () => {
    const closed = notchFrame(mbp, false), open = notchFrame(mbp, true), lyrics = notchFrame(mbp, true, 0, "lyrics");
    expect(closed).toMatchObject({ topGap: 0, band: 32, ear: 36, corner: 6, width: 185 + 72, height: 32 });
    expect(open).toMatchObject({ topGap: 0, corner: CORNER, width: CARD.width, height: 32 + CARD.playerHeight });
    expect(lyrics).toMatchObject({ topGap: 0, corner: CORNER, width: CARD.width, height: 32 + CARD.panelHeight });
    expect(closed.window).toEqual(open.window); // only the shape inside it moves
    expect(open.window).toEqual({ width: CARD.width + 2 * CORNER, height: 32 + CARD.panelHeight + 12 });
  });
  it("stacks synced lines or a new song banner cleanly inside the unified closed notch", () => {
    expect(notchFrame(mbp, false, 2)).toMatchObject({ width: STACK.width, height: 32 + 2 * STACK.line + 12 });
    expect(notchFrame(mbp, false, 1).height).toBe(32 + STACK.line + 12);
    expect(notchFrame(mbp, true, 2, "player").height).toBe(32 + CARD.playerHeight); // open, the card has the room
    expect(notchFrame(mbp, false, 2, "player", true)).toMatchObject({ width: STACK.width, height: 32 + STACK.peek }); // new song banner replaces closed lyrics
  });
  it("clamps closed ears and under-notch width clear of nearby menu bar status icons", () => {
    const crowded = notchFrame({ ...mbp, leftRoom: 999, rightRoom: 36 }, false, 1);
    expect(crowded.ear).toBe(26);
    expect(crowded.ear + crowded.corner).toBeLessThanOrEqual(36 - 4);
    expect(crowded.width).toBe(185 + 52);
    expect(crowded.height).toBe(32 + STACK.line + 12);

    const bare = notchFrame({ ...mbp, leftRoom: 999, rightRoom: 12 }, false, 0);
    expect(bare).toMatchObject({ ear: 0, width: 185 });

    const packed = notchFrame({ ...mbp, leftRoom: 999, rightRoom: 12 }, false, 1);
    expect(packed.ear).toBe(0);
    expect((packed.width - 185) / 2 + packed.corner).toBeLessThanOrEqual(12 - 4);
    expect(packed.height).toBe(32 + STACK.line + 12);
  });
  it("breaks long synced lyrics into word-boundary pieces and advances cleanly as words are sung", () => {
    const line = "Coming with that bullshit, I just put it to the side";
    const words = line.split(" ").map((w, i, arr): [number, number, string] => [
      10 + i * 0.4,
      10 + (i + 1) * 0.4,
      i + 1 < arr.length ? `${w} ` : w,
    ]);
    const pieces = splitLyricPieces(line, words, [10, 14.4], 29);
    expect(pieces.length).toBe(2);
    expect(pieces.every((p) => p.text.length <= 29)).toBe(true);
    expect(pieces.map((p) => p.text).join(" ")).toBe(line);

    // Syllable-timed tokens stay grouped into whole words.
    const syll: [number, number, string][] = [
      [1, 1.3, "Su"], [1.3, 1.6, "per"], [1.6, 1.9, "nat"], [1.9, 2.2, "u"], [2.2, 2.5, "ral "],
      [2.5, 3.0, "night "], [3.0, 3.5, "time"],
    ];
    const syllPieces = splitLyricPieces("Supernatural night time", syll, [1, 3.5], 16);
    expect(syllPieces.map((p) => p.text)).toEqual(["Supernatural", "night time"]);

    const near = {
      at: 5,
      lines: ["Before line", line, "After line"],
      words: [undefined, words, undefined] as ([number, number, string][] | undefined)[],
      times: [[8, 10], [10, 14.4], [14.4, 17]] as ([number, number] | undefined)[],
    };
    const atStart = chunkNear(near, 10.5, 29);
    expect(atStart.pieceAt).toBe(0);
    expect(atStart.lines).toEqual(["Before line", pieces[0].text, pieces[1].text]);

    const atSecond = chunkNear(near, pieces[1].start + 0.05, 29);
    expect(atSecond.pieceAt).toBe(1);
    expect(atSecond.lines).toEqual([pieces[0].text, pieces[1].text, "After line"]);
  });
  it("floats as a slim pill on external notchless screens, and never wider than the screen", () => {
    const pill = notchFrame({ ...FALLBACK, notchHeight: 24 }, false);
    expect(pill).toMatchObject({ topGap: 6, band: 24 });
    expect(pill.width).toBeLessThan(notchFrame(mbp, false).width);
    expect(notchFrame({ ...FALLBACK, screenWidth: 300 }, true).window.width).toBeLessThanOrEqual(300);
  });
  it("shows while playing and for a while after pausing", () => {
    expect(notchShows(false, false, undefined, 0)).toBe(false); // nothing queued
    expect(notchShows(true, false, undefined, 0)).toBe(true);
    expect(notchShows(true, true, undefined, 0)).toBe(false); // paused long ago
    expect(notchShows(true, true, undefined, 0, 0, true)).toBe(true); // restored at launch: shows until first played, even set to go right away
    expect(notchShows(true, true, 1000, 1000 + IDLE - 1)).toBe(true);
    expect(notchShows(true, true, 1000, 1000 + IDLE)).toBe(false);
    expect(notchShows(true, true, 1000, 1000, 0)).toBe(false); // set to go right away
    expect(notchShows(true, true, 1000, 1e12, Infinity)).toBe(true); // set to never go
  });
});

describe("context menu and submenu positioning", () => {
  const vp = { w: 1200, h: 800 };

  it("places root context menus inside all four viewport edges and flips cleanly", () => {
    // 1. Bottom-left (e.g. right-clicking the PlayerBar): opens upward above cursor
    const bl = placeMenu([120, 760], { w: 260, h: 300 }, vp);
    expect(bl.left).toBe(120);
    expect(bl.top).toBe(460);
    expect(bl.origin).toBe("bottom left");
    expect(bl.top + 300).toBeLessThanOrEqual(vp.h - 8);

    // 2. Top edge: clamps top to 8px margin
    const topEdge = placeMenu([200, 2], { w: 260, h: 300 }, vp);
    expect(topEdge.top).toBe(8);
    expect(topEdge.origin).toBe("top left");

    // 3. Right edge: flips to left of cursor
    const rightEdge = placeMenu([1180, 100], { w: 260, h: 300 }, vp);
    expect(rightEdge.left).toBe(1180 - 260);
    expect(rightEdge.origin).toBe("top right");
    expect(rightEdge.left + 260).toBeLessThanOrEqual(vp.w - 8);

    // 4. Left edge: clamps left to 8px margin
    const leftEdge = placeMenu([2, 100], { w: 260, h: 300 }, vp);
    expect(leftEdge.left).toBe(8);
    expect(leftEdge.origin).toBe("top left");

    // 5. Short & narrow viewport: clamps inside 8px margins and marks scrollY when taller
    const small = placeMenu([150, 180], { w: 280, h: 400 }, { w: 240, h: 200 });
    expect(small.left).toBe(8);
    expect(small.top).toBe(8);
    expect(small.maxW).toBe(224);
    expect(small.maxH).toBe(184);
    expect(small.scrollY).toBe(true);

    // 6. Pickers (at[2] = above trigger, at[4] = right-aligned edge)
    const pickerBottom = placeMenu([400, 770, 730, 180], { w: 180, h: 200 }, vp);
    expect(pickerBottom.top).toBe(530);
    expect(pickerBottom.origin).toBe("bottom left");

    const pickerTopFlip = placeMenu([400, 790, 50, 180], { w: 180, h: 200 }, vp);
    expect(pickerTopFlip.top).toBe(8);

    const pickerRight = placeMenu([1000, 100, 60, 0, 1190], { w: 220, h: 200 }, vp);
    expect(pickerRight.left).toBe(1190 - 220);
    expect(pickerRight.origin).toBe("top right");
  });

  it("shifts and flips submenus so all four edges remain inside the viewport", () => {
    const subSize = { w: 220, h: 260 };

    // 7. Bottom-left (e.g. More > near bottom of PlayerBar menu): shifts upward to fit
    const parentBL = { left: 90, right: 350, top: 440, bottom: 760 };
    const trigBL = { left: 96, right: 344, top: 720, bottom: 754 };
    const bl = placeSubmenu(trigBL, parentBL, subSize, vp);
    expect(bl.side).toBe("right");
    expect(bl.x).toBe(parentBL.right + 4);
    expect(bl.y).toBe(vp.h - 8 - subSize.h);
    expect(bl.y + subSize.h).toBeLessThanOrEqual(vp.h - 8);
    expect(bl.left).toBe(bl.x - trigBL.left);
    expect(bl.top).toBe(bl.y - trigBL.top);

    // 8. Bottom-right: flips left AND shifts upward
    const parentBR = { left: 860, right: 1120, top: 440, bottom: 760 };
    const trigBR = { left: 866, right: 1114, top: 720, bottom: 754 };
    const br = placeSubmenu(trigBR, parentBR, subSize, vp);
    expect(br.side).toBe("left");
    expect(br.x).toBe(parentBR.left - 4 - subSize.w);
    expect(br.y).toBe(vp.h - 8 - subSize.h);
    expect(br.x).toBeGreaterThanOrEqual(8);
    expect(br.x + subSize.w).toBeLessThanOrEqual(vp.w - 8);

    // 9. Top-left and top-right: clamps y >= 8 and flips left on right edge
    const parentTL = { left: 10, right: 270, top: 8, bottom: 320 };
    const trigTL = { left: 16, right: 264, top: 10, bottom: 44 };
    const tl = placeSubmenu(trigTL, parentTL, subSize, vp);
    expect(tl.y).toBe(8);
    expect(tl.side).toBe("right");

    const parentTR = { left: 930, right: 1190, top: 8, bottom: 320 };
    const trigTR = { left: 936, right: 1184, top: 10, bottom: 44 };
    const tr = placeSubmenu(trigTR, parentTR, subSize, vp);
    expect(tr.y).toBe(8);
    expect(tr.side).toBe("left");
    expect(tr.x).toBe(parentTR.left - 4 - subSize.w);

    // 10. Narrow window: neither side fits outside parent, stays clamped inside [8, vw - 8]
    const narrowVp = { w: 400, h: 800 };
    const parentMid = { left: 120, right: 320, top: 100, bottom: 400 };
    const trigMid = { left: 126, right: 314, top: 180, bottom: 214 };
    const narrow = placeSubmenu(trigMid, parentMid, subSize, narrowVp);
    expect(narrow.x).toBeGreaterThanOrEqual(8);
    expect(narrow.x + subSize.w).toBeLessThanOrEqual(narrowVp.w - 8);

    // 11. Tall submenu (e.g. 40 playlists taller than viewport): clamps y = 8, sets maxH and scrollY
    const tall = placeSubmenu(trigBL, parentBL, { w: 220, h: 1500 }, vp);
    expect(tall.y).toBe(8);
    expect(tall.maxH).toBe(vp.h - 16);
    expect(tall.scrollY).toBe(true);
  });
});

describe("your genre mixes", () => {
  const trk = (id: string, title: string, artist: string) => ({ id, title, artists: [{ name: artist }], duration: "3:00", thumb: "" });

  it("maps genre buckets to explore profiles and subgenres", () => {
    expect(genreExploreTarget("Dance/House")).toEqual({ genreId: "House" });
    expect(genreExploreTarget("UK Garage")).toEqual({ genreId: "House", subgenreId: "uk-garage" });
    expect(genreExploreTarget("Drum & Bass")).toEqual({ genreId: "Electronic", subgenreId: "dnb" });
    expect(genreExploreTarget("Hip Hop")).toEqual({ genreId: "Hip-Hop" });
    expect(genreExploreTarget("Drill")).toEqual({ genreId: "Hip-Hop", subgenreId: "uk-rap" });
    expect(genreExploreTarget("German Rap")).toEqual({ genreId: "Hip-Hop", subgenreId: "deutschrap" });
    expect(genreExploreTarget("Soul")).toEqual({ genreId: "R&B", subgenreId: "neo-soul" });
    expect(genreExploreTarget("Jazz")).toEqual({ genreId: "Jazz" });
    expect(genreExploreTarget("Pop")).toEqual({ genreId: "Pop" });
    expect(genreExploreTarget("Afrobeats")).toEqual({ genreId: "Afrobeats" });
  });

  it("picks seeds from distinct lead artists before repeating", () => {
    const seeds = pickGenreSeeds([
      trk("1", "Song 1", "Fred again.."),
      trk("2", "Song 2", "Fred again.."),
      trk("3", "Song 3", "Disclosure"),
      trk("4", "Song 4", "Peggy Gou"),
    ], 2);
    expect(seeds.map((s) => s.id)).toEqual(["1", "3"]);

    const sameArtist = pickGenreSeeds([trk("1", "Song 1", "Disclosure"), trk("2", "Song 2", "Disclosure")], 2);
    expect(sameArtist.map((s) => s.id)).toEqual(["1", "2"]);
  });

  it("blends ~35% own tracks with ~65% discovery tracks, deduplicates, and prioritizes new songs", () => {
    const own = Array.from({ length: 20 }, (_, i) => trk(`own-${i}`, `Own Song ${i}`, `Own Artist ${i % 6}`));
    // Include an already-owned song under a different id (same title + artist via songOf) and some known discovery songs
    const essentials = [
      trk("dup-0", "Own Song 0", "Own Artist 0"),
      ...Array.from({ length: 18 }, (_, i) => trk(`ess-${i}`, `Essential ${i}`, `Ess Artist ${i % 8}`)),
    ];
    const similar = [
      trk("sim-known-1", "Already Played 1", "Played Artist A"),
      trk("sim-known-2", "Already Played 2", "Played Artist B"),
      ...Array.from({ length: 20 }, (_, i) => trk(`sim-${i}`, `Similar ${i}`, `Sim Artist ${i % 10}`)),
    ];
    const isKnown = (t: { id: string }) => t.id.startsWith("sim-known-");

    const blended = blendGenreMix(own, similar, essentials, isKnown, "genre-House", 40, 100);
    expect(blended).toHaveLength(40);
    const ownCount = blended.filter((t) => t.id.startsWith("own-")).length;
    expect(ownCount).toBe(14);
    expect(blended.some((t) => t.id === "dup-0")).toBe(false);

    // First 6 tracks follow 1 own : 2 discovery cadence
    expect(blended[0].id.startsWith("own-")).toBe(true);
    expect(blended[1].id.startsWith("own-")).toBe(false);
    expect(blended[2].id.startsWith("own-")).toBe(false);
    expect(blended[3].id.startsWith("own-")).toBe(true);
    expect(blended[4].id.startsWith("own-")).toBe(false);
    expect(blended[5].id.startsWith("own-")).toBe(false);

    // Discovery caps at 2 songs per artist and puts brand-new tracks ahead of already-known ones
    const disc = blended.filter((t) => !t.id.startsWith("own-"));
    const byArtist = new Map<string, number>();
    for (const t of disc) {
      const a = t.artists[0].name;
      byArtist.set(a, (byArtist.get(a) ?? 0) + 1);
    }
    for (const count of byArtist.values()) expect(count).toBeLessThanOrEqual(2);
    expect(disc.some(isKnown)).toBe(false); // enough fresh tracks to avoid known ones completely

    // Small own count (5 songs): mixes all 5 own with 35 discovery = 40
    const starter = blendGenreMix(own.slice(0, 5), similar, essentials, isKnown, "genre-House", 40, 100);
    expect(starter).toHaveLength(40);
    expect(starter.filter((t) => t.id.startsWith("own-"))).toHaveLength(5);

    // Offline fallback: empty discovery falls back cleanly to shuffled own tracks
    const offline = blendGenreMix(own, [], [], isKnown, "genre-House", 40, 100);
    expect(offline).toHaveLength(20);
    expect(offline.every((t) => t.id.startsWith("own-"))).toBe(true);
  });
});

describe("cover repair and compilation detection", () => {
  it("detects generic compilation albums without flagging studio albums", () => {
    for (const album of ["Friday Night UK Rap", "100% UK Rap Hits", "NOW That's What I Call Music! 115", "Workout Bangers 2024", "Various Artists"]) {
      expect(isCompilationAlbum(album)).toBe(true);
    }
    for (const album of ["Split Decision", "Friday Night Lights", "Late Registration", "Take Care", "Psychodrama", undefined]) {
      expect(isCompilationAlbum(album)).toBe(false);
    }
  });

  it("patchAll updates tracks inside Nonstop station trails", () => {
    const prev = useNonstop.getState().stations;
    const t = { id: "im-on-one", title: "I'm On One", artists: [{ name: "DJ Khaled" }] };
    useNonstop.setState({
      stations: [{ id: "st-cover", name: "Late night", colour: "lilac", about: "", seeds: [], dial: 0.5, at: 1, notes: [], trail: [{ at: 1, t }] }],
    });
    patchAll(new Map([["im-on-one", { thumb: "https://example.com/cover.jpg", album: "We The Best Forever" }]]));
    const updated = useNonstop.getState().stations[0].trail?.[0].t;
    expect(updated?.thumb).toBe("https://example.com/cover.jpg");
    expect(updated?.album).toBe("We The Best Forever");
    useNonstop.setState({ stations: prev });
  });
});
