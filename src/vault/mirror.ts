import { useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { create } from "zustand";
import { back, calm, open, useStore, type View } from "../store";
import { resolveVaultArtistKey } from "./engine";
import "./mirror.css";

// Render the destination in the ordinary page cache. A cancelled swipe never
// touches history, and committing keeps that same mounted page.
export const useMirror = create<{ preview?: View }>(() => ({}));

function destination(target: View) {
  const previous = useStore.getState().stack.at(-2);
  if (previous?.name === "collection" && target.name === "collection" && previous.id === target.id) return previous;
  if (previous?.name === "vault" && target.name === "vault" && previous.id === target.id &&
      (target.session ? previous.session && previous.era === target.era : !previous.session)) return previous;
  if (previous?.name === "artist" && target.name === "artist" &&
      (!previous.by || resolveVaultArtistKey(previous.by) === target.by)) return previous;
  return target;
}

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const duration = 760;
let running: ReturnType<typeof stage> | undefined;
let ignoreWheelUntil = 0;

function stage(source: HTMLElement, target: View, direction: number) {
  const from = useStore.getState().stack.at(-1);
  const viewport = source.parentElement!;
  const commit = () => useStore.getState().stack.at(-2) === target ? back() : open(target);
  if (calm() || !source.animate) { commit(); return; }
  flushSync(() => useMirror.setState({ preview: target }));
  const next = viewport.querySelector<HTMLElement>("[data-mirror-target]");
  if (!next) {
    useMirror.setState({ preview: undefined });
    commit();
    return;
  }
  const saved = next.scrollTop;
  next.scrollTop = 0;
  const bounds = viewport.getBoundingClientRect();
  const zoom = bounds.width / viewport.offsetWidth || 1;
  const center = bounds.left + bounds.width / 2;
  const h = Math.min(bounds.height, 1000);
  const animations: Animation[] = [];
  let frame = 0, progress = 0, done = false;
  // Every layer shares the same clock, including while scrubbing in reverse.
  function add(el: Element, frames: Keyframe[]) {
    const anim = el.animate(frames, { duration, fill: "both" });
    anim.pause();
    anim.currentTime = 0;
    animations.push(anim);
  }
  // Measure words before hiding either heading. Each word crosses once, even
  // when one side fits the whole name on a line and the other wraps it.
  const lettering = document.createElement("span");
  lettering.className = "um-lettering";
  lettering.ariaHidden = "true";
  viewport.append(lettering);
  function words(page: HTMLElement) {
    const el = page.querySelector<HTMLElement>(".art-name,.uw-hero h1,.rec-title");
    const text = el?.firstChild;
    if (!el || !text || text.nodeType !== Node.TEXT_NODE) return [];
    const range = document.createRange();
    return Array.from((text.textContent ?? "").matchAll(/\S+/g), match => {
      range.setStart(text, match.index);
      range.setEnd(text, match.index + match[0].length);
      return { name:match[0], box:range.getBoundingClientRect(), style:getComputedStyle(el) };
    });
  }
  const starts = words(source), ends = words(next);
  const shared = starts.length && starts.length === ends.length && starts.every((w,i) => w.box.width && ends[i].box.width) &&
    starts.every((w,i) => w.name.toLowerCase() === ends[i].name.toLowerCase());
  if (shared) {
    viewport.dataset.sharedName = "";
    const lines = starts.length === 2 ? 2 : 1;
    const gap = starts[0].box.height*.15;
    const width = starts.reduce((sum,w) => sum + w.box.width,0) + gap*(starts.length-1);
    const size = Math.min(1.1, h*.17 / starts[0].box.height, bounds.width*.84 / width);
    let x = center - width*size/2;
    starts.forEach(({name,box,style},i) => {
      const el = document.createElement("span");
      el.textContent = name;
      Object.assign(el.style, {
        fontFamily:style.fontFamily, fontWeight:style.fontWeight, fontSize:style.fontSize,
        lineHeight:style.lineHeight, fontStretch:style.fontStretch, letterSpacing:style.letterSpacing,
        left:(box.left-bounds.left)/zoom+"px", top:(box.top-bounds.top)/zoom+"px",
        width:box.width/zoom+"px", height:box.height/zoom+"px",
      });
      lettering.append(el);
      const dest = ends[i].box;
      const midX = lines===2 ? center : x + box.width*size/2;
      x += (box.width+gap)*size;
      const midY = bounds.top+h*(lines===2 ? .267+i*.135 : .34);
      const move = (cx:number, cy:number, w:number, height:number) =>
        "translate3d("+(cx-box.left-box.width/2)/zoom+"px,"+(cy-box.top-box.height/2)/zoom+"px,0) scale("+w+","+height+")";
      const fringe = (n:number) => -n+"px 0 var(--vault-ember),"+n+"px 0 var(--vault-char),0 4px 28px #0006";
      // Let stacked words separate horizontally before they share a baseline.
      const bridge = (side: typeof starts, offset:number): Keyframe[] => {
        if (lines!==2 || Math.abs(side[0].box.top-side[1].box.top)>3) return [];
        const r = side[i].box;
        const cx = (side[0].box.left+side[1].box.right)/2;
        const w = (size+r.width/box.width)/2;
        const spread = (side[1-i].box.width+gap)*.5;
        return [{offset,transform:move((cx+center)/2+(i?1:-1)*spread,
          (r.top+r.height/2+midY)/2,w,(size+r.height/box.height)/2),textShadow:fringe(2)}];
      };
      add(el, [
        {offset:0,transform:move(box.left+box.width/2, box.top+box.height/2,1,1),color:style.color,textShadow:fringe(direction>0?0:1)},
        ...bridge(starts,.25),
        {offset:.5,transform:move(midX,midY,size,size),color:"white",textShadow:fringe(6)},
        ...bridge(ends,.75),
        {offset:1,transform:move(dest.left+dest.width/2,dest.top+dest.height/2,dest.width/box.width,dest.height/box.height),color:ends[i].style.color,textShadow:fringe(direction>0?1:0)},
      ]);
    });
  }
  function pose(page: HTMLElement, incoming: boolean) {
    const sign = direction * (incoming ? -1 : 1);
    const play = (el: Element, frames: Keyframe[]) => add(el, incoming ? frames.reverse() : frames);
    const move = (selector: string, y: number, scale: number, role: "title" | "list" | "button") => {
      const el = page.querySelector<HTMLElement>(selector);
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width) return;
      const dx = (center - rect.left - rect.width / 2) / zoom;
      const dy = (bounds.top + h * y - rect.top - rect.height / 2) / zoom;
      const path = (n: number, size: number) => ({
        translate: dx*n + "px " + dy*n + "px", scale: String(size),
      });
      if (role === "list") {
        play(el, [
          { ...path(0,1), opacity:1, filter:"blur(0px)" },
          { ...path(.45,.95), opacity:.9, filter:"blur(.5px)" },
          { ...path(1,scale), opacity:.36, filter:"blur(4px)" },
          { ...path(1.4,scale), opacity:0 }, {opacity:0},
        ]);
      } else {
        const split = (n: number) => sign * -n + "px 0 var(--vault-ember)," + sign*n + "px 0 var(--vault-char)";
        play(el, [
          path(0,1), { ...path(.44,1), textShadow:split(1.6) },
          { ...path(1,scale), textShadow:split(6) },
          { ...path(1.56,1), textShadow:split(2) }, path(2,1),
        ]);
      }
    };
    const title = page.querySelector<HTMLElement>(".art-name,.uw-hero h1,.rec-title");
    if (title && !shared) {
      const size = parseFloat(getComputedStyle(title).fontSize);
      move(".art-name,.uw-hero h1,.rec-title",page.querySelector(".rec-cover,.vs-print") ? .55 : .34, Math.min(1.12, h*.151/size), "title");
    }
    const isAlbum = !!page.querySelector(".rec-cover,.vs-print");
    move(".uw-actions button:last-child,.art-controls > button:first-child,.rec-act > button:first-child",isAlbum ? .67 : .58,1,"button");
    move(".uw-actions button:first-child,.art-controls > button:nth-child(3),.rec-act > button:nth-child(2)",isAlbum ? .74 : .495,.84,"button");
    move(".rec-cover,.vs-print",.29,.64,"button");
    move(".art-gl,.uw-fold > ol,.rec-songs",.79,.72,"list");
    const art = page.querySelector(".art-banner-wrap,.uw-film");
    if (art && !isAlbum) play(art, [
      {scale:"1",translate:"0px",filter:"blur(0px)"}, {scale:"1.045",translate:sign+"% 0",filter:"blur(0px)"},
      {scale:"1.09",translate:sign*2+"% 0",filter:"blur(7px) brightness(.64)"},
      {scale:"1.15",filter:"blur(7px)"}, {scale:"1.16",translate:sign*6+"% 0"},
    ]);
    for (const el of page.querySelectorAll(".vs-by,.rec-act > :nth-child(n+3),.rec-side .sys,.uw-tools,.art-l > div:first-child > :not(h1),.art-controls > :not(:first-child,:nth-child(3)),.vh-credit-photo")) {
      play(el, [{opacity:1,translate:"0px"}, { opacity:0,translate:sign*58+"px" }, {opacity:0}, {opacity:0}, {opacity:0}]);
    }
    const line = page.querySelector(".uw-underline");
    const buttons = page.querySelectorAll(".uw-switch button");
    if (line && buttons.length === 2) {
      const a = buttons[0].getBoundingClientRect(), b = buttons[1].getBoundingClientRect();
      play(line, [{translate:"0px"}, {translate:sign*(b.left+b.width/2-a.left-a.width/2)/zoom+"px 0"}]);
    }
  }
  pose(source,false);
  pose(next,true);
  add(source, [{opacity:1,offset:0},{opacity:1,offset:.41},{opacity:0,offset:.59},{opacity:0}]);
  const light = document.createElement("span");
  light.className = "um-light";
  viewport.append(light);
  add(light, [ {opacity:0,translate:-direction*45+"% 0"}, {opacity:.14}, {opacity:1,translate:"0px"}, {opacity:.14}, {opacity:0,translate:direction*45+"% 0"} ]);
  const stop = useStore.subscribe(s => { if (s.stack.at(-1) !== from) finish(false); });
  function finish(accept: boolean) {
    if (done) return;
    done = true;
    stop();
    running = undefined;
    cancelAnimationFrame(frame);
    for (const anim of animations) anim.cancel();
    light.remove();
    lettering.remove();
    delete viewport.dataset.sharedName;
    if (!accept && next) next.scrollTop = saved;
    flushSync(() => {
      useMirror.setState({ preview: undefined });
      if (accept) commit();
    });
  }
  function seek(value: number) {
    if (done) return;
    cancelAnimationFrame(frame);
    progress = clamp(value);
    for (const anim of animations) anim.currentTime = progress*duration;
  }
  function settle(accept: boolean) {
    if (done) return;
    cancelAnimationFrame(frame);
    const start = performance.now(), origin = progress, end = Number(accept);
    const length = Math.max(100, duration * Math.sqrt(Math.abs(end-origin)));
    const tick = (now: number) => {
      const t = clamp((now-start)/length);
      seek(origin+(end-origin)*(1-(1-t)**2*(1+1.6*t)));
      if (t === 1) finish(accept);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }
  return { source, seek, settle, get progress() { return progress; } };
}

export function useProfileMirror(unreleased: boolean, target: View) {
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef(target);
  latest.current = target;
  const direction = unreleased ? -1 : 1;
  function switchSide(active: boolean) {
    const page = ref.current?.closest<HTMLElement>("[data-pages] > div");
    if (running) { running.settle(!active); return; }
    if (active) return;
    const dest = destination(latest.current);
    if (!page) return dest === latest.current ? open(dest) : back();
    running = stage(page,dest,direction);
    running?.settle(true);
  }
  useEffect(() => {
    const page = ref.current?.closest<HTMLElement>("[data-pages] > div");
    if (!page) return;
    let startX = 0, startY = 0, id: number | undefined, wheel = 0, last = 0;
    let timer: ReturnType<typeof setTimeout>;
    let drag: typeof running;
    const allowed = (e: Event) => {
      const el = e.target as HTMLElement;
      return !page.hidden && !page.inert && !calm() && !page.scrollTop &&
        !!el.closest(".art,.uw-fold,.rec-side") && !el.closest("button,a,input,select,label,ol,.art-gl,.uw-tools,[draggable=true]");
    };
    const begin = () => {
      if (running && running.source !== page) return;
      running ??= stage(page,destination(latest.current),direction);
      drag = running;
    };
    const end = (cancel = false) => {
      if (drag) drag.settle(!cancel && drag.progress >= .36);
      drag = undefined;
      wheel = 0;
      id = undefined;
    };
    const down = (e: PointerEvent) => {
      if (!e.isPrimary || e.button || !allowed(e) || running) return;
      clearTimeout(timer);
      wheel=0; startX=e.clientX; startY=e.clientY; id=e.pointerId;
    };
    const move = (e: PointerEvent) => {
      if (id !== e.pointerId) return;
      const dx = (e.clientX-startX)*direction;
      if (!drag) {
        if (Math.abs(e.clientY-startY)>12 || dx < -10) return end(true);
        if (dx < 10) return;
        page.setPointerCapture(e.pointerId);
        begin();
      }
      drag?.seek(dx/(page.clientWidth*.58));
    };
    const blur = () => { if (drag || id != null) end(true); };
    window.addEventListener("blur",blur);
    const up = (e: PointerEvent) => { if (id===e.pointerId) end(e.type!=="pointerup"); };
    const scroll = (e: WheelEvent) => {
      const now = performance.now();
      if (e.ctrlKey || id != null || Math.abs(e.deltaX)<Math.abs(e.deltaY)*1.45 || !allowed(e)) return;
      const dx = -e.deltaX*direction;
      if (!drag && (running || now<ignoreWheelUntil || (!wheel && dx<=0))) return;
      e.preventDefault();
      if (now-last>150 && !drag) wheel=0;
      last=now;
      wheel = Math.max(0,wheel+dx);
      if (wheel>12 && !drag) begin();
      drag?.seek(wheel / Math.min(480,page.clientWidth*.5));
      clearTimeout(timer);
      const release = () => { ignoreWheelUntil=performance.now()+350; end(); };
      if (drag?.progress===1) release();
      else timer=setTimeout(release,105);
    };
    page.addEventListener("wheel",scroll,{passive:false});
    page.addEventListener("pointerdown",down);
    window.addEventListener("pointermove",move);
    window.addEventListener("pointerup",up);
    window.addEventListener("pointercancel",up);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("blur",blur);
      page.removeEventListener("wheel",scroll);
      page.removeEventListener("pointerdown",down);
      window.removeEventListener("pointermove",move);
      window.removeEventListener("pointerup",up);
      window.removeEventListener("pointercancel",up);
      if (drag) end(true);
    };
  },[direction]);
  return { ref, switchSide };
}
