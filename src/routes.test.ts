import { describe, expect, it } from "vitest";
import { classifyPath, itemOf, itemPath, normalizePath, type Item } from "./routes";

describe("web route classification", () => {
  it("normalizes trailing slashes while preserving root", () => {
    expect(normalizePath("")).toBe("/");
    expect(normalizePath("/")).toBe("/");
    expect(normalizePath("///")).toBe("/");
    expect(normalizePath("/app/")).toBe("/app");
    expect(normalizePath("/privacy///")).toBe("/privacy");
  });

  it("classifies valid Mixtape web routes", () => {
    expect(classifyPath("/")).toBe("landing");
    expect(classifyPath("/app")).toBe("app");
    expect(classifyPath("/app/")).toBe("app");
    expect(classifyPath("/privacy")).toBe("legal");
    expect(classifyPath("/terms")).toBe("legal");
    expect(classifyPath("/signed-in")).toBe("done");
    expect(classifyPath("/signed-up")).toBe("done");
    expect(classifyPath("/spotify/connected")).toBe("done");
    expect(classifyPath("/spotify/callback")).toBe("callback");
    expect(classifyPath("/resolver.json")).toBe("resolver");
    expect(classifyPath("/p/0123456789A")).toBe("shared");
    expect(classifyPath("/list/12345678-1234-1234-1234-1234567890ab/my-list")).toBe("shared");
    expect(classifyPath("/@Mike.1")).toBe("profile");
    expect(classifyPath("/u/12345678-1234-1234-1234-1234567890ab")).toBe("profile");
    expect(classifyPath("/jam/K4P9QX")).toBe("jam");
    expect(classifyPath("/connect/ABCD-1234")).toBe("connect");
    expect(classifyPath("/dl/mac")).toBe("download");
    expect(classifyPath("/dl/win")).toBe("download");
    expect(classifyPath("/dl/mac/")).toBe("download");
  });

  it("marks unknown and malformed routes as not-found", () => {
    expect(classifyPath("/askdlaks")).toBe("not-found");
    expect(classifyPath("/p/short")).toBe("not-found");
    expect(classifyPath("/@a")).toBe("not-found");
    expect(classifyPath("/jam/123")).toBe("not-found");
    expect(classifyPath("/foo/bar")).toBe("not-found");
    expect(classifyPath("/about")).toBe("not-found");
    expect(classifyPath("/dl/linux")).toBe("not-found");
    expect(classifyPath("/song/short")).toBe("not-found");
    expect(classifyPath("/song/dQw4w9WgXcQ/more")).toBe("not-found");
    expect(classifyPath("/artist/dz:27")).toBe("not-found");
  });

  it("gives songs, albums, artists and playlists an address that leads back to them", () => {
    const items: [Item["kind"], string, string][] = [
      ["song", "dQw4w9WgXcQ", "song/dQw4w9WgXcQ"],
      ["song", "dz-4_abcdef", "song/dz-4_abcdef"],
      ["song", "12345678901", "song/12345678901"], // YouTube's, all digits
      ["song", "dz:908604612", "song/908604612"],
      ["song", "dz:12345678901", "song/dz:12345678901"], // as long as a YouTube id, so it says whose it is
      ["song", "sp:7MXVkk9YMctZqd1Srtv4MB", "song/7MXVkk9YMctZqd1Srtv4MB"],
      ["song", "sc:293", "song/sc-293"],
      ["song", "sc:12345678", "song/sc-12345678"],
      ["album", "MPREb_TH6Wut5eTMQ", "album/MPREb_TH6Wut5eTMQ"],
      ["album", "dz:album:302127", "album/302127"],
      ["album", "~Csc5AG9lsIG", "album/Csc5AG9lsIG"],
      ["artist", "UClYV6hHlupm_S_ObS1W-DYw", "artist/lYV6hHlupm_S_ObS1W-DYw"],
      ["artist", "~Csc5AG9lsIG", "artist/Csc5AG9lsIG"],
      ["playlist", "VLRDCLAK5uy_kmPRjHDECIcuVwnKsx2Ng7fyNgFKWNJFs", "playlist/RDCLAK5uy_kmPRjHDECIcuVwnKsx2Ng7fyNgFKWNJFs"],
      ["playlist", "~Csc5AG9lsIG", "playlist/Csc5AG9lsIG"],
    ];
    for (const [kind, id, path] of items) {
      expect(itemPath(kind, id)).toBe(path);
      expect(classifyPath(`/${path}`)).toBe(kind);
      for (const link of [`https://www.mixtaped.tech/${path}`, `mixtaped.tech/${path}?utm_source=x`, `mixtape:${path}`, `/${path.replace(":", "%3A")}`]) expect(itemOf(link)).toEqual({ kind, id });
    }
    // Links written the older way still open.
    expect(itemOf("/song/dz:9813")).toEqual({ kind: "song", id: "dz:9813" });
    expect(itemOf("/song/sp:7MXVkk9YMctZqd1Srtv4MB")).toEqual({ kind: "song", id: "sp:7MXVkk9YMctZqd1Srtv4MB" });
    expect(itemOf("/song/sc:293")).toEqual({ kind: "song", id: "sc:293" });
    expect(itemOf("/album/dz:302127")).toEqual({ kind: "album", id: "dz:album:302127" });
    expect(itemOf("/artist/UClYV6hHlupm_S_ObS1W-DYw")).toEqual({ kind: "artist", id: "UClYV6hHlupm_S_ObS1W-DYw" });
    for (const id of ["file:/a.mp3", "csv:a:b", "sp:spotify:local:a"]) expect(itemPath("song", id)).toBeUndefined();
    expect(itemPath("playlist", "VLLM")).toBeUndefined();
    expect(itemPath("artist", "dz:artist:27")).toBeUndefined();
    expect(itemOf("https://example.com/song/dQw4w9WgXcQ")).toBeUndefined();
  });
});
