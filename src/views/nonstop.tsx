import { create as createStore } from "zustand";
import { type Track, art } from "../yt";
import { startStation, useSettings, useNonstop, usePlaying, useStore, usePaused, setDial, restation, makeStation, open, go, toggle, playStation, removeStation, play, unfind, useLibrary, useHistory, type Play as PlayRow, plays, likedAs, toggleLike, moreLike, knownSong, jump, removeFromQueue, back } from "../store";
import { Play, Trash2, X, Pause, ChevronRight, Infinity as Endless, Heart, Ellipsis, List, Split } from "lucide-react";
import { Bars } from "../bars";
import { Mark } from "../mark";
import { useState, useRef, useEffect, type CSSProperties } from "react";
import { covers as coversFor } from "../deezer";
import { FUN, funAt, ShelfTitle, FOUR_ALL, Shelf, popup, warn, trackMenu, Thumb, Eq, NsCover, useAsync, Empty, Artists, SongName, dropZone, Section, TrackList } from "./core";
import { Segments } from "./settings";
import { fmtNumber, fmtTime, tc, useLang, useT, type PlainKey } from "../i18n";

// Nonstop: pick a mood and it plays until you stop it. The dial is how much of it is new to you.
const MOODS: readonly [string, string, string, string, PlainKey, PlainKey][] = [
  ["Late night", "Slow and warm", "lilac", "late night slow songs", "nonstop.mood.lateNight", "nonstop.mood.lateNightSub"],
  ["Morning", "Light and easy", "butter", "easy morning acoustic songs", "nonstop.mood.morning", "nonstop.mood.morningSub"],
  ["Focus", "No words, no fuss", "sky", "instrumental focus music", "nonstop.mood.focus", "nonstop.mood.focusSub"],
  ["Run", "Fast, then faster", "tomato", "running workout songs", "nonstop.mood.run", "nonstop.mood.runSub"],
  ["Sunday", "Windows down", "lime", "sunday drive feel good songs", "nonstop.mood.sunday", "nonstop.mood.sundaySub"],
  ["Loud", "Turn it up", "bubblegum", "loud rock anthems", "nonstop.mood.loud", "nonstop.mood.loudSub"],
  ["Rain", "Grey and cosy", "cobalt", "rainy day cosy songs", "nonstop.mood.rain", "nonstop.mood.rainSub"],
];
const dialWord = (d: number) => (d < 0.17 ? "familiar" : d > 0.67 ? "new" : "mix");
const DIALS = { familiar: 0, mix: 1 / 3, new: 1 };
type T = ReturnType<typeof useT>;
const dialNew = (d: number, t: T) => {
  if (d < 0.05) return t("nonstop.dialAllYours");
  if (d > 0.95) return t("nonstop.dialAllNew");
  const n = Math.round(1 / (d <= 0.5 ? d : 1 - d));
  return t("nonstop.dialRatioNew", { k: d <= 0.5 ? 1 : n - 1, n });
};
const dialYours = (d: number, t: T) => {
  if (d < 0.05) return t("nonstop.dialAllYours");
  if (d > 0.95) return t("nonstop.dialNone");
  const y = 1 - d, n = Math.round(1 / (y <= 0.5 ? y : 1 - y));
  return t("nonstop.dialRatio", { k: y <= 0.5 ? 1 : n - 1, n });
};
const stationTitle = (name: string, t: T) => {
  const mood = MOODS.find(([id]) => id === name);
  if (mood) return t(mood[4]);
  if (name.startsWith("From ")) return t("nonstop.fromTitle", { title: name.slice(5) });
  return name;
};
const stationAbout = (about: string, t: T) => {
  const mood = MOODS.find(([, sub]) => sub === about);
  if (mood) return t(mood[5]);
  if (about.startsWith("Songs like ")) return t("nonstop.songsLike", { title: about.slice(11) });
  return about;
};
const noteLabel = (text: string, short: boolean, t: T) => {
  if (text === "Dial to more new") return t(short ? "nonstop.noteMoreNew" : "nonstop.noteDialMoreNew");
  if (text === "Dial to more yours") return t(short ? "nonstop.noteMoreYours" : "nonstop.noteDialMoreYours");
  if (text.startsWith("More like ")) return t("nonstop.moreLikeTitle", { title: text.slice(10) });
  return text;
};
// Starting one shows on the tile it came from until it plays.
const useTuning = createStore<{ name?: string }>(() => ({}));
const tuneTo = (name: string, run: () => Promise<unknown>) => (useTuning.setState({ name }), void run().finally(() => useTuning.setState({ name: undefined })));
const fromSong = (t: Track) => tuneTo(`From ${t.title}`, () => startStation(`From ${t.title}`, FUN[funAt(t.id)], `Songs like ${t.title}`, [t]));
export function NonstopPage() {
  const t = useT(), lang = useLang();
  const ns = useSettings((s) => s.look) === "nonchalant", { stations, found, dial } = useNonstop(), st = usePlaying(), tuning = useTuning((s) => s.name);
  const queue = useStore((s) => s.queue), index = useStore((s) => s.index), paused = usePaused(), now = queue[index];
  const pick = (w: keyof typeof DIALS) => { useNonstop.setState({ dial: DIALS[w] }); if (st) setDial(st.id, DIALS[w]), void restation(st.id); };
  const removeAction = (s: { id: string; name: string }) => {
    const label = stationTitle(s.name, t);
    return [{ text: t("common.play"), icon: Play, action: () => void playStation(s.id) }, { item: "Separator" as const }, { text: t("nonstop.removeStation"), icon: Trash2, action: () => warn(t("nonstop.removeStationAsk", { name: label }), t("nonstop.remove"), () => removeStation(s.id), t("nonstop.removeStationDetail")) }];
  };
  // Modern: laid out as Your Mixes, a title then shelves of mix-sized covers; each station's dial lives on its own page.
  if (ns) return (
    <div className="@container animate-enter ns-page grid gap-8 px-8 pt-14 pb-10">
      <div className="ns-hero grid"><h1 className="text-display">{t("nonstop.heroBefore")}<em>{t("nonstop.heroEm")}</em></h1><p>{t("nonstop.heroSub")}</p></div>
      <section className="grid gap-4">
        <ShelfTitle title={t("nonstop.moods")} count={MOODS.length + 1} />
        <div className={FOUR_ALL}>
          {[...MOODS.map(([id, subEn, colour, q, nameKey, subKey]) => [id, t(nameKey), subEn, t(subKey), colour, q] as const), ["This song", t("nonstop.thisSong"), now ? t("nonstop.startFromTitle", { title: now.title }) : t("nonstop.startFromAnything"), now ? t("nonstop.startFromTitle", { title: now.title }) : t("nonstop.startFromAnything"), now ? FUN[funAt(now.id)] : "lilac", ""] as const].map(([id, label, subEn, subLabel, colour, q], i) => {
            // This song stands for the song station playing, so opening it goes to that station, not a new one from whatever song it's on now.
            const on = q ? st?.name === id : !!st?.name.startsWith("From "), seeds = q || (now && [now]);
            const make = () => (q ? makeStation(id, colour, subEn, q) : makeStation(`From ${now!.title}`, colour, `Songs like ${now!.title}`, [now!]));
            const onOpen = on ? () => open({ name: "station", id: st!.id }) : seeds ? () => tuneTo(id, () => make().then((sid) => sid && open({ name: "station", id: sid }))) : () => go("search");
            const onPlay = on ? toggle : q ? () => tuneTo(id, () => startStation(id, colour, subEn, q)) : now ? () => fromSong(now) : () => go("search");
            return <NsTile key={id} no={i} id={`mood-${id}`} name={label} colour={colour} sub={tuning === id || (!q && !!tuning?.startsWith("From ")) ? t("nonstop.tuningIn") : on ? t("nonstop.playing") : subLabel} here={on} paused={paused} onOpen={onOpen} onPlay={onPlay} />;
          })}
        </div>
      </section>
      {stations.length > 0 && <Shelf title={t("nonstop.yourStations")} count={stations.length} big>{(grid) => <div className={grid}>{stations.map((s, i) => (
        <NsTile key={s.id} no={i} id={s.id} from={`nonstop:${s.id}`} name={stationTitle(s.name, t)} colour={s.colour} sub={st?.id === s.id ? t("nonstop.playing") : stationAbout(s.about, t)} here={st?.id === s.id} paused={paused} onOpen={() => open({ name: "station", id: s.id })} onPlay={st?.id === s.id ? toggle : () => void playStation(s.id)}
          onMenu={() => popup(removeAction(s))} />
      ))}</div>}</Shelf>}
      {found.length > 0 && (
        <section className="grid gap-3">
          <ShelfTitle title={t("nonstop.foundOnNonstop")} count={found.length} />
          <div className="grid grid-cols-3 gap-x-4 gap-y-1 @max-[760px]:grid-cols-2">
            {found.map((f, i) => {
              const stMatch = stations.find((s) => s.id === f.on);
              const stationLabel = stMatch ? stationTitle(stMatch.name, t) : t("nonstop.aStation");
              return (
                <div key={f.t.id} onDoubleClick={() => play(found.map((x) => x.t), i)} onContextMenu={(e) => (e.preventDefault(), trackMenu(f.t, undefined, [{ text: t("nonstop.removeFromFound"), icon: X, action: () => unfind(f.t.id) }]))} className="group flex items-center gap-3 rounded-lg p-1.5 text-left hover:bg-(--ns-raise)">
                  <Thumb t={f.t} />
                  <span className="grid min-w-0 flex-1"><b className="truncate text-[14px] font-semibold"><SongName t={f.t} /></b><span className="truncate text-[13px] text-muted"><Artists list={f.t.artists} /> · {t("nonstop.onStation", { station: stationLabel })}</span></span>
                  <button onClick={() => unfind(f.t.id)} aria-label={t("nonstop.removeTitleFromFound", { title: f.t.title })} title={t("nonstop.remove")} className="press grid size-8 shrink-0 place-items-center rounded-full text-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-ink"><X size={16} /></button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
  return (
    <div className={`@container animate-enter grid gap-8 px-8 pt-14 pb-10 ${ns ? "ns-page" : ""}`}>
      <div className={ns ? "ns-hero grid" : "flex items-end justify-between gap-6"}>
        {ns ? <h1 className="text-display">{t("nonstop.heroBefore")}<em>{t("nonstop.heroEm")}</em></h1> : <h1 className="text-display text-[clamp(56px,8cqw,80px)]!">{t("app.nonstop")}</h1>}
        {ns && <p>{t("nonstop.heroSub")}</p>}
        <div className={ns ? "ns-acts" : "mb-2"}><Segments label={t("nonstop.howMuchNew")} tabs value={dialWord(st?.dial ?? dial)} options={[["familiar", t("nonstop.familiar")], ["mix", t("nonstop.mix")], ["new", t("nonstop.new")]]} onPick={pick} /></div>
      </div>
      {st && (
        <div role="link" tabIndex={0} onClick={() => open({ name: "station", id: st.id })} onKeyDown={(e) => e.key === "Enter" && open({ name: "station", id: st.id })} style={ns ? undefined : { background: `var(--color-${st.colour})` }} className={`press group relative isolate grid h-52 cursor-pointer content-between overflow-hidden rounded-2xl px-8 py-6 ${ns ? "text-white shadow-[inset_0_0_0_1px_var(--ns-ring)] [text-shadow:0_1px_16px_rgb(0_0_0/0.5)]" : "text-on-colour"}`}>
          {ns ? <span className="absolute inset-0 -z-10"><Bars name={st.id} colour={st.colour} from={`nonstop:${st.id}`} /><span className="absolute inset-0 bg-linear-to-r from-black/60 to-transparent" /></span> : <Mark size={220} className="absolute -right-6 -bottom-16 -z-10 rotate-[-14deg] fill-on-colour opacity-15" />}
          <span className={ns ? "ns-kick text-white/70!" : "text-[13px] font-semibold opacity-70"}>{t("nonstop.playing")}</span>
          <div className="grid gap-2"><h2 className={`font-display text-[clamp(40px,7cqw,64px)]! leading-[0.9]! font-extrabold ${ns ? "tracking-[-0.04em]!" : "tracking-[-0.03em] [font-stretch:75%]"}`}>{stationTitle(st.name, t)}</h2><p className={ns ? "text-[13px] font-medium text-white/75" : "text-[13px] font-semibold opacity-75"}>{stationAbout(st.about, t)} · {t("nonstop.soFar", { songs: tc("song", index + 1, lang) })} · {dialNew(st.dial, t)}</p></div>
          <button onClick={(e) => (e.stopPropagation(), toggle())} aria-label={paused ? t("common.play") : t("common.pause")} className={`press absolute bottom-6 right-8 grid size-14 place-items-center rounded-full ${ns ? "bg-(--ns-a) text-(--ns-on-a)" : "bg-on-colour text-white"}`}>{paused ? <Play size={24} className="ml-0.5 fill-current" /> : <Pause size={24} className="fill-current" />}</button>
          <span className="absolute top-6 right-8 grid justify-items-end gap-2"><span className="flex">{queue.slice(index + 1, index + 4).map((trk, i) => <img key={i} src={art(trk.thumb, 96)} alt="" className={`-ml-3 size-10 rounded-md bg-disc object-cover ${ns ? "shadow-[0_0_0_2px_#0b0b0c]" : "shadow-[0_0_0_2px_var(--color-on-colour)]"}`} />)}</span><span className={`flex items-center ${ns ? "ns-kick text-white/70!" : "text-[13px] font-semibold"}`}>{t("common.upNext")}<ChevronRight size={14} /></span></span>
        </div>
      )}
      <div className="grid grid-cols-4 gap-3 @max-[640px]:grid-cols-2">
        {[...MOODS.map(([id, subEn, colour, q, nameKey, subKey]) => [id, t(nameKey), subEn, t(subKey), colour, q] as const), ["This song", t("nonstop.thisSong"), now ? t("nonstop.startFromTitle", { title: now.title }) : t("nonstop.startFromAnything"), now ? t("nonstop.startFromTitle", { title: now.title }) : t("nonstop.startFromAnything"), "", ""] as const].map(([id, label, subEn, subLabel, colour, q]) => {
          const on = q ? st?.name === id : !!st?.name.startsWith("From "), busy = tuning === id || (!colour && !!tuning?.startsWith("From "));
          return (
            <button key={id} onClick={() => (on ? open({ name: "station", id: st!.id }) : colour ? tuneTo(id, () => startStation(id, colour, subEn, q)) : now ? fromSong(now) : go("search"))} style={colour && !ns ? { background: `var(--color-${colour})` } : undefined} className={`press group relative isolate grid h-24 content-between overflow-hidden rounded-2xl p-4 text-left ${ns ? (colour ? "text-white shadow-[inset_0_0_0_1px_var(--ns-ring)] [text-shadow:0_1px_12px_rgb(0_0_0/0.6)]" : "bg-(--ns-raise) shadow-[inset_0_0_0_1px_var(--ns-ring)]") : colour ? "text-on-colour" : "bg-ink/[0.07]"}`}>
              {ns ? colour && <span className="absolute inset-0 -z-10"><Bars name={`mood-${id}`} colour={colour} /></span> : <Mark size={112} className={`absolute -right-5 -bottom-6 -z-10 rotate-[-14deg] ${colour ? "fill-on-colour opacity-20" : "fill-ink opacity-10"}`} />}
              <b className={`flex items-center gap-2 font-display leading-none font-extrabold ${ns ? "text-[22px] tracking-[-0.04em]" : "text-[28px] tracking-[-0.02em] [font-stretch:75%]"}`}>{label}{on && <Eq paused={paused} />}</b>
              <span className={ns ? `ns-kick truncate ${colour ? "text-white/75!" : ""}` : "truncate text-[12px] font-semibold opacity-70"}>{busy ? t("nonstop.tuningIn") : subLabel}</span>
            </button>
          );
        })}
      </div>
      {stations.length > 0 && (
        <section className="grid gap-3">
          <div><h2 className="text-[20px] font-bold">{t("nonstop.yourStations")}</h2><p className="text-[13px] text-muted">{t("nonstop.yourStationsSub")}</p></div>
          <div className="grid grid-cols-4 gap-3 @max-[760px]:grid-cols-2">
            {stations.map((s) => (
              <button key={s.id} onClick={() => open({ name: "station", id: s.id })} onContextMenu={(e) => (e.preventDefault(), popup(removeAction(s)))} className={`press group flex items-center gap-3 rounded-xl p-2 text-left ${ns ? "hover:bg-(--ns-raise)" : "hover:bg-ink/[0.06]"}`}>
                {ns ? <span className="relative size-14 shrink-0 overflow-hidden rounded-md"><Bars name={s.id} colour={s.colour} from={`nonstop:${s.id}`} /></span> : <span style={{ background: `var(--color-${s.colour})` }} className="grid size-14 shrink-0 place-items-center rounded-lg"><Endless size={24} className="text-on-colour" /></span>}
                <span className="grid min-w-0"><b className="truncate text-[15px] font-semibold">{stationTitle(s.name, t)}</b><span className={`truncate text-[13px] ${ns && st?.id === s.id ? "text-(--ns-a)" : "text-muted"}`}>{st?.id === s.id ? t("nonstop.playing") : dialNew(s.dial, t)}</span></span>
              </button>
            ))}
          </div>
        </section>
      )}
      {found.length > 0 && (
        <section className="grid gap-3">
          <div><h2 className="text-[20px] font-bold">{t("nonstop.foundOnNonstop")}</h2><p className="text-[13px] text-muted">{t("nonstop.foundSub", { count: fmtNumber(found.length, undefined, lang) })}</p></div>
          <div className="grid grid-cols-3 gap-x-4 gap-y-1 @max-[760px]:grid-cols-2">
            {found.map((f, i) => {
              const stMatch = stations.find((s) => s.id === f.on);
              const stationLabel = stMatch ? stationTitle(stMatch.name, t) : t("nonstop.aStation");
              return (
                <button key={f.t.id} onDoubleClick={() => play(found.map((x) => x.t), i)} onContextMenu={(e) => (e.preventDefault(), trackMenu(f.t))} className={`flex items-center gap-3 rounded-lg p-1.5 text-left ${ns ? "hover:bg-(--ns-raise)" : "hover:bg-ink/[0.06]"}`}>
                  <img src={art(f.t.thumb, 96)} alt="" loading="lazy" className="size-10 shrink-0 rounded bg-disc object-cover" />
                  <span className="grid min-w-0"><b className="truncate text-[14px] font-semibold">{f.t.title}</b><span className="truncate text-[13px] text-muted"><Artists list={f.t.artists} /> · {t("nonstop.onStation", { station: stationLabel })}</span></span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
// A mood or station in Modern, as a mix on Home: its cover opens it, the button in the corner plays it, under it what it is.
function NsTile({ id, no, name, colour, sub, from, here, paused, onOpen, onPlay, onMenu }: { id: string; no: number; name: string; colour: string; sub: string; from?: string; here: boolean; paused: boolean; onOpen: () => void; onPlay: () => void; onMenu?: () => void }) {
  const t = useT();
  return (
    <div onContextMenu={onMenu && ((e) => (e.preventDefault(), onMenu()))} className="group relative grid content-start gap-2.5">
      <button onClick={onOpen} aria-label={t("nonstop.openName", { name })} className="hit" />
      <div className="pointer-events-none relative aspect-square overflow-hidden rounded-xl [&_.cover-name]:right-[28%] transition-[translate,box-shadow] duration-300 ease-(--ease-out) group-hover:-translate-y-1 group-hover:shadow-[0_18px_36px_-16px_rgb(0_0_0/0.4)]">
        <NsCover id={id} name={name} colour={colour} from={from} num={<span className="ns-num">{String(no + 1).padStart(2, "0")}</span>} />
        <button onClick={onPlay} aria-label={here && !paused ? t("nonstop.pauseName", { name }) : t("nonstop.playName", { name })} style={{ background: `var(--color-${colour})` }} className={`press pointer-events-auto absolute right-2.5 bottom-2.5 grid size-11 place-items-center rounded-full text-on-colour shadow-lg shadow-black/25 transition-[opacity,translate] duration-200 ease-(--ease-out) ${here ? "" : "translate-y-1 opacity-0"} group-hover:translate-y-0 group-hover:opacity-100 focus-visible:opacity-100`}>
          {here && !paused ? <Pause size={18} className="fill-current" /> : <Play size={18} className="ml-0.5 fill-current" />}
        </button>
      </div>
      <span className={`pointer-events-none flex min-w-0 items-center gap-2 text-[15px] leading-snug font-medium tracking-[-0.005em] ${here ? "text-(--ns-a)" : "text-ink/65"}`}>{here && <Eq paused={paused} />}<span className="truncate">{sub}</span></span>
    </div>
  );
}
// One station: its dial, what's up next (new to you marked), and the trail of how it got here.
export function StationPage({ id }: { id: string }) {
  const t = useT(), lang = useLang();
  const st = useNonstop((n) => n.stations.find((s) => s.id === id)), found = useNonstop((n) => n.found), key = `nonstop:${id}`, ns = useSettings((s) => s.look) === "nonchalant";
  const here = useStore((s) => s.source === key && s.index >= 0), queue = useStore((s) => s.queue), index = useStore((s) => s.index), paused = usePaused(), l = useLibrary();
  const [split, setSplit] = useState(false), [dial, setLocal] = useState<number>(), [over, setOver] = useState(false), [more, setMore] = useState(false), [all, setAll] = useState(false), timer = useRef<ReturnType<typeof setTimeout>>(undefined), trail = useRef<HTMLElement>(null);
  const recent = useHistory((s) => s.recent);
  // ponytail: reads up to 2000 recent plays for the trail; keep a per-station log if that gets slow
  const played = useAsync(() => { const got: PlayRow[] = []; let n = 0; return plays((p) => (p.from === key && got.push(p), ++n < 2000)).then(() => got.reverse()); }, [key, recent]).data ?? [];
  // Songs from a CSV come without covers: look the ones on screen up (deezer.ts covers).
  useEffect(() => void (st && coversFor([...(here ? queue.slice(index, index + (all ? 200 : 11)) : st.seeds), ...found.filter((f) => f.on === id).map((f) => f.t)], true)), [st, here, queue, index, all, found, id]);
  if (!st) return <div className="px-8 pt-14"><Empty title={t("nonstop.stationGone")} text={t("nonstop.stationGoneSub")} action={{ label: t("app.nonstop"), run: () => open({ name: "nonstop" }) }} /></div>;
  const stLabel = stationTitle(st.name, t);
  const d = dial ?? st.dial, up = here ? queue.slice(index) : st.seeds, at = here ? index : 0;
  const who = [...new Map(st.seeds.flatMap((trk) => trk.artists.slice(0, 1)).map((a) => [a.name, a])).values()].slice(0, 2);
  const artistList = new Intl.ListFormat(lang, { style: "long", type: "conjunction" }).format(who.map((a) => a.name));
  const turn = (v: number) => { setLocal(v); clearTimeout(timer.current); timer.current = setTimeout(() => (setDial(id, v), void restation(id), setLocal(undefined)), 400); };
  const keep = (trk: Track) => { if (!likedAs(trk, l.liked)) toggleLike(trk); moreLike(id, trk); };
  const steps = [...played.map((p) => ({ at: p.at, t: p.t })), ...st.notes.map((n) => ({ at: n.at, text: n.text }))].sort((a, b) => a.at - b.at).slice(-40);
  const liked = found.filter((f) => f.on === id).map((f) => f.t);
  // The Trail in legs: a change you made starts a new one, unless no song played since the last change.
  const legs: { label: string; at: number; songs: { at: number; t: Track }[] }[] = [];
  for (const s of steps) {
    if ("t" in s) (legs.at(-1) ?? (legs.push({ label: t("nonstop.noteStarted"), at: s.at, songs: [] }), legs[0])).songs.push({ at: s.at, t: s.t! });
    else { const label = noteLabel(s.text!, true, t), last = legs.at(-1); if (last && !last.songs.length) Object.assign(last, { label, at: s.at }); else legs.push({ label, at: s.at, songs: [] }); }
  }
  if (!legs.at(-1)?.songs.length) legs.pop();
  legs.reverse();
  const cap = all ? up.length : 10, clock = (ms: number) => fmtTime(ms, { hour: "2-digit", minute: "2-digit" }, lang);
  const row = (trk: Track, i: number) => {
    const cur = here && i === 0, k = at + i, fresh = !knownSong(trk);
    return (
      <div key={trk.id + i} draggable={split && fresh} onDragStart={(e) => (e.dataTransfer.setData("text/plain", trk.id), (e.dataTransfer.effectAllowed = "copy"))} onDoubleClick={() => (here ? jump(k) : play(up, i, key))} onContextMenu={(e) => (e.preventDefault(), trackMenu(trk))} className={`group grid h-14 grid-cols-[28px_40px_minmax(0,1fr)_auto_48px_32px] items-center gap-3 rounded-lg px-2 ${ns ? "hover:bg-(--ns-raise)" : "hover:bg-ink/[0.06]"} ${cur ? "text-(--ns-a,var(--color-brand-ink))" : ""}`}>
        <span className="text-center text-[13px] text-muted tabular-nums">{cur ? <Eq paused={paused} /> : here ? i : i + 1}</span>
        <Thumb t={trk} />
        <span className="grid min-w-0"><b className="truncate text-[15px] font-semibold">{trk.title}</b><span className="truncate text-[13px] text-muted"><Artists list={trk.artists} /></span></span>
        <span className="flex justify-end">
          {!cur && <button onClick={() => keep(trk)} title={t("nonstop.likeMoreHint")} className={`press hidden h-8 items-center gap-1.5 text-[13px] font-semibold group-hover:flex ${ns ? "px-2 text-(--ns-a)" : "rounded-lg bg-lime px-3 text-on-colour"}`}><Heart size={14} className="fill-current" />{t("nonstop.moreLikeThis")}</button>}
          {fresh && !split && <span className={`${ns ? "ns-kick text-(--ns-a)!" : "rounded-[3px] bg-lime px-1.5 py-px text-[10px] font-bold text-on-colour"} ${cur ? "" : "group-hover:hidden"}`}>{t("nonstop.newToYou")}</span>}
        </span>
        <span className="text-right text-[13px] text-muted tabular-nums">{trk.duration}</span>
        {here && !cur ? <button onClick={() => removeFromQueue(k)} aria-label={t("nonstop.notForMe")} title={t("nonstop.notForMe")} className="press grid size-8 place-items-center rounded-full text-muted opacity-0 group-hover:opacity-100 hover:text-ink"><X size={16} /></button> : <span />}
      </div>
    );
  };
  return (
    <div className={`@container animate-enter grid gap-8 px-8 pt-14 pb-10 ${ns ? "ns-page" : ""}`}>
      <header style={ns ? undefined : { background: `linear-gradient(to bottom, color-mix(in oklab, var(--color-${st.colour}) 55%, #000), color-mix(in oklab, var(--color-${st.colour}) 30%, #000))` }} className={`grid gap-6 ${ns ? "" : "overflow-hidden rounded-2xl px-8 pt-14 pb-6 text-white"}`}>
        <div className="flex items-end gap-6">
          {ns ? <span className="group relative size-46 shrink-0 overflow-hidden rounded-[10px] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08),0_12px_24px_-8px_rgb(0_0_0/0.3),0_40px_80px_-24px_rgb(0_0_0/0.55)] @max-[640px]:size-28"><NsCover id={st.id} name={stLabel} colour={st.colour} from={key} /></span> : <span style={{ background: `var(--color-${st.colour})` }} className="relative isolate grid size-46 shrink-0 place-items-center overflow-hidden rounded-[23%] shadow-[0_24px_48px_-16px_rgb(0_0_0/0.55)] @max-[640px]:size-28"><Mark size={120} className="fill-on-colour opacity-80" /></span>}
          <div className="grid min-w-0 gap-3 pb-1">
            <span className={`flex items-center gap-1.5 ${ns ? "ns-kick text-(--ns-a)!" : "text-[13px] font-semibold text-white/75"}`}><Endless size={16} />{t("app.nonstop")}</span>
            <h1 className={`truncate font-display leading-[0.9] font-extrabold tracking-[-0.04em] ${ns ? "py-1 text-[clamp(44px,6.4cqw,88px)]" : "text-[clamp(48px,9cqw,96px)] [font-stretch:75%]"}`}>{stLabel}</h1>
            <p className={`text-[13px] ${ns ? "text-muted" : "text-white/75"}`}>{who.length > 0 && <>{t("nonstop.fromPrefix")}<b className={`font-semibold ${ns ? "text-ink" : "text-white"}`}>{artistList}</b> · </>}{here ? t("nonstop.soFar", { songs: tc("song", index + 1, lang) }) : stationAbout(st.about, t)}{ns && <> · {dialNew(d, t)}</>}{!ns && steps.length > 0 && <> · <button onClick={() => trail.current?.scrollIntoView({ behavior: "smooth" })} className={`font-semibold hover:underline ${ns ? "text-(--ns-a)" : "text-white"}`}>{t("nonstop.seeTrail")}</button></>}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {ns ? <button onClick={() => (here ? toggle() : void playStation(id))} className="ns-go">{here && !paused ? <><Pause size={18} className="fill-current" />{t("common.pause")}</> : <><Play size={18} className="fill-current" />{t("common.play")}</>}</button> : <button onClick={() => (here ? toggle() : void playStation(id))} aria-label={here && !paused ? t("common.pause") : t("common.play")} className="press grid size-14 place-items-center rounded-full bg-white text-black">{here && !paused ? <Pause size={24} className="fill-current" /> : <Play size={24} className="ml-0.5 fill-current" />}</button>}
          <button onClick={() => popup([{ text: t("nonstop.removeStation"), icon: Trash2, action: () => warn(t("nonstop.removeStationAsk", { name: stLabel }), t("nonstop.remove"), () => (removeStation(id), back()), t("nonstop.removeStationDetail")) }])} aria-label={t("nonstop.more")} className={`press grid size-10 place-items-center ${ns ? "text-muted hover:text-ink" : "text-white/70 hover:text-white"}`}><Ellipsis size={24} /></button>
          {ns ? <span className="ml-auto"><Segments label={t("nonstop.howMuchNew")} tabs value={dialWord(d)} options={[["familiar", t("nonstop.familiar")], ["mix", t("nonstop.mix")], ["new", t("nonstop.new")]]} onPick={(v) => (setDial(id, DIALS[v]), void restation(id))} /></span> : <label className="ml-auto flex items-center gap-3 text-[12px] text-white/75">
            {t("nonstop.familiar")}
            <input type="range" min={0} max={100} value={Math.round(d * 100)} onChange={(e) => turn(+e.target.value / 100)} aria-label={t("nonstop.howMuchNew")} style={{ "--p": `${d * 100}%` } as CSSProperties} className="dial w-60 @max-[640px]:w-36" />
            {t("nonstop.new")}<b className="min-w-18 text-[13px] font-semibold text-lime">{dialNew(d, t)}</b>
          </label>}
        </div>
      </header>
      <section className="grid gap-2">
        <div className="flex items-center justify-between px-2">
          {ns ? <ShelfTitle title={here ? t("common.upNext") : t("nonstop.seeds")} big /> : <h2 className="text-[20px] font-bold">{here ? t("common.upNext") : t("nonstop.seeds")}</h2>}
          {here && ns && <Segments label={t("nonstop.view")} tabs value={split ? "split" : "list"} options={[["list", t("nonstop.list")], ["split", t("nonstop.split")]]} onPick={(v) => setSplit(v === "split")} />}
          {here && !ns && <div className="flex gap-1">{([[false, List, t("nonstop.list")], [true, Split, t("nonstop.splitLabel")]] as const).map(([v, Icon, label]) => <button key={label} onClick={() => setSplit(v)} aria-pressed={split === v} aria-label={label} title={label} className="press grid size-8 place-items-center rounded-lg text-muted hover:text-ink aria-pressed:bg-ink/[0.09] aria-pressed:text-ink"><Icon size={16} /></button>)}</div>}
        </div>
        {split && here ? (
          <div className="grid grid-cols-2 gap-4 @max-[760px]:grid-cols-1">
            {([[true, t("nonstop.yours")], [false, t("nonstop.newToYou")]] as const).map(([mine, title]) => {
              const list = up.map((trk, i) => [trk, i] as const).filter(([trk, i]) => i > 0 && knownSong(trk) === mine);
              return (
                <div key={title} onDragOver={mine ? (e) => (e.preventDefault(), setOver(true)) : undefined} onDragLeave={() => setOver(false)} onDrop={mine ? (e) => { setOver(false); const trk = up.find((x) => x.id === e.dataTransfer.getData("text/plain")); if (trk) keep(trk); } : undefined} className={`grid content-start gap-1 rounded-xl p-2 transition-colors ${dropZone(mine && over, ns)}`}>
                  <div className="flex items-baseline justify-between px-2 pt-1 pb-1"><b className={ns ? "ns-kick text-ink!" : "text-[15px]"}>{title}</b><span className="text-[12px] text-muted">{mine ? (over ? t("nonstop.likeMoreHint") : dialYours(d, t)) : dialNew(d, t)}</span></div>
                  {list.slice(0, cap / 2).map(([trk, i]) => row(trk, i))}
                </div>
              );
            })}
          </div>
        ) : up.slice(0, cap).map((trk, i) => row(trk, i))}
        {up.length > 10 && <button onClick={() => setAll(!all)} className={`justify-self-start px-2 ${ns ? "ns-ghost" : "text-[13px] font-semibold text-muted hover:text-ink"}`}>{all ? t("nonstop.showLess") : t("nonstop.showAll", { count: fmtNumber(up.length - (here ? 1 : 0), undefined, lang) })}</button>}
      </section>
      {ns && legs.length > 0 && (
        // Modern: the Trail as legs of a journey, newest on top. Each change you made starts a leg, and changes in a row with no songs between count as one.
        <section className="grid gap-4">
          <div className="flex items-baseline justify-between gap-4 px-2"><ShelfTitle title={t("nonstop.howItGotHere")} big /><span className="text-[13px] text-muted">{t("nonstop.clickCoverHint")}</span></div>
          <ol className="grid px-2">
            {(more ? legs : legs.slice(0, 3)).map((g, i, allLegs) => (
              <li key={g.at} className="grid grid-cols-[12px_minmax(0,1fr)] gap-x-5">
                <span className="relative flex justify-center pt-2.5">
                  <span className={`relative z-1 size-2.5 rounded-full ${i === 0 ? "bg-(--ns-a) shadow-[0_0_0_4px_color-mix(in_oklab,var(--ns-a)_25%,transparent)]" : "bg-(--ns-dim)"}`} />
                  {i < allLegs.length - 1 && <span className="absolute top-5 -bottom-2.5 w-px bg-(--ns-ring)" />}
                </span>
                <div className={`grid min-w-0 gap-3 ${i < allLegs.length - 1 ? "pb-8" : ""}`}>
                  <div className="flex flex-wrap items-baseline gap-x-3"><b className={`text-[22px] font-bold tracking-[-0.02em] ${i === 0 ? "text-(--ns-a)" : ""}`}>{g.label}</b><span className="text-[13px] text-muted tabular-nums">{tc("song", g.songs.length, lang)} · {(() => { const a = clock(g.songs[0].at), b = clock(g.songs.at(-1)!.at); return a === b ? a : t("nonstop.timeRange", { start: a, end: b }); })()}</span></div>
                  <div className="flex flex-wrap gap-2">
                    {g.songs.map((s) => (
                      <button key={s.at} onClick={() => fromSong(s.t)} title={`${s.t.title} · ${s.t.artists.map((a) => a.name).join(", ")}\n${t("nonstop.newStationFromHere")}`} className="press relative size-14 shrink-0 rounded-md transition-transform duration-150 ease-(--ease-out) hover:-translate-y-0.5">
                        <img src={art(s.t.thumb, 120)} alt={s.t.title} draggable={false} onError={(e) => s.t.thumb && e.currentTarget.src !== s.t.thumb && (e.currentTarget.src = s.t.thumb)} className="size-full rounded-md bg-disc object-cover" />
                        {!knownSong(s.t) && <span title={t("nonstop.newToYou")} className="absolute -top-1 -right-1 size-2.5 rounded-full bg-(--ns-a) shadow-[0_0_0_2px_var(--color-paper)]" />}
                      </button>
                    ))}
                  </div>
                </div>
              </li>
            ))}
          </ol>
          {legs.length > 3 && <button onClick={() => setMore(!more)} className="ns-ghost justify-self-start px-2">{more ? t("nonstop.showLess") : t("nonstop.showAll", { count: fmtNumber(legs.length, undefined, lang) })}</button>}
        </section>
      )}
      {!ns && steps.length > 0 && (
        <section ref={trail} className="grid gap-3">
          <div><h2 className="text-[20px] font-bold">{t("nonstop.trail")}</h2><p className="text-[13px] text-muted">{t("nonstop.trailSub", { name: stLabel })}</p></div>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {steps.map((s, i) => "t" in s ? (
              <button key={i} onClick={() => fromSong(s.t!)} title={t("nonstop.newStationFromHere")} className="press grid w-28 shrink-0 gap-1.5 text-left">
                <img src={art(s.t!.thumb, 200)} alt="" loading="lazy" className={`aspect-square w-full rounded-lg bg-disc object-cover ${!knownSong(s.t!) ? "shadow-[0_0_0_2px_var(--color-paper),0_0_0_4px_var(--ns-a,var(--color-lime))]" : ""}`} />
                <b className="truncate text-[13px] font-semibold">{s.t!.title}</b>
                <span className="text-[12px] text-muted tabular-nums">{clock(s.at)}</span>
              </button>
            ) : <span key={i} className="grid w-28 shrink-0 content-center justify-items-center gap-1 text-center text-[12px] font-semibold text-(--ns-a,var(--color-lilac-ink))"><Endless size={16} />{noteLabel(s.text!, false, t)}</span>)}
          </div>
        </section>
      )}
      {liked.length > 0 && <Section title={t("nonstop.likedOnStation")} run={() => open({ name: "nonstop" })}><TrackList tracks={liked} /></Section>}
    </div>
  );
}
