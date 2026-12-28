import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Loader2, Pause, Play } from "lucide-react";
import { toggle, usePaused, useStore } from "../store";
import { playAlbum } from "./album";
import { openProject } from "./World";
import { projectArt, projects } from "./sessions";
import type { VaultRecord } from "./types";
import "./reel.css";

function stories() {
  const today = new Date();
  // Count calendar days regardless of daylight saving time.
  const days = (Date.UTC(today.getFullYear(),today.getMonth(),today.getDate()) - Date.UTC(2021,8,13)) / 86_400_000;
  return {
    Yandhi: <>Kanye announced <i>Yandhi</i> in 2018. When he turned to gospel, he reworked songs like “Selah” for <i>Jesus Is King</i>.</>,
    Narcissist: <>Carti teased his follow-up to <i>Whole Lotta Red</i> with a biker helmet and a date. {days.toLocaleString("en-US")} days later, we’re starting to think it might be delayed.</>,
    "The Outsiders": <>Juice WRLD planned to release his third album on his 21st birthday. After his death, his team put together <i>Legends Never Die</i> instead.</>,
  };
}
const size = projects.length;
const wrap = (i: number) => (i + size) % size;

function ProjectPlay({ title, groups }: { title: string; groups?: VaultRecord[][] }) {
  const [waiting, setWaiting] = useState<string>();
  const recording = useStore(s => s.queue[s.index]?.vault?.recording);
  const paused = usePaused();
  const current = recording && groups?.some(g => g.some(r => r.recording === recording));
  const busy = waiting === title;
  const start = async () => {
    if (!groups?.length) return;
    if (current) return toggle();
    setWaiting(title);
    try {
      await playAlbum(groups.map(g => g[0]), false, new Map(groups.map(g => [g[0].recording, g])));
    } finally {
      setWaiting(value => value === title ? undefined : value);
    }
  };
  const Icon = current && !paused ? Pause : Play;
  return <button className="vp-play" disabled={busy || !groups?.length} onClick={start}
    aria-label={(current && !paused ? "Pause " : "Play ") + title + " sessions"}>
    {busy ? <Loader2 className="animate-spin"/> : <Icon size={20} fill="currentColor"/>}
  </button>;
}

export function ProjectReel({ sessions }: { sessions?: Map<string,VaultRecord[][]> }) {
  const reel = useRef<HTMLElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const [{ index, direction }, setSlide] = useState({index: 0, direction: 0});
  const [artist, title] = projects[index];
  const { image, tint } = projectArt[title];
  const notes = stories();
  const groups = sessions?.get(title);
  const next = wrap(index + 1);
  const step = (d: number) => setSlide(s => ({ index: wrap(s.index + d), direction: d }));

  useEffect(() => {
    const el = reel.current!;
    // Latch through the momentum tail of a trackpad swipe. Leave vertical scrolling native.
    let distance = 0, last = 0, latched = false;
    function wheel(e: WheelEvent) {
      if (e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      if (e.timeStamp - last > 160) { distance = 0; latched = false; }
      last = e.timeStamp;
      if (latched) return;
      distance += e.deltaX * (e.deltaMode === 1 ? 16 : 1);
      if (Math.abs(distance) >= 48) { latched = true; step(Math.sign(distance)); }
    }
    el.addEventListener("wheel", wheel, {passive: false});
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  return <section ref={reel} className="vp-reel" aria-label="Unreleased projects" aria-roledescription="carousel"
    data-title={title} data-switched={!!direction}
    style={{ "--dir": direction || 1, "--art": "url("+image+")", "--glow": tint } as CSSProperties}
    onKeyDown={e => {
      if (e.altKey || e.metaKey || e.ctrlKey || !["ArrowLeft","ArrowRight"].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      step(e.key === "ArrowRight" ? 1 : -1);
    }}
    onPointerDown={e => {
      if (!e.isPrimary || e.button !== 0 || (e.target as Element).closest("button")) return;
      drag.current = {id:e.pointerId,x:e.clientX,y:e.clientY};
      e.currentTarget.setPointerCapture(e.pointerId);
    }}
    onPointerMove={e => {
      const start = drag.current;
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x;
      if (Math.abs(dx) > Math.abs(e.clientY - start.y))
        e.currentTarget.style.setProperty("--pull", Math.min(32, Math.max(-32,dx*.25))+"px");
    }}
    onLostPointerCapture={e => {
      if (drag.current?.id !== e.pointerId) return;
      drag.current = null;
      e.currentTarget.style.removeProperty("--pull");
    }}
    onPointerUp={e => {
      const start = drag.current;
      if (start?.id !== e.pointerId) return;
      const dx = start.x - e.clientX;
      if (Math.abs(dx) > Math.max(44,Math.abs(e.clientY - start.y)*1.35)) step(Math.sign(dx));
    }}>
    <div className="vp-light" aria-hidden="true">
      {projects.map(([,name]) => <div key={name} data-on={name === title}
        style={{"--tint":projectArt[name].tint} as CSSProperties}/>)}
    </div>
    <div className="vp-frame" aria-hidden="true">
      {projects.map(([,name]) => <img key={name} alt="" data-plate={name} data-on={name === title} src={projectArt[name].image} draggable={false}/>)}
      {!!direction && <div key={title} data-plate={title} className="vp-splice"><i/><i/></div>}
    </div>
    <div className="vp-content">
      <div className="vp-series">Unreleased projects</div>
      <div aria-live="polite" aria-atomic="true">
        <div key={title} className="vp-type">
          <h1 aria-label={title} data-print={title}>{title}</h1>
          <p>{artist}{!!groups?.length && <span>{groups.length} songs</span>}</p>
        </div>
        <div className="vp-story">
          {projects.map(([,name]) => <p key={name} aria-hidden={name !== title}>{notes[name]}</p>)}
        </div>
      </div>
      <div className="vp-actions">
        <ProjectPlay title={title} groups={groups}/>
        <button className="vp-open" onClick={() => openProject(artist,title)}>Explore songs <ArrowUpRight size={18}/></button>
      </div>
    </div>
    <div className="vp-transport">
      <div className="vp-index">
        <span>0{index+1}</span>
        {projects.map(([,name],i) => <button key={name} aria-label={"Show "+name} aria-pressed={i === index}
          onClick={() => { if (i !== index) step(i === next ? 1 : -1); }}/>)}
        <span>0{size}</span>
      </div>
      <div className="vp-next">
        <button aria-label="Previous project" onClick={() => step(-1)}><ArrowLeft size={18}/></button>
        <button aria-label="Next project" onClick={() => step(1)}>
          <span>Next</span><b key={next}>{projects[next][1]}</b><ArrowRight size={18}/>
        </button>
      </div>
    </div>
  </section>;
}
