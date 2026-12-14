import { afterEach, describe, expect, it, vi } from "vitest";
import { detectLang, fmtDate, fmtNumber, getLang, getLangPref, setLang, subscribeLang, tc, tcWord, tLang } from "./i18n";
import { de, dePlurals } from "./locales/de";
import { en, enPlurals, type Key, type PluralKey } from "./locales/en";
import { LANDING } from "./locales/landing";
import { LEGAL, LEGAL_UI } from "./locales/legal";
import { ru, ruPlurals } from "./locales/ru";

const varsIn = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const origLanguages = Object.getOwnPropertyDescriptor(Navigator.prototype, "languages");

afterEach(() => {
  setLang("system");
  if (origLanguages) Object.defineProperty(Navigator.prototype, "languages", origLanguages);
});

describe("i18n dictionaries and plurals", () => {
  it("keeps keys, non-empty strings, and placeholders identical across en, de, and ru", () => {
    const enKeys = Object.keys(en).sort() as Key[];
    expect(Object.keys(de).sort()).toEqual(enKeys);
    expect(Object.keys(ru).sort()).toEqual(enKeys);

    for (const k of enKeys) {
      expect(en[k].length).toBeGreaterThan(0);
      expect(de[k].length).toBeGreaterThan(0);
      expect(ru[k].length).toBeGreaterThan(0);
      expect(varsIn(de[k])).toEqual(varsIn(en[k]));
      expect(varsIn(ru[k])).toEqual(varsIn(en[k]));
    }
  });

  it("keeps plural keys and forms valid across en, de, and ru", () => {
    const pluralKeys = Object.keys(enPlurals).sort() as PluralKey[];
    expect(Object.keys(dePlurals).sort()).toEqual(pluralKeys);
    expect(Object.keys(ruPlurals).sort()).toEqual(pluralKeys);

    for (const k of pluralKeys) {
      expect(enPlurals[k].one).toContain("{n}");
      expect(enPlurals[k].other).toContain("{n}");
      expect(dePlurals[k].one).toContain("{n}");
      expect(dePlurals[k].other).toContain("{n}");
      expect(ruPlurals[k].one).toContain("{n}");
      expect(ruPlurals[k].few).toContain("{n}");
      expect(ruPlurals[k].many).toContain("{n}");
    }
  });

  it("formats Russian 3-form plurals accurately via Intl.PluralRules", () => {
    const cases: [number, string][] = [
      [0, "0 треков"],
      [1, "1 трек"],
      [2, "2 трека"],
      [3, "3 трека"],
      [4, "4 трека"],
      [5, "5 треков"],
      [11, "11 треков"],
      [12, "12 треков"],
      [14, "14 треков"],
      [20, "20 треков"],
      [21, "21 трек"],
      [22, "22 трека"],
      [24, "24 трека"],
      [25, "25 треков"],
      [101, "101 трек"],
      [102, "102 трека"],
      [111, "111 треков"],
      [112, "112 треков"],
      [121, "121 трек"],
    ];
    for (const [n, expected] of cases) {
      expect(tc("song", n, "ru")).toBe(expected);
    }
  });

  it("formats English and German plurals", () => {
    expect(tc("song", 0, "en")).toBe("0 songs");
    expect(tc("song", 1, "en")).toBe("1 song");
    expect(tc("song", 2, "en")).toBe("2 songs");

    expect(tc("song", 0, "de")).toBe("0 Songs");
    expect(tc("song", 1, "de")).toBe("1 Song");
    expect(tc("song", 2, "de")).toBe("2 Songs");
    expect(tc("album", 1, "de")).toBe("1 Album");
    expect(tc("album", 2, "de")).toBe("2 Alben");

    expect(tcWord("play", 1, "ru")).toBe("прослушивание");
    expect(tcWord("play", 2, "ru")).toBe("прослушивания");
    expect(tcWord("play", 5, "ru")).toBe("прослушиваний");
    expect(tcWord("follower", 1, "en")).toBe("follower");
    expect(tcWord("follower", 2, "en")).toBe("followers");
    expect(tcWord("follower", 2, "de")).toBe("Follower");
    expect(tcWord("follower", 21, "ru")).toBe("подписчик");
    expect(tcWord("follower", 22, "ru")).toBe("подписчика");
    expect(tcWord("follower", 5, "ru")).toBe("подписчиков");

    expect(tc("otherPerson", 1, "en")).toBe("1 other");
    expect(tc("otherPerson", 2, "en")).toBe("2 others");
    expect(tc("otherPerson", 1, "de")).toBe("1 weitere Person");
    expect(tc("otherPerson", 2, "de")).toBe("2 weitere Personen");
    expect(tc("otherPerson", 1, "ru")).toBe("ещё 1 человек");
    expect(tc("otherPerson", 2, "ru")).toBe("ещё 2 человека");
    expect(tc("otherPerson", 5, "ru")).toBe("ещё 5 человек");

    expect(tc("item", 1, "en")).toBe("1 item");
    expect(tc("item", 2, "en")).toBe("2 items");
    expect(tc("item", 1, "de")).toBe("1 Eintrag");
    expect(tc("item", 2, "de")).toBe("2 Einträge");
    expect(tc("item", 1, "ru")).toBe("1 элемент");
    expect(tc("item", 2, "ru")).toBe("2 элемента");
    expect(tc("item", 5, "ru")).toBe("5 элементов");

    expect(tc("folder", 1, "en")).toBe("1 folder");
    expect(tc("folder", 2, "en")).toBe("2 folders");
    expect(tc("folder", 1, "de")).toBe("1 Ordner");
    expect(tc("folder", 2, "de")).toBe("2 Ordner");
    expect(tc("folder", 1, "ru")).toBe("1 папка");
    expect(tc("folder", 2, "ru")).toBe("2 папки");
    expect(tc("folder", 5, "ru")).toBe("5 папок");
    expect(tc("folder", 21, "ru")).toBe("21 папка");

    expect(tc("save", 1, "en")).toBe("1 save");
    expect(tc("save", 2, "en")).toBe("2 saves");
    expect(tc("save", 1, "de")).toBe("1× gespeichert");
    expect(tc("save", 2, "de")).toBe("2× gespeichert");
    expect(tc("save", 1, "ru")).toBe("1 сохранение");
    expect(tc("save", 2, "ru")).toBe("2 сохранения");
    expect(tc("save", 5, "ru")).toBe("5 сохранений");
    expect(tc("save", 21, "ru")).toBe("21 сохранение");

    expect(tc("lovedSong", 1, "en")).toBe("1 loved song");
    expect(tc("lovedSong", 2, "en")).toBe("2 loved songs");
    expect(tc("lovedSong", 1, "de")).toBe("1 Lieblingssong");
    expect(tc("lovedSong", 2, "de")).toBe("2 Lieblingssongs");
    expect(tc("lovedSong", 1, "ru")).toBe("1 любимый трек");
    expect(tc("lovedSong", 2, "ru")).toBe("2 любимых трека");
    expect(tc("lovedSong", 5, "ru")).toBe("5 любимых треков");

    expect(tc("guestCollection", 1, "en")).toBe("1 playlist, album or artist");
    expect(tc("guestCollection", 2, "en")).toBe("2 playlists, albums or artists");
    expect(tc("guestCollection", 1, "de")).toBe("1 Playlist, Album oder Künstler");
    expect(tc("guestCollection", 2, "de")).toBe("2 Playlists, Alben oder Künstler");
    expect(tc("guestCollection", 1, "ru")).toBe("1 плейлист, альбом или исполнитель");
    expect(tc("guestCollection", 2, "ru")).toBe("2 плейлиста, альбома или исполнителя");
    expect(tc("guestCollection", 5, "ru")).toBe("5 плейлистов, альбомов или исполнителей");

    expect(tc("skippedSong", 1, "en")).toBe("Skipped 1 song that isn’t available");
    expect(tc("skippedSong", 2, "en")).toBe("Skipped 2 songs that aren’t available");
    expect(tc("skippedSong", 1, "de")).toBe("1 nicht verfügbaren Song übersprungen");
    expect(tc("skippedSong", 2, "de")).toBe("2 nicht verfügbare Songs übersprungen");
    expect(tc("skippedSong", 1, "ru")).toBe("Пропущен 1 недоступный трек");
    expect(tc("skippedSong", 2, "ru")).toBe("Пропущено 2 недоступных трека");
    expect(tc("skippedSong", 5, "ru")).toBe("Пропущено 5 недоступных треков");

    expect(tc("offlineRetry", 1, "en")).toBe("1 song will try again later");
    expect(tc("offlineRetry", 2, "en")).toBe("2 songs will try again later");
    expect(tc("offlineRetry", 1, "de")).toBe("1 Song wird später nochmal geladen");
    expect(tc("offlineRetry", 2, "de")).toBe("2 Songs werden später nochmal geladen");
    expect(tc("offlineRetry", 1, "ru")).toBe("1 трек попробуем загрузить позже");
    expect(tc("offlineRetry", 2, "ru")).toBe("2 трека попробуем загрузить позже");
    expect(tc("offlineRetry", 5, "ru")).toBe("5 треков попробуем загрузить позже");
  });

  it("interpolates placeholders and formats numbers and dates", () => {
    expect(tLang("ru", "bar.nothingFound", { query: "Kino" })).toBe("Ничего не найдено по запросу «Kino».");
    expect(tLang("de", "tray.repeatStatus", { mode: "Alle" })).toBe("Wiederholen: Alle");
    expect(fmtNumber(1234, undefined, "en")).toBe("1,234");
    expect(fmtNumber(1234, undefined, "de")).toBe("1.234");
    expect(fmtDate(new Date("2026-06-15T12:00:00Z"), { month: "long", timeZone: "UTC" }, "ru")).toMatch(/июн/i);
  });

  it("persists language preference, updates document.documentElement.lang, notifies subscribers, and detects navigator languages", () => {
    const onLang = vi.fn();
    const unsub = subscribeLang(onLang);

    setLang("de");
    expect(getLangPref()).toBe("de");
    expect(getLang()).toBe("de");
    expect(document.documentElement.lang).toBe("de");
    expect(localStorage.getItem("mixtape-lang")).toBe("de");
    expect(onLang).toHaveBeenCalledTimes(1);

    setLang("ru");
    expect(getLang()).toBe("ru");
    expect(document.documentElement.lang).toBe("ru");
    expect(localStorage.getItem("mixtape-lang")).toBe("ru");
    expect(onLang).toHaveBeenCalledTimes(2);

    setLang("system");
    expect(getLangPref()).toBe("system");
    expect(localStorage.getItem("mixtape-lang")).toBe("system");
    unsub();

    Object.defineProperty(Navigator.prototype, "languages", { configurable: true, get: () => ["de-AT", "en-US"] });
    expect(detectLang()).toBe("de");

    Object.defineProperty(Navigator.prototype, "languages", { configurable: true, get: () => ["ru-RU"] });
    expect(detectLang()).toBe("ru");

    Object.defineProperty(Navigator.prototype, "languages", { configurable: true, get: () => ["fr-FR"] });
    expect(detectLang()).toBe("en");
  });

  it("keeps landing and legal copy structurally aligned across en, de, and ru", () => {
    const enSecIds = LANDING.en.sections.map(([id]) => id);
    const enViewIds = LANDING.en.views.map((v) => v.id);
    for (const l of ["de", "ru"] as const) {
      expect(LANDING[l].sections.map(([id]) => id)).toEqual(enSecIds);
      expect(LANDING[l].views.map((v) => v.id)).toEqual(enViewIds);
      expect(LANDING[l].highlights.length).toBe(LANDING.en.highlights.length);
      expect(LANDING[l].compare.length).toBe(LANDING.en.compare.length);
      expect(LANDING[l].sources.length).toBe(LANDING.en.sources.length);
      expect(LANDING[l].mixes.length).toBe(LANDING.en.mixes.length);
      expect(LANDING[l].editor.presets.length).toBe(LANDING.en.editor.presets.length);
      expect(LANDING[l].editor.highlights.length).toBe(LANDING.en.editor.highlights.length);
      expect(LANDING[l].builtin.length).toBe(LANDING.en.builtin.length);
      expect(LANDING[l].notes.length).toBe(LANDING.en.notes.length);
      expect(LANDING[l].faq.length).toBe(LANDING.en.faq.length);
      expect(LANDING[l].get.downloadFor("macOS").length).toBeGreaterThan(0);

      expect(LEGAL_UI[l].updatedDate.length).toBeGreaterThan(0);
      for (const path of ["/privacy", "/terms"] as const) {
        expect(LEGAL[l][path].short.length).toBe(LEGAL.en[path].short.length);
        expect(LEGAL[l][path].sections.map(([id]) => id)).toEqual(LEGAL.en[path].sections.map(([id]) => id));
      }
    }
  });

  it("keeps copy within length budgets for fixed-size or tight UI slots", () => {
    const budgets: Array<[prefixOrKeys: RegExp | readonly (keyof typeof en)[], maxLen: number]> = [
      [/^profile\.frame\./, 12],
      [/^profile\.font\./, 12],
      [["profile.name", "profile.username", "profile.pronouns", "profile.location", "profile.status", "profile.bio", "profile.song"], 18],
      [/^settings\.pane\.[a-z]+$/, 22],
      [["app.home", "app.browse", "app.history", "app.nonstop", "app.library"], 14],
      [["settings.searchPlaceholder"], 16],
    ];
    const dicts = { en, de, ru };
    const allKeys = Object.keys(en) as (keyof typeof en)[];
    for (const [selector, maxLen] of budgets) {
      const keys = selector instanceof RegExp ? allKeys.filter((k) => selector.test(k)) : selector;
      expect(keys.length).toBeGreaterThan(0);
      for (const l of ["en", "de", "ru"] as const) {
        for (const k of keys) {
          const val = dicts[l][k];
          expect(val.length, `${l}.${k} ("${val}") exceeds ${maxLen} chars`).toBeLessThanOrEqual(maxLen);
        }
      }
    }
  });
});
