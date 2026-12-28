import yandhi from "./art/yandhi.webp";
import narcissist from "./art/narcissist.webp";
import outsiders from "./art/outsiders.webp";
import { useState } from "react";
import { ArrowUpRight, Loader2, Play, Shuffle } from "lucide-react";
import { notify, open, useSettings, useStore } from "../store";
import { searchKind } from "../yt";
import { useProfileMirror } from "./mirror";
import { PhotoCredit, portraitFor, SpotlightArt } from "./SpotlightArt";
import covers from "./eraArt.json";
import "./sessions.css";

export const projects = [["Playboi Carti","Narcissist"],["Kanye West","Yandhi"],["Juice WRLD","The Outsiders"]] as const;
export const projectArt = {
  Yandhi: { image: yandhi, tint: "#9674cd" },
  Narcissist: { image: narcissist, tint: "#cf1622" },
  "The Outsiders": { image: outsiders, tint: "#ca518a" },
};
const titleFor = (era:string) => era === "Birds" ? "Birds in the Trap Sing McKnight" : era;
const key = (s:string) => s.toLowerCase().replace(/\s*[(\[]deluxe.*$/,"").replace(/[^a-z0-9]/g,"");
export function matchSession(artist:string, title:string) {
  const name = Object.keys(covers).find(a=>key(a)===key(artist));
  if (!name) return;
  const era = Object.keys(covers[name as keyof typeof covers]).find(e=>key(titleFor(e))===key(title));
  if (era) return {name,era};
}
export function openSession(id:string, era:string) {
  open({ name:"vault", id, era, session:true });
}
function AlbumSwitch({ name, era, albumId, released }: {name:string;era:string;albumId:string;released?:boolean}) {
  const {ref,switchSide} = useProfileMirror(!released, released
    ? { name:"vault", id:name, era, session:true, albumId }
    : { name:"collection", id:albumId });
  return <div className="uw-switch" role="group" aria-label="Album catalogue" ref={ref}>
    <button aria-pressed={!!released} onClick={()=>switchSide(!!released)}>Released{released && <span className="uw-underline"/>}</button>
    <button aria-pressed={!released} onClick={()=>switchSide(!released)}>Unreleased{!released && <span className="uw-underline"/>}</button>
  </div>;
}
export function AlbumDoor({id, artist, title}:{id:string;artist:string;title:string}) {
  const enabled = useSettings(s=>s.vault);
  const pair = enabled && matchSession(artist,title);
  return pair ? <AlbumSwitch {...pair} albumId={id} released/> : null;
}
export function SessionHeader({name,era,albumId,query,search,total,play}:{
  name:string;era:string;albumId?:string;query:string;search:(q:string)=>void;total:number;play:(shuffle:boolean)=>void;
}) {
  const [busy,setBusy] = useState(false);
  const project = !matchSession(name,titleFor(era));
  const featured = projects.find(([a,e]) => a === name && e === era);
  const art = featured && projectArt[featured[1]];
  const image = art?.image || (covers as Record<string,Record<string,string>>)[name]?.[era] || portraitFor(name);
  const released = async () => {
    const from = useStore.getState().stack.at(-1);
    setBusy(true);
    const results = await searchKind(name+" "+titleFor(era),"album").catch(()=>[]);
    setBusy(false);
    if (useStore.getState().stack.at(-1)!==from) return;
    const album = results.find(a=>matchSession(a.by ?? "",a.title)?.era===era && key(a.by ?? "")===key(name));
    if (album) open({name:"collection",id:album.id});
    else notify({warn:true,text:"Couldn’t find the released album for "+era});
  };
  return <>
    {albumId ? <AlbumSwitch name={name} era={era} albumId={albumId}/> : !project &&
      <button className="vs-release" disabled={busy} onClick={released}>Released album {busy?<Loader2 size={15} className="animate-spin"/>:<ArrowUpRight size={15}/>}</button>}
    <div className="uw-film">{art ? <img src={art.image} alt="" className="size-full object-cover"/> : image && <SpotlightArt feature={{name,image}}/>}</div>
    <header className="uw-hero vs-info">
      <div className="vs-print" data-project={featured?.[1]}>{image && <img src={image} alt=""/>}</div>
      {!art && name==="Kanye West" && <PhotoCredit/>}
      <h1>{era}</h1>
      <button className="vs-by" onClick={()=>open({name:"vault",id:name})}>{name} <ArrowUpRight size={15}/></button>
      <div className="uw-actions">
        <button aria-label="Shuffle sessions" disabled={!total} onClick={()=>play(true)}><Shuffle size={21}/></button>
        <button aria-label="Play sessions" disabled={!total} onClick={()=>play(false)}><Play size={21} fill="currentColor"/></button>
      </div>
    </header>
    <div className="uw-tools"><h2>{project?"Project sessions":"Album sessions"}</h2>
      <span>{total} {total===1?"song":"songs"}</span>
      <input type="search" value={query} placeholder="Find a song" aria-label="Search sessions" onChange={e=>search(e.target.value)}/>
    </div>
  </>;
}
