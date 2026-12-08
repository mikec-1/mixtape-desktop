// handoff: exchanges a website sign-in for a one-time PKCE code so the desktop app gets its own session
// without posting raw tokens to 127.0.0.1 or signing the browser out.
import { createClient } from "jsr:@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CF_SUB = Deno.env.get("CF_WORKERS_SUBDOMAIN");
const ORIGINS = new RegExp(
  `^https:\\/\\/(www\\.)?mixtaped\\.tech$${CF_SUB ? `|^https:\\/\\/[a-z0-9-]+\\.mixtape-desktop\\.${CF_SUB.replace(/[^a-z0-9-]/gi, "")}\\.workers\\.dev$` : ""}|^http:\\/\\/(localhost|127\\.0\\.0\\.1)(:\\d+)?$|^tauri:\\/\\/localhost$|^https?:\\/\\/tauri\\.localhost$`,
  "i",
);

const admin = createClient(URL, SERVICE);
const b64u = (u8: Uint8Array) => btoa(String.fromCharCode(...u8)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const sha256 = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const hex = (u8: Uint8Array) => [...u8].map((b) => b.toString(16).padStart(2, "0")).join("");
const same = (a: string, b: string) => a.length === b.length && [...a].reduce((d, c, i) => d | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;

type Lang = "en" | "de" | "ru";
const pickLang = (bodyLang: unknown, accept: string | null): Lang => {
  if (bodyLang === "de" || bodyLang === "ru" || bodyLang === "en") return bodyLang;
  if (accept) {
    for (const part of accept.split(",")) {
      const base = part.trim().toLowerCase().split(";")[0].split("-")[0];
      if (base === "de" || base === "ru" || base === "en") return base;
    }
  }
  return "en";
};
const MSG = {
  en: {
    signInFirst: "Sign in first",
    confirmFirst: "Confirm it’s you first",
    couldntStart: "Couldn’t start handoff",
    invalidCode: "Invalid handoff code",
    expired: "That sign-in expired. Try again.",
    invalidVerifier: "Invalid verifier",
    notFound: "Account not found",
    couldntFinish: "Couldn’t finish sign-in",
    failed: "Handoff failed",
  },
  de: {
    signInFirst: "Meld dich zuerst an",
    confirmFirst: "Bestätige erst kurz, dass du es bist",
    couldntStart: "Anmeldung an die App konnte nicht gestartet werden",
    invalidCode: "Ungültiger Anmeldecode",
    expired: "Diese Anmeldung ist abgelaufen. Probier’s nochmal.",
    invalidVerifier: "Ungültiger Prüfcode",
    notFound: "Account nicht gefunden",
    couldntFinish: "Anmeldung konnte nicht abgeschlossen werden",
    failed: "Übergabe an die App fehlgeschlagen",
  },
  ru: {
    signInFirst: "Сначала войди в аккаунт",
    confirmFirst: "Сначала подтверди личность",
    couldntStart: "Не удалось передать вход",
    invalidCode: "Неверный код входа",
    expired: "Время входа вышло. Попробуй ещё раз.",
    invalidVerifier: "Неверный код проверки",
    notFound: "Аккаунт не найден",
    couldntFinish: "Не удалось завершить вход",
    failed: "Ошибка передачи входа",
  },
} as const;

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (origin && !ORIGINS.test(origin)) return new Response("not allowed", { status: 403 });
  const cors = {
    "Access-Control-Allow-Origin": origin ?? "https://www.mixtaped.tech",
    Vary: "Origin",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return new Response("method not allowed", { status: 405, headers: cors });

  let msg = MSG[pickLang(undefined, req.headers.get("accept-language"))];
  try {
    const body = await req.json().catch(() => null) as { action?: string; challenge?: string; code?: string; verifier?: string; lang?: string } | null;
    if (!body || typeof body !== "object") return Response.json({ error: "bad request" }, { status: 400, headers: cors });
    msg = MSG[pickLang(body.lang, req.headers.get("accept-language"))];

    if (body.action === "mint") {
      const authHeader = req.headers.get("authorization") ?? "";
      const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();
      const challenge = body.challenge ?? "";
      if (!jwt || !/^[A-Za-z0-9_-]{43,128}$/.test(challenge)) return Response.json({ error: "bad request" }, { status: 400, headers: cors });

      const { data: { user }, error: userErr } = await admin.auth.getUser(jwt);
      if (userErr || !user) return Response.json({ error: msg.signInFirst }, { status: 401, headers: cors });

      const clearedRes = await fetch(`${URL}/rest/v1/rpc/cleared`, {
        method: "POST",
        headers: { apikey: ANON, Authorization: `Bearer ${jwt}`, "content-type": "application/json" },
        body: "{}",
      });
      if (!clearedRes.ok || (await clearedRes.json()) !== true) return Response.json({ error: msg.confirmFirst }, { status: 403, headers: cors });

      await admin.from("app_handoffs").delete().lt("expires_at", new Date().toISOString());
      const code = b64u(crypto.getRandomValues(new Uint8Array(32)));
      const code_hash = hex(await sha256(code));
      const expires_at = new Date(Date.now() + 120_000).toISOString();
      const { error: insErr } = await admin.from("app_handoffs").insert({ code_hash, user_id: user.id, challenge, expires_at });
      if (insErr) return Response.json({ error: msg.couldntStart }, { status: 500, headers: cors });
      return Response.json({ code }, { headers: cors });
    }

    if (body.action === "exchange") {
      const code = body.code ?? "", verifier = body.verifier ?? "";
      if (!/^[A-Za-z0-9_-]{20,128}$/.test(code) || !/^[A-Za-z0-9_-]{43,128}$/.test(verifier)) {
        return Response.json({ error: msg.invalidCode }, { status: 400, headers: cors });
      }
      const code_hash = hex(await sha256(code));
      const { data: row, error: updErr } = await admin
        .from("app_handoffs")
        .update({ used_at: new Date().toISOString() })
        .eq("code_hash", code_hash)
        .is("used_at", null)
        .gt("expires_at", new Date().toISOString())
        .select("user_id, challenge")
        .maybeSingle();
      if (updErr || !row) return Response.json({ error: msg.expired }, { status: 400, headers: cors });

      const expected = b64u(await sha256(verifier));
      if (!same(expected, row.challenge)) return Response.json({ error: msg.invalidVerifier }, { status: 403, headers: cors });

      const { data: got, error: getErr } = await admin.auth.admin.getUserById(row.user_id);
      if (getErr || !got.user?.email) return Response.json({ error: msg.notFound }, { status: 404, headers: cors });

      const { data: link, error: linkErr } = await admin.auth.admin.generateLink({ type: "magiclink", email: got.user.email });
      const token_hash = link?.properties?.hashed_token;
      if (linkErr || !token_hash) return Response.json({ error: msg.couldntFinish }, { status: 500, headers: cors });
      return Response.json({ token_hash }, { headers: cors });
    }

    return Response.json({ error: "unknown action" }, { status: 400, headers: cors });
  } catch {
    return Response.json({ error: msg.failed }, { status: 500, headers: cors });
  }
});
