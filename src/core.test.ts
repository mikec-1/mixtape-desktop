import { describe, expect, it } from "vitest";
import { demo, parseAppleLibrary, sameSong } from "./import";
import { fromLink, mergeList } from "./account";
import { parseLrc } from "./lyrics";
import { scrub } from "./crash";
import { clock, guessTags } from "./local";
import { bucketsFor } from "./genres";
import { edition, shuffled } from "./weekly";
import { fromCode, toCode } from "./short";
import { credits, newName, parseSecs, stripVersion } from "./yt";
import { isLanding } from "./landing";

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
    expect(parseSecs("1:02:15")).toBe(3735);
    expect(stripVersion("Song (Slowed & Reverb)")).toBe("Song");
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
    sessionStorage.handoff = "1";
    expect(at("/")).toBe(false);
    sessionStorage.removeItem("handoff");
    localStorage.clear();
    at("/");
  });
});
