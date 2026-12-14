// Web-only Google Analytics 4 (GA4) with strict EU/Austria opt-in consent.
// Never loads gtag.js or sets cookies until the user clicks Allow, and never runs in Tauri desktop.
export const GA_ID = (import.meta.env.VITE_GA_ID as string | undefined) || "G-M2PP805X9K";

export type AnalyticsConsent = "granted" | "denied" | null;

type GtagFn = (...args: unknown[]) => void;

const CONSENT_KEY = "analyticsConsent";
const ASKED_KEY = "consentAsked";

const win = () => window as unknown as Record<string, unknown> & { dataLayer?: unknown[]; gtag?: GtagFn };
const isWebRuntime = () => typeof window !== "undefined" && !("__TAURI_INTERNALS__" in window);

export function getAnalyticsConsent(): AnalyticsConsent {
  if (!isWebRuntime()) return null;
  try {
    const v = localStorage.getItem(CONSENT_KEY);
    return v === "granted" || v === "denied" ? v : null;
  } catch {
    return null;
  }
}

export function analyticsConsentPending(): boolean {
  if (!isWebRuntime()) return false;
  try {
    return !localStorage.getItem(CONSENT_KEY) && !localStorage.getItem(ASKED_KEY);
  } catch {
    return false;
  }
}

function clearGaCookies() {
  if (typeof document === "undefined" || typeof location === "undefined") return;
  try {
    const names = document.cookie
      .split(";")
      .map((c) => c.trim().split("=")[0])
      .filter((name) => name === "_ga" || name.startsWith("_ga_"));
    const domains = [undefined, location.hostname];
    if (location.hostname === "mixtaped.tech" || location.hostname.endsWith(".mixtaped.tech")) {
      domains.push(".mixtaped.tech");
    }
    for (const name of names) {
      for (const domain of domains) {
        const d = domain ? `; domain=${domain}` : "";
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d}; SameSite=Lax`;
      }
    }
  } catch {}
}

function loadGtag() {
  if (!isWebRuntime() || (import.meta.env.DEV && !import.meta.env.VITEST) || !GA_ID) return;
  const w = win();
  w[`ga-disable-${GA_ID}`] = false;
  if (typeof document === "undefined") return;
  if (document.querySelector(`script[data-ga="${GA_ID}"]`)) return;

  w.dataLayer = w.dataLayer || [];
  if (typeof w.gtag !== "function") {
    w.gtag = (function () {
      // gtag.js only processes native Arguments objects in dataLayer (plain Arrays are ignored).
      // eslint-disable-next-line prefer-rest-params
      w.dataLayer!.push(arguments);
    }) as GtagFn;
  }
  w.gtag("js", new Date());
  w.gtag("config", GA_ID, {
    anonymize_ip: true,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    cookie_flags: "SameSite=Lax;Secure",
  });

  const script = document.createElement("script");
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`;
  script.dataset.ga = GA_ID;
  document.head.appendChild(script);
}

export function initAnalytics() {
  if (getAnalyticsConsent() === "granted") loadGtag();
}

export function setAnalyticsConsent(allow: boolean) {
  if (!isWebRuntime()) return;
  try {
    localStorage.setItem(CONSENT_KEY, allow ? "granted" : "denied");
    localStorage.setItem(ASKED_KEY, "1");
  } catch {}
  if (allow) {
    loadGtag();
  } else {
    win()[`ga-disable-${GA_ID}`] = true;
    clearGaCookies();
  }
}

export function trackEvent(name: string, params?: Record<string, string | number | boolean>) {
  if (!isWebRuntime() || getAnalyticsConsent() !== "granted") return;
  const gtag = win().gtag;
  if (typeof gtag === "function") gtag("event", name, params ?? {});
}
