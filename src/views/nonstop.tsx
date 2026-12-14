import { create as createStore } from "zustand";
import { type Track, art, searchKind } from "../yt";
import {
  NONSTOP_MOODS,
  NONSTOP_DIALS,
  dialMode,
  type DialMode,
  type StationNudge,
  stationMoodId,
  uniqueCoverThumbs,
  stationDisplayName,
  stationDisplayAbout,
  startStation,
  startRediscoverStation,
  stationFromArtist,
  useSettings,
  useNonstop,
  usePlaying,
  useStore,
  usePaused,
  setDial,
  setNudge,
  restation,
  open,
  toggle,
  playStation,
  removeStation,
  play,
  unfind,
  useLibrary,
  useHistory,
  plays,
  type Play as PlayRow,
  type Station,
  type StationNote,
  type TrailMoment,
  buildTrailTimeline,
  keepOnStation,
  addSeed,
  dismissOnStation,
  renameStation,
  refreshStation,
  stationFromSong,
  knownLibrarySong,
  isRediscoveredSong,
  jump,
  newPlaylist,
  useRooms,
  notify,
} from "../store";
import { sameSong } from "../import";
import {
  Play,
  Pause,
  Trash2,
  X,
  ChevronRight,
  Infinity as Endless,
  Heart,
  Ellipsis,
  List,
  Split,
  Plus,
  AudioLines,
  SlidersHorizontal,
  SkipForward,
  Search as SearchIcon,
  RefreshCw,
  PencilLine,
  GripVertical,
  ListPlus,
  RotateCcw,
  Disc3,
  Moon,
  Flame,
  type LucideIcon,
} from "lucide-react";
import { createPortal } from "react-dom";
import { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback, type CSSProperties, type ReactNode } from "react";
import { covers as coversFor } from "../deezer";
import { bars } from "../mark";
import { ShelfTitle, popup, warn, trackMenu, Thumb, Eq, useAsync, Empty, Artists, SongName, dropZone, usePageHue, GlassBar, CoverPlay } from "./core";
import { Modal } from "./dialogs";
import { Segments } from "./settings";
import { fmtNumber, fmtTime, tc, useLang, useT } from "../i18n";

const foldText = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const matchTrack = (t: Track, q: string) => foldText([t.title, t.album, ...(t.artists ?? []).map((a) => a.name)].join(" ")).includes(foldText(q));

type T = ReturnType<typeof useT>;
const modeLabel = (d: number, t: T) => {
  const m = dialMode(d);
  return t(m === "familiar" ? "nonstop.allMine" : m === "new" ? "nonstop.allNew" : "nonstop.mixed");
};

const nudgeLabel = (n: StationNudge, t: T) =>
  t(n === "slower" ? "nonstop.nudgeSlower" : n === "faster" ? "nonstop.nudgeFaster" : "nonstop.nudgeDeep");

function describeNote(note: StationNote, t: T): { icon: ReactNode; label: string } {
  if (note.kind === "dial") {
    const mode = note.dial !== undefined ? modeLabel(note.dial, t) : t(note.dir === "yours" ? "nonstop.allMine" : "nonstop.allNew");
    return { icon: <SlidersHorizontal size={12} />, label: t("nonstop.switchedTo", { mode }) };
  }
  if (note.kind === "nudge") {
    const v = note.nudge;
    if (!v) return { icon: <RotateCcw size={12} />, label: t("nonstop.noteNudgeClear") };
    const Icon = v === "slower" ? Moon : v === "faster" ? Flame : Disc3;
    return { icon: <Icon size={12} />, label: t("nonstop.noteNudge", { vibe: nudgeLabel(v, t) }) };
  }
  if (note.kind === "like") return { icon: <Heart size={12} className="fill-current" />, label: t("nonstop.noteLiked") };
  if (note.kind === "more") {
    return {
      icon: note.liked ? <Heart size={12} className="fill-current" /> : <AudioLines size={12} />,
      label: t(note.liked ? "nonstop.noteLikedAndSteered" : "nonstop.moreLikeTitle", { title: note.title ?? "" }),
    };
  }
  if (note.kind === "skip") return { icon: <SkipForward size={12} />, label: t("nonstop.noteSkipped", { count: note.count ?? 1 }) };
  if (note.kind === "dismiss") return { icon: <X size={12} />, label: t("nonstop.noteDismissed") };
  if (note.kind === "seed") return { icon: <Plus size={12} />, label: t("nonstop.noteAdded", { title: note.title ?? "" }) };
  const text = note.text ?? "";
  return { icon: <Endless size={12} />, label: text };
}

function stationThumbs(st: Station): string[] {
  if (stationMoodId(st)) return [];
  return uniqueCoverThumbs([...st.seeds, ...(st.trail?.map((p) => p.t) ?? [])], 4);
}

// Each mood's mark: the playing bars' six places, standing still in the mood's own shape until it plays and they move.
// Heights are parts of the bars' full height; Rain's drift off the line, like drops. A shade deeper on light paper, where butter and lime fade.
const MOOD_SHAPES: Record<string, { h: number[]; y?: number[] }> = {
  "Late night": { h: [0.62, 0.48, 0.38, 0.3, 0.24, 0.2] },
  Morning: { h: [0.22, 0.4, 0.54, 0.54, 0.4, 0.22] },
  Focus: { h: [0.4, 0.4, 0.4, 0.4, 0.4, 0.4] },
  Run: { h: [0.46, 0.68, 0.56, 0.82, 0.7, 1] },
  Sunday: { h: [0.4, 0.62, 0.56, 0.34, 0.42, 0.6] },
  Loud: { h: [0.34, 1, 0.48, 0.9, 0.28, 0.78] },
  Rain: { h: [0.3, 0.22, 0.34, 0.22, 0.3, 0.2], y: [-3, 2.5, -1, 3.5, -3, 1.5] },
};
const MoodMark = ({ id }: { id: string }) => {
  const { h, y } = MOOD_SHAPES[id];
  return <svg viewBox="0 0 16 16" width={16} height={16} aria-hidden fill="currentColor">{bars(16).map((b, i) => { const bh = Math.max(b.w, Math.round(h[i] * 14 * 2) / 2); return <rect key={i} x={b.x} y={Math.round(16 - bh + 2 * (y?.[i] ?? 0)) / 2} width={b.w} height={bh} rx={b.w / 2} />; })}</svg>;
};

// Clean cover art for a station: real album artwork (1 or 2×2) for song stations, flat typographic cover for mood stations.
function StationArt({ station, size = "md", className = "" }: { station: Station; size?: "sm" | "md" | "lg"; className?: string }) {
  const lang = useLang();
  const thumbs = stationThumbs(station);
  const px = size === "sm" ? 160 : size === "lg" ? 600 : 360;

  if (thumbs.length >= 4) {
    return (
      <div className={`grid size-full grid-cols-2 grid-rows-2 overflow-hidden bg-disc ${className}`}>
        {thumbs.map((src, i) => (
          <img key={src + i} src={art(src, Math.min(300, px))} alt="" className="size-full object-cover" />
        ))}
      </div>
    );
  }
  if (thumbs.length >= 1) {
    return <img src={art(thumbs[0], px)} alt="" className={`size-full bg-disc object-cover ${className}`} />;
  }
  if (size === "sm") {
    return (
      <div style={{ "--mc": `var(--color-${station.colour})` } as CSSProperties} className={`ns-mood-art grid size-full place-items-center overflow-hidden ${className}`}>
        <Endless size={20} strokeWidth={2.2} className="opacity-90" />
      </div>
    );
  }
  return (
    <div style={{ "--mc": `var(--color-${station.colour})` } as CSSProperties} className={`ns-mood-art flex size-full flex-col justify-between overflow-hidden ${size === "lg" ? "p-4" : "p-3"} ${className}`}>
      <Endless size={size === "lg" ? 20 : 16} strokeWidth={2.2} className="opacity-70" />
      <span className={`font-display font-extrabold leading-[1.02] tracking-[-0.03em] line-clamp-2 ${size === "lg" ? "text-[22px]" : "text-[16px]"}`}>
        {stationDisplayName(station.name, lang)}
      </span>
    </div>
  );
}

// Clean typographic 3-mode mix selector with a sliding underline indicator: All mine · Mixed · All new
function MixSwitch({ value, onChange, busy, onMast, ns }: { value: DialMode; onChange: (m: DialMode) => void; busy?: boolean; onMast?: boolean; ns?: boolean }) {
  const t = useT();
  const options: [DialMode, string][] = [
    ["familiar", t("nonstop.allMine")],
    ["mix", t("nonstop.mixed")],
    ["new", t("nonstop.allNew")],
  ];
  const box = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState<{ x: number; w: number }>();
  const [ready, setReady] = useState(false);
  const optKey = options.map(([, l]) => l).join("\0");

  useLayoutEffect(() => {
    const sync = () => {
      const el = box.current?.querySelector<HTMLElement>("[aria-checked=true]");
      if (el) setBar({ x: el.offsetLeft, w: el.offsetWidth });
    };
    sync();
    let raf = 0;
    if (!ready) raf = requestAnimationFrame(() => setReady(true));
    const ro = box.current ? new ResizeObserver(sync) : undefined;
    if (ro && box.current) ro.observe(box.current);
    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
    };
  }, [value, optKey, busy]);

  const mast = !!onMast && !ns;
  return (
    <div
      ref={box}
      role="radiogroup"
      aria-label={t("nonstop.howMuchNew")}
      className={`relative inline-flex items-center gap-6 border-b ${mast ? "border-white/15" : ns ? "border-(--ns-ring)" : "border-ink/10"}`}
    >
      {bar && (
        <span
          aria-hidden
          style={{ width: bar.w, transform: `translateX(${bar.x}px)` }}
          className={`pointer-events-none absolute -bottom-px left-0 h-[2.5px] rounded-full ${ready ? "transition-[transform,width] duration-250 ease-(--ease-out)" : ""} ${mast ? "bg-white" : "bg-(--ns-a,var(--color-accent))"}`}
        />
      )}
      {options.map(([k, label]) => {
        const active = value === k;
        return (
          <button
            key={k}
            role="radio"
            aria-checked={active}
            onClick={() => onChange(k)}
            className={`relative flex items-center gap-1.5 pb-2 text-[14px] font-semibold transition-colors ${
              active
                ? mast
                  ? "text-white"
                  : "text-ink"
                : mast
                  ? "text-white/60 hover:text-white"
                  : "text-muted hover:text-ink"
            }`}
          >
            <span>{label}</span>
            {active && busy && <span className="size-1.5 animate-pulse rounded-full bg-current" />}
          </button>
        );
      })}
    </div>
  );
}

// Tracks which mood tile or quick starter is currently tuning in.
const useTuning = createStore<{ name?: string }>(() => ({}));
const tuneTo = (name: string, run: () => Promise<unknown>) => (useTuning.setState({ name }), void run().finally(() => useTuning.setState({ name: undefined })));

export function NonstopPage() {
  const t = useT(), lang = useLang();
  const ns = useSettings((s) => s.look) === "nonchalant";
  const l = useLibrary();
  const { stations, found, dial, updating } = useNonstop(), st = usePlaying(), tuning = useTuning((s) => s.name);
  const queue = useStore((s) => s.queue), index = useStore((s) => s.index), paused = usePaused(), now = queue[index];
  const [pickingSong, setPickingSong] = useState(false);
  const [renaming, setRenaming] = useState<Station>();

  const orderedStations = useMemo(() => [...stations].sort((a, b) => b.at - a.at), [stations]);
  const otherStations = useMemo(() => orderedStations.filter((s) => s.id !== st?.id), [orderedStations, st?.id]);

  // Quick personal starters: Rediscover + up to 3 top artists from the user's library.
  const hasLibrary = useMemo(() => l.liked.some((x) => !x.file && !x.local) || l.playlists.some((p) => p.tracks.some((x) => !x.file && !x.local)), [l]);
  const topArtists = useMemo(() => {
    const counts = new Map<string, number>();
    for (const trk of [...l.liked, ...l.playlists.flatMap((p) => p.tracks)]) {
      if (trk.file || trk.local) continue;
      for (const a of trk.artists) counts.set(a.name, (counts.get(a.name) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name)
      .slice(0, 3);
  }, [l]);

  const pickMode = (w: DialMode) => {
    const val = NONSTOP_DIALS[w];
    useNonstop.setState({ dial: val });
    if (st) setDial(st.id, val), void restation(st.id);
  };

  const stationMenu = (s: Station) => {
    const label = stationDisplayName(s.name, lang);
    const active = st?.id === s.id;
    return [
      { text: t(active && !paused ? "common.pause" : "common.play"), icon: active && !paused ? Pause : Play, action: () => (active ? toggle() : void playStation(s.id)) },
      { text: t("nonstop.openName", { name: label }), icon: Endless, action: () => open({ name: "station", id: s.id }) },
      {
        text: t("nonstop.saveAsPlaylist"),
        icon: ListPlus,
        action: () => {
          const tracks = [...(s.trail?.map((x) => x.t) ?? []), ...s.seeds].filter((trk, i, a) => a.findIndex((x) => sameSong(x, trk)) === i);
          if (tracks.length) newPlaylist(tracks, undefined, label, undefined, undefined, { colour: s.colour });
        },
      },
      { text: t("nonstop.renameStation"), icon: PencilLine, action: () => setRenaming(s) },
      { item: "Separator" as const },
      { text: t("nonstop.removeStation"), icon: Trash2, action: () => warn(t("nonstop.removeStationAsk", { name: label }), t("nonstop.remove"), () => removeStation(s.id), t("nonstop.removeStationDetail")) },
    ];
  };

  const stName = st ? stationDisplayName(st.name, lang) : "";
  const activeMood = st ? stationMoodId(st) : undefined;

  return (
    <div className={`@container animate-enter grid gap-9 px-8 pt-14 pb-12 ${ns ? "ns-page" : ""}`}>
      {/* Header + 3-mode switch */}
      <div className={ns ? "ns-hero grid items-end" : "flex flex-wrap items-end justify-between gap-6"}>
        {ns ? (
          <>
            <h1 className="text-display">{t("nonstop.heroBefore")}<em>{t("nonstop.heroEm")}</em></h1>
            <p>{t("nonstop.heroSub")}</p>
          </>
        ) : (
          <div>
            <h1 className="text-display text-[clamp(56px,8cqw,80px)]!">{t("app.nonstop")}</h1>
            <p className="mt-1.5 text-[14px] text-muted">{t("nonstop.heroSub")}</p>
          </div>
        )}
        <div className={ns ? "ns-acts" : "mb-1"}>
          <MixSwitch
            value={dialMode(st?.dial ?? dial)}
            onChange={pickMode}
            busy={!!st && updating === st.id}
            ns={ns}
          />
        </div>
      </div>

      {/* Compact Active Playing Strip — the one live Now Playing surface on this page */}
      {st && (
        <div
          role="link"
          tabIndex={0}
          onClick={() => open({ name: "station", id: st.id })}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), open({ name: "station", id: st.id }))}
          style={{ "--mc": `var(--color-${st.colour})` } as CSSProperties}
          className="ns-mood-card press group flex cursor-pointer items-center gap-4 rounded-2xl px-4 py-3.5"
          data-active="true"
        >
          <div className="size-16 shrink-0 overflow-hidden rounded-xl shadow-md">
            <StationArt station={st} size="sm" />
          </div>
          <div className="grid min-w-0 flex-1 gap-1">
            <h2 className="flex items-center gap-2 font-display text-[22px] leading-tight font-extrabold tracking-[-0.025em]">
              <Eq paused={paused} />
              <span className="truncate">{stName}</span>
            </h2>
            <p className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted">
              {now ? (
                <>
                  <span className="truncate font-medium text-ink/85">{now.title}</span>
                  <span className="truncate">· {now.artists.map((a) => a.name).join(", ")}</span>
                  {now.fresh && (
                    <span className="shrink-0 rounded-full bg-(--ns-a,var(--color-accent))/15 px-1.5 py-px text-[10.5px] font-semibold text-(--ns-a,var(--color-accent))">
                      {t("nonstop.newToYou")}
                    </span>
                  )}
                  <span className="shrink-0">· {tc("song", index + 1, lang)}</span>
                </>
              ) : (
                <span className="truncate">{stationDisplayAbout(st.about, lang)}</span>
              )}
            </p>
          </div>
          {queue.slice(index + 1, index + 4).length > 0 && (
            <div className="hidden items-center gap-2.5 sm:flex">
              <span className="flex -space-x-2">
                {queue.slice(index + 1, index + 4).map((trk, i) => (
                  <img
                    key={trk.id + i}
                    src={art(trk.thumb, 80)}
                    alt=""
                    className="size-8 rounded-md bg-disc object-cover ring-2 ring-paper"
                  />
                ))}
              </span>
              <span className="flex items-center gap-0.5 text-[12.5px] font-semibold text-muted group-hover:text-ink">
                {t("common.upNext")}
                <ChevronRight size={14} />
              </span>
            </div>
          )}
          <button
            onClick={(e) => (e.stopPropagation(), toggle())}
            aria-label={paused ? t("common.play") : t("common.pause")}
            className={`press grid size-11 shrink-0 place-items-center rounded-full shadow-sm ${ns ? "bg-(--ns-a) text-(--ns-on-a)" : "bg-accent text-paper"}`}
          >
            {paused ? <Play size={18} className="ml-0.5 fill-current" /> : <Pause size={18} className="fill-current" />}
          </button>
        </div>
      )}

      {/* Calm 4×2 Mood Grid + "From a song…" */}
      <section className="grid gap-3.5">
        <ShelfTitle title={t("nonstop.moods")} count={NONSTOP_MOODS.length + 1} />
        <div className="grid grid-cols-4 gap-3 @max-[760px]:grid-cols-2">
          {NONSTOP_MOODS.map((m) => {
            const label = t(m.nameKey), subLabel = t(m.subKey);
            const on = activeMood === m.id;
            const busy = tuning === m.id;
            const onClick = () => {
              if (on && st) return open({ name: "station", id: st.id });
              tuneTo(m.id, () => startStation(m.id, m.colour, m.subEn, m.query, m.id));
            };
            const onContext = (e: React.MouseEvent) => {
              e.preventDefault();
              const existing = stations.find((s) => stationMoodId(s) === m.id);
              popup([
                { text: t(on && !paused ? "common.pause" : "common.play"), icon: on && !paused ? Pause : Play, action: () => (on ? toggle() : tuneTo(m.id, () => startStation(m.id, m.colour, m.subEn, m.query, m.id))) },
                ...(existing ? [{ text: t("nonstop.openName", { name: label }), icon: Endless, action: () => open({ name: "station", id: existing.id }) }] : []),
              ]);
            };
            return (
              <button
                key={m.id}
                onClick={onClick}
                onContextMenu={onContext}
                data-active={on || undefined}
                style={{ "--mc": `var(--color-${m.colour})` } as CSSProperties}
                className="ns-mood-card press flex h-[88px] flex-col justify-between rounded-xl px-4 py-3.5 text-left"
              >
                <div className="flex h-5 items-center">
                  {on ? (
                    <span style={{ color: `var(--color-${m.colour})` }}><Eq paused={paused} /></span>
                  ) : (
                    <span style={{ color: `light-dark(color-mix(in oklab, var(--color-${m.colour}) 78%, #000), var(--color-${m.colour}))` }}><MoodMark id={m.id} /></span>
                  )}
                </div>
                <div className="grid min-w-0 gap-0.5">
                  <b className="truncate font-display text-[17.5px] leading-tight font-extrabold tracking-[-0.02em]">{label}</b>
                  <span className="truncate text-[12.5px] font-medium text-muted">
                    {busy ? t("nonstop.tuningIn") : subLabel}
                  </span>
                </div>
              </button>
            );
          })}

          {/* 8th card: "From a song…" */}
          <button
            onClick={() => setPickingSong(true)}
            style={{ "--mc": "var(--color-accent)" } as CSSProperties}
            className="ns-mood-card press flex h-[88px] flex-col justify-between rounded-xl px-4 py-3.5 text-left"
          >
            <div className="flex h-5 items-center">
              {now?.thumb ? (
                <img src={art(now.thumb, 64)} alt="" className="size-5 rounded-[4px] bg-disc object-cover" />
              ) : (
                <Plus size={15} className="text-muted" />
              )}
            </div>
            <div className="grid min-w-0 gap-0.5">
              <b className="truncate font-display text-[17.5px] leading-tight font-extrabold tracking-[-0.02em]">{t("nonstop.fromASong")}</b>
              <span className="truncate text-[12.5px] font-medium text-muted">
                {now ? t("nonstop.startFromTitle", { title: now.title }) : t("nonstop.startFromAnything")}
              </span>
            </div>
          </button>
        </div>

        {/* Quick Personal Starters: Rediscover + Top Library Artists */}
        {hasLibrary && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="mr-1 text-[12px] font-semibold text-muted">{t("nonstop.fromYourLibrary")}</span>
            <button
              onClick={() => (st?.name === "Rediscover" ? open({ name: "station", id: st.id }) : tuneTo("Rediscover", () => startRediscoverStation(false)))}
              className={`press inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold transition-colors ${
                st?.name === "Rediscover"
                  ? "bg-(--ns-a,var(--color-accent))/15 text-(--ns-a,var(--color-accent)) ring-1 ring-(--ns-a,var(--color-accent))/35"
                  : ns
                    ? "bg-(--ns-raise) text-ink ring-1 ring-(--ns-ring) hover:bg-ink/[0.09]"
                    : "bg-ink/[0.06] text-ink hover:bg-ink/[0.11]"
              }`}
            >
              <RotateCcw size={13} />
              <span>{tuning === "Rediscover" ? t("nonstop.tuningIn") : t("nonstop.rediscover")}</span>
            </button>
            {topArtists.map((artist) => {
              const active = st?.name === `From ${artist}`;
              return (
                <button
                  key={artist}
                  onClick={() => (active && st ? open({ name: "station", id: st.id }) : tuneTo(artist, () => stationFromArtist(artist, true)))}
                  className={`press inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-semibold transition-colors ${
                    active
                      ? "bg-(--ns-a,var(--color-accent))/15 text-(--ns-a,var(--color-accent)) ring-1 ring-(--ns-a,var(--color-accent))/35"
                      : ns
                        ? "bg-(--ns-raise) text-muted ring-1 ring-(--ns-ring) hover:text-ink"
                        : "bg-ink/[0.05] text-muted hover:bg-ink/[0.1] hover:text-ink"
                  }`}
                >
                  <Endless size={12} />
                  <span>{tuning === artist ? t("nonstop.tuningIn") : artist}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Your Stations shelf (excludes currently featured playing station to avoid repetition) */}
      {otherStations.length > 0 && (
        <section className="grid gap-4">
          <ShelfTitle title={t("nonstop.yourStations")} count={otherStations.length} />
          <div className="grid grid-cols-4 gap-5 @max-[860px]:grid-cols-2">
            {otherStations.map((s) => {
              const label = stationDisplayName(s.name, lang);
              return (
                <div
                  key={s.id}
                  onContextMenu={(e) => (e.preventDefault(), popup(stationMenu(s)))}
                  className="group relative grid content-start gap-2.5"
                >
                  <button onClick={() => open({ name: "station", id: s.id })} aria-label={t("nonstop.openName", { name: label })} className="hit" />
                  <div className="pointer-events-none relative aspect-square overflow-hidden rounded-xl shadow-sm transition-[translate,box-shadow] duration-300 ease-(--ease-out) group-hover:-translate-y-1 group-hover:shadow-[0_18px_36px_-16px_rgb(0_0_0/0.4)]">
                    <StationArt station={s} size="md" />
                    <button
                      onClick={(e) => (e.stopPropagation(), void playStation(s.id))}
                      aria-label={t("nonstop.playName", { name: label })}
                      className={`press pointer-events-auto absolute right-2.5 bottom-2.5 grid size-11 translate-y-1 place-items-center rounded-full opacity-0 shadow-lg shadow-black/25 transition-[opacity,translate] duration-200 ease-(--ease-out) group-hover:translate-y-0 group-hover:opacity-100 focus-visible:opacity-100 ${ns ? "bg-(--ns-a) text-(--ns-on-a)" : "bg-accent text-paper"}`}
                    >
                      <Play size={18} className="ml-0.5 fill-current" />
                    </button>
                  </div>
                  <div className="pointer-events-none grid gap-0.5">
                    <b className="truncate text-[15px] font-semibold">{label}</b>
                    <span className="truncate text-[13px] text-muted">{modeLabel(s.dial, t)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Found on Nonstop */}
      {found.length > 0 && (
        <section className="grid gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <ShelfTitle title={t("nonstop.foundOnNonstop")} count={found.length} />
              <p className="mt-1 text-[13px] text-muted">{t("nonstop.foundSub", { count: fmtNumber(found.length, undefined, lang) })}</p>
            </div>
            <button
              onClick={() => newPlaylist(found.map((f) => f.t), undefined, t("nonstop.foundOnNonstop"), undefined, undefined, { colour: "lime" })}
              className={ns ? "ns-ghost" : "press flex h-9 items-center gap-1.5 rounded-full bg-ink/[0.08] px-3.5 text-[13px] font-semibold hover:bg-ink/[0.13]"}
            >
              <ListPlus size={15} />
              {t("nonstop.saveAsPlaylist")}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-x-4 gap-y-1 @max-[860px]:grid-cols-2">
            {found.map((f, i) => {
              const stMatch = stations.find((s) => s.id === f.on);
              const stationLabel = stMatch ? stationDisplayName(stMatch.name, lang) : t("nonstop.aStation");
              return (
                <div
                  key={f.t.id}
                  onDoubleClick={() => play(found.map((x) => x.t), i)}
                  onContextMenu={(e) => (e.preventDefault(), trackMenu(f.t, undefined, [{ text: t("nonstop.removeFromFound"), icon: X, action: () => unfind(f.t.id) }]))}
                  className={`group flex items-center gap-3 rounded-lg p-1.5 text-left transition-colors ${ns ? "hover:bg-(--ns-raise)" : "hover:bg-ink/[0.06]"}`}
                >
                  <button onClick={() => play(found.map((x) => x.t), i)} aria-label={t("np.playSong", { title: f.t.title })} className="relative shrink-0 rounded">
                    <Thumb t={f.t} />
                    <CoverPlay />
                  </button>
                  <span className="grid min-w-0 flex-1">
                    <b className="truncate text-[14px] font-semibold"><SongName t={f.t} /></b>
                    <span className="truncate text-[13px] text-muted"><Artists list={f.t.artists} /> · {t("nonstop.onStation", { station: stationLabel })}</span>
                  </span>
                  <button
                    onClick={() => unfind(f.t.id)}
                    aria-label={t("nonstop.removeTitleFromFound", { title: f.t.title })}
                    title={t("nonstop.remove")}
                    className="press grid size-8 shrink-0 place-items-center rounded-full text-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-ink"
                  >
                    <X size={16} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {pickingSong && (
        <TrackSearchModal
          title={t("nonstop.pickSongTitle")}
          placeholder={t("nonstop.pickSongPlaceholder")}
          topAction={now ? { label: t("nonstop.startFromPlaying"), track: now, run: () => void stationFromSong(now, true) } : undefined}
          onPick={(trk) => {
            setPickingSong(false);
            void stationFromSong(trk, true);
          }}
          onClose={() => setPickingSong(false)}
        />
      )}

      {renaming && (
        <RenameStationModal
          station={renaming}
          label={stationDisplayName(renaming.name, lang)}
          onSave={(name) => (renameStation(renaming.id, name), setRenaming(undefined))}
          onClose={() => setRenaming(undefined)}
        />
      )}
    </div>
  );
}

type TrailRow =
  | { kind: "note"; key: string; note: StationNote }
  | { kind: "song"; key: string; moment: TrailMoment };

// One station: clean cover & 3-mode mix, Up Next (List / Split) with Vibe Nudges, and vertical story Trail.
export function StationPage({ id }: { id: string }) {
  const t = useT(), lang = useLang();
  const st = useNonstop((n) => n.stations.find((s) => s.id === id));
  const found = useNonstop((n) => n.found);
  const updating = useNonstop((n) => n.updating === id);
  const key = `nonstop:${id}`;
  const ns = useSettings((s) => s.look) === "nonchalant";
  const here = useStore((s) => s.source === key && s.index >= 0);
  const queue = useStore((s) => s.queue), index = useStore((s) => s.index), paused = usePaused();
  const recent = useHistory((s) => s.recent);

  const [split, setSplit] = useState(false);
  const [all, setAll] = useState(false);
  const [showEarlier, setShowEarlier] = useState(false);
  const [steering, setSteering] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [drag, setDrag] = useState<{ trk: Track; x: number; y: number; dx: number; dy: number; w: number; over: boolean }>();

  const yoursRef = useRef<HTMLDivElement>(null);
  const playWatchRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const isMoodStation = st ? !!stationMoodId(st) : false;
  const seedThumb = st && !isMoodStation ? st.seeds.find((x) => x.thumb)?.thumb ?? st.trail?.[0]?.t.thumb : undefined;
  const hued = usePageHue(seedThumb ? art(seedThumb, 120) : undefined, seedThumb || !st ? undefined : `var(--color-${st.colour})`);
  const setPageRef = useCallback(
    (el: HTMLDivElement | null) => {
      rootRef.current = el;
      hued(el);
    },
    [hued],
  );

  // Keep the user's scroll position when the active track or trail advances.
  const scrollSnap = useRef({ top: 0 });
  const trackSig = `${id}:${index}:${st?.trail?.length ?? 0}`;
  const lastSig = useRef(trackSig);
  if (trackSig !== lastSig.current) {
    const scroller = rootRef.current?.closest<HTMLElement>(".overflow-y-auto");
    if (scroller) scrollSnap.current = { top: scroller.scrollTop };
    lastSig.current = trackSig;
  }
  useLayoutEffect(() => {
    const { top } = scrollSnap.current;
    if (top <= 0) return;
    const scroller = rootRef.current?.closest<HTMLElement>(".overflow-y-auto");
    if (!scroller) return;
    if (Math.abs(scroller.scrollTop - top) > 4) scroller.scrollTop = top;
    const raf = requestAnimationFrame(() => {
      if (scroller.scrollTop < 8 && top > 40) scroller.scrollTop = top;
    });
    return () => cancelAnimationFrame(raf);
  }, [trackSig]);

  useEffect(() => {
    if (!ns || !st) return;
    if (seedThumb) {
      useRooms.setState({ [st.id]: art(seedThumb, 300)! });
    } else {
      useRooms.setState({ [st.id]: undefined as unknown as string });
    }
  }, [ns, st?.id, seedThumb]);

  // Fallback for stations with IDB plays logged before st.trail existed
  const legacyPlayed = useAsync<PlayRow[]>(() => {
    if (!st || (st.trail && st.trail.length > 0)) return Promise.resolve([] as PlayRow[]);
    const got: PlayRow[] = [];
    let n = 0;
    return plays((p) => (p.from === key && got.push(p), ++n < 1500)).then(() => got.reverse());
  }, [key, recent, st?.trail?.length]).data ?? [];

  const moments = useMemo(() => {
    if (!st) return [];
    const base = st.trail?.length ? st.trail : legacyPlayed.map((p) => ({ at: p.at, t: p.t }));
    const curTrack = here ? queue[index] : undefined;
    return buildTrailTimeline(base, st.notes, curTrack);
  }, [st?.trail, st?.notes, legacyPlayed, here, queue, index]);

  // Look up missing or compilation covers for tracks shown on screen (including Trail)
  useEffect(() => {
    if (!st) return;
    const shown = here ? queue.slice(index, index + (all ? 200 : 12)) : st.seeds;
    const likedHere = found.filter((f) => f.on === id).map((f) => f.t);
    void coversFor([...shown, ...likedHere, ...moments.map((m) => m.t)], true);
  }, [st, here, queue, index, all, found, id, moments]);

  if (!st) {
    return (
      <div className="px-8 pt-14">
        <Empty title={t("nonstop.stationGone")} text={t("nonstop.stationGoneSub")} action={{ label: t("app.nonstop"), run: () => open({ name: "nonstop" }) }} />
      </div>
    );
  }

  const stLabel = stationDisplayName(st.name, lang);
  const mode = dialMode(st.dial);
  const up = here ? queue.slice(index) : st.seeds;
  const nowTrack = here ? queue[index] : undefined;
  const at = here ? index : 0;
  const who = [...new Map(st.seeds.flatMap((trk) => trk.artists.slice(0, 1)).map((a) => [a.name, a])).values()].slice(0, 3);
  const artistList = new Intl.ListFormat(lang, { style: "long", type: "conjunction" }).format(who.map((a) => a.name));

  const switchMode = (m: DialMode) => {
    const val = NONSTOP_DIALS[m];
    setDial(id, val);
    void restation(id);
  };

  const keep = (trk: Track) => keepOnStation(id, trk);
  const steerFromPlaying = (trk: Track) => {
    keepOnStation(id, trk);
    notify({ text: t("nonstop.steerAdded", { title: trk.title }), detail: trk.artists.map((a) => a.name).join(", "), thumb: trk.thumb });
  };
  const isFreshTrack = (trk: Track) => !!(trk.fresh || !knownLibrarySong(trk));
  const liked = found.filter((f) => f.on === id).map((f) => f.t);
  const cap = all ? up.length : 12;
  const clock = (ms: number) => fmtTime(ms, { hour: "2-digit", minute: "2-digit" }, lang);

  // Stable occurrence keys so queue index advances never force remaining Up Next rows to remount.
  const occ = new Map<string, number>();
  const upWithKeys = up.map((trk, i) => {
    const n = (occ.get(trk.id) ?? 0) + 1;
    occ.set(trk.id, n);
    return { trk, i, rowKey: `${trk.id}#${n}` };
  });

  // Pointer-based drag & drop for Split view
  const startDrag = (trk: Track) => (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || e.pointerType === "touch") return;
    if ((e.target as HTMLElement).closest("button")) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x0 = e.clientX, y0 = e.clientY;
    let active = false;
    const checkOver = (cx: number, cy: number) => {
      const box = yoursRef.current?.getBoundingClientRect();
      return !!box && cx >= box.left - 16 && cx <= box.right + 16 && cy >= box.top - 16 && cy <= box.bottom + 16;
    };
    const move = (ev: PointerEvent) => {
      if (!active && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      active = true;
      document.documentElement.classList.add("dragging");
      setDrag({ trk, x: ev.clientX, y: ev.clientY, dx: x0 - rect.left, dy: y0 - rect.top, w: rect.width, over: checkOver(ev.clientX, ev.clientY) });
    };
    const stop = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", upEv);
      removeEventListener("pointercancel", cancel);
      document.documentElement.classList.remove("dragging");
    };
    // The OS can take the pointer away mid-drag (a system gesture, a dialog): drop the drag without keeping anything.
    const cancel = () => (stop(), setDrag(undefined));
    const upEv = (ev: PointerEvent) => {
      stop();
      if (active) {
        const landed = checkOver(ev.clientX, ev.clientY);
        setDrag(undefined);
        if (landed) keep(trk);
        const eat = (clickEv: MouseEvent) => (clickEv.stopPropagation(), clickEv.preventDefault());
        addEventListener("click", eat, true);
        setTimeout(() => removeEventListener("click", eat, true));
      }
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", upEv);
    addEventListener("pointercancel", cancel);
  };

  const openTrackMenu = (trk: Track, i: number) => {
    const cur = here && i === 0, k = at + i;
    trackMenu(trk, here ? { queue: k } : undefined, [
      { text: t("nonstop.moreLikeThis"), icon: Heart, action: () => keep(trk) },
      { text: t("nonstop.newStationFromHere"), icon: Endless, action: () => void stationFromSong(trk, true) },
      ...(here && !cur ? [{ text: t("nonstop.notForMe"), icon: X, action: () => dismissOnStation(id, k, trk) }] : []),
    ]);
  };

  const listRow = (trk: Track, i: number, rowKey: string) => {
    const cur = here && i === 0, k = at + i, fresh = isFreshTrack(trk), rediscovered = !fresh && isRediscoveredSong(trk);
    const playRow = () => (here ? jump(k) : play(up, i, key));
    return (
      <div
        key={rowKey}
        onDoubleClick={playRow}
        onContextMenu={(e) => (e.preventDefault(), openTrackMenu(trk, i))}
        className={`group grid h-14 grid-cols-[28px_40px_minmax(0,1fr)_148px_48px_32px] items-center gap-3 rounded-lg px-2 transition-colors ${ns ? "hover:bg-(--ns-raise)" : "hover:bg-ink/[0.06]"} ${cur ? "text-(--ns-a,var(--color-accent))" : ""}`}
      >
        <span className="text-center text-[13px] text-muted tabular-nums">{cur ? <Eq paused={paused} /> : here ? i : i + 1}</span>
        <button onClick={playRow} aria-label={t("np.playSong", { title: trk.title })} className="relative shrink-0 rounded">
          <Thumb t={trk} />
          {!cur && <CoverPlay />}
        </button>
        <span className="grid min-w-0">
          <b className="truncate text-[15px] font-semibold"><SongName t={trk} /></b>
          <span className="truncate text-[13px] text-muted"><Artists list={trk.artists} /></span>
        </span>
        <span className="flex items-center justify-end">
          <button
            onClick={() => keep(trk)}
            title={t("nonstop.likeMoreHint")}
            className={`press hidden h-8 items-center gap-1.5 rounded-full px-3 whitespace-nowrap text-[12.5px] font-semibold group-hover:inline-flex ${ns ? "text-(--ns-a) hover:bg-(--ns-raise)" : "bg-accent/15 text-accent hover:bg-accent/25"}`}
          >
            <Heart size={13} className="fill-current" />
            {t("nonstop.moreLikeThis")}
          </button>
          {fresh ? (
            <span className={`whitespace-nowrap group-hover:hidden ${ns ? "text-[11px] font-semibold text-(--ns-a)" : "rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent"}`}>
              {t("nonstop.newToYou")}
            </span>
          ) : rediscovered && (
            <span className="whitespace-nowrap text-[11px] font-medium text-muted group-hover:hidden">
              {t("nonstop.rediscovered")}
            </span>
          )}
        </span>
        <span className="text-right text-[13px] text-muted tabular-nums">{trk.duration}</span>
        {here && !cur ? (
          <button
            onClick={() => dismissOnStation(id, k, trk)}
            aria-label={t("nonstop.notForMe")}
            title={t("nonstop.notForMe")}
            className="press grid size-8 place-items-center rounded-full text-muted opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-ink"
          >
            <X size={16} />
          </button>
        ) : (
          <span />
        )}
      </div>
    );
  };

  const splitRow = (trk: Track, i: number, freshCol: boolean, rowKey: string) => {
    const cur = here && i === 0, k = at + i;
    const isBeingDragged = drag?.trk.id === trk.id;
    const playRow = () => (here ? jump(k) : play(up, i, key));
    return (
      <div
        key={rowKey}
        onPointerDown={freshCol && !cur ? startDrag(trk) : undefined}
        onDoubleClick={playRow}
        onContextMenu={(e) => (e.preventDefault(), openTrackMenu(trk, i))}
        className={`group grid h-14 grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-2.5 rounded-lg px-2 transition-[opacity,background-color] ${freshCol && !cur ? "cursor-grab active:cursor-grabbing" : ""} ${isBeingDragged ? "opacity-30" : ""} ${ns ? "hover:bg-(--ns-raise)" : "hover:bg-ink/[0.06]"} ${cur ? "text-(--ns-a,var(--color-accent))" : ""}`}
      >
        <button onClick={playRow} aria-label={t("np.playSong", { title: trk.title })} className="relative shrink-0 rounded">
          <Thumb t={trk} />
          {cur ? (
            <span className="absolute inset-0 grid place-items-center rounded bg-black/45"><Eq paused={paused} /></span>
          ) : (
            <CoverPlay />
          )}
        </button>
        <span className="grid min-w-0">
          <b className="truncate text-[14px] font-semibold"><SongName t={trk} /></b>
          <span className="truncate text-[12.5px] text-muted"><Artists list={trk.artists} /></span>
        </span>
        <span className="flex items-center gap-1">
          {freshCol && !cur && (
            <button
              onClick={() => keep(trk)}
              aria-label={t("nonstop.likeMoreHint")}
              title={t("nonstop.likeMoreHint")}
              className={`press grid size-7 place-items-center rounded-full opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 ${ns ? "text-(--ns-a) hover:bg-(--ns-raise)" : "text-muted hover:bg-accent/15 hover:text-accent"}`}
            >
              <Heart size={14} className="fill-current" />
            </button>
          )}
          {here && !cur && (
            <button
              onClick={() => dismissOnStation(id, k, trk)}
              aria-label={t("nonstop.notForMe")}
              title={t("nonstop.notForMe")}
              className="press grid size-7 place-items-center rounded-full text-muted opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 hover:text-ink"
            >
              <X size={15} />
            </button>
          )}
          <span className="w-10 text-right text-[12.5px] text-muted tabular-nums">{trk.duration}</span>
          {freshCol && !cur && <GripVertical size={14} aria-hidden className="text-muted/60 opacity-0 group-hover:opacity-100" />}
        </span>
      </div>
    );
  };

  const playMoment = (trk: Track) => {
    if (here) {
      const aheadIdx = queue.findIndex((x, qi) => qi >= index && sameSong(x, trk));
      if (aheadIdx >= 0) return jump(aheadIdx);
      const anyIdx = queue.findIndex((x) => sameSong(x, trk));
      if (anyIdx >= 0) return jump(anyIdx);
    }
    void play([trk], 0);
  };

  const saveStationAsPlaylist = () => {
    const combined = [...moments.map((x) => x.t), ...up].filter((trk, i, a) => a.findIndex((x) => sameSong(x, trk)) === i);
    if (combined.length) newPlaylist(combined, undefined, stLabel, undefined, undefined, { colour: st.colour });
  };

  const commitRename = () => {
    if (draftName.trim()) renameStation(id, draftName);
    setRenaming(false);
  };

  const stationActions = [
    { text: t("nonstop.renameStation"), icon: PencilLine, action: () => (setDraftName(stLabel), setRenaming(true)) },
    { text: t("nonstop.refreshStation"), icon: RefreshCw, action: () => void refreshStation(id) },
    { item: "Separator" as const },
    { text: t("nonstop.removeStation"), icon: Trash2, action: () => warn(t("nonstop.removeStationAsk", { name: stLabel }), t("nonstop.remove"), () => (removeStation(id), open({ name: "nonstop" })), t("nonstop.removeStationDetail")) },
  ];

  const visibleMoments = showEarlier ? moments : moments.slice(-6);
  const earlierCount = Math.max(0, moments.length - visibleMoments.length);
  const freshPlayedCount = moments.filter((m) => m.fresh ?? !knownLibrarySong(m.t)).length;

  const trailEntries: TrailRow[] = [];
  const trailKeyCounts = new Map<string, number>();
  const uniqKey = (raw: string) => {
    const n = (trailKeyCounts.get(raw) ?? 0) + 1;
    trailKeyCounts.set(raw, n);
    return n === 1 ? raw : `${raw}#${n}`;
  };
  for (const m of visibleMoments) {
    for (const note of m.before) {
      trailEntries.push({ kind: "note", key: uniqKey(`n-${m.t.id}-${m.at}-${note.at}`), note });
    }
    trailEntries.push({ kind: "song", key: uniqKey(`s-${m.t.id}-${m.at}`), moment: m });
  }

  const nudgeButtons: readonly [StationNudge, string, LucideIcon][] = [
    ["slower", t("nonstop.nudgeSlower"), Moon],
    ["faster", t("nonstop.nudgeFaster"), Flame],
    ["deep", t("nonstop.nudgeDeep"), Disc3],
  ];

  return (
    <div ref={setPageRef} className={`@container animate-enter grid gap-9 px-8 pt-14 pb-12 ${ns ? "ns-page" : ""}`}>
      <GlassBar watch={playWatchRef} name={stLabel} tracks={up} from={key} />

      {/* Calm Station Mast */}
      <header
        style={ns ? undefined : { background: `linear-gradient(to bottom, color-mix(in oklab, var(--color-${st.colour}) 55%, #000), color-mix(in oklab, var(--color-${st.colour}) 28%, #000))` }}
        className={`grid gap-6 ${ns ? "" : "overflow-hidden rounded-2xl px-8 pt-10 pb-6 text-white"}`}
      >
        <div className="flex items-end gap-6">
          <div className="size-40 shrink-0 overflow-hidden rounded-2xl shadow-[0_24px_48px_-16px_rgb(0_0_0/0.55)] ring-1 ring-white/10 @max-[640px]:size-28">
            <StationArt station={st} size="lg" />
          </div>
          <div className="grid min-w-0 flex-1 gap-2 pb-1">
            <span className={`flex items-center gap-1.5 text-[12px] font-semibold ${ns ? "text-(--ns-a)" : "text-white/75"}`}>
              <Endless size={15} />
              {t("app.nonstop")}
            </span>
            {renaming ? (
              <input
                autoFocus
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === "Enter") commitRename();
                  else if (e.key === "Escape") setRenaming(false);
                }}
                aria-label={t("nonstop.renameStation")}
                className={`w-full max-w-xl rounded-lg bg-ink/[0.08] px-2 py-1 font-display leading-[0.95] font-extrabold tracking-[-0.04em] outline-none ring-2 ring-(--ns-a,var(--color-accent)) ${ns ? "text-[clamp(36px,5.6cqw,72px)]" : "text-[clamp(40px,7cqw,76px)] text-white [font-stretch:75%]"}`}
              />
            ) : (
              <h1 className={`truncate font-display leading-[0.94] font-extrabold tracking-[-0.04em] ${ns ? "py-0.5 text-[clamp(40px,6cqw,78px)]" : "text-[clamp(44px,7.5cqw,82px)] [font-stretch:75%]"}`}>
                {stLabel}
              </h1>
            )}
            <p className={`truncate text-[13.5px] ${ns ? "text-muted" : "text-white/75"}`}>
              {who.length > 0 && <>{artistList} · </>}
              {here ? t("nonstop.soFar", { songs: tc("song", index + 1, lang) }) : stationDisplayAbout(st.about, lang)}
            </p>
          </div>
        </div>

        {/* One clean action row: Play + Steer + Save + More + underline mix switch */}
        <div ref={playWatchRef} className="flex flex-wrap items-center gap-3">
          {ns ? (
            <button onClick={() => (here ? toggle() : void playStation(id))} className="ns-go">
              {here && !paused ? <><Pause size={18} className="fill-current" />{t("common.pause")}</> : <><Play size={18} className="fill-current" />{t("common.play")}</>}
            </button>
          ) : (
            <button
              onClick={() => (here ? toggle() : void playStation(id))}
              aria-label={here && !paused ? t("common.pause") : t("common.play")}
              className="press grid size-12 place-items-center rounded-full bg-white text-black shadow-md"
            >
              {here && !paused ? <Pause size={22} className="fill-current" /> : <Play size={22} className="ml-0.5 fill-current" />}
            </button>
          )}

          <button
            onClick={() => setSteering(true)}
            className={ns ? "ns-ghost" : "press flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold text-white/80 hover:bg-white/12 hover:text-white"}
          >
            <Plus size={16} />
            {t("nonstop.steer")}
          </button>

          <button
            onClick={saveStationAsPlaylist}
            className={ns ? "ns-ghost" : "press flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold text-white/80 hover:bg-white/12 hover:text-white"}
          >
            <ListPlus size={16} />
            {t("nonstop.saveAsPlaylist")}
          </button>

          <button
            onClick={() => popup(stationActions)}
            aria-label={t("nonstop.more")}
            className={`press grid size-9 place-items-center rounded-full ${ns ? "text-muted hover:bg-(--ns-raise) hover:text-ink" : "text-white/75 hover:bg-white/15 hover:text-white"}`}
          >
            <Ellipsis size={20} />
          </button>

          <div className="ml-auto">
            <MixSwitch value={mode} onChange={switchMode} busy={updating} onMast ns={ns} />
          </div>
        </div>
      </header>

      {/* Up Next / Seeds: List & Split + Live DJ Vibe Nudges */}
      <section className="grid gap-3 [overflow-anchor:none]">
        <div className="flex items-center justify-between gap-4 px-2">
          {ns ? <ShelfTitle title={here ? t("common.upNext") : t("nonstop.seeds")} big /> : <h2 className="text-[20px] font-bold">{here ? t("common.upNext") : t("nonstop.seeds")}</h2>}
          {here && (
            ns ? (
              <Segments label={t("nonstop.view")} tabs value={split ? "split" : "list"} options={[["list", t("nonstop.list")], ["split", t("nonstop.split")]]} onPick={(v) => setSplit(v === "split")} />
            ) : (
              <div className="flex gap-1">
                {([[false, List, t("nonstop.list")], [true, Split, t("nonstop.splitLabel")]] as const).map(([v, Icon, label]) => (
                  <button
                    key={label}
                    onClick={() => setSplit(v)}
                    aria-pressed={split === v}
                    aria-label={label}
                    title={label}
                    className="press grid size-8 place-items-center rounded-lg text-muted hover:text-ink aria-pressed:bg-ink/[0.09] aria-pressed:text-ink"
                  >
                    <Icon size={16} />
                  </button>
                ))}
              </div>
            )
          )}
        </div>

        {/* One-click Live DJ Vibe Nudges */}
        {here && (
          <div className="flex flex-wrap items-center gap-2 px-2">
            {nowTrack && (
              <button
                onClick={() => steerFromPlaying(nowTrack)}
                className={`press inline-flex h-7.5 max-w-[260px] items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition-colors ${ns ? "bg-(--ns-raise) text-ink ring-1 ring-(--ns-ring) hover:bg-ink/[0.09]" : "bg-ink/[0.06] text-ink hover:bg-ink/[0.11]"}`}
              >
                <AudioLines size={12} className="shrink-0 text-(--ns-a,var(--color-accent))" />
                <span className="truncate">{t("nonstop.moreLikePlaying", { title: nowTrack.title })}</span>
              </button>
            )}
            {nudgeButtons.map(([vibe, label, Icon]) => {
              const active = st.nudge === vibe;
              return (
                <button
                  key={vibe}
                  aria-pressed={active}
                  onClick={() => setNudge(id, vibe)}
                  className={`press inline-flex h-7.5 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition-colors ${
                    active
                      ? "bg-(--ns-a,var(--color-accent))/15 text-(--ns-a,var(--color-accent)) ring-1 ring-(--ns-a,var(--color-accent))/40"
                      : ns
                        ? "bg-(--ns-raise) text-muted ring-1 ring-(--ns-ring) hover:text-ink"
                        : "bg-ink/[0.05] text-muted hover:bg-ink/[0.1] hover:text-ink"
                  }`}
                >
                  <Icon size={12} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        )}

        {split && here ? (
          <div className="grid grid-cols-2 gap-4 @max-[780px]:grid-cols-1">
            {([true, false] as const).map((mine) => {
              const title = mine ? t("nonstop.yours") : t("nonstop.newToYou");
              const items = upWithKeys.filter(({ trk }) => isFreshTrack(trk) !== mine);
              const dropping = mine && !!drag?.over;
              return (
                <div
                  key={title}
                  ref={mine ? yoursRef : undefined}
                  className={`grid content-start gap-1 rounded-2xl p-2.5 transition-colors ${dropZone(dropping, ns)}`}
                >
                  <div className="flex items-baseline justify-between px-2 pt-1 pb-1.5">
                    <b className="text-[14px] font-semibold">{title}</b>
                    {mine && drag && !dropping && <span className="text-[12px] text-muted">{t("nonstop.likeMoreHint")}</span>}
                  </div>

                  {dropping && (
                    <div className="mx-1 my-1 flex h-14 items-center gap-2.5 rounded-lg bg-(--ns-a,var(--color-accent))/15 px-3 text-[13px] font-semibold text-(--ns-a,var(--color-accent)) shadow-[inset_0_0_0_1.5px_var(--ns-a,var(--color-accent))]">
                      <Heart size={15} className="fill-current" />
                      {t("nonstop.likeMoreHint")}
                    </div>
                  )}

                  {items.length > 0 ? (
                    items.slice(0, Math.ceil(cap / 2) + 2).map(({ trk, i, rowKey }) => splitRow(trk, i, !mine, rowKey))
                  ) : (
                    <p className="px-2 py-6 text-center text-[13px] text-muted">{t(mine ? "nonstop.emptyYours" : "nonstop.emptyNew")}</p>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid">
            {upWithKeys.slice(0, cap).map(({ trk, i, rowKey }) => listRow(trk, i, rowKey))}
          </div>
        )}

        {up.length > 12 && (
          <button
            onClick={() => setAll(!all)}
            className={`justify-self-start px-2 ${ns ? "ns-ghost" : "text-[13px] font-semibold text-muted hover:text-ink"}`}
          >
            {all ? t("nonstop.showLess") : t("nonstop.showAll", { count: fmtNumber(up.length - (here ? 1 : 0), undefined, lang) })}
          </button>
        )}
      </section>

      {/* Clean Per-Row Rail Story Trail + Session Recap */}
      {moments.length > 0 && (
        <section className="grid gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-3 px-2">
            <div className="flex flex-wrap items-baseline gap-3">
              {ns ? <ShelfTitle title={t("nonstop.trail")} count={moments.length} big /> : <h2 className="text-[20px] font-bold">{t("nonstop.trail")}</h2>}
              {moments.length >= 2 && (
                <span className="text-[12.5px] font-medium text-muted">
                  {t(liked.length > 0 ? "nonstop.sessionRecapLiked" : "nonstop.sessionRecap", {
                    songs: tc("song", moments.length, lang),
                    fresh: fmtNumber(freshPlayedCount, undefined, lang),
                    liked: fmtNumber(liked.length, undefined, lang),
                  })}
                </span>
              )}
            </div>
            {earlierCount > 0 && (
              <button onClick={() => setShowEarlier(true)} className="press text-[13px] font-semibold text-muted hover:text-ink">
                {t("nonstop.showEarlier", { count: fmtNumber(earlierCount, undefined, lang) })}
              </button>
            )}
          </div>

          <ol className="grid px-2">
            {trailEntries.map((entry, idx) => {
              const isFirst = idx === 0;
              const isLast = idx === trailEntries.length - 1;
              const railCls = ns ? "bg-(--ns-ring)" : "bg-ink/14";

              if (entry.kind === "note") {
                const info = describeNote(entry.note, t);
                return (
                  <li key={entry.key} className="flex items-stretch gap-3">
                    <div className="flex w-5 shrink-0 flex-col items-center">
                      <span className={`w-[1.5px] flex-1 ${isFirst ? "bg-transparent" : railCls}`} />
                      <span className="my-0.5 grid size-4 shrink-0 place-items-center text-muted">{info.icon}</span>
                      <span className={`w-[1.5px] flex-1 ${isLast ? "bg-transparent" : railCls}`} />
                    </div>
                    <div className="flex min-w-0 flex-1 items-center py-1 text-[12.5px] text-muted">
                      <span className="truncate">{info.label}</span>
                    </div>
                  </li>
                );
              }

              const m = entry.moment;
              const fresh = m.fresh ?? !knownLibrarySong(m.t);
              return (
                <li key={entry.key} className="flex items-stretch gap-3">
                  <div className="flex w-5 shrink-0 flex-col items-center">
                    <span className={`w-[1.5px] flex-1 ${isFirst ? "bg-transparent" : railCls}`} />
                    <span
                      className={`my-1 shrink-0 rounded-full ${
                        m.isNow
                          ? "size-2.5 bg-(--ns-a,var(--color-accent)) shadow-[0_0_0_4px_color-mix(in_oklab,var(--ns-a,var(--color-accent))_22%,transparent)]"
                          : "size-2 bg-ink/25"
                      }`}
                    />
                    <span className={`w-[1.5px] flex-1 ${isLast ? "bg-transparent" : railCls}`} />
                  </div>

                  <div
                    onDoubleClick={() => playMoment(m.t)}
                    onContextMenu={(e) => (e.preventDefault(), trackMenu(m.t, undefined, [{ text: t("nonstop.newStationFromHere"), icon: Endless, action: () => void stationFromSong(m.t, true) }]))}
                    className={`group flex min-w-0 flex-1 items-center gap-3 rounded-xl py-1.5 pr-2 pl-1.5 transition-colors ${ns ? "hover:bg-(--ns-raise)" : "hover:bg-ink/[0.05]"}`}
                  >
                    <button onClick={() => playMoment(m.t)} aria-label={t("np.playSong", { title: m.t.title })} className="relative shrink-0 rounded">
                      <Thumb t={m.t} />
                      <CoverPlay />
                      {fresh && !m.isNow && (
                        <span
                          title={t("nonstop.newToYou")}
                          className="absolute -top-1 -right-1 size-2 rounded-full bg-(--ns-a,var(--color-accent)) ring-2 ring-paper"
                        />
                      )}
                    </button>

                    <div className="grid min-w-0 flex-1 gap-0.5">
                      <div className="flex items-baseline gap-2">
                        <b className={`truncate text-[14.5px] font-semibold ${m.isNow ? "text-(--ns-a,var(--color-accent))" : ""}`}>{m.t.title}</b>
                        <span className="truncate text-[13px] text-muted">{m.t.artists.map((a) => a.name).join(", ")}</span>
                      </div>
                      {m.during.length > 0 && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-muted">
                          {m.during.map((note, ni) => {
                            const info = describeNote(note, t);
                            return (
                              <span key={`d-${note.at}-${ni}`} className="inline-flex items-center gap-1 text-(--ns-a,var(--color-accent))">
                                {info.icon}
                                <span>{info.label}</span>
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <button
                      onClick={() => void stationFromSong(m.t, true)}
                      className="press hidden h-7 shrink-0 items-center gap-1.5 rounded-full bg-ink/[0.07] px-2.5 text-[12px] font-semibold text-ink group-hover:inline-flex hover:bg-ink/[0.13]"
                    >
                      <Endless size={12} />
                      {t("nonstop.startHere")}
                    </button>

                    <span className={`shrink-0 whitespace-nowrap text-right text-[12px] tabular-nums ${m.isNow ? "font-semibold text-(--ns-a,var(--color-accent))" : "text-muted"}`}>
                      {m.isNow ? t("nonstop.now") : clock(m.at)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* Liked on this station */}
      {liked.length > 0 && (
        <section className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3 px-2">
            {ns ? <ShelfTitle title={t("nonstop.likedOnStation")} count={liked.length} /> : <h2 className="text-[20px] font-bold">{t("nonstop.likedOnStation")}</h2>}
            <div className="flex items-center gap-4">
              <button
                onClick={() => newPlaylist(liked, undefined, stLabel, undefined, undefined, { colour: st.colour })}
                className="press inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-ink"
              >
                <ListPlus size={14} />
                {t("nonstop.saveAsPlaylist")}
              </button>
              <button onClick={() => open({ name: "nonstop" })} className="press flex items-center gap-0.5 text-[13px] font-semibold text-muted hover:text-ink">
                {t("nonstop.alsoInFound")}
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-x-4 gap-y-1 @max-[860px]:grid-cols-2">
            {liked.map((trk, i) => (
              <div
                key={trk.id}
                onDoubleClick={() => play(liked, i)}
                onContextMenu={(e) => (e.preventDefault(), trackMenu(trk))}
                className={`group flex items-center gap-3 rounded-lg p-1.5 text-left transition-colors ${ns ? "hover:bg-(--ns-raise)" : "hover:bg-ink/[0.06]"}`}
              >
                <button onClick={() => play(liked, i)} aria-label={t("np.playSong", { title: trk.title })} className="relative shrink-0 rounded">
                  <Thumb t={trk} />
                  <CoverPlay />
                </button>
                <span className="grid min-w-0 flex-1">
                  <b className="truncate text-[14px] font-semibold"><SongName t={trk} /></b>
                  <span className="truncate text-[13px] text-muted"><Artists list={trk.artists} /></span>
                </span>
                <span className="text-[12.5px] text-muted tabular-nums">{trk.duration}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Floating dragged row preview */}
      {drag &&
        createPortal(
          <div
            aria-hidden
            style={{ left: drag.x - drag.dx, top: drag.y - drag.dy, width: drag.w }}
            className="pointer-events-none fixed z-[80] flex h-14 -rotate-1.5 items-center gap-3 rounded-xl bg-raised px-3 text-ink shadow-[0_18px_42px_-12px_rgb(0_0_0/0.45)] ring-1 ring-ink/15"
          >
            <Thumb t={drag.trk} />
            <span className="grid min-w-0 flex-1">
              <b className="truncate text-[14px] font-semibold">{drag.trk.title}</b>
              <span className="truncate text-[12.5px] text-muted">{drag.trk.artists.map((a) => a.name).join(", ")}</span>
            </span>
            <span className="text-[12.5px] text-muted tabular-nums">{drag.trk.duration}</span>
          </div>,
          document.body,
        )}

      {steering && (
        <TrackSearchModal
          title={t("nonstop.steerTitle")}
          placeholder={t("nonstop.steerPlaceholder")}
          onPick={(trk) => {
            setSteering(false);
            addSeed(id, trk);
            notify({ text: t("nonstop.steerAdded", { title: trk.title }), detail: trk.artists.map((a) => a.name).join(", "), thumb: trk.thumb });
          }}
          onClose={() => setSteering(false)}
        />
      )}
    </div>
  );
}

// Reusable search-and-pick modal for "From a song…" and "+ Steer".
function TrackSearchModal({
  title,
  placeholder,
  topAction,
  onPick,
  onClose,
}: {
  title: string;
  placeholder: string;
  topAction?: { label: string; track: Track; run: () => void };
  onPick: (t: Track) => void;
  onClose: () => void;
}) {
  const t = useT();
  const l = useLibrary(), recent = useHistory((s) => s.recent);
  const [query, setQuery] = useState("");
  const [remote, setRemote] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);

  const localPool = useMemo(() => {
    const seen = new Set<string>();
    const out: Track[] = [];
    for (const trk of [...recent, ...l.liked, ...l.playlists.flatMap((p) => p.tracks)]) {
      if (trk.file || trk.local) continue;
      if (seen.has(trk.id)) continue;
      seen.add(trk.id);
      out.push(trk);
    }
    return out;
  }, [recent, l]);

  const q = query.trim();
  const localMatches = useMemo(() => (q ? localPool.filter((trk) => matchTrack(trk, q)).slice(0, 8) : localPool.slice(0, 10)), [localPool, q]);

  useEffect(() => {
    if (q.length < 2) return setRemote([]), setLoading(false);
    let live = true;
    setLoading(true);
    const timer = setTimeout(() => {
      void searchKind(q, "song")
        .then((res) => live && setRemote(res.slice(0, 10)))
        .catch(() => live && setRemote([]))
        .finally(() => live && setLoading(false));
    }, 240);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q]);

  const combined = useMemo(() => {
    if (!q) return localMatches;
    const out = [...localMatches];
    for (const trk of remote) if (!out.some((x) => sameSong(x, trk))) out.push(trk);
    return out.slice(0, 14);
  }, [q, localMatches, remote]);

  return (
    <Modal label={title} onClose={onClose} className="w-full max-w-[480px] p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[19px] font-bold tracking-[-0.02em]">{title}</h2>
        <button onClick={onClose} aria-label={t("common.close")} className="press grid size-8 place-items-center rounded-full text-muted hover:bg-ink/[0.06] hover:text-ink">
          <X size={16} />
        </button>
      </div>

      {topAction && (
        <button
          onClick={() => (onClose(), topAction.run())}
          className="press mt-3 flex items-center gap-3 rounded-xl bg-ink/[0.06] p-2.5 text-left transition-colors hover:bg-ink/[0.1]"
        >
          <Thumb t={topAction.track} />
          <span className="grid min-w-0 flex-1">
            <span className="text-[11px] font-bold tracking-wide text-accent uppercase">{topAction.label}</span>
            <b className="truncate text-[14px] font-semibold">{topAction.track.title}</b>
          </span>
          <ChevronRight size={16} className="shrink-0 text-muted" />
        </button>
      )}

      <label className="mt-3 flex h-10 items-center gap-2.5 rounded-lg bg-ink/[0.06] px-3 ring-1 ring-ink/10 focus-within:ring-2 focus-within:ring-accent">
        <SearchIcon size={16} className="shrink-0 text-muted" />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted"
        />
        {query && (
          <button onClick={() => setQuery("")} aria-label={t("common.clear")} className="text-muted hover:text-ink">
            <X size={14} />
          </button>
        )}
      </label>

      {!q && combined.length > 0 && <div className="mt-3 px-1 text-[11px] font-bold tracking-wider text-muted uppercase">{t("nonstop.recentAndLiked")}</div>}

      <div className="mt-2 grid max-h-[320px] gap-0.5 overflow-y-auto pr-1">
        {combined.map((trk) => (
          <button
            key={trk.id}
            onClick={() => onPick(trk)}
            className="press flex items-center gap-3 rounded-lg p-1.5 text-left transition-colors hover:bg-ink/[0.06]"
          >
            <Thumb t={trk} />
            <span className="grid min-w-0 flex-1">
              <b className="truncate text-[14px] font-semibold">{trk.title}</b>
              <span className="truncate text-[12.5px] text-muted">{trk.artists.map((a) => a.name).join(", ")}</span>
            </span>
            {trk.duration && <span className="text-[12px] text-muted tabular-nums">{trk.duration}</span>}
          </button>
        ))}
        {loading && <div className="py-6 text-center text-[13px] text-muted">{t("common.loading")}</div>}
        {!loading && q.length >= 2 && combined.length === 0 && <div className="py-6 text-center text-[13px] text-muted">{t("core.noMatches")}</div>}
      </div>
    </Modal>
  );
}

function RenameStationModal({ station, label, onSave, onClose }: { station: Station; label: string; onSave: (name: string) => void; onClose: () => void }) {
  const t = useT();
  const [name, setName] = useState(label);
  return (
    <Modal label={t("nonstop.renameStation")} onClose={onClose} className="w-full max-w-[380px] p-5">
      <h2 className="text-[18px] font-bold">{t("nonstop.renameStation")}</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) onSave(name.trim());
        }}
        className="mt-4 grid gap-4"
      >
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={station.name}
          className="h-10 rounded-lg bg-ink/[0.06] px-3 text-[14px] outline-none ring-1 ring-ink/10 focus:ring-2 focus:ring-accent"
        />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="press h-9 rounded-full bg-ink/[0.07] px-4 text-[13px] font-semibold hover:bg-ink/[0.12]">
            {t("common.cancel")}
          </button>
          <button type="submit" disabled={!name.trim()} className="press h-9 rounded-full bg-ink px-4 text-[13px] font-semibold text-paper disabled:opacity-40">
            {t("common.done")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
