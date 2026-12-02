import { create as createStore } from "zustand";
import { type Track, art } from "../yt";
import { startStation, useSettings, useNonstop, usePlaying, useStore, usePaused, setDial, restation, makeStation, open, go, toggle, playStation, removeStation, play, unfind, plural, useLibrary, useHistory, type Play as PlayRow, plays, likedAs, toggleLike, moreLike, knownSong, jump, removeFromQueue, back } from "../store";
import { Play, Trash2, X, Pause, ChevronRight, Infinity as Endless, Heart, Ellipsis, List, Split } from "lucide-react";
import { Bars } from "../bars";
import { Mark } from "../mark";
import { useState, useRef, useEffect, type CSSProperties } from "react";
import { covers as coversFor } from "../deezer";
import { FUN, funAt, ShelfTitle, FOUR_ALL, Shelf, popup, warn, trackMenu, Thumb, Eq, NsCover, useAsync, Empty, Artists, dropZone, Section, TrackList } from "./core";
import { Segments } from "./settings";

// Nonstop: pick a mood and it plays until you stop it. The dial is how much of it is new to you.
const MOODS = [["Late night", "Slow and warm", "lilac", "late night slow songs"], ["Morning", "Light and easy", "butter", "easy morning acoustic songs"], ["Focus", "No words, no fuss", "sky", "instrumental focus music"], ["Run", "Fast, then faster", "tomato", "running workout songs"], ["Sunday", "Windows down", "lime", "sunday drive feel good songs"], ["Loud", "Turn it up", "bubblegum", "loud rock anthems"], ["Rain", "Grey and cosy", "cobalt", "rainy day cosy songs"]] as const;
const dialWord = (d: number) => (d < 0.17 ? "familiar" : d > 0.67 ? "new" : "mix");
const DIALS = { familiar: 0, mix: 1 / 3, new: 1 };
const dialSays = (d: number) => (d < 0.05 ? "All yours" : d > 0.95 ? "All new" : d <= 0.5 ? `1 in ${Math.round(1 / d)} new` : `${Math.round(1 / (1 - d)) - 1} in ${Math.round(1 / (1 - d))} new`);
// Starting one shows on the tile it came from until it plays.
const useTuning = createStore<{ name?: string }>(() => ({}));
const tuneTo = (name: string, run: () => Promise<unknown>) => (useTuning.setState({ name }), void run().finally(() => useTuning.setState({ name: undefined })));
const fromSong = (t: Track) => tuneTo(`From ${t.title}`, () => startStation(`From ${t.title}`, FUN[funAt(t.id)], `Songs like ${t.title}`, [t]));
export function NonstopPage() {
  const ns = useSettings((s) => s.look) === "nonchalant", { stations, found, dial } = useNonstop(), st = usePlaying(), tuning = useTuning((s) => s.name);
  const queue = useStore((s) => s.queue), index = useStore((s) => s.index), paused = usePaused(), now = queue[index];
  const pick = (w: keyof typeof DIALS) => { useNonstop.setState({ dial: DIALS[w] }); if (st) setDial(st.id, DIALS[w]), void restation(st.id); };
  // Modern: laid out as Your Mixes, a title then shelves of mix-sized covers; each station's dial lives on its own page.
  if (ns) return (
    <div className="@container animate-enter ns-page grid gap-8 px-8 pt-14 pb-10">
      <div className="ns-hero grid"><h1 className="text-display">Play <em>Nonstop</em></h1><p>Pick a mood. It plays until you stop it.</p></div>
      <section className="grid gap-4">
        <ShelfTitle title="Moods" count={MOODS.length + 1} />
        <div className={FOUR_ALL}>
          {[...MOODS, ["This song", now ? `Start from ${now.title}` : "Start from anything", now ? FUN[funAt(now.id)] : "lilac", ""] as const].map(([name, sub, colour, q], i) => {
            // This song stands for the song station playing, so opening it goes to that station, not a new one from whatever song it's on now.
            const on = q ? st?.name === name : !!st?.name.startsWith("From "), seeds = q || (now && [now]);
            const make = () => (q ? makeStation(name, colour, sub, q) : makeStation(`From ${now!.title}`, colour, `Songs like ${now!.title}`, [now!]));
            const onOpen = on ? () => open({ name: "station", id: st!.id }) : seeds ? () => tuneTo(name, () => make().then((id) => id && open({ name: "station", id }))) : () => go("search");
            const onPlay = on ? toggle : q ? () => tuneTo(name, () => startStation(name, colour, sub, q)) : now ? () => fromSong(now) : () => go("search");
            return <NsTile key={name} no={i} id={`mood-${name}`} name={name} colour={colour} sub={tuning === name || (!q && !!tuning?.startsWith("From ")) ? "Tuning in…" : on ? "Playing" : sub} here={on} paused={paused} onOpen={onOpen} onPlay={onPlay} />;
          })}
        </div>
      </section>
      {stations.length > 0 && <Shelf title="Your stations" count={stations.length} big>{(grid) => <div className={grid}>{stations.map((s, i) => (
        <NsTile key={s.id} no={i} id={s.id} from={`nonstop:${s.id}`} name={s.name} colour={s.colour} sub={st?.id === s.id ? "Playing" : s.about} here={st?.id === s.id} paused={paused} onOpen={() => open({ name: "station", id: s.id })} onPlay={st?.id === s.id ? toggle : () => void playStation(s.id)}
          onMenu={() => popup([{ text: "Play", icon: Play, action: () => void playStation(s.id) }, { item: "Separator" }, { text: "Remove Station", icon: Trash2, action: () => warn(`Remove ${s.name}?`, "Remove", () => removeStation(s.id), "Its dial, seeds and the songs found on it go.") }])} />
      ))}</div>}</Shelf>}
      {found.length > 0 && (
        <section className="grid gap-3">
          <ShelfTitle title="Found on Nonstop" count={found.length} />
          <div className="grid grid-cols-3 gap-x-4 gap-y-1 @max-[760px]:grid-cols-2">
            {found.map((f, i) => (
              <div key={f.t.id} onDoubleClick={() => play(found.map((x) => x.t), i)} onContextMenu={(e) => (e.preventDefault(), trackMenu(f.t, undefined, [{ text: "Remove from Found on Nonstop", icon: X, action: () => unfind(f.t.id) }]))} className="group flex items-center gap-3 rounded-lg p-1.5 text-left hover:bg-(--ns-raise)">
                <Thumb t={f.t} />
                <span className="grid min-w-0 flex-1"><b className="truncate text-[14px] font-semibold">{f.t.title}</b><span className="truncate text-[13px] text-muted">{f.t.artists.map((a) => a.name).join(", ")} · on {stations.find((s) => s.id === f.on)?.name ?? "a station"}</span></span>
                <button onClick={() => unfind(f.t.id)} aria-label={`Remove ${f.t.title} from Found on Nonstop`} title="Remove" className="press grid size-8 shrink-0 place-items-center rounded-full text-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-ink"><X size={16} /></button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
  return (
    <div className={`@container animate-enter grid gap-8 px-8 pt-14 pb-10 ${ns ? "ns-page" : ""}`}>
      <div className={ns ? "ns-hero grid" : "flex items-end justify-between gap-6"}>
        {ns ? <h1 className="text-display">Play <em>nonstop</em></h1> : <h1 className="text-display text-[clamp(56px,8cqw,80px)]!">Nonstop</h1>}
        {ns && <p>Pick a mood. It plays until you stop it.</p>}
        <div className={ns ? "ns-acts" : "mb-2"}><Segments label="How much is new" tabs value={dialWord(st?.dial ?? dial)} options={[["familiar", "Familiar"], ["mix", "Mix"], ["new", "New"]]} onPick={pick} /></div>
      </div>
      {st && (
        <div role="link" tabIndex={0} onClick={() => open({ name: "station", id: st.id })} onKeyDown={(e) => e.key === "Enter" && open({ name: "station", id: st.id })} style={ns ? undefined : { background: `var(--color-${st.colour})` }} className={`press group relative isolate grid h-52 cursor-pointer content-between overflow-hidden rounded-2xl px-8 py-6 ${ns ? "text-white shadow-[inset_0_0_0_1px_var(--ns-ring)] [text-shadow:0_1px_16px_rgb(0_0_0/0.5)]" : "text-on-colour"}`}>
          {ns ? <span className="absolute inset-0 -z-10"><Bars name={st.id} colour={st.colour} from={`nonstop:${st.id}`} /><span className="absolute inset-0 bg-linear-to-r from-black/60 to-transparent" /></span> : <Mark size={220} className="absolute -right-6 -bottom-16 -z-10 rotate-[-14deg] fill-on-colour opacity-15" />}
          <span className={ns ? "ns-kick text-white/70!" : "text-[13px] font-semibold opacity-70"}>Playing</span>
          <div className="grid gap-2"><h2 className={`font-display text-[clamp(40px,7cqw,64px)]! leading-[0.9]! font-extrabold ${ns ? "tracking-[-0.04em]!" : "tracking-[-0.03em] [font-stretch:75%]"}`}>{st.name}</h2><p className={ns ? "text-[13px] font-medium text-white/75" : "text-[13px] font-semibold opacity-75"}>{st.about} · {plural(index + 1, "song")} so far · {dialSays(st.dial)}</p></div>
          <button onClick={(e) => (e.stopPropagation(), toggle())} aria-label={paused ? "Play" : "Pause"} className={`press absolute bottom-6 right-8 grid size-14 place-items-center rounded-full ${ns ? "bg-(--ns-a) text-(--ns-on-a)" : "bg-on-colour text-white"}`}>{paused ? <Play size={24} className="ml-0.5 fill-current" /> : <Pause size={24} className="fill-current" />}</button>
          <span className="absolute top-6 right-8 grid justify-items-end gap-2"><span className="flex">{queue.slice(index + 1, index + 4).map((t, i) => <img key={i} src={art(t.thumb, 96)} alt="" className={`-ml-3 size-10 rounded-md bg-disc object-cover ${ns ? "shadow-[0_0_0_2px_#0b0b0c]" : "shadow-[0_0_0_2px_var(--color-on-colour)]"}`} />)}</span><span className={`flex items-center ${ns ? "ns-kick text-white/70!" : "text-[13px] font-semibold"}`}>Up next<ChevronRight size={14} /></span></span>
        </div>
      )}
      <div className="grid grid-cols-4 gap-3 @max-[640px]:grid-cols-2">
        {[...MOODS, ["This song", now ? `Start from ${now.title}` : "Start from anything", "", ""] as const].map(([name, sub, colour, q]) => {
          const on = q ? st?.name === name : !!st?.name.startsWith("From "), busy = tuning === name || (!colour && !!tuning?.startsWith("From "));
          return (
            <button key={name} onClick={() => (on ? open({ name: "station", id: st!.id }) : colour ? tuneTo(name, () => startStation(name, colour, sub, q)) : now ? fromSong(now) : go("search"))} style={colour && !ns ? { background: `var(--color-${colour})` } : undefined} className={`press group relative isolate grid h-24 content-between overflow-hidden rounded-2xl p-4 text-left ${ns ? (colour ? "text-white shadow-[inset_0_0_0_1px_var(--ns-ring)] [text-shadow:0_1px_12px_rgb(0_0_0/0.6)]" : "bg-(--ns-raise) shadow-[inset_0_0_0_1px_var(--ns-ring)]") : colour ? "text-on-colour" : "bg-ink/[0.07]"}`}>
              {ns ? colour && <span className="absolute inset-0 -z-10"><Bars name={`mood-${name}`} colour={colour} /></span> : <Mark size={112} className={`absolute -right-5 -bottom-6 -z-10 rotate-[-14deg] ${colour ? "fill-on-colour opacity-20" : "fill-ink opacity-10"}`} />}
              <b className={`flex items-center gap-2 font-display leading-none font-extrabold ${ns ? "text-[22px] tracking-[-0.04em]" : "text-[28px] tracking-[-0.02em] [font-stretch:75%]"}`}>{name}{on && <Eq paused={paused} />}</b>
              <span className={ns ? `ns-kick truncate ${colour ? "text-white/75!" : ""}` : "truncate text-[12px] font-semibold opacity-70"}>{busy ? "Tuning in…" : sub}</span>
            </button>
          );
        })}
      </div>
      {stations.length > 0 && (
        <section className="grid gap-3">
          <div><h2 className="text-[20px] font-bold">Your stations</h2><p className="text-[13px] text-muted">Every station you start is kept, with its dial and seeds.</p></div>
          <div className="grid grid-cols-4 gap-3 @max-[760px]:grid-cols-2">
            {stations.map((s) => (
              <button key={s.id} onClick={() => open({ name: "station", id: s.id })} onContextMenu={(e) => (e.preventDefault(), popup([{ text: "Play", icon: Play, action: () => void playStation(s.id) }, { item: "Separator" }, { text: "Remove Station", icon: Trash2, action: () => warn(`Remove ${s.name}?`, "Remove", () => removeStation(s.id), "Its dial, seeds and the songs found on it go.") }]))} className={`press group flex items-center gap-3 rounded-xl p-2 text-left ${ns ? "hover:bg-(--ns-raise)" : "hover:bg-ink/[0.06]"}`}>
                {ns ? <span className="relative size-14 shrink-0 overflow-hidden rounded-md"><Bars name={s.id} colour={s.colour} from={`nonstop:${s.id}`} /></span> : <span style={{ background: `var(--color-${s.colour})` }} className="grid size-14 shrink-0 place-items-center rounded-lg"><Endless size={24} className="text-on-colour" /></span>}
                <span className="grid min-w-0"><b className="truncate text-[15px] font-semibold">{s.name}</b><span className={`truncate text-[13px] ${ns && st?.id === s.id ? "text-(--ns-a)" : "text-muted"}`}>{st?.id === s.id ? "Playing" : dialSays(s.dial)}</span></span>
              </button>
            ))}
          </div>
        </section>
      )}
      {found.length > 0 && (
        <section className="grid gap-3">
          <div><h2 className="text-[20px] font-bold">Found on Nonstop</h2><p className="text-[13px] text-muted">New songs you liked on a station land here · {found.length} so far</p></div>
          <div className="grid grid-cols-3 gap-x-4 gap-y-1 @max-[760px]:grid-cols-2">
            {found.map((f, i) => (
              <button key={f.t.id} onDoubleClick={() => play(found.map((x) => x.t), i)} onContextMenu={(e) => (e.preventDefault(), trackMenu(f.t))} className={`flex items-center gap-3 rounded-lg p-1.5 text-left ${ns ? "hover:bg-(--ns-raise)" : "hover:bg-ink/[0.06]"}`}>
                <img src={art(f.t.thumb, 96)} alt="" loading="lazy" className="size-10 shrink-0 rounded bg-disc object-cover" />
                <span className="grid min-w-0"><b className="truncate text-[14px] font-semibold">{f.t.title}</b><span className="truncate text-[13px] text-muted">{f.t.artists.map((a) => a.name).join(", ")} · on {stations.find((s) => s.id === f.on)?.name ?? "a station"}</span></span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
// A mood or station in Modern, as a mix on Home: its cover opens it, the button in the corner plays it, under it what it is.
function NsTile({ id, no, name, colour, sub, from, here, paused, onOpen, onPlay, onMenu }: { id: string; no: number; name: string; colour: string; sub: string; from?: string; here: boolean; paused: boolean; onOpen: () => void; onPlay: () => void; onMenu?: () => void }) {
  return (
    <div onContextMenu={onMenu && ((e) => (e.preventDefault(), onMenu()))} className="group relative grid content-start gap-2.5">
      <button onClick={onOpen} aria-label={`Open ${name}`} className="hit" />
      <div className="pointer-events-none relative aspect-square overflow-hidden rounded-xl [&_.cover-name]:right-[28%] transition-[translate,box-shadow] duration-300 ease-(--ease-out) group-hover:-translate-y-1 group-hover:shadow-[0_18px_36px_-16px_rgb(0_0_0/0.4)]">
        <NsCover id={id} name={name} colour={colour} from={from} num={<span className="ns-num">{String(no + 1).padStart(2, "0")}</span>} />
        <button onClick={onPlay} aria-label={here && !paused ? `Pause ${name}` : `Play ${name}`} style={{ background: `var(--color-${colour})` }} className={`press pointer-events-auto absolute right-2.5 bottom-2.5 grid size-11 place-items-center rounded-full text-on-colour shadow-lg shadow-black/25 transition-[opacity,translate] duration-200 ease-(--ease-out) ${here ? "" : "translate-y-1 opacity-0"} group-hover:translate-y-0 group-hover:opacity-100 focus-visible:opacity-100`}>
          {here && !paused ? <Pause size={18} className="fill-current" /> : <Play size={18} className="ml-0.5 fill-current" />}
        </button>
      </div>
      <span className={`pointer-events-none flex min-w-0 items-center gap-2 text-[15px] leading-snug font-medium tracking-[-0.005em] ${here ? "text-(--ns-a)" : "text-ink/65"}`}>{here && <Eq paused={paused} />}<span className="truncate">{sub}</span></span>
    </div>
  );
}
// One station: its dial, what's up next (new to you marked), and the trail of how it got here.
export function StationPage({ id }: { id: string }) {
  const st = useNonstop((n) => n.stations.find((s) => s.id === id)), found = useNonstop((n) => n.found), key = `nonstop:${id}`, ns = useSettings((s) => s.look) === "nonchalant";
  const here = useStore((s) => s.source === key && s.index >= 0), queue = useStore((s) => s.queue), index = useStore((s) => s.index), paused = usePaused(), l = useLibrary();
  const [split, setSplit] = useState(false), [dial, setLocal] = useState<number>(), [over, setOver] = useState(false), [more, setMore] = useState(false), [all, setAll] = useState(false), timer = useRef<ReturnType<typeof setTimeout>>(undefined), trail = useRef<HTMLElement>(null);
  const recent = useHistory((s) => s.recent);
  // ponytail: reads up to 2000 recent plays for the trail; keep a per-station log if that gets slow
  const played = useAsync(() => { const got: PlayRow[] = []; let n = 0; return plays((p) => (p.from === key && got.push(p), ++n < 2000)).then(() => got.reverse()); }, [key, recent]).data ?? [];
  // Songs from a CSV come without covers: look the ones on screen up (deezer.ts covers).
  useEffect(() => void (st && coversFor([...(here ? queue.slice(index, index + (all ? 200 : 11)) : st.seeds), ...found.filter((f) => f.on === id).map((f) => f.t)], true)), [st, here, queue, index, all, found, id]);
  if (!st) return <div className="px-8 pt-14"><Empty title="This station's gone" text="Start another from Nonstop." action={{ label: "Nonstop", run: () => open({ name: "nonstop" }) }} /></div>;
  const d = dial ?? st.dial, up = here ? queue.slice(index) : st.seeds, at = here ? index : 0;
  const who = [...new Map(st.seeds.flatMap((t) => t.artists.slice(0, 1)).map((a) => [a.name, a])).values()].slice(0, 2);
  const turn = (v: number) => { setLocal(v); clearTimeout(timer.current); timer.current = setTimeout(() => (setDial(id, v), void restation(id), setLocal(undefined)), 400); };
  const keep = (t: Track) => { if (!likedAs(t, l.liked)) toggleLike(t); moreLike(id, t); };
  const steps = [...played.map((p) => ({ at: p.at, t: p.t })), ...st.notes.map((n) => ({ at: n.at, text: n.text }))].sort((a, b) => a.at - b.at).slice(-40);
  const liked = found.filter((f) => f.on === id).map((f) => f.t);
  // The Trail in legs: a change you made starts a new one, unless no song played since the last change.
  const legs: { label: string; at: number; songs: { at: number; t: Track }[] }[] = [];
  for (const s of steps) {
    if ("t" in s) (legs.at(-1) ?? (legs.push({ label: "Started", at: s.at, songs: [] }), legs[0])).songs.push({ at: s.at, t: s.t! });
    else { const label = s.text!.replace("Dial to more new", "More new").replace("Dial to more yours", "More of yours"), last = legs.at(-1); if (last && !last.songs.length) Object.assign(last, { label, at: s.at }); else legs.push({ label, at: s.at, songs: [] }); }
  }
  if (!legs.at(-1)?.songs.length) legs.pop();
  legs.reverse();
  const cap = all ? up.length : 10, clock = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const row = (t: Track, i: number) => {
    const cur = here && i === 0, k = at + i, fresh = !knownSong(t);
    return (
      <div key={t.id + i} draggable={split && fresh} onDragStart={(e) => (e.dataTransfer.setData("text/plain", t.id), (e.dataTransfer.effectAllowed = "copy"))} onDoubleClick={() => (here ? jump(k) : play(up, i, key))} onContextMenu={(e) => (e.preventDefault(), trackMenu(t))} className={`group grid h-14 grid-cols-[28px_40px_minmax(0,1fr)_auto_48px_32px] items-center gap-3 rounded-lg px-2 ${ns ? "hover:bg-(--ns-raise)" : "hover:bg-ink/[0.06]"} ${cur ? "text-(--ns-a,var(--color-brand-ink))" : ""}`}>
        <span className="text-center text-[13px] text-muted tabular-nums">{cur ? <Eq paused={paused} /> : here ? i : i + 1}</span>
        <Thumb t={t} />
        <span className="grid min-w-0"><b className="truncate text-[15px] font-semibold">{t.title}</b><span className="truncate text-[13px] text-muted"><Artists list={t.artists} /></span></span>
        <span className="flex justify-end">
          {!cur && <button onClick={() => keep(t)} title="Like it and play more like it" className={`press hidden h-8 items-center gap-1.5 text-[13px] font-semibold group-hover:flex ${ns ? "px-2 text-(--ns-a)" : "rounded-lg bg-lime px-3 text-on-colour"}`}><Heart size={14} className="fill-current" />More Like This</button>}
          {fresh && !split && <span className={`${ns ? "ns-kick text-(--ns-a)!" : "rounded-[3px] bg-lime px-1.5 py-px text-[10px] font-bold text-on-colour"} ${cur ? "" : "group-hover:hidden"}`}>New to you</span>}
        </span>
        <span className="text-right text-[13px] text-muted tabular-nums">{t.duration}</span>
        {here && !cur ? <button onClick={() => removeFromQueue(k)} aria-label="Not for Me" title="Not for Me" className="press grid size-8 place-items-center rounded-full text-muted opacity-0 group-hover:opacity-100 hover:text-ink"><X size={16} /></button> : <span />}
      </div>
    );
  };
  return (
    <div className={`@container animate-enter grid gap-8 px-8 pt-14 pb-10 ${ns ? "ns-page" : ""}`}>
      <header style={ns ? undefined : { background: `linear-gradient(to bottom, color-mix(in oklab, var(--color-${st.colour}) 55%, #000), color-mix(in oklab, var(--color-${st.colour}) 30%, #000))` }} className={`grid gap-6 ${ns ? "" : "overflow-hidden rounded-2xl px-8 pt-14 pb-6 text-white"}`}>
        <div className="flex items-end gap-6">
          {ns ? <span className="group relative size-46 shrink-0 overflow-hidden rounded-[10px] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08),0_12px_24px_-8px_rgb(0_0_0/0.3),0_40px_80px_-24px_rgb(0_0_0/0.55)] @max-[640px]:size-28"><NsCover id={st.id} name={st.name} colour={st.colour} from={key} /></span> : <span style={{ background: `var(--color-${st.colour})` }} className="relative isolate grid size-46 shrink-0 place-items-center overflow-hidden rounded-[23%] shadow-[0_24px_48px_-16px_rgb(0_0_0/0.55)] @max-[640px]:size-28"><Mark size={120} className="fill-on-colour opacity-80" /></span>}
          <div className="grid min-w-0 gap-3 pb-1">
            <span className={`flex items-center gap-1.5 ${ns ? "ns-kick text-(--ns-a)!" : "text-[13px] font-semibold text-white/75"}`}><Endless size={16} />Nonstop</span>
            <h1 className={`truncate font-display leading-[0.9] font-extrabold tracking-[-0.04em] ${ns ? "py-1 text-[clamp(44px,6.4cqw,88px)]" : "text-[clamp(48px,9cqw,96px)] [font-stretch:75%]"}`}>{st.name}</h1>
            <p className={`text-[13px] ${ns ? "text-muted" : "text-white/75"}`}>{who.length > 0 && <>From <b className={`font-semibold ${ns ? "text-ink" : "text-white"}`}>{who.map((a) => a.name).join(" and ")}</b> · </>}{here ? `${plural(index + 1, "song")} so far` : st.about}{ns && <> · {dialSays(d)}</>}{!ns && steps.length > 0 && <> · <button onClick={() => trail.current?.scrollIntoView({ behavior: "smooth" })} className={`font-semibold hover:underline ${ns ? "text-(--ns-a)" : "text-white"}`}>See the Trail</button></>}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {ns ? <button onClick={() => (here ? toggle() : void playStation(id))} className="ns-go">{here && !paused ? <><Pause size={18} className="fill-current" />Pause</> : <><Play size={18} className="fill-current" />Play</>}</button> : <button onClick={() => (here ? toggle() : void playStation(id))} aria-label={here && !paused ? "Pause" : "Play"} className="press grid size-14 place-items-center rounded-full bg-white text-black">{here && !paused ? <Pause size={24} className="fill-current" /> : <Play size={24} className="ml-0.5 fill-current" />}</button>}
          <button onClick={() => popup([{ text: "Remove Station", icon: Trash2, action: () => warn(`Remove ${st.name}?`, "Remove", () => (removeStation(id), back()), "Its dial, seeds and the songs found on it go.") }])} aria-label="More" className={`press grid size-10 place-items-center ${ns ? "text-muted hover:text-ink" : "text-white/70 hover:text-white"}`}><Ellipsis size={24} /></button>
          {ns ? <span className="ml-auto"><Segments label="How much is new" tabs value={dialWord(d)} options={[["familiar", "Familiar"], ["mix", "Mix"], ["new", "New"]]} onPick={(v) => (setDial(id, DIALS[v]), void restation(id))} /></span> : <label className="ml-auto flex items-center gap-3 text-[12px] text-white/75">
            Familiar
            <input type="range" min={0} max={100} value={Math.round(d * 100)} onChange={(e) => turn(+e.target.value / 100)} aria-label="How much is new" style={{ "--p": `${d * 100}%` } as CSSProperties} className="dial w-60 @max-[640px]:w-36" />
            New<b className="min-w-18 text-[13px] font-semibold text-lime">{dialSays(d)}</b>
          </label>}
        </div>
      </header>
      <section className="grid gap-2">
        <div className="flex items-center justify-between px-2">
          {ns ? <ShelfTitle title={here ? "Up next" : "Seeds"} big /> : <h2 className="text-[20px] font-bold">{here ? "Up next" : "Seeds"}</h2>}
          {here && ns && <Segments label="View" tabs value={split ? "split" : "list"} options={[["list", "List"], ["split", "Split"]]} onPick={(v) => setSplit(v === "split")} />}
          {here && !ns && <div className="flex gap-1">{([[false, List, "List"], [true, Split, "Split: yours and new"]] as const).map(([v, Icon, label]) => <button key={label} onClick={() => setSplit(v)} aria-pressed={split === v} aria-label={label} title={label} className="press grid size-8 place-items-center rounded-lg text-muted hover:text-ink aria-pressed:bg-ink/[0.09] aria-pressed:text-ink"><Icon size={16} /></button>)}</div>}
        </div>
        {split && here ? (
          <div className="grid grid-cols-2 gap-4 @max-[760px]:grid-cols-1">
            {([[true, "Yours"], [false, "New to you"]] as const).map(([mine, title]) => {
              const list = up.map((t, i) => [t, i] as const).filter(([t, i]) => i > 0 && knownSong(t) === mine);
              return (
                <div key={title} onDragOver={mine ? (e) => (e.preventDefault(), setOver(true)) : undefined} onDragLeave={() => setOver(false)} onDrop={mine ? (e) => { setOver(false); const t = up.find((x) => x.id === e.dataTransfer.getData("text/plain")); if (t) keep(t); } : undefined} className={`grid content-start gap-1 rounded-xl p-2 transition-colors ${dropZone(mine && over, ns)}`}>
                  <div className="flex items-baseline justify-between px-2 pt-1 pb-1"><b className={ns ? "ns-kick text-ink!" : "text-[15px]"}>{title}</b><span className="text-[12px] text-muted">{mine ? (over ? "Like it and play more like it" : dialSays(1 - d).replace(" new", "")) : dialSays(d)}</span></div>
                  {list.slice(0, cap / 2).map(([t, i]) => row(t, i))}
                </div>
              );
            })}
          </div>
        ) : up.slice(0, cap).map((t, i) => row(t, i))}
        {up.length > 10 && <button onClick={() => setAll(!all)} className={`justify-self-start px-2 ${ns ? "ns-ghost" : "text-[13px] font-semibold text-muted hover:text-ink"}`}>{all ? "Show less" : `Show all ${up.length - (here ? 1 : 0)}`}</button>}
      </section>
      {ns && legs.length > 0 && (
        // Modern: the Trail as legs of a journey, newest on top. Each change you made starts a leg, and changes in a row with no songs between count as one.
        <section className="grid gap-4">
          <div className="flex items-baseline justify-between gap-4 px-2"><ShelfTitle title="How it got here" big /><span className="text-[13px] text-muted">Click a cover to start a station from it</span></div>
          <ol className="grid px-2">
            {(more ? legs : legs.slice(0, 3)).map((g, i, all) => (
              <li key={g.at} className="grid grid-cols-[12px_minmax(0,1fr)] gap-x-5">
                <span className="relative flex justify-center pt-2.5">
                  <span className={`relative z-1 size-2.5 rounded-full ${i === 0 ? "bg-(--ns-a) shadow-[0_0_0_4px_color-mix(in_oklab,var(--ns-a)_25%,transparent)]" : "bg-(--ns-dim)"}`} />
                  {i < all.length - 1 && <span className="absolute top-5 -bottom-2.5 w-px bg-(--ns-ring)" />}
                </span>
                <div className={`grid min-w-0 gap-3 ${i < all.length - 1 ? "pb-8" : ""}`}>
                  <div className="flex flex-wrap items-baseline gap-x-3"><b className={`text-[22px] font-bold tracking-[-0.02em] ${i === 0 ? "text-(--ns-a)" : ""}`}>{g.label}</b><span className="text-[13px] text-muted tabular-nums">{plural(g.songs.length, "song")} · {[...new Set([clock(g.songs[0].at), clock(g.songs.at(-1)!.at)])].join(" to ")}</span></div>
                  <div className="flex flex-wrap gap-2">
                    {g.songs.map((s) => (
                      <button key={s.at} onClick={() => fromSong(s.t)} title={`${s.t.title} · ${s.t.artists.map((a) => a.name).join(", ")}\nNew Station from Here`} className="press relative size-14 shrink-0 rounded-md transition-transform duration-150 ease-(--ease-out) hover:-translate-y-0.5">
                        <img src={art(s.t.thumb, 120)} alt={s.t.title} draggable={false} onError={(e) => s.t.thumb && e.currentTarget.src !== s.t.thumb && (e.currentTarget.src = s.t.thumb)} className="size-full rounded-md bg-disc object-cover" />
                        {!knownSong(s.t) && <span title="New to you" className="absolute -top-1 -right-1 size-2.5 rounded-full bg-(--ns-a) shadow-[0_0_0_2px_var(--color-paper)]" />}
                      </button>
                    ))}
                  </div>
                </div>
              </li>
            ))}
          </ol>
          {legs.length > 3 && <button onClick={() => setMore(!more)} className="ns-ghost justify-self-start px-2">{more ? "Show less" : `Show all ${legs.length}`}</button>}
        </section>
      )}
      {!ns && steps.length > 0 && (
        <section ref={trail} className="grid gap-3">
          <div><h2 className="text-[20px] font-bold">Trail</h2><p className="text-[13px] text-muted">How {st.name} got here · click a song to start a new station from it</p></div>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {steps.map((s, i) => "t" in s ? (
              <button key={i} onClick={() => fromSong(s.t!)} title="New Station from Here" className="press grid w-28 shrink-0 gap-1.5 text-left">
                <img src={art(s.t!.thumb, 200)} alt="" loading="lazy" className={`aspect-square w-full rounded-lg bg-disc object-cover ${!knownSong(s.t!) ? "shadow-[0_0_0_2px_var(--color-paper),0_0_0_4px_var(--ns-a,var(--color-lime))]" : ""}`} />
                <b className="truncate text-[13px] font-semibold">{s.t!.title}</b>
                <span className="text-[12px] text-muted tabular-nums">{new Date(s.at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</span>
              </button>
            ) : <span key={i} className="grid w-28 shrink-0 content-center justify-items-center gap-1 text-center text-[12px] font-semibold text-(--ns-a,var(--color-lilac-ink))"><Endless size={16} />{s.text}</span>)}
          </div>
        </section>
      )}
      {liked.length > 0 && <Section title="Liked on this station" run={() => open({ name: "nonstop" })}><TrackList tracks={liked} /></Section>}
    </div>
  );
}
