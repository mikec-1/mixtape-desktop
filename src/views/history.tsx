import { useSettings, useLibrary, type Play as PlayRow, useHistory, plays, useStore, usePaused, clearHistory, likedAs, plural, toggle, play, notify, open, useOnline } from "../store";
import { useState, useEffect, useMemo, Fragment } from "react";
import { art, type Track, type Artist, parseSecs, artistByName } from "../yt";
import { ChevronUp, Pause, Play, ChevronRight, ImageDown, Copy } from "lucide-react";
import { useGenres, genresOf, learn } from "../genres";
import { Segments } from "./settings";
import { warn, soft, Empty, findSongs, Section, TrackList, sourceName, Eq, pill, genres, GENRE_FUN, FUN, funAt, GenreCover, useAsync, loadArtist, artistArt } from "./core";
import { drawCard } from "./dialogs";

// Everything you've listened to, newest first, by day; read from disk a page at a time.
export function HistoryPage() {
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
    const out: { day: string; rows: typeof rows }[] = [];
    for (const r of rows) {
      const day = dayName(r.p.at);
      if (out.at(-1)?.day !== day) out.push({ day, rows: [] });
      out.at(-1)!.rows.push(r);
    }
    return out;
  }, [rows]);
  // The diary: one entry a sitting, a run of plays from the same queue with no half-hour gap, under the day it ended.
  const sittings = useMemo(() => {
    const out: { day: string; rows: typeof rows }[] = [];
    rows.forEach((r, i) => { const prev = rows[i - 1]; if (!prev || prev.p.at - r.p.at > 30 * 60_000 || prev.p.from !== r.p.from) out.push({ day: dayName(r.p.at), rows: [] }); out.at(-1)!.rows.push(r); });
    return out;
  }, [rows]);
  const whenOf = (i: number) => {
    const { day, rows } = sittings[i], h = new Date(rows.at(-1)!.p.at).getHours();
    return i === 0 && Date.now() - rows[0].p.at < 30 * 60_000 ? "Now" : (day === "Today" ? ["Last night", "This morning", "This afternoon", "This evening", "Tonight"] : ["Late", "Morning", "Afternoon", "Evening", "Late"])[h < 5 ? 0 : h < 12 ? 1 : h < 17 ? 2 : h < 22 ? 3 : 4];
  };
  const source = useStore((s) => s.source), paused = usePaused();
  return (
    <div className={`animate-enter grid gap-6 px-8 pt-14 pb-8 [&>section]:mt-0 ${ns ? "ns-page" : ""}`}>
      <div className={ns ? "ns-hero grid" : "flex items-end justify-between gap-6"}>
        {ns ? <h1 className="text-display">Your <em>History</em></h1> : <h1 className="text-display text-[clamp(56px,8cqw,80px)]!">History</h1>}
        {rows.length > 0 && <div className={ns ? "ns-acts" : "mb-2 flex items-center gap-3"}><Segments label="View" tabs value={tab} options={[["diary", "Diary"], ["songs", "Songs"]]} onPick={setTab} /><button onClick={() => warn("Clear your listening history?", "Clear History", clearHistory, "Every play goes, and Recently Played on Home with it.")} className={ns ? "ns-ghost" : soft}>Clear…</button></div>}
      </div>
      {!rows.length && done && <Empty title="Nothing played yet" text="Songs you play for 30 seconds show up here." action={findSongs} />}
      {tab === "songs" ? days.map(({ day, rows }) => (
        <Section key={day} title={day}>
          <TrackList tracks={rows.map((r) => r.p.t)} times={rows.map((r) => r.p.at)} from="history" />
        </Section>
      )) : (
        <div className="grid gap-2">
          {sittings.map(({ day, rows }, i) => {
            const tracks = rows.map((r) => r.p.t), from = rows[0].p.from, end = rows[0].p.at, start = rows.at(-1)!.p.at;
            const named = from !== "history" && sourceName(from, tracks, l), key = named ? from : "history"; // a sitting from a list plays as that list, any other as Your History
            const now = i === 0 && Date.now() - end < 30 * 60_000, playing = now && source === key, open = now !== opened.includes(i), fold = () => setOpened((o) => (o.includes(i) ? o.filter((x) => x !== i) : [...o, i]));
            // Sittings in the same part of the day sit under one label, which only the first of them shows.
            const when = whenOf(i), first = i === 0 || whenOf(i - 1) !== when || sittings[i - 1].day !== day;
            const n = new Map<string, number>(); for (const t of tracks) n.set(t.id, (n.get(t.id) ?? 0) + 1);
            const liked = new Set(tracks.filter((t) => likedAs(t, l.liked)).map((t) => t.id)).size;
            const name = named || "Songs you played";
            const clock = (at: number) => new Date(at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }), songs = plural(tracks.length, "song");
            // Reads as a sentence: "9 songs from 23:38 to 00:14"; the song played most goes with the notes under it.
            const sub = now ? `${songs} so far, since ${clock(start)}` : tracks.length > 1 ? `${songs} from ${clock(start)} to ${clock(end)}` : `${songs} at ${clock(start)}`;
            // The covers, each song once: one played more than once wears a ×2 badge.
            const strip = [...n].slice(0, 8).map(([id, c]) => [tracks.find((t) => t.id === id)!, c] as const);
            return (
              <Fragment key={rows[0].key}>
                {sittings[i - 1]?.day !== day && <h2 className={`pt-4 pl-32 @max-[640px]:pl-0 ${ns ? "pt-8! pb-1 font-bold" : "text-[15px] font-bold"}`}>{day}</h2>}
                <div className="grid grid-cols-[112px_minmax(0,1fr)] gap-4 @max-[640px]:grid-cols-1 @max-[640px]:gap-1">
                  <span className={`pt-5 text-right @max-[640px]:pt-0 @max-[640px]:text-left ${ns ? `pt-[22px]! text-[17px] font-bold tracking-[-0.02em] ${now ? "ns-now" : "text-muted"}` : "text-[13px] font-semibold"}`}>{first && when}</span>
                  <div style={now ? { background: ns ? "color-mix(in oklab, var(--ns-a) 9%, transparent)" : "color-mix(in oklab, var(--color-lilac) 22%, transparent)" } : undefined} className={`grid rounded-xl px-3 py-2 ${ns ? `bg-(--ns-raise) ${now ? "shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--ns-a)_40%,transparent)]" : "shadow-[inset_0_0_0_1px_var(--ns-ring)]"}` : "bg-ink/[0.05]"}`}>
                    <div className="flex h-14 items-center gap-3">
                      <img src={art(tracks[0].thumb, 120)} alt="" loading="lazy" className="size-11 shrink-0 rounded-md bg-disc object-cover" />
                      <span className="grid min-w-0 flex-1"><b className="truncate text-[15px] font-semibold">{name}</b><span className="truncate text-[13px] text-muted">{sub}</span></span>
                      {open && tracks.length > 1 && <button onClick={fold} className={`flex items-center gap-0.5 hover:underline ${ns ? "ns-kick text-(--ns-a)!" : "text-[13px] font-semibold"}`}>Show less<ChevronUp size={14} /></button>}
                      {playing && <Eq paused={paused} />}
                      <button onClick={() => (playing ? toggle() : play(tracks.slice().reverse(), 0, key))} aria-label={playing && !paused ? "Pause" : `Play ${name} again`} title={playing && !paused ? "Pause" : "Play again"} className={`press grid size-9 shrink-0 place-items-center rounded-full hover:bg-ink/[0.08] ${ns ? "text-(--ns-a)" : "text-ink/80 hover:text-ink"}`}>{playing && !paused ? <Pause size={18} className="fill-current" /> : <Play size={18} className="ml-0.5 fill-current" />}</button>
                    </div>
                    {open ? <div className="-mx-1 pb-1"><TrackList tracks={tracks} times={rows.map((r) => r.p.at)} from={key} header={false} /></div> : tracks.length > 1 && (
                      <div className="flex items-center gap-1.5 pt-1 pb-2 pl-14">
                        {strip.map(([t, c]) => <span key={t.id} title={c > 1 ? `${t.title}, played ${c === 2 ? "twice" : `${c} times`}` : t.title} className="relative shrink-0"><img src={art(t.thumb, 96)} alt="" loading="lazy" className="size-7 rounded bg-disc object-cover" />{c > 1 && <b className={`absolute -top-1.5 -right-1.5 rounded-full px-1 text-[10px] leading-[14px] font-bold tabular-nums ${ns ? "bg-(--ns-a) text-(--ns-on-a)" : "bg-lilac-ink text-white"}`}>×{c}</b>}</span>)}
                        {liked > 0 && <span className="ml-3 min-w-0 truncate text-[12px] text-muted">{liked} went into Liked Songs</span>}
                        <button onClick={fold} className={`ml-auto flex shrink-0 items-center gap-0.5 whitespace-nowrap hover:underline ${ns ? "ns-kick text-(--ns-a)!" : "text-[13px] font-semibold"}`}>See all<ChevronRight size={14} /></button>
                      </div>
                    )}
                  </div>
                </div>
              </Fragment>
            );
          })}
        </div>
      )}
      {!done && rows.length > 0 && (
        <button onClick={() => more(rows)} className={`${soft} justify-self-start`}>Show More</button>
      )}
    </div>
  );
}
const dayName = (at: number) => {
  const d = new Date(at), today = new Date();
  const days = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
  return days === 0 ? "Today" : days === 1 ? "Yesterday" : d.toLocaleDateString(undefined, { weekday: days < 7 ? "long" : undefined, day: "numeric", month: "long", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
};
// Your listening over a stretch of time: minutes, top songs, artists and album, busiest day.
type Span = "week" | "month" | "year" | "all";
const SPANS: [Span, string][] = [["week", "This Week"], ["month", "This Month"], ["year", "This Year"], ["all", "All Time"]];
export const spanStart = (s: Span, d = new Date()) =>
  s === "all" ? 0 : new Date(d.getFullYear(), s === "year" ? 0 : d.getMonth(), s === "week" ? d.getDate() - ((d.getDay() + 6) % 7) : 1).getTime();
const top = <T,>(m: Map<string, { v: T; n: number }>, k = 10) => [...m.values()].sort((a, b) => b.n - a.n).slice(0, k);
const tally = <T,>(m: Map<string, { v: T; n: number }>, key: string, v: T) => {
  const e = m.get(key) ?? m.set(key, { v, n: 0 }).get(key)!;
  e.n++;
};
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export function replay(list: PlayRow[], tags?: ReturnType<typeof useGenres.getState>["artists"]) {
  const songs = new Map<string, { v: Track; n: number }>(), artists = new Map<string, { v: Artist; n: number }>(), albums = new Map<string, { v: Track; n: number }>();
  const days = WEEK.map(() => 0);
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
  const label = SPANS.find(([s]) => s === span)![1];
  const busiest = Math.max(...r.days);
  const card = async () => {
    const c = document.createElement("canvas");
    await drawCard(c, r.songs[0].v, [`${r.minutes.toLocaleString()} minutes listened ${label.toLowerCase()}`, `Top artist: ${r.artists[0]?.v.name}`], "Artwork");
    return c;
  };
  const save = () =>
    void card().then((c) =>
      c.toBlob((b) => {
        if (!b) return;
        const a = document.createElement("a");
        a.href = URL.createObjectURL(b);
        a.download = `Mixtape Wrapped ${label}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
        notify({ text: "Card Saved", detail: "Saved to your Downloads folder" });
      }, "image/png"),
    );
  const copy = () =>
    navigator.clipboard
      .write([new ClipboardItem({ "image/png": card().then((c) => new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail()), "image/png"))) })])
      .then(() => notify({ text: "Card Copied" }), () => notify({ text: "Couldn’t Copy the Card", detail: "Save it instead" }));
  const hero = r.songs[0]?.v;
  return (
    <div className={`animate-enter px-8 pt-14 pb-10 ${ns ? "ns-page" : ""}`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        {ns ? <div className="ns-hero grid"><h1 className="text-display">Your <em>Wrapped</em></h1></div> : <h1 className="text-display">Wrapped</h1>}
        <Segments label="Time range" value={span} options={SPANS} onPick={setSpan} tabs />
      </div>
      {list && !hero && <Empty className="mt-6" title={`Nothing played ${label.toLowerCase()} yet`} text="Songs you listen to for 30 seconds or more count." />}
      {hero && (
        <>
          <div className="relative isolate mt-6 flex flex-wrap items-end justify-between gap-6 overflow-hidden rounded-2xl p-8 text-white">
            <img src={art(hero.thumb, 120)} alt="" className="absolute inset-0 -z-10 size-full scale-125 object-cover blur-3xl brightness-50 saturate-150" />
            <div>
              <div className="text-sm font-semibold text-white/70">{label}</div>
              <div className="text-6xl font-black tabular-nums">{r.minutes.toLocaleString()}</div>
              <div className="font-semibold text-white/80">minutes · {plural(r.plays, "play")}</div>
            </div>
            <div className="flex gap-2">
              {ns ? <>
                <button onClick={save} className="ns-go"><ImageDown size={16} />Share Card</button>
                <button onClick={copy} className="ns-ghost"><Copy size={16} />Copy</button>
              </> : <>
                <button onClick={copy} aria-label="Copy Card" title="Copy Card" className={`${pill} bg-white/15 px-3 hover:bg-white/25`}><Copy size={16} /></button>
                <button onClick={save} className={`${pill} bg-white text-black hover:bg-white/85`}><ImageDown size={16} /> Share Card</button>
              </>}
            </div>
          </div>
          <Section title="Top Songs">
            <TrackList tracks={r.songs.map((s) => s.v)} numbered />
          </Section>
          <Section title="Top Artists">
            <ol className="grid grid-cols-5 gap-5 @max-[760px]:gap-3">
              {r.artists.map(({ v, n }, i) => <WrapArtist key={v.name} a={v} n={n} rank={i + 1} />)}
            </ol>
          </Section>
          {r.genres.length > 0 && (
            <Section title="Top Genres">
              {/* Each genre a bar in its own colour, as long as its share of the top genre's plays, its bars moving inside. */}
              <ol className="grid gap-2">
                {r.genres.map(([g, n], i) => {
                  const k = genres.findIndex(([x]) => x === g), colour = GENRE_FUN[k] ?? FUN[funAt(g)];
                  return (
                    <li key={g} className="flex items-center gap-4">
                      <span className="w-5 text-right font-display text-lg font-extrabold text-muted tabular-nums">{i + 1}</span>
                      <button onClick={() => k >= 0 && open({ name: "genre", id: g })} disabled={k < 0} style={{ width: `${Math.max(28, (n / r.genres[0][1]) * 100)}%`, background: `var(--color-${colour})` }} className="press relative flex h-14 items-center overflow-hidden rounded-xl px-4 text-left text-on-colour">
                        <span className="absolute inset-y-0 right-0 w-28 opacity-40"><GenreCover id={g} bare /></span>
                        <span className="relative font-display text-xl font-extrabold [font-stretch:75%]">{g}</span>
                      </button>
                      <span className="shrink-0 text-sm text-muted tabular-nums">{plural(n, "play")}</span>
                    </li>
                  );
                })}
              </ol>
            </Section>
          )}
          <div className="grid gap-6 @2xl:grid-cols-2">
            {r.album && (
              <Section title="Top Album">
                <button onClick={() => r.album.v.albumId && open({ name: "collection", id: r.album.v.albumId })} className="flex items-center gap-4 text-left">
                  <img src={art(r.album.v.thumb, 160)} alt="" className="size-20 rounded-lg object-cover" />
                  <span>
                    <span className="block font-semibold">{r.album.v.album}</span>
                    <span className="block text-sm text-muted">{r.album.v.artists[0]?.name} · {plural(r.album.n, "play")}</span>
                  </span>
                </button>
              </Section>
            )}
            <Section title="By Day">
              <div className="flex h-28 items-end gap-2">
                {r.days.map((n, i) => (
                  <div key={i} className="flex h-full flex-1 flex-col items-center gap-1.5" title={plural(n, "play")}>
                    {/* The bar stands in a box of its own: a % height needs a parent with a height, and the column's has the label in it. */}
                    <div className="flex w-full flex-1 items-end justify-center"><div style={{ height: `${busiest ? (n / busiest) * 100 : 0}%` }} className={`min-h-1 w-full max-w-8 rounded-md ${n === busiest ? "bg-accent" : "bg-ink/15"}`} /></div>
                    <span className="text-xs text-muted">{WEEK[i]}</span>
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
  const online = useOnline();
  const photo = useAsync(() => (online ? (a.id?.startsWith("UC") ? Promise.resolve(a.id) : artistByName(a.name)).then((id) => (id ? loadArtist(id, a.name).page.then((p) => p.banner) : undefined)) : undefined), [a.name, online]).data;
  return (
    <li>
      <button onClick={() => open({ name: "artist", id: a.id ?? "", by: a.name })} className="press group w-full text-center">
        <div className="relative">
          <div className={`aspect-square overflow-hidden rounded-full bg-ink/[0.06] ${rank === 1 ? "ring-3 ring-accent ring-offset-3 ring-offset-paper" : ""}`}>
            {photo && <img src={artistArt(photo)} alt="" className="size-full object-cover transition-transform duration-300 group-hover:scale-105" />}
          </div>
          <span className="absolute -bottom-1 -left-1 font-display text-[min(3rem,7cqw)] leading-none font-black text-ink tabular-nums [text-shadow:0_2px_12px_rgb(0_0_0/0.35)]">{rank}</span>
        </div>
        <div className="mt-3 truncate font-semibold">{a.name}</div>
        <div className="text-xs text-muted">{plural(n, "play")}</div>
      </button>
    </li>
  );
}
