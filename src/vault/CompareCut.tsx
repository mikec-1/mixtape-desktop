import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { audioSnapshot, play, toggle, useHistory, useLibrary, usePaused, useStore } from "../store";
import { albumReader, cancelAlbum } from "./album";
import { loadArtistVault, useVault } from "./engine";
import { comparisons, libraryCuts, type Comparison, type Side } from "./comparisons";
import { useLocalTracks } from "../local";
import { useOffline } from "../offline";
import { parseSecs, searchSongs, type Track } from "../yt";
import portraits from "./portraits.json";
import covers from "./eraArt.json";

export function Print({image, palette, title, subtle=false}:{
  image?:string; palette:string; title:string; subtle?:boolean;
}) {
  const initials = title.split(" ").map(word=>word[0]).join("").slice(0,2).toUpperCase();
  const face = image ? <img src={image} alt="" loading="lazy"/> : <i>{initials}</i>;
  return <span className="vh-sleeve vc-print" data-era={palette} data-subtle={subtle} aria-hidden="true">
    <span className="vh-negative">{face}</span>
    <span className="vh-tear">{face}</span>
  </span>;
}

function Cover({pair, subtle=false}:{pair:Comparison; subtle?:boolean}) {
  if (pair.id === "trance") return <span className="vh-sleeve vc-print vc-trance" data-subtle={subtle} aria-hidden="true">
    <span className="vh-negative"><img src={portraits["Travis Scott"]} alt=""/></span>
    <span className="vh-tear"><img src={subtle ? portraits["Travis Scott"] : portraits.Drake} alt=""/></span>
  </span>;
  const art = (name:string) => name === "Travis Scott" ? covers["Travis Scott"].Birds : (portraits as Record<string,string>)[name];
  const image = (!subtle && art(pair.guest)) || art(pair.portrait);
  return <Print image={image} title={pair.title} palette={pair.palette} subtle={subtle}/>;
}

function useAvailableCuts(pair:Comparison) {
  const local = useLocalTracks();
  const downloads = useOffline(s=>s.songs), lists = useOffline(s=>s.lists);
  const liked = useLibrary(s=>s.liked), playlists = useLibrary(s=>s.playlists);
  const recent = useHistory(s=>s.recent);
  const tracks = useMemo(()=>{
    const tracks = [...local,...recent.filter(t=>!t.local && !t.file)];
    if (!Object.keys(downloads).length) return tracks;
    const saved = [...liked,...recent,...playlists.flatMap(p=>p.tracks),
      ...Object.values(lists).flatMap(l=>l.collection?.tracks ?? [])];
    return [...tracks,...saved.filter(t=>!t.file && downloads[t.id])];
  },[local,downloads,lists,liked,playlists,recent]);
  return useMemo(()=>libraryCuts(pair,tracks),[pair,tracks]);
}

// Use the Songs tab's ranked results for the release and the same exact
// recording resolver as an Unreleased album for the guest take.
async function resolveCut(pair:Comparison, side:Side, signal:AbortSignal):Promise<Track | undefined> {
  if (side === "a") return libraryCuts(pair,await searchSongs(pair.title+" "+pair.artists.split(/, | & /)[0])).a;
  const vault = await loadArtistVault(pair.catalogue);
  const record = vault?.records.find(r=>r.recording === pair.recording);
  if (record && !signal.aborted) return albumReader([record],signal)();
}

export function CompareCut({pair}:{pair:Comparison}) {
  const current = useStore(s=>s.queue[s.index]);
  const paused = usePaused();
  const available = useAvailableCuts(pair);
  const currentCut = current ? libraryCuts(pair,[current]) : {};
  const playing = currentCut.a ? "a" : currentCut.b ? "b" : undefined;
  const [selected,setSelected] = useState<Side>("b");
  const [pending,setPending] = useState<Side>();
  const side = pending ?? playing ?? selected;
  const [missing,setMissing] = useState<Side>();
  const request = useRef<AbortController | null>(null);
  useEffect(()=>()=>request.current?.abort(),[]);
  async function listen(next:Side) {
    request.current?.abort();
    setSelected(next);
    setMissing(undefined);
    setPending(undefined);
    let target = available[next];
    useVault.getState().selectRecording(null);
    if (playing === next && !useStore.getState().error) return toggle();
    if (!target) {
      request.current = new AbortController();
      const { signal } = request.current;
      setPending(next);
      target = await resolveCut(pair,next,signal).catch(()=>undefined);
      if (signal.aborted) return;
      setPending(undefined);
      const now = useStore.getState();
      if (now.queue[now.index]?.id !== current?.id || useVault.getState().selectedRecording) return;
    }
    if (!target) return setMissing(next);
    cancelAlbum();
    const at = playing ? audioSnapshot().time : 0;
    void play([target],0,undefined,false,at < (parseSecs(target.duration) || Infinity) ? at : 0);
  }
  return <div className="vc-pair" data-side={side}>
    <div className="vc-sleeves" aria-hidden="true">
      <Cover pair={pair} subtle/><Cover pair={pair}/>
    </div>
    <div className="vc-info">
      <h3 aria-live="polite">{pair.title}</h3>
      <p>{pair.artists}</p>
      <div role="group" aria-label="Compare recordings">
        {(["a","b"] as const).map(key=>{
          const active = playing === key && !paused;
          const Icon = active ? Pause : Play;
          const label = key === "a" ? "Official" : "feat. "+pair.guest;
          return <button key={key} onClick={()=>listen(key)} aria-pressed={side === key}
            aria-label={(active ? "Pause " : "Play ")+pair.title+" · "+label}
            aria-busy={pending === key}>
            <span><Icon size={15} strokeWidth={1.8} fill="currentColor"/></span>
            {label}
          </button>;
        })}
      </div>
      {missing && <p className="vc-help" role="status">{missing === "a" ? "Official version" : "Version with "+pair.guest} unavailable.</p>}
    </div>
  </div>;
}

export function AlternateShelf() {
  const [index,setIndex] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const select = (next:number) => {
    setIndex((next+comparisons.length)%comparisons.length);
    heading.current?.focus({preventScroll:true});
    heading.current?.scrollIntoView?.({block:"nearest"});
  };
  const pair = comparisons[index];
  return <section className="vc-library vc-alternates" aria-label="Verses you’ve never heard">
    <div className="vh-head">
      <h2 ref={heading} tabIndex={-1}>Verses you’ve never heard</h2>
      <div className="vh-arrows">
        <button aria-label="Previous comparison" onClick={()=>select(index-1)}><ChevronLeft size={21}/></button>
        <button aria-label="Next comparison" onClick={()=>select(index+1)}><ChevronRight size={21}/></button>
      </div>
    </div>
    <CompareCut key={pair.id} pair={pair}/>
    <h3>Explore other cuts</h3>
    <ul className="vc-songs">
      {comparisons.map((item,i)=>({item,i})).filter(({item})=>item!==pair).map(({item,i})=>
        <li key={item.id}>
          <button className="vc-track" onClick={()=>select(i)} aria-label={"Compare "+item.title+" with "+item.guest}>
            <span className="vc-cover"><Cover pair={item}/></span>
            <b>{item.title}</b><span className="vc-by">feat. {item.guest}</span><ArrowLeftRight size={17}/>
          </button>
        </li>)}
    </ul>
  </section>;
}
