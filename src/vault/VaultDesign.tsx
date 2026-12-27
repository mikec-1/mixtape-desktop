import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Disc3, ChevronDown, Ellipsis, Loader2, Play, Search, Shuffle, X } from "lucide-react";
import { Mark } from "../mark";
import { useSettings } from "../store";
import { coverLightMap } from "../bars";
import type { VaultRecord } from "./types";
import covers from "./eraArt.json";
import "./vault.css";

export type VaultArt = { banner?: string; albums?: { title: string; thumb?: string }[] };
const aliases: Record<string, string> = {
  Certified: "Certified Lover Boy", "For All": "For All The Dogs", "What A Time": "What A Time To Be Alive",
  "$OME $EXY $ONGS 4 U": "$ome $exy $ongs 4 U",
};
export function eraName(raw?: string, artist?: string) {
  const name = raw?.replace(/\s*\[[VP]\d+\]$/, "").trim() || "Other";
  return artist === "Drake" && Object.hasOwn(aliases, name) ? aliases[name] : name;
}
export function eraArtwork(albums: VaultArt["albums"], artist?: string) {
  const fallback = new Map(Object.entries(covers)).get(artist ?? "");
  const images = new Map(albums?.map(a => [a.title.replace(/^Future & Juice WRLD Present\.\.\. /i, "").replace(/\s*\(Deluxe.*$/i, "").toLowerCase(), a.thumb]));
  return (era: string) => {
    const name = artist === "Drake" && era === "Views From The 6ix" ? "Views" : era;
    return images.get(artist === "Travis Scott" && name === "Birds" ? "birds in the trap sing mcknight" : name.toLowerCase())
    || (fallback && Object.hasOwn(fallback, name) ? (fallback as Record<string, string>)[name] : undefined);
  };
}

function Sleeve({ src }: { src?: string }) {
  const [failed, setFailed] = useState("");
  return <span className="vr-sleeve" aria-hidden>
    {src && src !== failed ? <img src={src} alt="" onError={() => setFailed(src)} /> : <Disc3 size={23} />}
  </span>;
}

export function VaultRow({ alternate, record, number, art, playing, loading, unavailable, tags, duration, versions, expanded, toggle, play, menu }: {
  alternate: boolean; record: VaultRecord; number: number; art?: string; playing: boolean; loading: boolean; unavailable: boolean;
  tags?: string[]; duration?: string; versions: number; expanded: boolean; toggle: () => void; play: () => void; menu: () => void;
}) {
  const era = eraName(record.era, record.trackerArtist);
  const credit = [record.artist, ...record.guests ?? []].join(", ");
  const detail = [alternate && "Alternate Cut", credit, ...(tags ?? []), ["Snippet", "Incomplete"].includes(record.completeness ?? "") ? record.completeness : null].filter(Boolean).join(" · ");
  return <div className="vr-row" data-playing={playing}>
    <button className="vr-song" onClick={play} disabled={loading} aria-label={"Play " + record.title} aria-description={alternate ? "Alternate Cut" : undefined}>
      <span>{loading ? <Loader2 size={16} className="animate-spin" /> : playing ? <Mark size={20} className="fill-current" /> : number}</span>
      <span className="vi-thumb"><Sleeve src={art} /><Play size={15} fill="currentColor" /></span>
      <span className="min-w-0"><b className="block truncate">{record.title}</b><span className="block truncate" title={detail}>{detail}</span></span>
    </button>
    <span className="vr-era truncate">{era}</span>
    <span>{versions > 1 && <button className="flex items-center gap-1" aria-expanded={expanded} onClick={toggle}>
      {versions} versions <ChevronDown size={14} className={expanded ? "rotate-180" : ""} />
    </button>}</span>
    <span className="text-right tabular-nums">{unavailable ? "Retry" : duration ?? "–:––"}</span>
    <button aria-label={"More options for " + record.title} onClick={menu}><Ellipsis size={18} /></button>
  </div>;
}

export function VersionPanel({ modern, title, close, children }: {
  modern: boolean; title: string; close: () => void; children: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = panel.current;
    const anchor = el?.previousElementSibling?.querySelector<HTMLButtonElement>("button[aria-expanded]");
    if (!modern || !el || !anchor || !el.showPopover) return;
    const rect = anchor.getBoundingClientRect();
    el.showPopover();
    const x = rect.left - el.offsetWidth - 14;
    el.style.left = Math.max(8, x > 8 ? x : rect.right - el.offsetWidth) + "px";
    const y = x > 8 ? rect.top - el.offsetHeight / 2 : rect.top - el.offsetHeight - 8;
    el.style.top = Math.max(8, Math.min(y, innerHeight - el.offsetHeight - 10)) + "px";
    const dismiss = () => el.hidePopover();
    const onToggle = () => { if (!el.matches(":popover-open")) close(); };
    const scroller = el.closest("[data-pages] > div");
    scroller?.addEventListener("scroll", dismiss);
    window.addEventListener("resize", dismiss);
    el.addEventListener("toggle", onToggle);
    return () => {
      el.removeEventListener("toggle", onToggle);
      scroller?.removeEventListener("scroll", dismiss);
      window.removeEventListener("resize", dismiss);
      dismiss();
    };
  }, [modern, title]);
  return <div ref={panel} popover={modern ? "auto" : undefined}
    className={modern ? "vr-versions" : "mx-3 mb-2 max-h-72 overflow-y-auto overscroll-contain rounded-lg bg-ink/[0.03] p-1"}
    onClick={e => e.stopPropagation()}>
    {modern && <b className="block truncate px-3 py-2">{title}</b>}
    {children}
  </div>;
}

export function InlineVaultHeader({ cuts, artwork, eras, era, query, select, search, play, total, expanded, toggle, limit }: {
  cuts: number; artwork: (name: string) => string | undefined; eras: Map<string, Set<string>>;
  era: string; query: string; select: (name: string) => void; search: (value: string) => void;
  play: (shuffle: boolean) => void; total: number; expanded: boolean; toggle: () => void; limit: number;
}) {
  const [allEras, setAllEras] = useState(false);
  const stripRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const strip = stripRef.current;
    if (!strip || allEras) return;
    const active = strip.querySelector<HTMLElement>('[aria-pressed="true"]');
    strip.scrollLeft = !active || era === "__all__" ? 0 : active.offsetLeft - (strip.clientWidth - active.clientWidth) / 2;
  }, [era, allEras]);
  const sorted = [...eras].sort(([, a], [, b]) => b.size - a.size);
  return <>
    <div className="vi-title">
      <div className="vi-tools">
        <label><Search size={16} />
          <input type="search" placeholder="Search unreleased" aria-label="Search unreleased" value={query} onChange={e => search(e.target.value)} />
        </label>
        <button className="press" onClick={() => play(false)} disabled={!total}><Play size={16} fill="currentColor" /> Play all</button>
        <button className="press" onClick={() => play(true)} disabled={!total} aria-label="Shuffle unreleased"><Shuffle size={18} /></button>
        {total > limit && <button onClick={toggle} aria-expanded={expanded}>{expanded ? "Show less" : "Show all"}</button>}
      </div>
    </div>
    <div className="vi-filters">
      <div ref={stripRef} className="vi-strip" data-open={allEras} role="group" aria-label="Filter unreleased songs">
        <button aria-pressed={era === "__all__" && !query.trim()} onClick={() => {
          select("__all__"); setAllEras(false);
        }}>
          <Mark size={18} className="fill-current" /> All Unreleased
        </button>
        {cuts > 0 && <button aria-pressed={era === "__cuts__"} onClick={() => {
          select(era === "__cuts__" ? "__all__" : "__cuts__");
          setAllEras(false);
        }}>
          <Disc3 size={18} /> Alternate Cuts <span>{cuts}</span>
        </button>}
        {sorted.map(([name, songs]) => <button key={name} aria-pressed={era === name} onClick={() => {
          select(era === name ? "__all__" : name);
          setAllEras(false);
        }}>
          <Sleeve src={artwork(name)} />
          {name} <span>{songs.size}</span>{era === name && <X size={13} />}
        </button>)}
      </div>
      <button className="vi-expand" aria-expanded={allEras} aria-label={allEras ? "Collapse eras" : "Show all eras"}
        onClick={() => setAllEras(v => !v)}><ChevronDown size={18} className={allEras ? "rotate-180" : ""} /></button>
    </div>
  </>;
}

// Paint a static, wide crop once. The drawer can resize without repainting the artwork.
function VaultBars({ banner }: { banner?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || typeof CanvasRenderingContext2D === "undefined") return;
    let cancelled = false;
    void coverLightMap(banner, "UNRELEASED").then(({ light, size }) => {
      const ctx = canvas.getContext("2d");
      if (cancelled || !ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "white";
      const cell = 10, cols = canvas.width / cell, rows = canvas.height / cell;
      for (let y = 0; y < rows; y++) {
        const row = Math.floor((0.16 + 0.65 * y / rows) * size);
        for (let x = 0; x < cols; x++) {
          const pos = x / cols * (size - 1);
          const i = Math.floor(pos), k = row * size + i;
          const v = light[k] + (light[k + 1] - light[k]) * (pos - i);
          const h = Math.min(9.6, 1 + 8 * v ** .8 + 3 * (1 - y / rows));
          ctx.globalAlpha = .24 + .76 * v;
          ctx.fillRect(x * cell + 3, y * cell + (cell - h) / 2, 4, h);
        }
      }
    });
    return () => { cancelled = true; };
  }, [banner]);
  return <canvas ref={ref} width={2000} height={180} className="vi-bars" aria-hidden />;
}

export function VaultReveal({ inline, count, eras, banner, revealed, toggle, children }: {
  inline: boolean; count: number; eras: number; banner?: string; revealed: boolean; toggle: () => void; children: React.ReactNode;
}) {
  const panelId = useId();
  const reduced = useSettings(s => s.reduceMotion === "on");
  if (!inline) return <>{children}</>;
  return <div className="vi-drawer" data-reduced={reduced}>
    <h2 className="vi-cover-heading">
      <button className="vi-cover" aria-expanded={revealed} aria-controls={panelId} onClick={toggle}>
        <VaultBars banner={banner} />
        <span className="vi-wordmark">
          <strong>UNRELEASED</strong>
          <span><Mark size={18} className="fill-current" />{count.toLocaleString()} songs · {eras} eras</span>
        </span>
        <span className="vi-arrow"><ChevronDown size={23} /></span>
      </button>
    </h2>
    <div id={panelId} className="vi-reveal" inert={!revealed} data-open={revealed}>
      <div>{children}</div>
    </div>
  </div>;
}
