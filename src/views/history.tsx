import { useSettings, useLibrary, type Play as PlayRow, useHistory, plays, useStore, usePaused, clearHistory, likedAs, toggle, play, notify, open as openView, useOnline, stationOf, uniqueCoverThumbs } from "../store";
import { useState, useEffect, useMemo } from "react";
import { art, type Track, type Artist, parseSecs, artistByName } from "../yt";
import { ChevronDown, Pause, Play, ChevronRight, ImageDown, Copy, Heart, Repeat2 } from "lucide-react";
import { useGenres, genresOf, learn } from "../genres";
import { Segments } from "./settings";
import { warn, soft, Empty, findSongs, Section, TrackList, sourceName, Eq, pill, genres, GENRE_FUN, FUN, funAt, GenreCover, useAsync, loadArtist, artistArt, LikeButton, trackMenu, Artists } from "./core";
import { drawCard } from "./dialogs";
import { fmtDate, fmtNumber, fmtTime, tc, tcWord, tLang, useLang, useT, type Lang, type PlainKey } from "../i18n";

// Everything you've listened to, newest first, by day; read from disk a page at a time.
export function HistoryPage() {
  const t = useT(), lang = useLang();
  const ns = useSettings((s) => s.look) === "nonchalant", l = useLibrary();
  const [rows, setRows] = useState<{ p: PlayRow; key: number }[]>([]);
  const [done, setDone] = useState(false), [tab, setTab] = useState<"diary" | "songs">("diary"), [opened, setOpened] = useState<number[]>([]);
  const recent = useHistory((s) => s.recent); // a new play, or the history cleared: read it again
  const more = (from: { p: PlayRow; key: number }[]) => {
    const got: { p: PlayRow; key: number }[] = [];
    void plays((p, key) => (got.push({ p, key }), got.length < 200), from.at(-1)?.key).then(() => (setRows([...from, ...got]), setDone(got.length < 200)));
  };
  useEffect(() => more([]), [recent]);
  const days = useMemo(() => {
    const out: { key: string; day: string; rows: typeof rows }[] = [];
    for (const r of rows) {
      const { key, label } = dayInfo(r.p.at, lang);
      if (out.at(-1)?.key !== key) out.push({ key, day: label, rows: [] });
      out.at(-1)!.rows.push(r);
    }
    return out;
  }, [rows, lang]);
  // The diary: one entry a sitting, a run of plays from the same queue with no half-hour gap, under the day it ended.
  const sittings = useMemo(() => {
    const out: { key: string; day: string; isToday: boolean; rows: typeof rows }[] = [];
    rows.forEach((r, i) => {
      const prev = rows[i - 1];
      if (!prev || prev.p.at - r.p.at > 30 * 60_000 || prev.p.from !== r.p.from) {
        const info = dayInfo(r.p.at, lang);
        out.push({ key: info.key, day: info.label, isToday: info.isToday, rows: [] });
      }
      out.at(-1)!.rows.push(r);
    });
    return out;
  }, [rows, lang]);
  const whenOf = (i: number) => {
    const { isToday, rows: sRows } = sittings[i], h = new Date(sRows.at(-1)!.p.at).getHours();
    if (i === 0 && Date.now() - sRows[0].p.at < 30 * 60_000) return t("history.whenNow");
    const keys: readonly PlainKey[] = isToday
      ? ["history.whenLastNight", "history.whenThisMorning", "history.whenThisAfternoon", "history.whenThisEvening", "history.whenTonight"]
      : ["history.whenLate", "history.whenMorning", "history.whenAfternoon", "history.whenEvening", "history.whenLate"];
    return t(keys[h < 5 ? 0 : h < 12 ? 1 : h < 17 ? 2 : h < 22 ? 3 : 4]);
  };
  const source = useStore((s) => s.source), paused = usePaused();
  // Group sittings by day so each day header shows its summary stats and a connected vertical timeline rail.
  const dayGroups = useMemo(() => {
    const out: { key: string; day: string; totalSongs: number; totalMinutes: number; items: { s: (typeof sittings)[number]; i: number; when: string; first: boolean }[] }[] = [];
    sittings.forEach((s, i) => {
      const when = whenOf(i);
      const first = i === 0 || whenOf(i - 1) !== when || sittings[i - 1].key !== s.key;
      if (out.at(-1)?.key !== s.key) out.push({ key: s.key, day: s.day, totalSongs: 0, totalMinutes: 0, items: [] });
      const g = out.at(-1)!;
      g.items.push({ s, i, when, first });
      g.totalSongs += s.rows.length;
      g.totalMinutes += Math.round(s.rows.reduce((n, r) => n + (parseSecs(r.p.t.duration) ?? 0), 0) / 60);
    });
    return out;
  }, [sittings, lang]);
  return (
    <div className={`animate-enter grid gap-6 px-8 pt-14 pb-8 [&>section]:mt-0 ${ns ? "ns-page" : ""}`}>
      <div className={ns ? "ns-hero grid" : "flex items-end justify-between gap-6"}>
        {ns ? <h1 className="text-display">{t("history.heroBefore")}<em>{t("history.heroEm")}</em></h1> : <h1 className="text-display text-[clamp(56px,8cqw,80px)]!">{t("app.history")}</h1>}
        {rows.length > 0 && <div className={ns ? "ns-acts" : "mb-2 flex items-center gap-3"}><Segments label={t("nonstop.view")} tabs value={tab} options={[["diary", t("history.diary")], ["songs", t("common.songs")]]} onPick={setTab} /><button onClick={() => warn(t("history.clearAsk"), t("history.clearConfirm"), clearHistory, t("history.clearDetail"))} className={ns ? "ns-ghost" : soft}>{t("history.clearEllipsis")}</button></div>}
      </div>
      {!rows.length && done && <Empty title={t("history.emptyTitle")} text={t("history.emptyText")} action={findSongs} />}
      {tab === "songs" ? days.map(({ key, day, rows: dayRows }) => (
        <Section key={key} title={day}>
          <TrackList tracks={dayRows.map((r) => r.p.t)} times={dayRows.map((r) => r.p.at)} from="history" />
        </Section>
      )) : (
        <div className="grid gap-6">
          {dayGroups.map((g) => (
            <section key={g.key} className="grid">
              <div className={`flex items-baseline gap-3 pb-2.5 pl-[140px] @max-[640px]:pl-0 ${ns ? "pt-2" : ""}`}>
                <h2 className={ns ? "text-[17px] font-bold tracking-[-0.02em]" : "text-[15px] font-bold"}>{g.day}</h2>
                <span className="text-[12px] text-muted tabular-nums">
                  {tc("song", g.totalSongs, lang)}{g.totalMinutes > 0 ? ` · ${tc("minute", g.totalMinutes, lang)}` : ""}
                </span>
              </div>
              {g.items.map(({ s: sit, i, when, first }, idx) => {
                const sitRows = sit.rows, tracks = sitRows.map((r) => r.p.t), from = sitRows[0].p.from, end = sitRows[0].p.at, start = sitRows.at(-1)!.p.at;
                const st = from?.startsWith("nonstop:") ? stationOf(from) : undefined;
                const named = from !== "history" && sourceName(from, tracks, l, lang), key = named ? from : "history";
                const now = i === 0 && Date.now() - end < 30 * 60_000, playing = now && source === key, open = now !== opened.includes(i), fold = () => setOpened((o) => (o.includes(i) ? o.filter((x) => x !== i) : [...o, i]));
                const clock = (at: number) => fmtTime(at, { hour: "2-digit", minute: "2-digit" }, lang);
                const firstInDay = idx === 0, lastInDay = idx === g.items.length - 1;
                const dotCls = now
                  ? ns ? "bg-(--ns-a) ring-4 ring-(--ns-a)/20" : "bg-accent ring-4 ring-accent/20"
                  : "bg-ink/25";
                const cardTone = now
                  ? { background: ns ? "color-mix(in oklab, var(--ns-a) 9%, transparent)" : "color-mix(in oklab, var(--color-accent) 11%, transparent)" }
                  : undefined;
                const cardRing = ns
                  ? `bg-(--ns-raise) ${now ? "shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--ns-a)_38%,transparent)]" : "shadow-[inset_0_0_0_1px_var(--ns-ring)]"}`
                  : `bg-ink/[0.045] ${now ? "shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-accent)_32%,transparent)]" : ""}`;

                // Single-song sitting: sleek track row showing the song itself directly without an empty card wrapper.
                if (tracks.length === 1) {
                  const single = tracks[0], isPlayingSingle = playing && useStore.getState().queue[useStore.getState().index]?.id === single.id;
                  return (
                    <div key={sitRows[0].key} className="grid grid-cols-[108px_20px_minmax(0,1fr)] gap-x-3 @max-[640px]:grid-cols-1">
                      <span className={`pt-4 text-right @max-[640px]:pt-2 @max-[640px]:pb-1 @max-[640px]:text-left ${ns ? `text-[15px] font-bold tracking-[-0.02em] ${now ? "ns-now" : "text-muted"}` : "text-[13px] font-semibold text-muted"}`}>{first && when}</span>
                      <div aria-hidden className="flex flex-col items-center @max-[640px]:hidden">
                        <span className={`w-px flex-none ${firstInDay ? "h-[22px] bg-transparent" : "h-[22px] bg-ink/12"}`} />
                        <span className={`size-2 shrink-0 rounded-full ${dotCls}`} />
                        <span className={`w-px flex-1 ${lastInDay ? "bg-transparent" : "bg-ink/12"}`} />
                      </div>
                      <div className="pb-2">
                        <div
                          onContextMenu={(e) => (e.preventDefault(), trackMenu(single))}
                          style={cardTone}
                          className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-ink/[0.07] ${cardRing}`}
                        >
                          <img src={art(single.thumb, 120)} alt="" loading="lazy" className="size-10 shrink-0 rounded-md bg-disc object-cover" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[14px] font-semibold">{single.title}</div>
                            <div className="truncate text-[12px] text-muted">
                              <Artists list={single.artists} />
                              {named && <> · {st ? <button onClick={() => openView({ name: "station", id: st.id })} className="hover:text-ink hover:underline">{named}</button> : named}</>}
                              {" · "}{clock(start)}
                            </div>
                          </div>
                          <LikeButton track={single} hover />
                          {isPlayingSingle && <Eq paused={paused} />}
                          <button
                            onClick={() => (playing ? toggle() : play([single], 0, key))}
                            aria-label={playing && !paused ? t("common.pause") : t("history.playAgainName", { name: single.title })}
                            title={playing && !paused ? t("common.pause") : t("history.playAgain")}
                            className={`press grid size-9 shrink-0 place-items-center rounded-full hover:bg-ink/[0.08] ${ns ? "text-(--ns-a)" : "text-ink/80 hover:text-ink"}`}
                          >
                            {playing && !paused ? <Pause size={17} className="fill-current" /> : <Play size={17} className="ml-0.5 fill-current" />}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                }

                // Multi-song sitting: smart title, deduplicated cover art + mini-fan, inline stats, fixed Play + Chevron.
                const counts = new Map<string, { t: Track; n: number }>();
                for (const trk of tracks) counts.set(trk.id, { t: trk, n: (counts.get(trk.id)?.n ?? 0) + 1 });
                const topReplay = [...counts.values()].sort((a, b) => b.n - a.n)[0];
                const liked = new Set(tracks.filter((trk) => likedAs(trk, l.liked)).map((trk) => trk.id)).size;
                const name = sittingTitle(tracks, named || undefined, lang);
                const songs = tc("song", tracks.length, lang);
                const sub = now ? t("history.subNow", { songs, start: clock(start) }) : t("history.subRange", { songs, start: clock(start), end: clock(end) });
                const thumbs = uniqueCoverThumbs(tracks, 4);
                const fan = thumbs.length > 1 ? thumbs.slice(0, 4) : [];
                return (
                  <div key={sitRows[0].key} className="grid grid-cols-[108px_20px_minmax(0,1fr)] gap-x-3 @max-[640px]:grid-cols-1">
                    <span className={`pt-5 text-right @max-[640px]:pt-2 @max-[640px]:pb-1 @max-[640px]:text-left ${ns ? `text-[15px] font-bold tracking-[-0.02em] ${now ? "ns-now" : "text-muted"}` : "text-[13px] font-semibold text-muted"}`}>{first && when}</span>
                    <div aria-hidden className="flex flex-col items-center @max-[640px]:hidden">
                      <span className={`w-px flex-none ${firstInDay ? "h-[26px] bg-transparent" : "h-[26px] bg-ink/12"}`} />
                      <span className={`size-2 shrink-0 rounded-full ${dotCls}`} />
                      <span className={`w-px flex-1 ${lastInDay ? "bg-transparent" : "bg-ink/12"}`} />
                    </div>
                    <div className="pb-2">
                      <div style={cardTone} className={`grid rounded-xl px-3 py-2 ${cardRing}`}>
                        <div onClick={fold} className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg">
                          <div className="size-11 shrink-0 overflow-hidden rounded-md bg-disc">
                            {thumbs.length === 4 ? (
                              <div className="grid size-full grid-cols-2 grid-rows-2">
                                {thumbs.map((u, k) => <img key={k} src={art(u, 120)} alt="" loading="lazy" className="size-full object-cover" />)}
                              </div>
                            ) : (
                              <img src={art(thumbs[0] ?? tracks[0].thumb, 120)} alt="" loading="lazy" className="size-full object-cover" />
                            )}
                          </div>
                          <div className="grid min-w-0 flex-1 gap-0.5">
                            <span className="flex min-w-0 items-center gap-2">
                              {st ? (
                                <button onClick={(e) => (e.stopPropagation(), openView({ name: "station", id: st.id }))} className="w-fit max-w-full truncate text-left text-[15px] font-semibold hover:underline">{name}</button>
                              ) : (
                                <b className="truncate text-[15px] font-semibold">{name}</b>
                              )}
                            </span>
                            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] text-muted">
                              <span className="truncate">{sub}</span>
                              {topReplay && topReplay.n > 1 && (
                                <span className="inline-flex min-w-0 items-center gap-1 truncate" title={topReplay.n === 2 ? t("history.playedTwice", { title: topReplay.t.title }) : t("history.playedTimes", { title: topReplay.t.title, times: tc("time", topReplay.n, lang) })}>
                                  <Repeat2 size={12} className="shrink-0" />
                                  <span className="truncate">{topReplay.t.title}</span>
                                  <span className="shrink-0 tabular-nums">×{topReplay.n}</span>
                                </span>
                              )}
                              {liked > 0 && (
                                <span className={`inline-flex shrink-0 items-center gap-1 tabular-nums ${ns ? "text-(--ns-a)" : "text-accent"}`} title={t("history.wentIntoLiked", { count: fmtNumber(liked, undefined, lang) })}>
                                  <Heart size={11} className="fill-current" />
                                  {fmtNumber(liked, undefined, lang)}
                                </span>
                              )}
                            </span>
                          </div>
                          {!open && fan.length > 0 && (
                            <div aria-hidden className="mr-1 flex shrink-0 -space-x-2 @max-[720px]:hidden">
                              {fan.map((u, k) => (
                                <img key={k} src={art(u, 96)} alt="" loading="lazy" className="size-7 rounded-md bg-disc object-cover ring-2 ring-paper" />
                              ))}
                            </div>
                          )}
                          {st && (
                            <button onClick={(e) => (e.stopPropagation(), openView({ name: "station", id: st.id }))} className={`flex shrink-0 items-center gap-0.5 text-[13px] font-semibold whitespace-nowrap hover:underline @max-[540px]:hidden ${ns ? "ns-kick text-(--ns-a)!" : "text-accent"}`}>
                              {t("nonstop.seeTrail")}<ChevronRight size={14} />
                            </button>
                          )}
                          {playing && <Eq paused={paused} />}
                          <button
                            onClick={(e) => (e.stopPropagation(), playing ? toggle() : play(tracks.slice().reverse(), 0, key))}
                            aria-label={playing && !paused ? t("common.pause") : t("history.playAgainName", { name })}
                            title={playing && !paused ? t("common.pause") : t("history.playAgain")}
                            className={`press grid size-9 shrink-0 place-items-center rounded-full hover:bg-ink/[0.08] ${ns ? "text-(--ns-a)" : "text-ink/80 hover:text-ink"}`}
                          >
                            {playing && !paused ? <Pause size={17} className="fill-current" /> : <Play size={17} className="ml-0.5 fill-current" />}
                          </button>
                          <button
                            onClick={(e) => (e.stopPropagation(), fold())}
                            aria-expanded={open}
                            aria-label={open ? t("nonstop.showLess") : t("history.seeAll")}
                            title={open ? t("nonstop.showLess") : t("history.seeAll")}
                            className="press grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/[0.08] hover:text-ink"
                          >
                            <ChevronDown size={17} className={`transition-transform duration-200 ease-out ${open ? "rotate-180" : ""}`} />
                          </button>
                        </div>
                        {open && (
                          <div className="-mx-1 mt-1 border-t border-ink/[0.08] pt-1.5 pb-1">
                            <TrackList tracks={tracks} times={sitRows.map((r) => r.p.at)} from={key} header={false} />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>
          ))}
        </div>
      )}
      {!done && rows.length > 0 && (
        <button onClick={() => more(rows)} className={`${soft} justify-self-start`}>{t("history.showMore")}</button>
      )}
    </div>
  );
}
// Smart human title for un-sourced sittings: dominant album (>=60%), else top 2-3 artists.
function sittingTitle(tracks: Track[], named: string | undefined, lang: Lang): string {
  if (named) return named;
  const albums = new Map<string, number>();
  for (const t of tracks) if (t.album) albums.set(t.album, (albums.get(t.album) ?? 0) + 1);
  const topAlbum = [...albums.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topAlbum && topAlbum[1] / tracks.length >= 0.6) return topAlbum[0];
  const byArtist = new Map<string, number>();
  for (const t of tracks) {
    const main = t.artists[0]?.name;
    if (main) byArtist.set(main, (byArtist.get(main) ?? 0) + 1);
  }
  const names = [...byArtist.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n);
  return names.length ? new Intl.ListFormat(lang, { style: "short", type: "conjunction" }).format(names) : tLang(lang, "history.songsYouPlayed");
}
const dayInfo = (at: number, lang: Lang) => {
  const d = new Date(at), today = new Date(), key = d.toDateString();
  const days = Math.round((new Date(today.toDateString()).getTime() - new Date(key).getTime()) / 86_400_000);
  const label = days === 0 ? tLang(lang, "common.today") : days === 1 ? tLang(lang, "common.yesterday") : fmtDate(d, { weekday: days < 7 ? "long" : undefined, day: "numeric", month: "long", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" }, lang);
  return { key, label, isToday: days === 0 };
};
// Your listening over a stretch of time: minutes, top songs, artists and album, busiest day.
type Span = "week" | "month" | "year" | "all";
const SPAN_KEYS: [Span, PlainKey][] = [["week", "wrapped.span.week"], ["month", "wrapped.span.month"], ["year", "wrapped.span.year"], ["all", "wrapped.span.all"]];
export const spanStart = (s: Span, d = new Date()) =>
  s === "all" ? 0 : new Date(d.getFullYear(), s === "year" ? 0 : d.getMonth(), s === "week" ? d.getDate() - ((d.getDay() + 6) % 7) : 1).getTime();
const top = <T,>(m: Map<string, { v: T; n: number }>, k = 10) => [...m.values()].sort((a, b) => b.n - a.n).slice(0, k);
const tally = <T,>(m: Map<string, { v: T; n: number }>, key: string, v: T) => {
  const e = m.get(key) ?? m.set(key, { v, n: 0 }).get(key)!;
  e.n++;
};
export function replay(list: PlayRow[], tags?: ReturnType<typeof useGenres.getState>["artists"]) {
  const songs = new Map<string, { v: Track; n: number }>(), artists = new Map<string, { v: Artist; n: number }>(), albums = new Map<string, { v: Track; n: number }>();
  const days = Array.from({ length: 7 }, () => 0);
  let secs = 0;
  for (const { t, at } of list) {
    secs += parseSecs(t.duration) ?? 0;
    tally(songs, t.id, t);
    for (const a of t.artists) tally(artists, a.name, a);
    if (t.album) tally(albums, t.albumId ?? t.album, t);
    days[(new Date(at).getDay() + 6) % 7]++;
  }
  // Each artist's plays count for their genre.
  const genres = new Map<string, number>();
  for (const [name, { n }] of artists) { const g = genresOf(name, tags)[0]; if (g) genres.set(g, (genres.get(g) ?? 0) + n); }
  return { minutes: Math.round(secs / 60), plays: list.length, songs: top(songs), artists: top(artists, 5), album: top(albums, 1)[0], days, genres: [...genres].sort((a, b) => b[1] - a[1]).slice(0, 5), most: top(artists, 30).map((a) => a.v.name) };
}
export function WrappedPage() {
  const t = useT(), lang = useLang();
  const ns = useSettings((s) => s.look) === "nonchalant";
  const [span, setSpan] = useState<Span>("year");
  const [list, setList] = useState<PlayRow[]>();
  const recent = useHistory((s) => s.recent);
  useEffect(() => {
    const since = spanStart(span), got: PlayRow[] = [];
    let live = true;
    // ponytail: reads every play in range on each visit; keep a daily summary if history gets huge
    void plays((p) => p.at >= since && got.push(p) > 0).finally(() => live && setList(got));
    return () => void (live = false);
  }, [span, recent]);
  const tags = useGenres((s) => s.artists), r = useMemo(() => replay(list ?? [], tags), [list, tags]);
  useEffect(() => learn(r.most), [r.most]);
  const spans: [Span, string][] = SPAN_KEYS.map(([s, k]) => [s, t(k)]);
  const label = spans.find(([s]) => s === span)![1];
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => fmtDate(new Date(Date.UTC(2024, 0, 1 + i)), { weekday: "short", timeZone: "UTC" }, lang)), [lang]);
  const busiest = Math.max(...r.days);
  const card = async () => {
    const c = document.createElement("canvas");
    await drawCard(c, r.songs[0].v, [t(`wrapped.cardMinutes.${span}`, { minutes: tc("minute", r.minutes, lang) }), t("wrapped.cardTopArtist", { artist: r.artists[0]?.v.name ?? "" })], "Artwork");
    return c;
  };
  const save = () =>
    void card().then((c) =>
      c.toBlob((b) => {
        if (!b) return;
        const a = document.createElement("a");
        a.href = URL.createObjectURL(b);
        a.download = t("wrapped.cardFileName", { span: label });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
        notify({ text: t("wrapped.cardSaved"), detail: t("wrapped.cardSavedDetail") });
      }, "image/png"),
    );
  const copy = () =>
    navigator.clipboard
      .write([new ClipboardItem({ "image/png": card().then((c) => new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail()), "image/png"))) })])
      .then(() => notify({ text: t("wrapped.cardCopied") }), () => notify({ text: t("wrapped.cardCopyFailed"), detail: t("wrapped.cardCopyFailedDetail") }));
  const hero = r.songs[0]?.v;
  return (
    <div className={`animate-enter px-8 pt-14 pb-10 ${ns ? "ns-page" : ""}`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        {ns ? <div className="ns-hero grid"><h1 className="text-display">{t("wrapped.heroBefore")}<em>{t("wrapped.heroEm")}</em></h1></div> : <h1 className="text-display">{t("wrapped.title")}</h1>}
        <Segments label={t("wrapped.timeRange")} value={span} options={spans} onPick={setSpan} tabs />
      </div>
      {list && !hero && <Empty className="mt-6" title={t(`wrapped.empty.${span}`)} text={t("wrapped.emptyText")} />}
      {hero && (
        <>
          <div className="relative isolate mt-6 flex flex-wrap items-end justify-between gap-6 overflow-hidden rounded-2xl p-8 text-white">
            <img src={art(hero.thumb, 120)} alt="" className="absolute inset-0 -z-10 size-full scale-125 object-cover blur-3xl brightness-50 saturate-150" />
            <div>
              <div className="text-sm font-semibold text-white/70">{label}</div>
              <div className="text-6xl font-black tabular-nums">{fmtNumber(r.minutes, undefined, lang)}</div>
              <div className="font-semibold text-white/80">{tcWord("minute", r.minutes, lang)} · {tc("play", r.plays, lang)}</div>
            </div>
            <div className="flex gap-2">
              {ns ? <>
                <button onClick={save} className="ns-go"><ImageDown size={16} />{t("wrapped.shareCard")}</button>
                <button onClick={copy} className="ns-ghost"><Copy size={16} />{t("wrapped.copy")}</button>
              </> : <>
                <button onClick={copy} aria-label={t("wrapped.copyCard")} title={t("wrapped.copyCard")} className={`${pill} bg-white/15 px-3 hover:bg-white/25`}><Copy size={16} /></button>
                <button onClick={save} className={`${pill} bg-white text-black hover:bg-white/85`}><ImageDown size={16} /> {t("wrapped.shareCard")}</button>
              </>}
            </div>
          </div>
          <Section title={t("wrapped.topSongs")}>
            <TrackList tracks={r.songs.map((s) => s.v)} numbered />
          </Section>
          <Section title={t("wrapped.topArtists")}>
            <ol className="grid grid-cols-5 gap-5 @max-[760px]:gap-3">
              {r.artists.map(({ v, n }, i) => <WrapArtist key={v.name} a={v} n={n} rank={i + 1} />)}
            </ol>
          </Section>
          {r.genres.length > 0 && (
            <Section title={t("wrapped.topGenres")}>
              {/* Each genre a bar in its own colour, as long as its share of the top genre's plays, its bars moving inside. */}
              <ol className="grid gap-2">
                {r.genres.map(([g, n], i) => {
                  const k = genres.findIndex(([x]) => x === g), colour = GENRE_FUN[k] ?? FUN[funAt(g)];
                  return (
                    <li key={g} className="flex items-center gap-4">
                      <span className="w-5 text-right font-display text-lg font-extrabold text-muted tabular-nums">{i + 1}</span>
                      <button onClick={() => k >= 0 && openView({ name: "genre", id: g })} disabled={k < 0} style={{ width: `${Math.max(28, (n / r.genres[0][1]) * 100)}%`, background: `var(--color-${colour})` }} className="press relative flex h-14 items-center overflow-hidden rounded-xl px-4 text-left text-on-colour">
                        <span className="absolute inset-y-0 right-0 w-28 opacity-40"><GenreCover id={g} bare /></span>
                        <span className="relative font-display text-xl font-extrabold [font-stretch:75%]">{g}</span>
                      </button>
                      <span className="shrink-0 text-sm text-muted tabular-nums">{tc("play", n, lang)}</span>
                    </li>
                  );
                })}
              </ol>
            </Section>
          )}
          <div className="grid gap-6 @2xl:grid-cols-2">
            {r.album && (
              <Section title={t("wrapped.topAlbum")}>
                <button onClick={() => r.album.v.albumId && openView({ name: "collection", id: r.album.v.albumId })} className="flex items-center gap-4 text-left">
                  <img src={art(r.album.v.thumb, 160)} alt="" className="size-20 rounded-lg object-cover" />
                  <span>
                    <span className="block font-semibold">{r.album.v.album}</span>
                    <span className="block text-sm text-muted">{r.album.v.artists[0]?.name} · {tc("play", r.album.n, lang)}</span>
                  </span>
                </button>
              </Section>
            )}
            <Section title={t("wrapped.byDay")}>
              <div className="flex h-28 items-end gap-2">
                {r.days.map((n, i) => (
                  <div key={i} className="flex h-full flex-1 flex-col items-center gap-1.5" title={tc("play", n, lang)}>
                    {/* The bar stands in a box of its own: a % height needs a parent with a height, and the column's has the label in it. */}
                    <div className="flex w-full flex-1 items-end justify-center"><div style={{ height: `${busiest ? (n / busiest) * 100 : 0}%` }} className={`min-h-1 w-full max-w-8 rounded-md ${n === busiest ? "bg-accent" : "bg-ink/15"}`} /></div>
                    <span className="text-xs text-muted">{weekDays[i]}</span>
                  </div>
                ))}
              </div>
            </Section>
          </div>
        </>
      )}
    </div>
  );
}
// One of Wrapped's top artists: their photo in a circle (the number one's ringed in the accent), the rank in big type on it, and their plays.
function WrapArtist({ a, n, rank }: { a: Artist; n: number; rank: number }) {
  const lang = useLang();
  const online = useOnline();
  const photo = useAsync(() => (online ? (a.id?.startsWith("UC") ? Promise.resolve(a.id) : artistByName(a.name)).then((id) => (id ? loadArtist(id, a.name).page.then((p) => p.banner) : undefined)) : undefined), [a.name, online]).data;
  return (
    <li>
      <button onClick={() => openView({ name: "artist", id: a.id ?? "", by: a.name })} className="press group w-full text-center">
        <div className="relative">
          <div className={`aspect-square overflow-hidden rounded-full bg-ink/[0.06] ${rank === 1 ? "ring-3 ring-accent ring-offset-3 ring-offset-paper" : ""}`}>
            {photo && <img src={artistArt(photo)} alt="" className="size-full object-cover transition-transform duration-300 group-hover:scale-105" />}
          </div>
          <span className="absolute -bottom-1 -left-1 font-display text-[min(3rem,7cqw)] leading-none font-black text-ink tabular-nums [text-shadow:0_2px_12px_rgb(0_0_0/0.35)]">{rank}</span>
        </div>
        <div className="mt-3 truncate font-semibold">{a.name}</div>
        <div className="text-xs text-muted">{tc("play", n, lang)}</div>
      </button>
    </li>
  );
}
