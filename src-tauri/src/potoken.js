// Injected into the hidden "potoken" window on https://www.youtube.com: BotGuard only hands out real
// integrity tokens on that origin, so PO tokens are minted here and sent to the app over Tauri events.
// BotGuard glue adapted from bgutils-js (MIT).
(() => {
  if (window.__poMinter) return;
  const KEY = "O43z0dpjhgX20SCx4KAo";
  const headers = {
    "content-type": "application/json+protobuf",
    "x-goog-api-key": "AIzaSyDyT5W0Jh49F30Pqqtyfdf7pDLFKLJoAnw",
    "x-user-agent": "grpc-web-javascript/0.1",
  };
  // The TV app's challenge is answered without the web page's grpc-web marker, as the TV app sends it.
  const post = async (name, body, tv) =>
    (await fetch(`/api/jnn/v1/${name}`, { method: "POST", headers: tv ? { "content-type": headers["content-type"], "x-goog-api-key": headers["x-goog-api-key"] } : headers, body: JSON.stringify(body) })).json();
  const fromB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const toWebsafe = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, "-").replace(/\//g, "_");

  async function createMinter() {
    const raw = await post("Create", [KEY]);
    const challenge = typeof raw[1] === "string"
      ? JSON.parse(new TextDecoder().decode(fromB64(raw[1]).map((b) => b + 97)))
      : raw[0];
    const [, script, , , program, globalName] = challenge;
    return attest(script.find((v) => typeof v === "string"), program, globalName, KEY);
  }
  // Answers a BotGuard challenge (the web one above, or the TV app's, which the app reads off youtube.com/tv) and
  // returns a minter for that challenge's tokens.
  const ALLOWED_SCRIPT = /^https:\/\/(www\.google\.com|www\.gstatic\.com|www\.youtube\.com)\//;
  async function attest(script, program, globalName, key) {
    if (script.startsWith("https:")) {
      if (!ALLOWED_SCRIPT.test(script)) throw new Error("Unexpected BotGuard script host");
      await new Promise((ok, no) => document.head.appendChild(Object.assign(document.createElement("script"), { src: script, onload: ok, onerror: () => no(new Error("BotGuard didn't load")) })));
    } else document.head.appendChild(Object.assign(document.createElement("script"), { textContent: script }));
    const noop = () => {};
    const snapshot = await new Promise((resolve) =>
      window[globalName].a(program, resolve, true, undefined, noop, [[], []], undefined, false, Array(5).fill(noop)));
    const signals = [];
    const bgResponse = await new Promise((resolve) => snapshot(resolve, [undefined, undefined, signals, undefined]));
    const [integrityToken, ttl] = await post("GenerateIT", [key, bgResponse], key !== KEY);
    if (typeof integrityToken !== "string") throw new Error("BotGuard attestation rejected");
    const mint = await signals[0](fromB64(integrityToken));
    return { mint, expires: Date.now() + (ttl - 300) * 1000 };
  }

  let minter;
  let minterExpires = 0;
  const getMinter = () => {
    if (minter && minterExpires && Date.now() >= minterExpires) {
      minter = undefined;
      minterExpires = 0;
    }
    if (!minter) {
      minterExpires = 0;
      minter = createMinter();
      minter.then(
        (m) => {
          minterExpires = Number.isFinite(m.expires) ? m.expires : Date.now() + 60_000;
          setTimeout(() => ((minter = undefined), (minterExpires = 0)), Math.max(60_000, minterExpires - Date.now()));
        },
        () => ((minter = undefined), (minterExpires = 0)),
      );
    }
    return minter;
  };
  window.__poMinter = getMinter(); // warm up before the first play

  const { listen, emit } = window.__TAURI__.event;
  listen("po-mint", async ({ payload: { videoId, reply, fresh } }) => {
    try {
      if (fresh) (minter = undefined), (minterExpires = 0);
      const { mint } = await getMinter();
      emit(reply, { token: toWebsafe(await mint(new TextEncoder().encode(videoId))) });
    } catch (e) {
      emit(reply, { error: String(e) });
    }
  });
  // The TV app's token: minted once per challenge for the TV app's own id rather than per song.
  // The whole TV session (its page, challenge and token) comes from this one window as the TV, so they share one visitor
  // and the token is a TV one: asked for as a browser, the challenge mints a web token the TV stream turns down.
  const dig = (o, k) => (o && typeof o === "object" ? (k in o ? [o[k]] : Object.values(o).flatMap((v) => dig(v, k))) : []);
  // The app fetches the TV page and its config as the TV (a page's fetch can't change its user agent) and hands them over.
  listen("po-tv", async ({ payload: { page, text, reply } }) => {
    try {
      const read = (re) => JSON.parse(`"${re.exec(page)?.[1] ?? ""}"`); // the page writes = as \u003d
      const id = read(/"LIVING_ROOM_PO_TOKEN_ID":"(.*?)"/), version = read(/"INNERTUBE_CLIENT_VERSION":"(.*?)"/), visitor = read(/"visitorData":"(.*?)"/);
      if (!id) throw new Error("The TV page had no living-room id");
      const c = JSON.parse(text.slice(text.indexOf("{"))), key = dig(c, "challengeRequestKey")[0], bg = JSON.parse(dig(c, "challengeParams")[0]?.R ?? "{}").bgChallenge;
      if (!key || !bg?.program) throw new Error("The TV page had no BotGuard challenge");
      const script = bg.interpreterJavascript?.privateDoNotAccessOrElseSafeScriptWrappedValue ?? `https:${bg.interpreterUrl.privateDoNotAccessOrElseTrustedResourceUrlWrappedValue}`;
      const { mint, expires } = await attest(script, bg.program, bg.globalName, key);
      await emit(reply, { token: toWebsafe(await mint(new TextEncoder().encode(id))), expires, id, version, visitor });
    } catch (e) {
      await emit(reply, { error: String(e) });
    } finally {
      location.reload(); // the TV interpreter stays loaded and jams the web minter, so start clean (calls in flight are resent)
    }
  });
})();
