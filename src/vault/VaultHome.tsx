import { projects, openSession } from "./sessions";
import { features, aimLight, SpotlightArt, PhotoCredit } from "./SpotlightArt";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Loader2, Pause, Play, Search, Shuffle, ChevronDown } from "lucide-react";
import { notify, toggle, useLibrary, usePaused, useStore } from "../store";
import { cancelAlbum, playAlbum } from "./album";
import { alternateCuts } from "./alternateCuts";
import { formatDuration, loadArtistVault, playOrQueueVaultTrack, useVault } from "./engine";
import { eraArtwork, eraName } from "./VaultDesign";
import { enterVault, openSpotlight } from "./World";
import type { VaultRecord } from "./types";
import covers from "./eraArt.json";
import { ProjectReel } from "./ProjectReel";
import { groupVersions, songKey, versionScore } from "./versions";
import expansion from "./expansion.json";
import { useArtistSwipe } from "./useArtistSwipe";
import { eqBars } from "../mark";
import "./home.css";
import { AlternateShelf, Print } from "./CompareCut";
import { creditKey } from "./releaseMatch";
import "./collection.css";

const artists = [...new Set([...Object.keys(covers), "Kanye West", "Lil Uzi Vert", ...Object.keys(expansion)])].sort((a,b) => a.localeCompare(b));
export const eras = [
  ["Travis Scott", "Astroworld"], ["Playboi Carti", "Whole Lotta Red"], ["Drake", "Nothing Was The Same"],
  ["Juice WRLD", "Death Race for Love"], ["Travis Scott", "Rodeo"], ["Drake", "Views"], ["Playboi Carti", "Die Lit"],
  ["Travis Scott", "Days Before Rodeo"], ["Travis Scott", "Birds"], ["Juice WRLD", "Goodbye & Good Riddance"],
  ["Drake","Take Care"], ["Drake","Scorpion"], ["Travis Scott","Utopia"], ["Playboi Carti","MUSIC"], ["Drake","More Life"],
] as const;

function Arrows({ label, step }: { label: string; step: (direction: number) => void }) {
  return <div className="vh-arrows">
    <button aria-label={"Previous "+label} onClick={() => step(-1)}><ChevronLeft size={21}/></button>
    <button aria-label={"Next "+label} onClick={() => step(1)}><ChevronRight size={21}/></button>
  </div>;
}

type Picks = { popular: VaultRecord[]; deep: VaultRecord[] };
type Selection = Picks & { sessions: Map<string,VaultRecord[][]>; counts: Map<string, number>; previews: Map<string,string[]> };
export async function homePicks(): Promise<Selection> {
  const sessions = new Map<string,VaultRecord[][]>();
  const previews = new Map<string,string[]>();
  const sets = await Promise.all(features.map(async ({ name }) => {
    const data = await loadArtistVault(name).catch(() => undefined);
    const curated = data?.curation;
    const counts = new Map<string, Set<string>>();
    if (!data) return { popular: [], deep: [], counts };
    for (const r of data.records) {
      const era = eraName(r.era, name);
      if (!counts.has(era)) counts.set(era, new Set());
      counts.get(era)!.add(songKey(r));
    }
    const project = projects.find(([artist]) => artist === name);
    if (project) {
      const records = data.records.filter(r => eraName(r.era,name) === project[1]);
      const groups = [...groupVersions(records).values()];
      for (const versions of groups) versions.sort((a,b) => versionScore(b) - versionScore(a));
      sessions.set(project[1], groups);
    }
    if (!curated) return { popular: [], deep: [], counts };
    const cuts = alternateCuts(data.records, data.releases, []);
    const songs = [...curated.popular, ...curated.unreleased, ...curated.deepCuts];
    const preview = (r: VaultRecord) => {
      const key = name+"/"+eraName(r.era,name);
      const titles = previews.get(key) ?? [];
      if (titles.length >= 3 || titles.includes(r.title) || /^(unknown|untitled|track #?\d+)/i.test(r.title)) return;
      titles.push(r.title);
      previews.set(key,titles);
    };
    for (const song of songs) preview(song.selected);
    for (const record of data.records) preview(record);
    return {
      counts,
      deep: [...curated.deepCuts, ...curated.unreleased.slice(5)].filter(song => !cuts.has(song.key)).map(song => song.selected).filter(r =>
        r.artist === name && ["Full", "OG File"].includes(r.completeness ?? "") && !["lq", "recording"].includes(r.quality ?? "") && !/^(unknown|untitled|track #?\d+)/i.test(r.title)),
      popular: [...curated.popular, ...curated.unreleased].filter(song => !cuts.has(song.key)).slice(0,5).map(song => song.selected),
    };
  }));
  // Interleave artists so the first page never belongs to just one catalogue.
  const mix = (key: keyof Picks) => Array.from({ length: 5 }, (_, i) => sets.flatMap(set => set[key].slice(i, i + 1))).flat();
  const counts = new Map<string, number>();
  sets.forEach((set, i) => set.counts.forEach((songs, era) => counts.set(features[i].name + "/" + era, songs.size)));
  return { popular: mix("popular"), deep: mix("deep"), counts, previews, sessions };
}

async function playPick(record: VaultRecord) {
  cancelAlbum();
  const { selectRecording, resolveRecording } = useVault.getState();
  selectRecording(record.recording);
  const current = () => useVault.getState().selectedRecording === record.recording;
  const result = await resolveRecording(record);
  if (!current()) return;
  if (result?.choice) return playOrQueueVaultTrack(record, result, "play", current);
  notify({ warn: true, text: "No playable upload found for " + record.title });
}

const categories = { popular: "Recommended", deep: "For real fans" };
const categoryKeys = Object.keys(categories) as (keyof Picks)[];

// Mix familiar artists with new ones while preserving the catalogue’s order within each group.
export function recommendations(records:VaultRecord[], familiar:Set<string>) {
  const known:VaultRecord[] = [], discovery:VaultRecord[] = [];
  for (const record of records) (familiar.has(creditKey(record.trackerArtist)) ? known : discovery).push(record);
  const mix:VaultRecord[] = [];
  let k = 0, d = 0;
  while (k < known.length || d < discovery.length) {
    if (k < known.length) mix.push(known[k++]);
    if (d < discovery.length) mix.push(discovery[d++]);
  }
  return mix;
}

const artistPalette:Record<string,string> = {
  "Travis Scott":"Astroworld", "Playboi Carti":"Whole Lotta Red", "Drake":"Views",
  "Juice WRLD":"Birds", "Kanye West":"Rodeo", "The Weeknd":"Die Lit",
  "Kendrick Lamar":"Scorpion", "SZA":"Goodbye & Good Riddance", "Future":"Nothing Was The Same",
};

function Collection({ picks }: { picks?: Selection }) {
  const [tab, setTab] = useState<keyof Picks>("popular");
  const [expanded, setExpanded] = useState(false);
  const header = useRef<HTMLDivElement>(null);
  const resolving = useVault(s => s.resolving);
  const playing = useStore(s => s.queue[s.index]?.vault?.recording);
  const paused = usePaused();
  const liked = useLibrary(s=>s.liked), followed = useLibrary(s=>s.followed);
  const recommended = useMemo(() => {
    const familiar = new Set(followed.map(a=>creditKey(a.name)));
    for (const track of liked) for (const a of track.artists) familiar.add(creditKey(a.name));
    return recommendations(picks?.popular ?? [],familiar);
  },[picks,liked,followed]);
  const list = tab === "popular" ? recommended : picks?.[tab] ?? [];
  const showTop = () => header.current?.scrollIntoView?.({block:"nearest"});
  return <section className="vc-library" aria-label="Song collections">
    <div className="vc-heading" ref={header}>
      <div role="group" aria-label="Collections">
        {categoryKeys.map(k => <button key={k} aria-pressed={tab === k} onClick={() => {
          if (tab !== k) { setTab(k); setExpanded(false); }
        }}>{categories[k]}</button>)}
      </div>
      <button disabled={!list.length} aria-label={"Shuffle "+categories[tab]} onClick={() => void playAlbum(list, true)}><Shuffle size={19}/></button>
    </div>
    {!picks || !list.length ? <p role="status">{picks ? "No songs available." : "Loading songs…"}</p> :
    <div key={tab} className="vc-body">
      <ul className="vc-songs" aria-label={categories[tab]}>
        {(expanded ? list : list.slice(0,9)).map(record => {
          const { recording, title, trackerArtist: artist } = record;
          const version = tab === "popular" ? "" : [record.type,record.version].filter((v,i,all)=>v && all.indexOf(v)===i).join(" · ");
          const here = playing === recording, busy = resolving[recording];
          const era = eraName(record.era,artist);
          const cover = eraArtwork(undefined,artist)(era);
          const image = cover || features.find(f=>f.name===artist)?.image;
          const label = title + (version ? ", "+version : "") + " by " + artist;
          return <li key={recording} data-current={here}>
            <button className="vc-track" disabled={busy} aria-label={(here && !paused ? "Pause " : "Play ") + label}
              onClick={() => here ? toggle() : void playPick(record)}>
              <span className="vc-cover" aria-hidden="true">
                <Print image={image} title={title} palette={cover && eras.some(([,name])=>name===era) ? era : artistPalette[artist] ?? era} subtle={tab==="popular"}/>
                {busy ? <Loader2 size={17} className="animate-spin"/> : here && !paused ?
                  <><span className="eq">{eqBars(16)}</span><Pause size={16} fill="currentColor"/></> : <Play size={16} fill="currentColor"/>}
              </span>
              <b title={label}>{title}</b>
              <time>{formatDuration(record.expectedSeconds)}</time>
            </button>
            <div className="vc-by">
              <button onClick={() => enterVault(artist)}>{artist}</button>
              {version && <span> · {version}</span>}
            </div>
          </li>;
        })}
      </ul>
      {list.length > 9 && <button className="vc-more" aria-expanded={expanded}
        onClick={() => { if (expanded) showTop(); setExpanded(!expanded); }}>
        {expanded ? "Show less" : "Show all "+list.length+" songs"} <ChevronDown size={16}/>
      </button>}
    </div>}
  </section>;
}

const wrapArtist = (i:number) => (i + features.length) % features.length;

function Spotlight({ start, slot, step, select, picks }: {
  start:number; slot:number; step:(direction:number)=>void; select:(slot:number)=>void; picks?:Selection;
}) {
  const { handlers, move, preview, cancelHover } = useArtistSwipe(step);
  const index = wrapArtist(start+slot);
  const resolving = useVault(s => s.resolving);
  const playing = useStore(s => s.queue[s.index]?.vault?.recording);
  const paused = usePaused();
  const choose = (position:number) => { cancelHover(); select(position); };
  return <section className="vh-stage" aria-label="Artist spotlight" aria-roledescription="carousel"
    onKeyDown={e => {
      if (e.metaKey || e.ctrlKey || e.altKey || !["ArrowLeft","ArrowRight"].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      const root = e.currentTarget;
      move(e.key === "ArrowRight" ? 1 : -1);
      if (handlers.ref.current?.contains(e.target as Node)) {
        requestAnimationFrame(() => root.querySelector<HTMLButtonElement>('[data-open=true] .vh-portrait')?.focus({preventScroll:true}));
      }
    }}>
    <div className="vh-step"><Arrows label="artist" step={move}/></div>
    <span aria-live="polite" className="sr-only">{features[index].name}, {index+1} of {features.length}</span>
    <div className="vh-echo" aria-hidden="true" key={index}/>
    <div className="vh-strip" style={{"--selected":slot} as CSSProperties} {...handlers}>
      {/* Two positions beyond each edge let a portrait wrap out of sight. */}
      {features.map((_,n) => {
        const position = n - 2;
        const i = wrapArtist(start+position);
        const f = features[i];
        const active = position === slot, off = position < 0 || position > 4;
        const tracks = active && picks ? picks.popular.filter(song => song.trackerArtist === f.name).slice(0,5) : [];
        const visit = () => openSpotlight(f.name, f.image);
        return <article key={f.name} data-open={active} className="vh-panel" data-slot={position}
          inert={off} aria-hidden={off} style={{ "--focus": f.focus, "--tint": f.tint,
            "--slot": position, "--after": Number(position > slot) } as CSSProperties}
          onPointerMove={e => {
            if (active) aimLight(e);
            else if (e.pointerType === "mouse" && !e.buttons) preview(() => select(position));
          }} onPointerLeave={e => {
            cancelHover();
            e.currentTarget.style.removeProperty("--dx");
            e.currentTarget.style.removeProperty("--dy");
          }}>
          <button className="vh-portrait" aria-expanded={active} aria-label={active ? "Open " + f.name : "Spotlight " + f.name}
            onClick={() => active ? visit() : choose(position)}>
            <SpotlightArt feature={f}/>
            <span className="vh-spine" aria-hidden="true">{f.name}</span>
            <strong>{f.name}<ArrowUpRight strokeWidth={1.7}/></strong>
          </button>
          <div className="vh-preview" inert={!active} aria-hidden={!active}>
            {tracks?.map((r,n) => {
              const here = r.recording === playing, busy = resolving[r.recording];
              return <button key={r.recording} style={{animationDelay:(65+n*17)+"ms"}} disabled={busy} onClick={() => here ? toggle() : void playPick(r)}
                aria-label={(here && !paused ? "Pause " : "Play ")+r.title+" by "+f.name}>
                <span>{busy ? <Loader2 size={13} className="animate-spin"/> : here && !paused ? <Pause size={12} fill="currentColor"/> : <><i>0{n+1}</i><Play size={12} fill="currentColor"/></>}</span>
                <b>{r.title}</b><time>{formatDuration(r.expectedSeconds)}</time>
              </button>;
            })}
            <button className="vh-more" onClick={visit}>See more <ArrowUpRight size={14}/></button>
          </div>
        </article>;
      })}
    </div>
    {wrapArtist(features.findIndex(f => f.name === "Kanye West") - start) < 5 && <PhotoCredit/>}
  </section>;
}

function AlbumShelf({ picks }: { picks?: Selection }) {
  const [offset, setOffset] = useState(0);
  return <>
    <div className="vh-head"><h2>The other side of popular albums</h2><Arrows label="eras" step={d => setOffset((offset + eras.length + d*5) % eras.length)}/></div>
    <div className="uw-shelf vh-albums" key={offset}>{eras.slice(offset,offset+5).map(([name, era],i) => {
      const image = (covers[name] as Record<string, string>)[era];
      const count = picks?.counts.get(name+"/"+era);
      const titles = picks?.previews.get(name+"/"+era);
      return <button key={era} onClick={() => openSession(name,era)} style={{ "--order": i } as CSSProperties}
        aria-description={count ? count+" songs from these sessions. "+(titles?.join(", ") ?? "") : undefined}>
        <div className="vh-sleeve" data-era={era} aria-hidden="true">
          <div className="vh-negative"><img src={image} alt=""/></div>
          <div className="vh-tear"><img src={image} alt=""/></div>
          <div className="vh-proof">
            <div><strong>{count ? count+" songs" : "Sessions"}</strong><ArrowUpRight/></div>
            {titles?.map((title,n)=><span key={title}><small>0{n+1}</small><strong>{title}</strong></span>)}
          </div>
        </div>
        <b>{era}</b><span>{name}</span>
      </button>;
    })}</div>
  </>;
}

function ArtistGallery({picks}: {picks?: Selection}) {
  const [start, setStart] = useState(0);
  const [slot, setSlot] = useState(0);
  const step = useCallback((d:number) => setStart(i=>wrapArtist(i+d)), []);
  const feature = features[wrapArtist(start+slot)];
  const [query, setQuery] = useState("");
  const [all, setAll] = useState(false);
  const [letter, setLetter] = useState("");
  const matches = artists.filter(a => query ? a.toLowerCase().includes(query.trim().toLowerCase()) : !all || a[0].toUpperCase().startsWith(letter));
  const letters = [...new Set(artists.map(a => a[0].toUpperCase()))];
  return <section className="vh-artists" style={{ "--spill": feature.tint, "--focus": feature.focus, "--photo": "url(" + feature.image + ")" } as CSSProperties}>
    <div className="vh-atmosphere" key={feature.name} aria-hidden="true"/>
    <div className="uw-tools" data-carousel={!query && !all}><h2>Artists</h2><label><Search size={16}/><input type="search" aria-label="Search artists" placeholder="Find an artist" value={query} onChange={e => { setQuery(e.target.value); setLetter(""); }} /></label>
      {!query && <button aria-expanded={all} onClick={() => { setAll(!all); setLetter(""); }}>{all ? "Show less" : "View all (" + artists.length + ")"}</button>}
    </div>
    {all && !query && <div className="vh-letters" role="group" aria-label="Browse artists by initial">
      {["", ...letters].map(l => <button key={l} aria-pressed={l === letter} onClick={() => setLetter(l)}>{l || "All"}</button>)}
    </div>}
    {all || query ? <div className="uw-artists">{matches.map(a => <button key={a} onClick={() => enterVault(a)}>{a}<ArrowUpRight size={15}/></button>)}</div>
      : <Spotlight start={start} slot={slot} select={setSlot} step={step} picks={picks}/>}
    {!matches.length && <p>No artists found</p>}
  </section>;
}

export function VaultHome() {
  const [picks, setPicks] = useState<Selection>();
  useEffect(() => {
    let active = true;
    void homePicks().then(data => { if (active) setPicks(data); });
    return () => { active = false; };
  }, []);
  return <div className="uw-home">
    <ProjectReel sessions={picks?.sessions}/>
    <AlbumShelf picks={picks}/>
    <Collection picks={picks}/>
    <AlternateShelf/>
    <ArtistGallery picks={picks}/>
  </div>;
}
