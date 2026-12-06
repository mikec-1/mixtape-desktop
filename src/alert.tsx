import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { currentMonitor, getCurrentWindow, PhysicalPosition } from "@tauri-apps/api/window";
import { Play, X } from "lucide-react";
import { fmtDate, useT } from "./i18n";

// The new-release card (views.tsx tell): a borderless, transparent window at the top right, so this card is the whole
// window. Imports nothing from store, so it never builds a second player; the main window plays and opens for it.
export type Card = { id: string; title: string; by?: string; kind?: string; out: string; thumb?: string; wash?: string; calm: boolean };
const root = document.documentElement, win = getCurrentWindow();
try { root.dataset.theme = JSON.parse(localStorage.settings ?? "{}").state?.theme ?? "system"; } catch { root.dataset.theme = "system"; }
root.style.background = document.body.style.background = "transparent";
// A panel (lib.rs float), so it shows over full-screen apps without taking focus, 16pt in from the screen's top right corner.
void invoke("float").then(async () => {
  const m = await currentMonitor();
  if (m) await win.setPosition(new PhysicalPosition(m.workArea.position.x + m.workArea.size.width - Math.round(400 * m.scaleFactor), m.workArea.position.y + Math.round(12 * m.scaleFactor)));
  await win.show();
});
// Slides in from the screen's edge and back out; only fades under Reduce Motion.
const css = `
@keyframes card-in { from { opacity: 0; transform: translateX(72px) } }
@keyframes card-out { to { opacity: 0; transform: translateX(72px) } }
@keyframes card-fade { from { opacity: 0 } }
@keyframes card-fade-out { to { opacity: 0 } }
.card { animation: card-in 0.45s cubic-bezier(0.22, 1.2, 0.36, 1) both }
.card[data-out] { animation: card-out 0.28s cubic-bezier(0.4, 0, 1, 1) both }
:root[data-motion="reduce"] .card { animation: card-fade 0.2s both }
:root[data-motion="reduce"] .card[data-out] { animation: card-fade-out 0.2s both }`;

export default function Alert() {
  const tr = useT();
  const [cards, setCards] = useState<Card[]>(() => { try { return JSON.parse(decodeURIComponent(location.hash.slice(1))); } catch { return []; } });
  const [i, setI] = useState(0), [held, setHeld] = useState(false), [out, setOut] = useState(false), c = cards[i];
  // More while it's up (views.tsx sends them here) wait their turn.
  useEffect(() => {
    const off = listen<Card[]>("cards", (e) => setCards((cs) => [...cs, ...e.payload]));
    return () => void off.then((f) => f());
  }, []);
  useEffect(() => void (root.dataset.motion = c?.calm ? "reduce" : ""), [c]);
  // Each stays 7 seconds, and as long as the pointer is on it; then the next, or the window closes.
  useEffect(() => {
    if (!c) return void win.close();
    if (held || out) return;
    const t = setTimeout(() => setOut(true), 7000);
    return () => clearTimeout(t);
  }, [c, held, out]);
  if (!c) return null;
  const leave = () => setOut(true);
  const day = (out: string) => {
    const ago = Math.round((Date.parse(new Date().toISOString().slice(0, 10)) - Date.parse(out)) / 864e5);
    return ago <= 0 ? tr("common.today") : ago === 1 ? tr("common.yesterday") : fmtDate(new Date(`${out}T12:00`), { weekday: "long" });
  };
  const kind = c.kind?.toLowerCase();
  const heading = kind === "album" ? tr("alert.newAlbum") : kind === "single" ? tr("alert.newSingle") : kind === "ep" ? tr("alert.newEp") : c.kind ? tr("alert.newKind", { kind: c.kind }) : tr("alert.newRelease");
  const background = `radial-gradient(130% 160% at 0% 50%, color-mix(in oklab, ${c.wash ?? "var(--color-brand)"} 40%, transparent), transparent 72%), var(--color-paper)`;
  return (
    <>
      <style>{css}</style>
      <div key={i} data-out={out || undefined} onAnimationEnd={(e) => e.target === e.currentTarget && out && (setOut(false), setI(i + 1))} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} style={{ background }} className="card group relative flex h-screen items-center gap-3.5 overflow-hidden rounded-[18px] p-2.5 pr-4 text-ink select-none">
        <button onClick={() => (void emit("remote", ["show", { name: "collection", id: c.id }]), leave())} aria-label={tr("alert.openTitle", { title: c.title })} className="hit" />
        <img src={c.thumb} alt="" className="pointer-events-none size-24 shrink-0 rounded-[8px] bg-disc object-cover shadow-[0_3px_14px_rgb(0_0_0/0.25)]" />
        <div className="pointer-events-none grid min-w-0 flex-1 gap-1">
          <span className="truncate text-[10.5px] font-semibold tracking-[0.06em] text-muted uppercase">{heading} · {day(c.out)}</span>
          <b className="text-display line-clamp-2 text-[22px] leading-[0.98] tracking-[-0.02em]">{c.title}</b>
          <span className="truncate text-[13px] font-semibold text-muted">{c.by}</span>
        </div>
        <button onClick={() => (void emit("play-record", c.id), leave())} aria-label={tr("alert.playTitle", { title: c.title })} className="press relative grid size-[42px] shrink-0 place-items-center rounded-full bg-brand text-white shadow-[0_3px_14px_rgb(0_0_0/0.3)]"><Play size={15} className="ml-0.5 fill-current" /></button>
        <button onClick={leave} aria-label={tr("common.close")} className="press absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full text-muted opacity-0 transition-opacity group-hover:opacity-100 hover:text-ink"><X size={13} strokeWidth={2.5} /></button>
      </div>
    </>
  );
}
