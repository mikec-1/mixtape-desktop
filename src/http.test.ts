import { afterEach, expect, it, vi } from "vitest";
import { fetch } from "./http";

afterEach(() => vi.unstubAllGlobals());

it("asks YouTube from the next region when one is turned away, and stays there", async () => {
  const asked: (string | null)[] = [];
  vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
    const at = new Headers(init.headers).get("x-region");
    asked.push(at);
    return new Response("", { status: at === "eu-west-2" ? 403 : 200 });
  });
  expect((await fetch("https://music.youtube.com/a")).status).toBe(200);
  await fetch("https://www.youtube.com/b");
  await fetch("https://api.deezer.com/c");
  expect(asked).toEqual(["eu-west-2", "eu-west-1", "eu-west-1", null]);
});

it("gives up after every region has refused", async () => {
  const refuse = vi.fn(async () => new Response("", { status: 403 }));
  vi.stubGlobal("fetch", refuse);
  expect((await fetch("https://music.youtube.com/d")).status).toBe(403);
  expect(refuse).toHaveBeenCalledTimes(3);
});

it("asks again for the same address in another language", async () => {
  const asked: (string | null)[] = [];
  vi.stubGlobal("fetch", async (_: string, init: RequestInit) => (asked.push(new Headers(init.headers).get("accept-language")), new Response("")));
  await Promise.all(["*", "ru", "ru"].map((l) => fetch("https://api.deezer.com/e", { headers: { "accept-language": l } })));
  expect(asked.sort()).toEqual(["*", "ru"]);
});
