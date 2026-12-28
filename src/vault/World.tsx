import { useProfileMirror } from "./mirror";
import { flushSync } from "react-dom";
import { ChevronDown, Play, Search, Shuffle } from "lucide-react";
import { calm, open, useSettings, useStore, type View } from "../store";
import { resolveVaultArtistKey } from "./engine";
import { aimLight, features, PhotoCredit, portraitFor, SpotlightArt } from "./SpotlightArt";
import { useEffect, useState, type CSSProperties } from "react";
import { inApp } from "../http";
import "./world.css";

type Destination = Extract<View, { name: "vault" }>;
type Eras = { name: string; eras: Map<string, Set<string>>; artwork: (era: string) => string | undefined };
// Only name the shared elements for this navigation. Cached pages stay hidden.
let flight: ViewTransition | undefined;
function morph(kind: "spotlight" | "project", go: () => void) {
  if (!document.startViewTransition || calm()) return go();
  flight?.skipTransition();
  const root = document.documentElement;
  root.dataset.vaultMotion = kind;
  const transition = document.startViewTransition(() => {
    flushSync(go);
    const page = document.querySelector<HTMLElement>("[data-pages] > div:not([hidden])");
    if (page) page.scrollTop = 0;
  });
  flight = transition;
  const finish = () => {
    if (flight !== transition) return;
    delete root.dataset.vaultMotion;
    flight = undefined;
  };
  void transition.finished.then(finish, finish);
}

export function openProject(id: string, era: string) {
  morph("project", () => open({ name: "vault", id, era, session: true }));
}

export function openSpotlight(name: string, banner: string) {
  morph("spotlight", () => open({ name: "vault", id: name, banner }));
}

export function enterVault(id = "", details: Partial<Omit<Destination, "name" | "id">> = {}, origin?: HTMLElement) {
  const go = () => open({ name: "vault", id, ...details });
  const root = document.documentElement;
  if (!document.startViewTransition || calm() || useStore.getState().stack.at(-1)?.name === "vault") return go();
  const rect = origin?.getBoundingClientRect();
  const x = rect ? rect.left + rect.width / 2 : 0, y = rect ? rect.top + rect.height / 2 : innerHeight / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  // Three overlapping ripples break up the perimeter as it crosses the window.
  const edge = (progress: number) => "polygon(" + Array.from({ length: 128 }, (_, i) => {
    const a = i * Math.PI / 64;
    const wave = Math.sin(7*a + progress*6) + .6*Math.sin(19*a - progress*4) + .3*Math.sin(41*a);
    const r = radius * progress * (1.12 + .05 * wave);
    return (x + r*Math.cos(a)).toFixed(1) + "px " + (y + r*Math.sin(a)).toFixed(1) + "px";
  }).join(",") + ")";
  root.classList.add("uw-infect");
  const transition = document.startViewTransition(() => flushSync(go));
  void transition.ready.then(() => {
    root.animate([0, .16, .35, .62, 1].map(progress => ({ clipPath: edge(progress) })), {
      duration: 680, easing: "cubic-bezier(.22,.62,.3,1)", pseudoElement: "::view-transition-new(root)",
    });
  }).catch(() => {}); // A second navigation can interrupt the snapshot.
  void transition.finished.finally(() => root.classList.remove("uw-infect"));
}

function ProfileSwitch({ unreleased, target }: { unreleased: boolean; target: View }) {
  const { ref, switchSide } = useProfileMirror(unreleased, target);
  return <div ref={ref} className="uw-switch" role="group" aria-label="Artist catalogue">
    {["Official", "Unreleased"].map((label,i) => {
      const active = unreleased === !!i;
      return <button key={label} aria-pressed={active} onClick={() => switchSide(active)}>
        {label}{active && <span className="uw-underline"/>}
      </button>;
    })}
  </div>;
}

export function VaultDoor({ artist }: { artist: { name: string; banner?: string; albums: Destination["albums"]; songs: { title: string }[]; singles: { title: string }[]; releaseTitles?: string[] } }) {
  const enabled = useSettings(s => s.vault);
  const id = resolveVaultArtistKey(artist.name);
  if (!enabled || !id) return null;
  return <ProfileSwitch unreleased={false} target={{ name: "vault", id, banner: portraitFor(id) || artist.banner, albums: artist.albums,
    releaseTitles: [...artist.releaseTitles ?? [], ...[...artist.songs, ...artist.singles].map(t => t.title)] }}/>;
}

function ReleasedDoor({ name }: { name: string }) {
  return <ProfileSwitch unreleased target={{ name: "artist", id: "", by: name }}/>;
}

function Art({ src }: { src?: string }) {
  return src ? <img src={src} alt="" onError={e => e.currentTarget.style.visibility = "hidden"} /> : null;
}

export function VaultHeader({ name, banner, artwork, eras, era, select, query, search, total, play, expanded, toggle }: Eras & {
  banner?: string; era: string; select: (v: string) => void; query: string; search: (v: string) => void;
  total: number; play: (shuffle: boolean) => void; expanded: boolean; toggle: () => void;
}) {
  const feature = features.find(f => f.name === name);
  const local = artwork(era) || banner || portraitFor(name) || [...eras.keys()].map(artwork).find(Boolean);
  const [photo, setPhoto] = useState<{ name: string; src: string }>();
  useEffect(() => {
    if (local || !inApp) return;
    let cancelled = false;
    void import("../yt").then(async ({ findArtist, art }) => {
      const match = await findArtist(name);
      const src = art(match?.thumb, 1200);
      if (!cancelled && src && match?.name.toLowerCase() === name.toLowerCase()) setPhoto({ name, src });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [local, name]);
  const cover = local || (photo?.name === name ? photo.src : undefined);
  const longest = Math.max(...name.split(" ").map(word => word.length));
  const style = { "--focus": feature?.focus ?? "50% 32%", "--spill": feature?.tint ?? "#82554c",
    "--fit": Math.min(11.7, 72 / longest) + "cqw" } as CSSProperties;
  return <>
    <ReleasedDoor name={name}/>
    <div className="uw-film" onPointerMove={aimLight} style={style} aria-hidden="true">
      {cover && <SpotlightArt feature={{ name, image: cover }}/>}
    </div>
    {name === "Kanye West" && cover === feature?.image && <PhotoCredit/>}
    <header className="uw-hero" style={style}>
      <h1>{name}</h1>
      <div className="uw-actions">
        <button disabled={!total} onClick={() => play(true)} aria-label="Shuffle unreleased songs"><Shuffle size={23}/></button>
        <button disabled={!total} onClick={() => play(false)} aria-label="Play unreleased songs"><Play size={22} fill="currentColor"/></button>
      </div>
    </header>
    <div className="uw-tools">
      <h2>{query ? "Results" : era === "__all__" ? expanded ? "All songs" : "Fan favourites" : era === "__cuts__" ? "Alternate cuts" : era === "__deep__" ? "Deep cuts" : era}</h2>
      <label className="uw-find"><Search size={15} /><input type="search" aria-label="Search unreleased" placeholder="Find a song" value={query} onChange={e => search(e.target.value)} /></label>
      <label className="uw-filter">{era === "__all__" ? "All eras" : "Filter"} <ChevronDown size={14}/>
        <select aria-label="Filter by era" value={era} onChange={e => select(e.target.value)}>
          <option value="__all__">All eras</option><option value="__cuts__">Alternate cuts</option><option value="__deep__">Deep cuts</option>
          {[...eras.keys()].map(e => <option key={e}>{e}</option>)}
        </select>
      </label>
      {total > 5 && <button onClick={toggle}>{expanded ? "Show less" : "Show all"}</button>}
    </div>
  </>;
}

export function EraShelf({ artwork, eras, select }: Eras & { select: (name: string) => void }) {
  const list = [...eras].filter(([era]) => artwork(era)).reverse();
  return list.length ? <><h2>By era</h2><div className="uw-shelf">{list.map(([era, songs]) =>
    <button key={era} onClick={() => select(era)}><Art src={artwork(era)}/><b>{era}</b><span>{songs.size} songs</span></button>)}</div></> : null;
}
