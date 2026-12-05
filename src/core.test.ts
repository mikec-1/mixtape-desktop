import { describe, expect, it } from "vitest";
import { demo, extractSpotifyTrackLinks, isLink, parseAppleLibrary, parseCsv, parseM3u, parsePlaylistCsv, parsePls, parseSpotifyUser, parseXspf, sameSong } from "./import";
import { readSpotifyData } from "./spotify";
import { readZipEntries } from "./zip";
import { diffGuest, fromLink, guestSig, mergeList, sessionId } from "./account";
import { parseLrc, parseTtml, parseYrc, splitSyllables } from "./lyrics";
import { scrub } from "./crash";
import { clock, guessTags } from "./local";
import { bucketsFor } from "./genres";
import { edition, shuffled } from "./weekly";
import { fromCode, toCode } from "./short";
import { credits, newName, parseSecs, sanitizeTrendingTrack, stripVersion } from "./yt";
import { isLanding } from "./landing";
import { rude } from "./rude";
import { safeImageUrl } from "./avatar";
import { safeJson, safeLsDel, safeLsGet, safeLsSet } from "./storage";
import { restore } from "./views";
import { hexToHsv, hsvToHex, sceneForTheme } from "./views/profile";
import { clearLibrary, files, gate, gone, moveInQueue, unavailable, useLibrary, useStore } from "./store";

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

  it("maps preset, legacy, and custom profile theme colours to animated scenes", () => {
    expect(sceneForTheme(["#e8480c", "#f5a623"])).toBe("solar");
    expect(sceneForTheme(["#ff5e1a", "#ffc13b"])).toBe("solar");
    expect(sceneForTheme(["#141622", "#47506b"])).toBe("starlight");
    expect(sceneForTheme(["#2fb5ff", "#20e3b2"])).toBe("aurora"); // legacy preset
    expect(sceneForTheme(["#f2efe9", "#c9b8a6"])).toBe("daybreak"); // legacy preset
    expect(sceneForTheme(["#121216", "#2c2f40"])).toBe("starlight"); // custom dark
    expect(sceneForTheme(["#f6f0e4", "#d8c8b0"])).toBe("daybreak"); // custom light
    expect(sceneForTheme(["#ff9922", "#ffd066"])).toBe("solar"); // custom warm orange
    expect(sceneForTheme(["#1cc99a", "#2b88ff"])).toBe("aurora"); // custom cyan/teal
    expect(sceneForTheme(["#24b450", "#b8e642"])).toBe("canopy"); // custom green
    expect(sceneForTheme(undefined, "#4e3eff")).toBe("cosmos"); // auto hue fallback

    expect(hsvToHex(...hexToHsv("#e8480c"))).toBe("#e8480c");
    expect(hsvToHex(...hexToHsv("#6b47ff"))).toBe("#6b47ff");
    expect(hsvToHex(...hexToHsv("#10c48a"))).toBe("#10c48a");
  });
});
