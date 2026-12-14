import { describe, expect, it } from "vitest";
import { classifyPath, normalizePath } from "./routes";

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
  });
});
