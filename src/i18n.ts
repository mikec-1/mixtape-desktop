import { useSyncExternalStore } from "react";
import { de, dePlurals } from "./locales/de";
import { en, enPlurals, type Key, type Messages, type PluralForms, type PluralKey, type RuPluralForms } from "./locales/en";
import { ru, ruPlurals } from "./locales/ru";

export type { Key, Messages, PluralKey };
export type Lang = "en" | "de" | "ru";
export type LangPref = "system" | Lang;
export const LANGS: readonly Lang[] = ["en", "de", "ru"];
export const LANG_NAMES: Record<Lang, string> = { en: "English", de: "Deutsch", ru: "Русский" };

const STORAGE_KEY = "mixtape-lang";
const DICTS: Record<Lang, Messages> = { en, de, ru };
const PLURALS: Record<Lang, Record<PluralKey, PluralForms | RuPluralForms>> = { en: enPlurals, de: dePlurals, ru: ruPlurals };
const pluralRules: Record<Lang, Intl.PluralRules> = { en: new Intl.PluralRules("en"), de: new Intl.PluralRules("de"), ru: new Intl.PluralRules("ru") };

type ExtractVars<S extends string> = S extends `${string}{${infer K}}${infer Rest}` ? K | ExtractVars<Rest> : never;
type VarsFor<K extends Key> = [ExtractVars<(typeof en)[K]>] extends [never] ? [] : [vars: Record<ExtractVars<(typeof en)[K]>, string | number>];
export type PlainKey = { [K in Key]: ExtractVars<(typeof en)[K]> extends never ? K : never }[Key];

const isLang = (v: unknown): v is Lang => typeof v === "string" && (LANGS as readonly string[]).includes(v);
const parsePref = (v: unknown): LangPref => (isLang(v) ? v : "system");

// Picks the first supported language from the OS/browser preference list, falling back to English.
export function detectLang(): Lang {
  if (typeof navigator === "undefined") return "en";
  const tags = navigator.languages?.length ? navigator.languages : navigator.language ? [navigator.language] : [];
  for (const tag of tags) {
    const code = tag?.split("-")[0]?.toLowerCase();
    if (isLang(code)) return code;
  }
  return "en";
}

let pref: LangPref = (() => {
  try {
    return typeof localStorage !== "undefined" ? parsePref(localStorage.getItem(STORAGE_KEY)) : "system";
  } catch {
    return "system";
  }
})();
let resolved: Lang = pref === "system" ? detectLang() : pref;
const listeners = new Set<() => void>();

const syncDoc = () => {
  if (typeof document !== "undefined") document.documentElement.lang = resolved;
};
syncDoc();

function apply(next: LangPref, broadcast: boolean) {
  const valid = parsePref(next);
  const nextResolved = valid === "system" ? detectLang() : valid;
  const changed = valid !== pref || nextResolved !== resolved;
  pref = valid;
  resolved = nextResolved;
  if (broadcast) {
    try {
      localStorage.setItem(STORAGE_KEY, valid);
    } catch {}
    if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
      void import("@tauri-apps/api/event").then(({ emit }) => emit("lang", valid)).catch(() => {});
    }
  }
  syncDoc();
  if (changed) listeners.forEach((fn) => fn());
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY) apply(parsePref(e.newValue), false);
  });
  window.addEventListener("languagechange", () => {
    if (pref === "system") apply("system", false);
  });
  if ("__TAURI_INTERNALS__" in window) {
    void import("@tauri-apps/api/event").then(({ listen }) => listen<LangPref>("lang", (e) => apply(parsePref(e.payload), false))).catch(() => {});
  }
}

export const getLangPref = (): LangPref => pref;
export const getLang = (): Lang => resolved;
export const setLang = (next: LangPref) => apply(next, true);
export const subscribeLang = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export const useLang = (): Lang => useSyncExternalStore(subscribeLang, getLang, getLang);
export const useLangPref = (): LangPref => useSyncExternalStore(subscribeLang, getLangPref, getLangPref);

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

export function tLang<K extends Key>(lang: Lang, key: K, ...args: VarsFor<K>): string {
  const template = DICTS[lang]?.[key] ?? en[key];
  return interpolate(template, args[0] as Record<string, string | number> | undefined);
}

export function t<K extends Key>(key: K, ...args: VarsFor<K>): string {
  return tLang(resolved, key, ...args);
}

export function useT() {
  const lang = useLang();
  return <K extends Key>(key: K, ...args: VarsFor<K>): string => tLang(lang, key, ...args);
}

// Formats a counted noun using Intl.PluralRules so Russian's one/few/many grammar stays accurate.
export function tc(key: PluralKey, n: number, lang: Lang = resolved): string {
  const forms = PLURALS[lang][key] as Record<string, string | undefined>;
  const cat = pluralRules[lang].select(n);
  const template = forms[cat] ?? forms.many ?? forms.other ?? forms.one ?? String(n);
  return template.replace(/\{n\}/g, fmtNumber(n, undefined, lang));
}

// Returns just the pluralized noun without the formatted number, for stacked stat cards and tabs.
export function tcWord(key: PluralKey, n: number, lang: Lang = resolved): string {
  const forms = PLURALS[lang][key] as Record<string, string | undefined>;
  const cat = pluralRules[lang].select(n);
  const template = forms[cat] ?? forms.many ?? forms.other ?? forms.one ?? "";
  return template.replace(/\{n\}\s*/g, "").trim();
}

export function fmtNumber(n: number, opts?: Intl.NumberFormatOptions, lang: Lang = resolved): string {
  return new Intl.NumberFormat(lang, opts).format(n);
}

export function fmtDate(date: Date | number, opts?: Intl.DateTimeFormatOptions, lang: Lang = resolved): string {
  return new Intl.DateTimeFormat(lang, opts).format(date);
}

export function fmtTime(date: Date | number, opts?: Intl.DateTimeFormatOptions, lang: Lang = resolved): string {
  return new Intl.DateTimeFormat(lang, opts).format(date);
}

export function fmtRelative(value: number, unit: Intl.RelativeTimeFormatUnit, opts?: Intl.RelativeTimeFormatOptions, lang: Lang = resolved): string {
  return new Intl.RelativeTimeFormat(lang, opts).format(value, unit);
}
