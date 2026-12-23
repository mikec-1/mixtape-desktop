import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { GoTrueClient, User } from "@supabase/auth-js";
import { addPlays, artistKey, followSaved, unshared, canAlign, clearHistory, deliberate, gate, idbDelete, idbGet, idbPut, notify, open, pause, plays, resetPlayer, restoreLibrary, seeIt, useImports, useLibrary, useNonstop, useStore, useRecents, useRecentSearches, useSettings, type Library, type Play, type Playlist, type View } from "./store";
import type { Track } from "./yt";
import { useMine, useTiming, type Mine } from "./lyrics";
import { useLocal } from "./local";
import { removeAllDownloads, useOffline } from "./offline";
import { useVersions } from "./deezer";
import { renderMissing, useRemixes, clearRemixes, type Remix } from "./remix";
import { useWeekly } from "./weekly";
import { useGenres } from "./genres";
import { fromCode, toCode } from "./short";
import { itemOf, itemPath, type Item } from "./routes";
import { rude } from "./rude";
import { getLang, t, tc } from "./i18n";
import { useYtMusic, useYtPrefs, ytPrefsAtFirst } from "./yt";
import { useSource } from "./lyrics";

// Accounts: the desktop app needs one; the web works without. Signed in, your library syncs between your
// devices through Supabase (supabase/migrations: one table of items and a sync function; docs/accounts.md
// sets it up). It stays local-first: every change is made here at once and sent a moment later; changes
// made offline go when you're back. The sign-in library loads only once you sign in.
const BASE = import.meta.env.VITE_SUPABASE_URL;
// The project's public key: the newer "publishable" kind (sb_publishable_…) or the older anon one. It
// only ever goes in the apikey header; Authorization carries a signed-in user's token, or nothing.
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const canSignIn = !!(BASE && KEY);
export const inApp = "__TAURI_INTERNALS__" in window;
// The app opens on sign-in (when there are accounts to have) until you choose Not now, which it remembers; signing out
// brings it back. Without an account the app plays and imports as usual: only sync, friends and Jam ask for one.
// The website opens for anyone to look around, like Spotify's: playing or changing anything asks you to sign up (gate in store.ts).
const safeLs = (k: string) => { try { return localStorage.getItem(k) ?? undefined; } catch { return undefined; } };
let skipped = false;
try { skipped = !!localStorage.skippedSignIn; } catch {}
let enteringGuest: Promise<void> | undefined;
export const skipSignIn = () => {
  try { localStorage.skippedSignIn = 1; } catch {}
  useAccount.setState({ out: false });
  if (!inApp) return;
  const prev = enteringGuest;
  const run = (async () => {
    if (prev) await prev;
    if (leaving) await leaving;
    if (useAccount.getState().user) return;
    const owner = safeLs("libraryOwner");
    if (owner === "guest") return;
    switching = true;
    try {
      if (owner) await park(owner);
      await unpark("guest");
      if (!useAccount.getState().user) try { localStorage.libraryOwner = "guest"; } catch {}
    } finally {
      switching = false;
    }
  })().finally(() => {
    if (enteringGuest === run) enteringGuest = undefined;
  });
  enteringGuest = run;
};
let stayOut: true | "up" | undefined;
if (canSignIn && !inApp) {
  try {
    const saved = sessionStorage.signIn;
    if (saved === "in") stayOut = true;
    else if (saved === "up") stayOut = "up";
  } catch {}
}
gate.guest = () => canSignIn && !inApp && !useAccount.getState().user;

// welcomed: this account has been through the welcome (Bring your music, Pick a few artists), on any computer.
// The rest dress up your profile page: a banner picture, two theme colours, a status bubble, pronouns, a profile song, and when you joined.
export type Profile = { name: string; handle?: string; avatar?: string; bio?: string; welcomed?: boolean; banner?: string; colors?: [string, string]; status?: string; pronouns?: string; song?: Track; since?: number; font?: string; ink?: string; place?: string; tz?: string; frame?: string; widgets?: string[]; order?: string[]; flair?: string[]; pinned?: string[]; snap?: Snap };
// What a profile's widgets and flair show, made from your plays on your Mac and published with the profile, only once you switch one on.
// hours: plays by hour of day, 0–100. earned: the flair your listening has earned.
export type Snap = { top: { name: string; id?: string; thumb?: string }[]; repeat: Track[]; week: number; songs: number; artists: number; hours: number[]; earned: string[]; fan?: string; genre?: string; recent?: { t: Track; at: number }[] };
// named: whether this account has picked an @ yet (undefined: still asking). The app and the website ask for
// one before anything else.
// checkup: why this sign-in has to show it's you with an emailed code first (checkup() in supabase/migrations).
type Account = { user?: { id: string; email?: string }; owner?: boolean; checked?: boolean; checkup?: string; checkupError?: string; profile?: Profile; named?: boolean; out?: boolean | "up"; handoff?: boolean; state: "idle" | "syncing" | "error"; synced?: number; error?: string; swapped?: number };
export const useAccount = create<Account>()(persist((): Account => ({ state: "idle", out: (canSignIn && (inApp ? !skipped : stayOut)) || undefined }), { name: "account", partialize: ({ user, profile, synced }) => ({ user, profile, synced }) }));
// The owner's account gets the developer tools: replaying the welcome (Settings → About, ⌘⇧O). The database
// decides (supabase owners table), asked on each sign-in; anything that reaches the server checks there again.
export const useOwner = () => useAccount((s) => !!s.owner);
// The sign-in opening (any Sign In button, or signing out) pauses what's playing, rather than playing on under it.
// On the web, remember whether the sign-in sheet was open in this tab so a page reload stays on it.
useAccount.subscribe((s, was) => {
  if (s.out && !was.out) pause();
  if (!inApp && s.out !== was.out) {
    try {
      if (s.out === "up") sessionStorage.signIn = "up";
      else if (s.out) sessionStorage.signIn = "in";
      else delete sessionStorage.signIn;
    } catch {}
  }
});
// Every profile change comes through here, so slurs and swearing are stopped once for all of them.
export const setProfile = (p: Partial<Profile>) => [p.name, p.handle, p.bio, p.status, p.pronouns, p.place].some(rude) ? notify({ text: t("common.notSaved"), detail: t("common.rudeBlocked"), warn: true }) : useAccount.setState((s) => ({ profile: { name: "", ...s.profile, ...p } }));

const STORAGE = "sleeve-auth";
let client: Promise<GoTrueClient> | undefined;
let who: User | undefined; // signed-in auth user (for account creation date)
let clearedSid: string | undefined;
let checking: { sid?: string; run: Promise<string | null> } | undefined;
let sentCheckForSid: string | undefined;
let startReady: Promise<void> | undefined;
let latestToken: string | undefined;
let caughtUp: string | undefined;

export function sessionId(jwt?: string): string | undefined {
  if (!jwt) return undefined;
  const part = jwt.split(".")[1];
  if (!part) return undefined;
  try {
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
    const parsed = JSON.parse(atob(b64)) as { session_id?: unknown };
    return typeof parsed.session_id === "string" && parsed.session_id ? parsed.session_id : undefined;
  } catch {
    return undefined;
  }
}

function auth() {
  return (client ??= import("@supabase/auth-js").then(({ GoTrueClient }) => {
    const c = new GoTrueClient({ url: `${BASE}/auth/v1`, headers: { apikey: KEY! }, storageKey: STORAGE, persistSession: true, autoRefreshToken: true, detectSessionInUrl: !inApp, flowType: "pkce" });
    // Its own calls can't be made from inside this callback, so the work waits a tick.
    c.onAuthStateChange((event, session) => {
      latestToken = session?.access_token;
      setTimeout(() => {
        if (session?.user) {
          signedIn(session.user, sessionId(session.access_token));
        } else if (event === "SIGNED_OUT") {
          void signedOut();
        } else if (event === "INITIAL_SESSION") {
          // Launching offline with an expired JWT preserves the stored session; don't wipe downloads.
          let kept = false;
          try { kept = !!localStorage.getItem(STORAGE); } catch {}
          if (!kept) void signedOut();
        }
      });
    });
    return c;
  }));
}
if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    if (useAccount.getState().user) void auth().then((c) => c.getSession()).catch(() => {});
  });
}

// Another sign-up code, for when the first didn't come.
export async function resendSignUp(email: string) {
  const { error } = await (await auth()).resend({ type: "signup", email });
  if (error) throw error;
}
// A code by email, six digits, for the address you typed; entering it signs you in (or up).
export async function sendCode(email: string) {
  const { error } = await (await auth()).signInWithOtp({ email, options: { shouldCreateUser: true, data: { lang: getLang() } } });
  if (error) throw error;
}
export async function enterCode(email: string, token: string) {
  const { error } = await (await auth()).verifyOtp({ email, token, type: "email" });
  if (error) throw error;
}
// Email and password. A new account may need its address confirmed first (if the project asks for that):
// then it says so, and signing in works once the link in the email is opened.
export async function signInWithPassword(email: string, password: string) {
  const { error } = await (await auth()).signInWithPassword({ email, password });
  if (error?.code === "invalid_credentials") void rpc("sign_in_failed", { addr: email }).catch(() => {}); // a few of these and the next sign-in asks for a code
  if (error) throw error;
}
export async function signUp(email: string, password: string) {
  const { data, error } = await (await auth()).signUp({ email, password, options: { data: { lang: getLang() } } });
  if (error) throw error;
  // With Confirm email on, Supabase doesn't say the email is taken (so nobody can probe for accounts); it hands back a user with no identities instead.
  if (data.user && !data.user.identities?.length) throw new Error("User already registered");
  return { confirm: !data.session };
}
// Your email and password, changed in the app (Settings → Account). A new email only takes once you open the link sent to it.
export const me = async () => (await (await auth()).getSession()).data.session?.user;
export async function changeEmail(email: string) {
  const { error } = await (await auth()).updateUser({ email });
  if (error) throw error;
}
// With Secure password change on, a session over a day old needs a code from your inbox first (nonce): it's sent, and "code" says to ask for it.
export async function changePassword(password: string, nonce?: string) {
  const c = await auth();
  const { error } = await c.updateUser({ password, nonce });
  if (error?.code === "reauthentication_needed" || error?.code === "reauth_nonce_missing") {
    const r = await c.reauthenticate();
    if (r.error) throw r.error;
    return "code" as const;
  }
  if (error) throw error;
}
const providerName = (p: string) => (p === "discord" ? "Discord" : p === "google" ? "Google" : p === "apple" ? "Apple" : p[0].toUpperCase() + p.slice(1));
const linkError = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  return /manual linking/i.test(m) ? new Error(t("account.manualLinkingError")) : /already linked|already exists/i.test(m) ? new Error(t("account.alreadyLinkedError")) : e instanceof Error ? e : new Error(m);
};
// Google, Discord (or Apple), in your browser. In the app it comes back to src-tauri/src/account.rs, listening on
// this computer, with a code to swap for a session; the web build just goes there and back.
export async function signInWith(provider: "google" | "discord" | "apple") {
  const c = await auth();
  if (!inApp) {
    try { sessionStorage.oauthPending = provider; } catch {}
    const { error } = await c.signInWithOAuth({ provider, options: { redirectTo: location.origin + location.pathname } });
    if (error) {
      try { delete sessionStorage.oauthPending; } catch {}
      throw error;
    }
    return;
  }
  const port = await invoke<number>("oauth_start");
  let back: URLSearchParams;
  try {
    const { data, error } = await c.signInWithOAuth({ provider, options: { redirectTo: `http://127.0.0.1:${port}/callback`, skipBrowserRedirect: true } });
    if (error) throw error;
    await (await import("@tauri-apps/plugin-opener")).openUrl(data.url);
    back = new URLSearchParams(await invoke<string>("oauth_wait"));
  } catch (e) {
    void invoke("oauth_cancel").catch(() => {});
    throw e;
  }
  void (await import("@tauri-apps/api/window")).getCurrentWindow().setFocus().catch(() => {});
  await land("signed-in", async () => {
    const code = back.get("code");
    if (!code) throw new Error(back.get("error_description") ?? t("account.signInIncomplete"));
    const { data: d, error: failed } = await c.exchangeCodeForSession(code);
    if (failed) throw failed;
    notify({ text: t("account.signedInWith", { provider: providerName(provider) }), ms: 4500 });
    return made(d.user);
  });
}
export async function linkProvider(provider: "google" | "discord") {
  const c = await auth();
  if (!inApp) {
    try { sessionStorage.oauthLinking = provider; } catch {}
    const { error } = await c.linkIdentity({ provider, options: { redirectTo: location.origin + location.pathname } });
    if (error) {
      try { delete sessionStorage.oauthLinking; } catch {}
      throw linkError(error);
    }
    return;
  }
  const port = await invoke<number>("oauth_start");
  let back: URLSearchParams;
  try {
    const { data, error } = await c.linkIdentity({ provider, options: { redirectTo: `http://127.0.0.1:${port}/callback`, skipBrowserRedirect: true } });
    if (error) throw linkError(error);
    if (!data?.url) throw new Error(t("account.couldntStartConnect"));
    await (await import("@tauri-apps/plugin-opener")).openUrl(data.url);
    back = new URLSearchParams(await invoke<string>("oauth_wait"));
  } catch (e) {
    void invoke("oauth_cancel").catch(() => {});
    throw linkError(e);
  }
  void (await import("@tauri-apps/api/window")).getCurrentWindow().setFocus().catch(() => {});
  const code = back.get("code");
  if (!code) throw new Error(back.get("error_description") ?? t("account.connectIncomplete"));
  const { error: failed } = await c.exchangeCodeForSession(code);
  if (failed) throw linkError(failed);
  await c.refreshSession().catch(() => {});
  notify({ text: t("account.providerConnected", { provider: providerName(provider) }), detail: t("account.providerConnectedDetail", { provider: providerName(provider) }), ms: 4500 });
}
export async function unlinkProvider(provider: "google" | "discord") {
  const c = await auth();
  const { data, error } = await c.getUserIdentities();
  if (error) throw error;
  if ((data?.identities.length ?? 0) < 2) throw new Error(t("account.unlinkNeedAnother"));
  const id = data.identities.find((x) => x.provider === provider);
  if (!id) return;
  const { error: failed } = await c.unlinkIdentity(id);
  if (failed) throw failed;
  await c.refreshSession().catch(() => {});
  notify({ text: t("account.providerDisconnected", { provider: providerName(provider) }) });
}
// Signing in on the website instead (the app with a site to go to): the site's own sign-in page, opened
// with the port this app listens on, a one-off state, and a PKCE challenge. Once you sign in there, it mints
// a single-use code via the handoff function and posts only { state, code } back to 127.0.0.1.
const SITE = import.meta.env.VITE_SHARE_URL?.replace(/\/$/, "");
// The privacy policy and terms (legal.tsx), on the website: from the app, the live site's.
export const legal = (page: "privacy" | "terms") => (inApp ? `${SITE ?? "https://www.mixtaped.tech"}/${page}` : `/${page}`);
// Does what the browser came back for, then sends the browser on to the site's page saying how that went
// (done.tsx): `page`, the one `work` names instead, or `page?error`. With no site, account.rs says it itself.
export async function land(page: string, work: () => Promise<string | void>) {
  const tell = (to: string, failed = false) => inApp && void invoke("oauth_done", { to: SITE ? `${SITE}/${to}` : null, failed }).catch(() => {});
  try { tell((await work()) || page); } catch (e) { tell(`${page}?error`, true); throw e; }
}
// An account made in the last ten minutes is new: its sign-up, not a sign-in.
const made = (u?: User | null) => (u && Date.parse(u.last_sign_in_at ?? "") - Date.parse(u.created_at) < 600_000 ? "signed-up" : undefined);
export const viaBrowser = inApp && !!SITE;
const b64u = (u8: Uint8Array) => btoa(String.fromCharCode(...u8)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const sha256B64u = async (s: string) => b64u(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))));
export async function signInInBrowser() {
  const c = await auth();
  const port = await invoke<number>("oauth_start");
  const state = crypto.randomUUID(), verifier = b64u(crypto.getRandomValues(new Uint8Array(32))), challenge = await sha256B64u(verifier);
  let back: URLSearchParams;
  try {
    await (await import("@tauri-apps/plugin-opener")).openUrl(`${SITE}/?app=${port}&state=${encodeURIComponent(state)}&challenge=${encodeURIComponent(challenge)}`);
    back = new URLSearchParams(await invoke<string>("oauth_wait", { state, origin: new URL(SITE!).origin }));
  } catch (e) {
    void invoke("oauth_cancel").catch(() => {});
    throw e;
  }
  void (await import("@tauri-apps/api/window")).getCurrentWindow().setFocus().catch(() => {});
  await land("signed-in", async () => {
    if (back.get("error")) throw new Error(t("account.websiteSignInError", { error: back.get("error_description") ?? back.get("error") ?? "" }));
    if (back.get("state") !== state) throw new Error(t("account.websiteOlderSignIn"));
    const code = back.get("code");
    if (!code) throw new Error(t("account.websiteMissingCode"));
    const res = await fetch(`${BASE}/functions/v1/handoff`, { method: "POST", headers: { apikey: KEY!, "content-type": "application/json" }, body: JSON.stringify({ action: "exchange", code, verifier, lang: getLang() }) });
    const exchanged = await res.json().catch(() => ({})) as { token_hash?: string; error?: string };
    if (!res.ok || !exchanged.token_hash) throw new Error(exchanged.error ?? t("account.couldntFinishSignIn"));
    const { data, error } = await c.verifyOtp({ token_hash: exchanged.token_hash, type: "magiclink" });
    if (error) throw new Error(t("account.couldntUseWebsiteSignIn", { error: error.message }));
    return made(data.user);
  });
}
export const cancelBrowserSignIn = () => void invoke("oauth_cancel").catch(() => {});
// The website's half: opened by the app (?app=<port>&state=…&challenge=…), it remembers that for this tab,
// through a Google round trip too. Only Mixtape's own ports.
const asked = new URLSearchParams(location.search);
let pendingAuthError = !inApp && asked.has("error") ? (asked.get("error_description") ?? asked.get("error") ?? t("account.signInIncompletePeriod")) : undefined;
if (!inApp && (asked.has("error") || asked.has("error_code"))) {
  asked.delete("error");
  asked.delete("error_description");
  asked.delete("error_code");
  const q = asked.toString();
  history.replaceState(null, "", location.pathname + (q ? `?${q}` : "") + location.hash);
}
export const takeAuthError = () => {
  const err = pendingAuthError;
  pendingAuthError = undefined;
  return err;
};
if (!inApp && /^5368[2-4]$/.test(asked.get("app") ?? "") && asked.get("state") && /^[A-Za-z0-9_-]{43,128}$/.test(asked.get("challenge") ?? "")) {
  try { sessionStorage.handoff = JSON.stringify({ port: asked.get("app"), state: asked.get("state"), challenge: asked.get("challenge") }); } catch {}
  history.replaceState(null, "", location.pathname + location.hash);
}
export const handingOff = (): { port: string; state: string; challenge: string } | undefined => {
  try {
    const h = sessionStorage.handoff ? JSON.parse(sessionStorage.handoff) as Partial<{ port: string; state: string; challenge: string }> : undefined;
    if (h && /^5368[2-4]$/.test(h.port ?? "") && typeof h.state === "string" && h.state && typeof h.challenge === "string" && /^[A-Za-z0-9_-]{43,128}$/.test(h.challenge)) {
      return h as { port: string; state: string; challenge: string };
    }
  } catch {}
};
if (handingOff()) useAccount.setState({ handoff: true });
export function cancelHandoff() {
  try {
    delete sessionStorage.handoff;
    delete sessionStorage.justIn;
  } catch {}
  useAccount.setState({ out: false, handoff: false });
}
export async function handBack() {
  const h = handingOff();
  if (!h) throw new Error(t("account.pageNotOpenedByApp"));
  if (!(await checkup(true))) return;
  if (startReady) await Promise.race([startReady, new Promise((r) => setTimeout(r, 4000))]);
  const uid = useAccount.getState().user?.id;
  if (uid && (running || changes(await loadMeta(uid)).length > 0)) {
    await Promise.race([syncNow().then(() => syncNow()), new Promise((r) => setTimeout(r, 4000))]);
  }
  const bearer = await token();
  const res = await fetch(`${BASE}/functions/v1/handoff`, { method: "POST", headers: { apikey: KEY!, authorization: `Bearer ${bearer}`, "content-type": "application/json" }, body: JSON.stringify({ action: "mint", challenge: h.challenge, lang: getLang() }) });
  const minted = await res.json().catch(() => ({})) as { code?: string; error?: string };
  if (!res.ok || !minted.code) throw new Error(minted.error ?? t("account.couldntHandoffSignIn"));
  // Posted as a one-time PKCE code, never raw tokens and never in the address bar or browser history.
  const form = Object.assign(document.createElement("form"), { method: "POST", action: `http://127.0.0.1:${h.port}/callback` });
  for (const [name, value] of Object.entries({ state: h.state, code: minted.code })) form.append(Object.assign(document.createElement("input"), { type: "hidden", name, value }));
  document.body.append(form);
  form.submit();
  await new Promise<never>((_, reject) => setTimeout(() => { form.remove(); reject(new Error(t("account.appDidntAnswer"))); }, 12_000));
}
// Your @handle: lowercase letters, numbers, dots and underscores. Claimed in public.handles, which says
// no when it's someone else's, then kept in your profile.
export const cleanHandle = (h: string) => h.toLowerCase().replace(/^@/, "").replace(/[^a-z0-9_.]/g, "").slice(0, 24);
export const handleFree = async (h: string) => {
  const uid = useAccount.getState().user?.id;
  return !(await table<unknown[]>(`handles?select=user_id&handle=eq.${encodeURIComponent(h)}${uid ? `&user_id=neq.${encodeURIComponent(uid)}` : ""}`)).length;
};
export async function claimHandle(handle: string, name?: string) {
  const user_id = useAccount.getState().user?.id;
  await table("handles", { method: "POST", headers: { prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ user_id, handle }) }).catch((e) => Promise.reject(e.code === "23505" ? new Error(t("account.handleTaken")) : e));
  setProfile({ handle, ...(name ? { name } : {}) });
}
// The @handle in your profile is only a copy: public.handles says whose it is. One that isn't yours there
// (left over from another account) is dropped, and one missing here (picked on the website) is filled in.
async function checkHandle() {
  const { user, profile } = useAccount.getState();
  if (!user || !profile) return;
  const [mine] = await table<{ handle: string }[]>(`handles?select=handle&user_id=eq.${user.id}`);
  if (mine?.handle !== profile.handle) setProfile({ handle: mine?.handle });
}
// Signing out (or deleting your account) clears this computer (or browser): your library stays in your account.
// On the web, where an account is optional, it goes back to the sign-in (out), which you can skip.
// Changes here that haven't reached your account, after one last try to send them. Signing out clears
// them (wipe), so Sign Out asks first.
export async function unsynced() {
  const { user } = useAccount.getState();
  if (!user) return false;
  const left = async () => useAccount.getState().user?.id === user.id && changes(await loadMeta(user.id)).length > 0;
  if (!(await left())) return false;
  await syncNow(), await syncNow(); // twice: one already running doesn't send what changed after it started
  return left();
}
// everywhere: every device and browser signed in to this account is signed out too, at its next refresh.
export async function signOut(everywhere = false) {
  const { user, profile } = useAccount.getState();
  const id = user?.id;
  let owner: string | undefined;
  try { owner = localStorage.libraryOwner; } catch {}
  if (id) await import("./friends").then((f) => f.clearPresenceNow()).catch(() => {});
  if (id && owner === id) await park(id, profile); // before the server's sign-out, in case it fails halfway
  await (await auth()).signOut({ scope: everywhere ? "global" : "local" });
  await signedOut();
  notify({ text: everywhere ? t("account.signedOutEverywhere") : t("account.signedOut"), detail: t(inApp ? "account.signedOutDetailApp" : "account.signedOutDetailWeb") });
}
export async function deleteAccount() {
  const id = useAccount.getState().user?.id;
  if (!(await checkup(true))) throw new Error(t("account.confirmCodeFirst"));
  await rpc("delete_me", {}, await token());
  localStorage.removeItem("libraryOwner"); // nothing of it is put away
  await (await auth()).signOut({ scope: "local" }).catch(() => {});
  await signedOut(), wipe(), void idbDelete(`library:${id}`);
  notify({ text: t("account.deleted"), detail: t(inApp ? "account.deletedDetailApp" : "account.deletedDetailWeb") });
}

// Also on each token refresh (hourly), which changes nothing.
function signedIn(user: User, sid?: string) {
  who = user;
  try {
    const linked = sessionStorage.oauthLinking;
    if (linked) {
      delete sessionStorage.oauthLinking;
      notify({ text: t("account.providerConnected", { provider: providerName(linked) }), detail: t("account.providerConnectedDetail", { provider: providerName(linked) }), ms: 4500 });
    } else {
      const p = sessionStorage.oauthPending;
      if (p) {
        delete sessionStorage.oauthPending;
        notify({ text: t("account.signedInWith", { provider: providerName(p) }), ms: 4500 });
      }
    }
  } catch {}
  const { user: was, profile: wasProfile } = useAccount.getState();
  // Another account than the last one here: nothing of the last one's (its name, @handle, owner) carries over,
  // or it would sync up as this one's.
  if (was?.id !== user.id) useAccount.setState({ user: { id: user.id, email: user.email }, out: false, checked: false, checkup: undefined, checkupError: undefined, profile: undefined, owner: undefined, named: undefined, synced: undefined });
  else if (was.email !== user.email) useAccount.setState({ user: { id: user.id, email: user.email }, out: false });
  // Picked an @ yet? Asked on its own rather than after a whole library sync, so the right screen shows at once.
  // Not knowing (offline) doesn't hold you up: it asks again next time.
  const { profile, named } = useAccount.getState();
  if (!profile?.handle && named === undefined) void table<{ handle: string }[]>(`handles?select=handle&user_id=eq.${user.id}`).then(([m]) => !!m, () => true).then((named) => useAccount.getState().user?.id === user.id && useAccount.setState({ named }));
  void token().then((t) => rpc<boolean>("am_owner", {}, t)).then((owner) => useAccount.setState({ owner }), () => {});
  if (watching && was?.id === user.id && !useAccount.getState().checkup) {
    // Already in: checked again in the background, so renewing the sign-in never brings the sign-in page (and its hi) back. One it owes still locks (checkup).
    if (!sid || sid !== clearedSid) void checkup();
    else if (!useAccount.getState().checked) {
      useAccount.setState({ checked: true });
    }
    return;
  }
  // Only a new account here waits for it on the sign-in page (checked: false above); yours opens straight in while it's checked, and sync waits for it either way.
  if (!inApp) void import("./yt").then((y) => y.warmWebPass());
  // A security checkup first, once per sign-in: until it's passed nothing loads or syncs (and the server won't either).
  void checkup().then((pass) => pass && useAccount.getState().user?.id === user.id && start(user, was, wasProfile));
}
function start(user: User, was: Account["user"], wasProfile?: Profile) {
  // Signing in to the app opens on Home, wherever you were before. Not coming back signed in at launch, nor when
  // a shared link is waiting behind the sign-in: that's what you came for. The website keeps the page you were on.
  const link = /^(shared|profile)$/.test(useStore.getState().stack.at(-1)?.name ?? "");
  if (was?.id !== user.id && inApp && !link) useStore.setState({ stack: [{ name: "home" }], ahead: [], sheet: undefined, pane: undefined });
  // What's here belongs to whoever last signed in on this computer (libraryOwner). Another account puts it away
  // (park) and gets its own copy back, or starts empty and gets only its own from the server.
  // Waits for any in-flight sign-out/guest transition and disk hydration first, or loading would bring the old one back.
  const loaded = (st: { persist: { hasHydrated: () => boolean; onFinishHydration: (f: () => void) => void } }) => new Promise<void>((r) => (st.persist.hasHydrated() ? r() : st.persist.onFinishHydration(() => r())));
  const ready = Promise.all([leaving, enteringGuest, ...[useLibrary, useMine, useTiming, useVersions, useRemixes, useRecents, useRecentSearches, useLocal, useOffline, useImports, useNonstop].map(loaded)]).then(async () => {
    if (useAccount.getState().user?.id !== user.id) return;
    // A copy of the library as it was before libraries were kept per account, in case.
    if (!safeLs("backedUp")) await idbPut("backup", JSON.stringify(useLibrary.getState())), (localStorage.backedUp = 1);
    const owner = safeLs("libraryOwner");
    const skippedBefore = !!safeLs("skippedSignIn");
    // Only offer to import an offline library if the user actually came from guest mode, never when switching accounts.
    const fromGuest = owner === "guest" || (!owner && inApp && skippedBefore && !was);
    const guest = fromGuest ? await keptGuest() : undefined;
    const hadOwn = guest ? !!(await idbGet<string>(`library:${user.id}`)) : false;
    const fresh = !!guest && !!made(user) && !hadOwn;
    let restoredProfile: Profile | undefined;
    if (owner !== user.id && !fresh) {
      switching = true;
      try {
        if (fromGuest) await park("guest");
        else if (owner) await park(owner, was?.id === owner ? wasProfile : undefined);
        restoredProfile = await unpark(user.id);
      } finally {
        switching = false;
      }
    }
    if (useAccount.getState().user?.id !== user.id) return; // signed out (or in as someone else) meanwhile
    try {
      localStorage.libraryOwner = user.id;
      localStorage.removeItem("skippedSignIn");
    } catch {}
    if (restoredProfile && !useAccount.getState().profile) useAccount.setState({ profile: restoredProfile });
    if (fresh) {
      void idbDelete("library:guest");
      clearGuestDismissed();
    }
    watch();
    consumePendingJam();
    const synced = syncNow().then(checkHandle, () => {});
    if (guest && !fresh) {
      void synced.then(() => useAccount.getState().user?.id === user.id && offerGuestIfNeeded(guest, user.id));
    }
  });
  startReady = ready.finally(() => {
    if (startReady === ready) startReady = undefined;
  });
}
// The server notes this device (a random id kept here) and where you are, and says why it wants a code, if it does.
// Not reaching it (offline, or no checkups on the server yet) lets you in: the server still holds sync back if one's owed (SV003).
async function checkup(strict = false) {
  try {
    const bearer = await token();
    const sid = sessionId(bearer);
    if (sid && sid === clearedSid) {
      useAccount.setState({ checked: true, checkup: undefined, checkupError: undefined });
      return true;
    }
    let run: Promise<string | null>;
    if (sid && checking?.sid === sid) {
      run = checking.run;
    } else {
      let device = "";
      try {
        device = localStorage.device ??= crypto.randomUUID();
      } catch {
        device = crypto.randomUUID();
      }
      run = rpc<string | null>("checkup", { device }, bearer).finally(() => {
        if (checking?.run === run) checking = undefined;
      });
      checking = { sid, run };
    }
    const why = await run;
    if (!why && sid) clearedSid = sid;
    useAccount.setState({ checked: true, checkup: why ?? undefined, checkupError: undefined });
    if (why && (!sid || sentCheckForSid !== sid)) {
      sentCheckForSid = sid;
      void sendCheckCode().catch((e) => useAccount.setState({ checkupError: e instanceof Error ? e.message : String(e) }));
    }
    return !why;
  } catch (e) {
    if (strict) throw e;
    useAccount.setState({ checked: true, checkup: undefined, checkupError: undefined });
    return true;
  }
}
export const ensureCleared = () => checkup(true);
// The code is Supabase's sign-in code; entering it (enterCode) signs you in again with it, which clears the checkup.
export async function sendCheckCode() {
  const email = useAccount.getState().user?.email;
  if (!email) throw new Error(t("account.noEmailForCode"));
  const { error } = await (await auth()).signInWithOtp({ email, options: { shouldCreateUser: false } });
  if (error) throw error;
}
export const cancelCheckup = async () => void (await (await auth()).signOut({ scope: "local" })); // ends this sign-in on the server too; SIGNED_OUT clears the rest
// Loaded late: spotify.ts needs this file first.
const dropSpotify = () => void import("./spotify").then((s) => s.useSpotify.setState({}, true));
// Everything one account leaves here, back to a new install's: library, lyrics, player and queue, history,
// recents, Spotify, scrobbling, settings, local files and downloads. Nothing carries over to the next account.
function wipe(keepOnboarded = false) {
  let onboarded: string | undefined;
  if (keepOnboarded) try { onboarded = localStorage.onboarded; } catch {}
  useLibrary.setState(useLibrary.getInitialState()), useNonstop.setState(useNonstop.getInitialState()), useMine.setState({ songs: {} }), useTiming.setState({ songs: {} }), useVersions.setState({ songs: {} }), clearRemixes(), useWeekly.setState({ mixes: {} }), useGenres.setState({ artists: {} });
  dropSpotify(), useRecents.setState({}, true), useRecentSearches.setState({ items: [] }), clearHistory(true);
  resetPlayer(), useSettings.setState({ ...useSettings.getInitialState(), lyricsWords: canAlign });
  useLocal.setState({ folders: [], files: {}, edits: {}, skip: [] }), removeAllDownloads();
  useYtMusic.setState({ cookie: undefined, auth: undefined }), useYtPrefs.setState(ytPrefsAtFirst), useSource.setState({ songs: {} }); // YouTube Music is the account's, like Spotify
  for (const k of ["libraryOwner", "onboarded", "upNext", "ytSeen"]) try { localStorage.removeItem(k); } catch {}
  if (onboarded) try { localStorage.onboarded = onboarded; } catch {}
}
// One saved library per account. What's on screen is the signed-in account's; every other one waits in
// IndexedDB (library:<id>, or library:guest signed out) with its plays, settings, Spotify, profile and place in the
// sync, so switching back is instant, works offline and nothing comes down again. Downloads stay with
// whoever is signed in: switching removes them, as before.
// ponytail: each switch writes the whole library and history once; fine for tens of thousands of songs.
const KEPT = { library: useLibrary, nonstop: useNonstop, imports: useImports, mine: useMine, timing: useTiming, versions: useVersions, remixes: useRemixes, recents: useRecents, searches: useRecentSearches, local: useLocal, settings: useSettings, weekly: useWeekly, genres: useGenres, ytMusic: useYtMusic, ytPrefs: useYtPrefs, lyricSources: useSource } as unknown as Record<string, { getState: () => object; setState: (s: object) => void }>;
let switching = false; // no syncing while one library is swapped for another
async function park(owner: string, profileOverride?: Profile) {
  const all: Play[] = [], sync = meta?.user === owner ? meta : await idbGet<Meta>("sync");
  await plays((p) => (all.push(p), true));
  const spotify = (await import("./spotify")).useSpotify.getState();
  let profile: Profile | undefined;
  if (owner !== "guest") {
    profile = profileOverride ?? (useAccount.getState().user?.id === owner ? useAccount.getState().profile : undefined);
    if (!profile && sync?.user === owner && typeof sync.base?.["profile:me"] === "string") {
      try { profile = JSON.parse(sync.base["profile:me"]) as Profile; } catch {}
    }
  }
  await idbPut(`library:${owner}`, JSON.stringify({ ...Object.fromEntries(Object.entries(KEPT).map(([k, st]) => [k, st.getState()])), plays: all.reverse(), spotify, ...(profile && { profile }), sync: sync?.user === owner ? sync : undefined }));
}
async function unpark(owner: string): Promise<Profile | undefined> {
  const saved = await idbGet<string>(`library:${owner}`);
  let p: Record<string, any> = {};
  try { p = saved ? JSON.parse(saved) : {}; } catch {}
  wipe(true); // the welcome is once per computer, not per account
  for (const [k, st] of Object.entries(KEPT)) if (p[k]) st.setState(p[k]);
  if (p.spotify) void import("./spotify").then((m) => m.useSpotify.setState(p.spotify, true)); // after wipe's dropSpotify, which went first
  if (p.plays?.length) await addPlays(p.plays);
  meta = undefined;
  await idbPut("sync", p.sync);
  // Only now are the plays this library's: anything worked out from them on the way (Home's week, the mixes) is redone.
  useAccount.setState({ swapped: Date.now() });
  if (owner === "guest") return undefined;
  if (p.profile && typeof p.profile === "object") return p.profile as Profile;
  const raw = p.sync?.user === owner ? p.sync.base?.["profile:me"] : undefined;
  if (typeof raw === "string") try { return JSON.parse(raw) as Profile; } catch {}
  return undefined;
}
// What you added signed out (songs, albums, artists, playlists, local files; not caches like lyrics timing), or nothing.
export type GuestSnapshot = { items: Map<string, unknown>; local: { files: Record<string, { title?: string }> } };
type Guest = { items: Map<string, unknown>; local: ReturnType<typeof useLocal.getState>; plays: Play[]; songs: number; lists: number };
async function keptGuest(): Promise<Guest | undefined> {
  const l = useLibrary.getState(), local = useLocal.getState(), songs = l.liked.length + Object.keys(local.files).length, lists = l.playlists.length + l.saved.length + l.followed.length;
  if (!songs && !lists) return;
  const all: Play[] = [];
  await plays((p) => (all.push(p), true));
  return { items: items(), local, plays: all.reverse(), songs, lists };
}
export function diffGuest(guest: GuestSnapshot, currentItems: Map<string, unknown>, currentLocalFiles: Record<string, unknown>) {
  let songs = 0, lists = 0, onlySongTitle: string | undefined;
  for (const [key, v] of guest.items) {
    if (key.startsWith("liked:")) {
      if (!currentItems.has(key)) {
        songs++;
        if (songs === 1 && !onlySongTitle) onlySongTitle = (v as { title?: string } | undefined)?.title || undefined;
      }
    } else if (key.startsWith("playlist:")) {
      const mine = currentItems.get(key) as Playlist | undefined;
      if (!mine) lists++;
      else {
        const have = new Set(mine.tracks.map((t) => t.id));
        if (((v as Playlist).tracks ?? []).some((t) => !have.has(t.id))) lists++;
      }
    } else if ((key.startsWith("saved:") || key.startsWith("followed:")) && !currentItems.has(key)) {
      lists++;
    }
  }
  for (const [path, file] of Object.entries(guest.local.files)) {
    if (!(path in currentLocalFiles)) {
      songs++;
      if (songs === 1 && !onlySongTitle) onlySongTitle = (file as { title?: string } | undefined)?.title || undefined;
    }
  }
  return { songs, lists, onlySongTitle: songs === 1 && lists === 0 ? onlySongTitle : undefined };
}
export function guestSig(guest: GuestSnapshot): string {
  const parts: string[] = [];
  for (const [key, v] of guest.items) {
    if (key.startsWith("liked:") || key.startsWith("saved:") || key.startsWith("followed:")) parts.push(key);
    else if (key.startsWith("playlist:")) parts.push(`${key}:${((v as Playlist).tracks ?? []).map((t) => t.id).join(",")}`);
  }
  for (const path of Object.keys(guest.local.files)) parts.push(`file:${path}`);
  parts.sort();
  let h = 2166136261;
  const s = parts.join("\n");
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
const DISMISSED_KEY = "guestDismissed";
function readDismissed(): Record<string, string> {
  try {
    const raw = JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? "{}");
    return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, string>) : {};
  } catch {
    return {};
  }
}
const isGuestDismissed = (userId: string, sig: string) => readDismissed()[userId] === sig;
function dismissGuest(userId: string, sig: string) {
  try {
    const map = readDismissed();
    map[userId] = sig;
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(map));
  } catch {}
}
function clearGuestDismissed() {
  try { localStorage.removeItem(DISMISSED_KEY); } catch {}
}
function offerGuestIfNeeded(g: Guest, id: string) {
  const diff = diffGuest(g, items(), useLocal.getState().files);
  if (!diff.songs && !diff.lists) return;
  const sig = guestSig(g);
  if (isGuestDismissed(id, sig)) return;
  const summary = diff.onlySongTitle
    ? t("account.guestOnlySong", { title: diff.onlySongTitle })
    : diff.songs && diff.lists
      ? t("account.guestBoth", { songs: tc("song", diff.songs), lists: tc("guestCollection", diff.lists) })
      : diff.songs
        ? tc("song", diff.songs)
        : tc("guestCollection", diff.lists);
  useStore.setState({
    dialog: {
      kind: "guest",
      summary,
      onAdd: () => void addGuest(g, id),
      onKeep: () => dismissGuest(id, sig),
      onDiscard: () => {
        void idbDelete("library:guest");
        clearGuestDismissed();
        notify({ text: t("account.offlineLibraryCleared") });
      },
    },
  });
}
// Into the account's library: what it hasn't got is added, playlists in both get each other's songs, the rest stays the account's.
async function addGuest(g: Guest, id: string) {
  if (useAccount.getState().user?.id !== id) return;
  const local = items(), puts = new Map<string, unknown>();
  for (const [key, v] of g.items) {
    const mine = local.get(key);
    if (key.startsWith("profile:")) continue;
    if (mine === undefined) puts.set(key, v);
    else if (key.startsWith("playlist:")) puts.set(key, mergePlaylist(null, mine as Playlist, v as Playlist, true));
    else if (key.startsWith("pins:")) puts.set(key, mergeList([], mine as string[], v as string[], true, (k) => k));
  }
  apply(puts);
  useLocal.setState((s) => ({ folders: [...new Set([...s.folders, ...g.local.folders])], files: { ...g.local.files, ...s.files }, edits: { ...g.local.edits, ...s.edits } }));
  if (g.plays.length) await addPlays(g.plays);
  await idbDelete("library:guest");
  clearGuestDismissed();
  notify({ text: t("account.addedToLibrary") });
}
// However it happens (Sign Out, expired, signed out everywhere from another device), the account's library is
// put away and the signed-out screen returns cleanly: nothing of it stays on screen for whoever's next.
// Sign Out and its SIGNED_OUT event both land here: the second waits for the first.
let leaving: Promise<void> | undefined;
const signedOut = () => (leaving ??= leave().finally(() => (leaving = undefined)));
async function leave() {
  clearedSid = undefined;
  checking = undefined;
  sentCheckForSid = undefined;
  startReady = undefined;
  latestToken = undefined;
  caughtUp = undefined;
  if (!inApp) void import("./yt").then((y) => y.clearWebPass());
  void import("./jam").then((j) => (j.useJam.getState().code ? j.leaveJam() : undefined)).catch(() => {});
  const { user: prevUser, profile: prevProfile } = useAccount.getState();
  let owner: string | undefined;
  try {
    owner = localStorage.libraryOwner;
    localStorage.removeItem("libraryOwner");
    if (inApp) localStorage.removeItem("skippedSignIn");
  } catch {}
  try { delete sessionStorage.justIn; } catch {}
  useAccount.setState({ user: undefined, ...(inApp && { out: true }) });
  if (owner && owner !== "guest") {
    switching = true;
    try { await park(owner, prevUser?.id === owner ? prevProfile : undefined); wipe(true); } finally { switching = false; }
  } else if (!owner && prevUser) {
    switching = true;
    try { wipe(true); } finally { switching = false; }
  }
  dropSpotify(); // Spotify belongs to the account, not this computer
  meta = undefined;
  seen.clear();
  clearTimeout(soon);
  clearTimeout(saving);
  void idbPut("sync", undefined);
  useAccount.setState({ user: undefined, checked: undefined, checkup: undefined, checkupError: undefined, owner: undefined, profile: undefined, named: undefined, synced: undefined, state: "idle", error: undefined });
}
export async function token() {
  const { data, error } = await (await auth()).getSession();
  if (error || !data.session) throw error ?? new Error(t("account.signedOutErr"));
  latestToken = data.session.access_token;
  return data.session.access_token;
}
async function maybeToken(): Promise<string | undefined> {
  if (!canSignIn || !useAccount.getState().user) return undefined;
  return token().catch(() => undefined);
}
export function keepaliveDelete(path: string) {
  if (!BASE || !KEY || !latestToken) return;
  try {
    void fetch(`${BASE}/rest/v1/${path}`, {
      method: "DELETE",
      keepalive: true,
      headers: { apikey: KEY, authorization: `Bearer ${latestToken}` },
    }).catch(() => {});
  } catch {}
}
export const rpc = <T>(fn: string, args: object, bearer?: string) => call<T>(`rpc/${fn}`, { method: "POST", body: JSON.stringify(args) }, bearer);
// Your rows in the account's other tables (the Spotify ones), signed in.
export const table = async <T>(path: string, init: RequestInit = {}) => call<T>(path, init, await token());
async function call<T>(path: string, init: RequestInit, bearer?: string) {
  const r = await fetch(`${BASE}/rest/v1/${path}`, { ...init, headers: { apikey: KEY!, ...(bearer && { authorization: `Bearer ${bearer}` }), "content-type": "application/json", ...init.headers } });
  const text = await r.text();
  if (!r.ok) {
    const { message, code } = (() => { try { return JSON.parse(text) as { message?: string; code?: string }; } catch { return {}; } })();
    throw Object.assign(new Error(message || t("account.syncFailed", { status: r.status })), { code });
  }
  return (text ? JSON.parse(text) : undefined) as T;
}

// Syncing. Your library is cut into items (a liked song, a playlist with its songs, a folder, your pins,
// your lyrics for a song, your profile), each sent whole when it changes. base is each item as this
// device last agreed it with the server, so a difference is a change made here; cursor is how far
// through the server's changes this device has read. A change from elsewhere to something not changed
// here just lands; to something changed on both, the later change wins, except a playlist's songs,
// which merge (added on either side are kept, removed on either side go). meant: the removals you made on
// purpose; the server refuses more than 50 others at once (Mixtape's guard against a library that went
// missing here wiping it everywhere), and they come back from your account.
type Meta = { user: string; cursor: number; base: Record<string, string>; dirtyAt: Record<string, number>; meant?: Record<string, 1> };
type Change = { key: string; data: unknown; c: string; at: number };
type Row = { kind: string; id: string; data: unknown; at: number; rev: number };
let meta: Meta | undefined;
async function loadMeta(user: string) {
  if (meta?.user === user) return meta;
  const kept = await idbGet<Meta>("sync");
  return (meta = kept?.user === user ? kept : { user, cursor: 0, base: {}, dirtyAt: {} });
}
let saving = 0;
const saveMeta = () => (clearTimeout(saving), (saving = window.setTimeout(() => meta && void idbPut("sync", meta), 500)));

const LISTS = [["liked", "liked"], ["hidden", "hidden"], ["saved", "saved"], ["followed", "followed"], ["blocked", "blocked"], ["folder", "folders"], ["playlist", "playlists"], ["genre", "genres"]] as const;
const NEWEST_FIRST = new Set(["liked", "hidden", "saved", "followed", "blocked", "genre"]);
type Entry = { id?: string; name?: string; at?: number };
const idOf = (kind: string, x: Entry) => (kind === "blocked" ? artistKey(x as { id?: string; name: string }) : x.id!);
function items() {
  const l = useLibrary.getState(), m = new Map<string, unknown>();
  for (const [kind, field] of LISTS) for (const x of l[field] as Entry[]) m.set(`${kind}:${idOf(kind, x)}`, x);
  if (l.pinned.length) m.set("pins:all", l.pinned);
  for (const [k, v] of Object.entries(useMine.getState().songs)) m.set(`lyrics:${k}`, v);
  for (const [k, v] of Object.entries(useVersions.getState().songs)) m.set(`version:${k}`, v);
  for (const [k, v] of Object.entries(useRemixes.getState().songs)) m.set(`remix:${k}`, v);
  for (const [k, v] of Object.entries(useTiming.getState().songs)) m.set(`timing:${k}`, v);
  for (const [k, v] of Object.entries(useWeekly.getState().mixes)) m.set(`mix:${k}`, v);
  for (const [k, v] of Object.entries(useGenres.getState().artists)) m.set(`tags:${k}`, v);
  const { profile } = useAccount.getState();
  if (profile) m.set("profile:me", profile);
  return m;
}

// An item as text with its keys in order, to compare with the server's copy (which comes back with its
// keys reordered). The library is never changed in place, so each object's text is worked out once.
const texts = new WeakMap<object, string>();
function canon(x: unknown): string {
  if (x === null || x === undefined || typeof x !== "object") return JSON.stringify(x ?? null);
  let s = texts.get(x);
  if (s === undefined) {
    s = Array.isArray(x)
      ? `[${x.map((v) => (v === undefined ? "null" : canon(v))).join(",")}]`
      : `{${Object.keys(x).sort().flatMap((k) => ((v) => (v === undefined ? [] : [`${JSON.stringify(k)}:${canon(v)}`]))((x as Record<string, unknown>)[k])).join(",")}}`;
    texts.set(x, s);
  }
  return s;
}
const parse = (s?: string) => (s && s !== "null" ? JSON.parse(s) : null);
const setBase = (m: Meta, key: string, c: string) => void (c === "null" ? delete m.base[key] : (m.base[key] = c));

// What's changed here since the last sync, each with when (for "the later change wins"): the first time
// it's seen changed, or changed again.
const seen = new Map<string, string>();
function changes(m: Meta, now = Date.now()) {
  const out: Change[] = [];
  const check = (key: string, data: unknown, c: string) => {
    if ((m.base[key] ?? "null") === c) return void (delete m.dirtyAt[key], delete m.meant?.[key], seen.delete(key));
    if (seen.get(key) !== c) {
      if (seen.has(key) || !m.dirtyAt[key]) m.dirtyAt[key] = now;
      seen.set(key, c);
      if (data === null && now - deliberate < 10_000) (m.meant ??= {})[key] = 1;
    }
    out.push({ key, data, c, at: m.dirtyAt[key] });
  };
  const local = items();
  for (const [key, v] of local) check(key, v, canon(v));
  for (const key of Object.keys(m.base)) if (!local.has(key) && key !== "profile:me") check(key, null, "null");
  return out;
}

// One round: up to 500 changes out, what's new on the server in. Another round if there's more either way.
async function round(m: Meta, bearer: string) {
  const out = changes(m);
  const send = out.slice(0, 500);
  const gone = send.filter((c) => c.data === null), bulk = gone.length > 50 && gone.filter((c) => !m.meant?.[c.key]).length <= 50;
  const r = await rpc<{ items: Row[]; cursor: number; more: boolean; took: (number | null)[] }>("sync", { since: m.cursor, changes: send.map(({ key, data, at }) => ({ kind: key.slice(0, key.indexOf(":")), id: key.slice(key.indexOf(":") + 1), data, at })), ...(bulk && { bulk }) }, bearer);
  if (m !== meta) return false; // signed out meanwhile
  r.took.forEach((rev, i) => rev !== null && setBase(m, send[i].key, send[i].c));
  merge(m, r.items);
  m.cursor = r.cursor;
  saveMeta();
  return r.more || out.length > send.length || changes(m).length > 0;
}

function merge(m: Meta, rows: Row[]) {
  const local = items();
  const puts = new Map<string, unknown>();
  for (const row of rows) {
    const key = `${row.kind}:${row.id}`;
    const theirs = row.data ?? null, tc = canon(theirs);
    const mine = local.get(key) ?? null, mc = canon(mine);
    const bc = m.base[key] ?? "null";
    if (mc !== tc && mc === bc) puts.set(key, theirs);
    else if (mc !== tc) {
      const mineNewer = (m.dirtyAt[key] ?? 0) > row.at;
      if (row.kind === "playlist" && mine && theirs) puts.set(key, mergePlaylist(parse(bc), mine as Playlist, theirs as Playlist, mineNewer));
      else if (row.kind === "pins" && mine && theirs) puts.set(key, mergeList(parse(bc) ?? [], mine as string[], theirs as string[], mineNewer, (k) => k));
      else if (!mineNewer) puts.set(key, theirs);
    }
    setBase(m, key, tc);
  }
  // Most of the library taken out elsewhere at once (Erase Everything on another device): it's kept here, to put back.
  const was = useLibrary.getState(), size = (l: Library) => l.liked.length + l.playlists.length + l.saved.length + l.followed.length;
  apply(puts);
  if (size(was) >= 10 && size(useLibrary.getState()) * 10 <= size(was)) {
    void idbPut("backup", JSON.stringify(was));
    notify({ text: t("account.libraryErasedElsewhere"), sticky: true, action: { label: t("account.restoreFromBackup"), run: () => (restoreLibrary(was), useStore.setState({ toast: undefined })) } });
  }
}

// Both sides changed a playlist: each detail from the side that changed it (the later, if both did), and
// its songs merged.
function mergePlaylist(base: Playlist | null, mine: Playlist, theirs: Playlist, mineNewer: boolean): Playlist {
  const out: Record<string, unknown> = {};
  const b = (base ?? {}) as Record<string, unknown>, m = mine as Record<string, unknown>, t = theirs as Record<string, unknown>;
  for (const k of new Set([...Object.keys(m), ...Object.keys(t)])) {
    const was = canon(b[k]);
    const v = k === "tracks" ? undefined : canon(m[k]) !== was && (canon(t[k]) === was || mineNewer) ? m[k] : t[k];
    if (v !== undefined) out[k] = v;
  }
  out.tracks = mergeList(base?.tracks ?? [], mine.tracks, theirs.tracks, mineNewer, (x) => x.id);
  return out as Playlist;
}
// A list changed on both sides since base: what either side took out goes, what either added stays (in
// its place after the song before it). The later side's order wins. A song in twice counts as two.
export function mergeList<T>(base: T[], mine: T[], theirs: T[], mineNewer: boolean, id: (x: T) => string): T[] {
  const keyed = (list: T[]) => {
    const n = new Map<string, number>();
    return list.map((x) => ((k) => (n.set(k, (n.get(k) ?? 0) + 1), [`${k}#${n.get(k)}`, x] as const))(id(x)));
  };
  const was = new Set(keyed(base).map(([k]) => k)), m = keyed(mine), t = keyed(theirs);
  const inM = new Set(m.map(([k]) => k)), inT = new Set(t.map(([k]) => k));
  const [first, second] = mineNewer ? [m, t] : [t, m];
  const out = first.filter(([k]) => !was.has(k) || (inM.has(k) && inT.has(k)));
  const placed = new Set(out.map(([k]) => k));
  second.forEach(([k, x], i) => {
    if (placed.has(k) || was.has(k)) return;
    let at = 0;
    for (let p = i - 1; p >= 0 && !at; p--) if (placed.has(second[p][0])) at = out.findIndex(([q]) => q === second[p][0]) + 1;
    out.splice(at, 0, [k, x]);
    placed.add(k);
  });
  return out.map(([, x]) => x);
}

// Changes from elsewhere into the library (no toasts, no Undo): replaced where they are, new ones in
// order of when they were added, deletions taken out.
function apply(puts: Map<string, unknown>) {
  if (!puts.size) return;
  const by = new Map<string, Map<string, unknown>>();
  for (const [key, v] of puts) {
    const kind = key.slice(0, key.indexOf(":"));
    if (!by.has(kind)) by.set(kind, new Map());
    by.get(kind)!.set(key.slice(kind.length + 1), v);
  }
  const l = useLibrary.getState(), patch: Partial<Record<keyof Library, unknown>> = {};
  for (const [kind, field] of LISTS) {
    const p = by.get(kind);
    if (!p) continue;
    const done = new Set<string>();
    const kept = (l[field] as Entry[]).flatMap((x) => {
      const id = idOf(kind, x);
      if (!p.has(id)) return [x];
      done.add(id);
      return p.get(id) ? [p.get(id) as Entry] : [];
    });
    const added = [...p].flatMap(([id, v]) => (v && !done.has(id) ? [v as Entry] : [])).sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
    patch[field] = !added.length ? kept : NEWEST_FIRST.has(kind) ? [...added, ...kept].sort((a, b) => (b.at ?? 0) - (a.at ?? 0)) : [...kept, ...added];
  }
  if (by.has("pins")) patch.pinned = by.get("pins")!.get("all") ?? [];
  if (Object.keys(patch).length) useLibrary.setState(patch as Partial<Library>);
  const lyrics = by.get("lyrics");
  if (lyrics)
    useMine.setState((s) => {
      const songs = { ...s.songs };
      for (const [k, v] of lyrics) v ? (songs[k] = v as Mine) : delete songs[k];
      return { songs };
    });
  const versions = by.get("version");
  if (versions)
    useVersions.setState((s) => {
      const songs = { ...s.songs };
      for (const [k, v] of versions) v ? (songs[k] = v as (typeof songs)[string]) : delete songs[k];
      return { songs };
    });
  // Song editor recipes: each device renders its own copy from its own original (remix.ts).
  const remixes = by.get("remix");
  if (remixes)
    useRemixes.setState((s) => {
      const songs = { ...s.songs };
      for (const [k, v] of remixes) v ? (songs[k] = v as Remix) : delete songs[k];
      return { songs };
    }), void renderMissing();
  const timing = by.get("timing");
  if (timing)
    useTiming.setState((s) => {
      const songs = { ...s.songs };
      for (const [k, v] of timing) typeof v === "number" ? (songs[k] = v) : delete songs[k];
      return { songs };
    });
  const mixes = by.get("mix");
  if (mixes)
    useWeekly.setState((s) => {
      const out = { ...s.mixes };
      for (const [k, v] of mixes) v ? (out[k] = v as (typeof out)[string]) : delete out[k];
      return { mixes: out };
    });
  const tags = by.get("tags");
  if (tags) useGenres.setState((s) => ({ artists: Object.fromEntries([...Object.entries(s.artists), ...tags].filter(([, v]) => v)) as (typeof s)["artists"] }));
  if (by.has("profile")) useAccount.setState({ profile: (by.get("profile")!.get("me") as Profile | null) ?? undefined });
}

// When: on sign-in and launch, coming back to the app, getting back online, each minute, and two
// seconds after you change something. One at a time; one asked for meanwhile runs after.
let running: Promise<void> | undefined;
let again = false, soon = 0, look = 0, watching = false;
// Your profile link's preview card (card.ts), drawn again when your picture or name changes. Kept once the profile itself is up,
// since the server only shows a card drawn from the profile as it is now (supabase profile_cards).
let carded: Profile | undefined;
async function keepCard(id: string, bearer: string) {
  const { profile: p } = useAccount.getState();
  if (!p || p === carded) return;
  carded = p;
  const { cardOf, drawProfileCard } = await import("./card");
  const of = await cardOf(p), mark = `${id}:${of}`;
  if (localStorage.profileCard === mark || (!of && !localStorage.profileCard?.startsWith(id))) return;
  const card = of ? await drawProfileCard(p) : null; // null takes the old one down with your picture
  if (await rpc<boolean>("save_card", { card, made_of: of || null }, bearer)) localStorage.profileCard = mark;
}
export const syncSoon = (ms = 2000) => (clearTimeout(soon), (soon = window.setTimeout(() => void syncNow(), ms)));
export function syncNow(): Promise<void> {
  if (running) return (again = true), running;
  const { user } = useAccount.getState();
  // Only into the account whose library is on screen: never one still being swapped in, or the last one's would go up as its.
  if (!user || !navigator.onLine || switching || localStorage.libraryOwner !== user.id) return Promise.resolve();
  running = (async () => {
    useAccount.setState({ state: "syncing" });
    try {
      const m = await loadMeta(user.id);
      const bearer = await token();
      for (let i = 0; i < 20 && m === meta && (await round(m, bearer)); i++);
      if (m === meta) useAccount.setState({ state: "idle", synced: Date.now(), error: undefined });
      if (m === meta) void keepCard(user.id, bearer).catch(() => {});
      // A new account starts with an empty profile (no OAuth full name or avatar):
      // NameYourself asks for a display name and @handle, and avatars default to the @handle blob until you upload one.
      const p0 = useAccount.getState().profile;
      if (m === meta && !p0 && who) {
        setProfile({ name: "", since: Date.parse(who.created_at ?? "") || Date.now() });
      } else if (m === meta && p0 && !p0.since) {
        setProfile({ since: Date.parse(who?.created_at ?? "") || Date.now() });
      }
    } catch (e) {
      // Deleted from another device: signed out here too, and cleared.
      if ((e as { code?: string }).code === "SV001") localStorage.removeItem("libraryOwner"), void (await auth()).signOut({ scope: "local" }), await signedOut(), wipe(), void idbDelete(`library:${user.id}`), notify({ text: t("account.accountWasDeleted") });
      // Lots went missing here without you removing them: forget they were here and read everything again,
      // which puts them back.
      else if ((e as { code?: string }).code === "SV002" && meta) {
        for (const c of changes(meta)) if (c.data === null && !meta.meant?.[c.key]) delete meta.base[c.key];
        meta.cursor = 0;
        saveMeta(), (again = true);
        notify({ text: t("account.libraryRestored"), detail: t("account.libraryRestoredDetail"), action: seeIt({ name: "library" }) });
      }
      // This sign-in still owes its checkup: ask for the code.
      else if ((e as { code?: string }).code === "SV003") void checkup();
      else useAccount.setState({ state: "error", error: e instanceof Error ? e.message : String(e) });
    } finally {
      running = undefined;
      if (again) (again = false), syncSoon(0);
    }
  })();
  return running;
}
function watch() {
  if (watching) return;
  watching = true;
  setInterval(() => void syncNow(), 60_000);
  addEventListener("focus", () => void syncNow());
  addEventListener("online", () => void syncNow());
  const changed = () => useAccount.getState().user && (clearTimeout(look), (look = window.setTimeout(check, 300)));
  useLibrary.subscribe(changed);
  useMine.subscribe(changed);
  useVersions.subscribe(changed), useRemixes.subscribe(changed);
  useTiming.subscribe(changed);
  useWeekly.subscribe(changed), useGenres.subscribe(changed);
  useAccount.subscribe((s, was) => s.profile !== was.profile && changed());
}
function check() {
  if (!meta) return;
  if (changes(meta).length) saveMeta(), syncSoon();
}

// Sharing: a public playlist's link, and your profile's (with your public playlists). Anyone with one can
// open it, signed in or not. A link opens the web build (VITE_SHARE_URL) when there is one; either way,
// pasted into Search it opens in Mixtape.
const SHARE = import.meta.env.VITE_SHARE_URL?.replace(/\/$/, "") ?? (inApp ? undefined : location.origin);
const linkTo = (path: string) => (SHARE ? `${SHARE}/${path}` : `mixtape:${path}`);
// A playlist's is short (/p/<code>, short.ts); a profile's is its @handle, or its id until it has one.
// Older links (#/list/<owner>/<playlist>, #/u/<id>) still open.
export const sharedLink = (id: string) => (id.startsWith("~") ? linkTo(`p/${id.slice(1)}`) : /^[0-9a-f-]{36}$/.test(id.split("/")[1]) ? linkTo(`p/${toCode(id.split("/")[1])}`) : SHARE ? `${SHARE}/#/list/${id}` : `mixtape:list/${id}`); // id: "<owner>/<playlist>", or "~<code>"
export const playlistLink = (id: string) => sharedLink(`${useAccount.getState().user?.id}/${id}`);
export const profileLink = (user?: string, handle = user ? undefined : useAccount.getState().profile?.handle) => linkTo(handle ? `@${handle}` : user?.startsWith("@") ? user : `u/${user ?? useAccount.getState().user?.id}`);
export const jamLink = (code: string) => linkTo(`jam/${code.toUpperCase()}`);
// A song's, album's, artist's or YouTube playlist's (routes.ts); none for what only you have (your files).
export const itemLink = (kind: Item["kind"], id: string) => { const path = itemPath(kind, id); return path && linkTo(path); };
// The shorter one of a YouTube artist's, album's or playlist's link: a code made from its id, which the server keeps the id for. Signed
// out, or before the server has it, the link stays as it was.
const short = new Map<string, string>(); // id → "~<code>"
export async function shorter(link: string): Promise<string> {
  const it = itemOf(link);
  if (!it || !/^(UC|VL|MPRE)/.test(it.id)) return link;
  if (!short.has(it.id)) {
    const bearer = await maybeToken();
    if (!bearer) return link;
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(it.id)));
    const kept = await rpc<boolean>("save_link", { target: it.id }, bearer).catch(() => false);
    if (!kept) return link;
    short.set(it.id, `~${toCode([...hash.slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join(""))}`);
  }
  return itemLink(it.kind, short.get(it.id)!) ?? link;
}
// The id behind a short link's "~<code>"; any other id as it is.
export async function fullId(id: string): Promise<string> {
  if (!id.startsWith("~")) return id;
  const full = await rpc<string | null>("link_target", { prefix: fromCode(id.slice(1)) ?? "" });
  if (!full) throw new Error(t("notFound.body"));
  return short.set(full, id), full;
}
export const viewLink = (v?: View) => (v?.name === "artist" ? itemLink("artist", short.get(v.id) ?? v.id) : v?.name === "collection" ? itemLink(/^(MPRE|dz:album:)/.test(v.id) ? "album" : "playlist", short.get(v.id) ?? v.id) : undefined);
// Only Mixtape's own links: a YouTube channel's /@name isn't someone here.
const HOSTS = [...new Set(["mixtaped.tech", ...(SHARE ? [new URL(SHARE).host.replace(/^www\./, "")] : [])])].map((h) => `(?:https?://(?:www\\.)?|^)${h.replace(/\./g, "\\.")}/`).join("|");
const OURS = new RegExp(`(?:^/|#/|mixtape:|${HOSTS})(?:list/([0-9a-f-]{36})/([\\w-]+)|u/([0-9a-f-]{36})|p/([0-9A-Za-z]{11})(?![\\w-])|@([a-z0-9_.]{3,24})(?![\\w.-]))`, "i");
const JAM_URL = new RegExp(`(?:^/|#/|mixtape:|${HOSTS})jam/([A-Z0-9]{6})(?![A-Z0-9])`, "i");
export const jamFromLink = (text: string): string | undefined => JAM_URL.exec(text)?.[1]?.toUpperCase();
export function fromLink(text: string): View | undefined {
  const m = OURS.exec(text);
  if (m?.[1]) return { name: "shared", id: `${m[1]}/${m[2]}` };
  if (m?.[3]) return { name: "profile", id: m[3] };
  if (m?.[4]) return { name: "shared", id: `~${m[4]}` };
  if (m?.[5]) return { name: "profile", id: `@${m[5].toLowerCase()}` };
  const it = itemOf(text);
  if (it && it.kind !== "song" && !it.id.startsWith("~")) return { name: it.kind === "artist" ? "artist" : "collection", id: it.id };
}
export type Shared = { playlist: Playlist; owner: Profile; at?: string; savers?: (Profile & { id: string })[] }; // at: its full id; savers: who saved a copy, newest first
export type PublicProfile = { id?: string; profile: Profile; followers?: number; following?: number; is_following?: boolean; blocked?: boolean; mutuals?: { names: string[]; count: number } | null; playlists: { id: string; name: string; about?: string; cover?: string; count: number; thumbs: (string | null)[] }[] };
// "@handle" to the account's id; an id stays as it is.
const userId = async (user: string) => (user.startsWith("@") ? (await call<{ user_id: string }[]>(`handles?select=user_id&handle=eq.${encodeURIComponent(user.slice(1))}`, {}))[0]?.user_id : user);
// A playlist opened from a profile page is "@handle/<playlist>", so the owner is looked up first.
export const sharedPlaylist = async (id: string) => {
  const bearer = await maybeToken();
  if (id.startsWith("~")) return fromCode(id.slice(1)) ? rpc<Shared | null>("shared_by_prefix", { prefix: fromCode(id.slice(1)) }, bearer) : null;
  const [who, list] = id.split("/"), owner = await userId(who);
  return owner ? rpc<Shared | null>("shared_playlist", { owner, list }, bearer) : null;
};
export const publicProfile = async (who: string) => {
  const user = await userId(who);
  if (!user) return null;
  return rpc<PublicProfile | null>("public_profile", { owner: user }, await maybeToken());
};

// Everything Mixtape keeps about you, as one file: library, your lyrics, history, settings, profile.
// Settings → Library → Restore takes it back.
export async function exportAll() {
  const history: Play[] = [];
  await plays((p) => (history.push(p), true)).catch(() => {});
  const { user, profile } = useAccount.getState();
  const data = { exported: new Date().toISOString(), account: user?.email, profile, ...useLibrary.getState(), lyrics: useMine.getState().songs, history, settings: useSettings.getState() };
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
  a.download = `Mixtape Data ${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  notify({ text: t("account.dataExported"), detail: t("account.savedToDownloads") });
}

// Launch: back in if you were signed in (or coming back from Google in the web build). A shared link
// the web build is opened with opens, and so does one followed in a tab that's already open.
const consumePendingJam = () => {
  try {
    const code = sessionStorage.pendingJam;
    if (!code) return;
    delete sessionStorage.pendingJam;
    if (/^[A-Z0-9]{6}$/i.test(code)) useStore.setState({ dialog: { kind: "jam", code: code.toUpperCase() } });
  } catch {}
};
if (canSignIn && (useAccount.getState().user || Object.keys(localStorage).some((k) => k.startsWith(STORAGE)) || /[?&]code=/.test(location.search) || handingOff())) setTimeout(() => void auth(), 0);
const openLinked = () => {
  const jam = jamFromLink(location.hash) ?? (inApp ? undefined : jamFromLink(location.pathname));
  if (jam) {
    if (!useAccount.getState().user) try { sessionStorage.pendingJam = jam; } catch {}
    useStore.setState({ dialog: { kind: "jam", code: jam } });
    if (inApp) history.replaceState(null, "", "/" + location.search);
    return;
  }
  // A song has no page of its own: its link finds it in Search, one click from playing (a browser won't play before one). Search also looks up a short link and opens its page.
  const it = inApp ? undefined : itemOf(location.pathname);
  if (it?.kind === "song" || it?.id.startsWith("~")) return useStore.setState({ query: location.origin === SHARE ? location.href : `mixtape:${location.pathname.slice(1)}` }), open({ name: "search" });
  const view = fromLink(location.hash) ?? (inApp ? undefined : fromLink(location.pathname));
  if (view) open(view), inApp && history.replaceState(null, "", "/" + location.search);
};
// On the web the address follows the page, so a playlist, album, artist or profile can be copied straight from the address bar; any other page stays on /app.
if (!inApp) useStore.subscribe(({ stack, dialog, query }) => {
  if (dialog?.kind === "jam") return;
  const v = stack.at(-1), link = v?.name === "shared" ? new URL(sharedLink(v.id)) : v?.name === "profile" ? new URL(profileLink(v.id)) : v?.name === "search" && itemOf(query)?.kind === "song" ? new URL(linkTo(itemPath("song", itemOf(query)!.id)!)) : viewLink(v) ? new URL(viewLink(v)!) : undefined;
  const fallback = location.pathname.startsWith("/app") || !!useAccount.getState().user ? "/app" : "/";
  const to = (link?.pathname ?? fallback) + location.search + (link?.hash ?? "");
  if (to !== location.pathname + location.search + location.hash) history.replaceState(null, "", to);
});
openLinked();
addEventListener("hashchange", openLinked);
// Once a launch, after the first sync, the playlists you saved catch up with their owners', and the ones they stopped sharing leave your Library.
useAccount.subscribe(({ user, synced }) => {
  if (!user || !synced || caughtUp === user.id) return;
  caughtUp = user.id;
  for (const p of useLibrary.getState().playlists) if (p.saved) sharedPlaylist(p.saved.at).then((d) => (d ? followSaved(p.id, d.playlist) : unshared(p.id)), () => {});
});
