import { useEffect, useRef, useState } from "react";

// The drifting wall of covers behind the sign-in (hello.tsx) and the website's front page (landing.tsx). Kept
// apart from the app so the front page draws without loading it.
const inApp = "__TAURI_INTERNALS__" in window;
// Reduce Motion: the app's own switch (store.ts sets data-motion), or the system's where the app isn't loaded.
const calmNow = () => (document.documentElement.dataset.motion ?? (matchMedia("(prefers-reduced-motion: reduce)").matches ? "reduce" : "")) === "reduce";

// What's playing most on Apple Music where you are (your language setting's region), kept for a day so the
// wall shows at once. That chart won't open in a browser, so the website shows the region's iTunes chart.
// ponytail: an unknown region falls back to the US.
const region = (navigator.language.split("-")[1] ?? "us").toLowerCase();
// Only the genres most people listen to: no kids' songs, soundtracks, worship or Christmas albums.
const LIKED = /hip-hop|rap|pop|r&b|alternative|dance|electronic|latin|afro/i;
async function chart(cc: string): Promise<string[]> {
  if (inApp) {
    const { fetch } = await import("@tauri-apps/plugin-http");
    const { feed } = await (await fetch(`https://rss.marketingtools.apple.com/api/v2/${cc}/music/most-played/100/albums.json`)).json() as { feed: { results: { artworkUrl100: string; genres: { name: string }[] }[] } };
    return feed.results.filter((r) => LIKED.test(r.genres[0]?.name)).map((r) => r.artworkUrl100);
  }
  const { feed } = await (await fetch(`https://itunes.apple.com/${cc}/rss/topalbums/limit=200/json`)).json() as { feed: { entry: { "im:image": { label: string }[]; category: { attributes: { label: string } } }[] } };
  return feed.entry.filter((e) => LIKED.test(e.category.attributes.label)).map((e) => e["im:image"].at(-1)!.label);
}
const big = (url: string) => url.replace(/\/\d+x\d+bb\./, "/400x400bb.");
// The last wall, however old: shown at once, and all there is when Apple can't be reached.
const kept = (): { at: number; covers: string[] } | undefined => { try { const v = JSON.parse(localStorage.wall ?? "null"); return v && Array.isArray(v.covers) ? v : undefined; } catch { return undefined; } };
// For a network that blocks Apple (a university's, say) on a first launch: a recent chart's covers, shipped in public/wall.
export const SHIPPED = Array.from({ length: 19 }, (_, i) => `${import.meta.env.BASE_URL}wall/${i + 1}.jpg`);
const COLS = 5;

// mine: your own covers instead (Settings → Account), when there are enough to fill it.
export function Wall({ mine, full }: { mine?: string[]; full?: boolean }) {
  const [chartCovers, setCovers] = useState(() => kept()?.covers ?? []);
  const own = (mine?.length ?? 0) >= 10;
  const covers = own ? mine! : chartCovers;
  const seen = useRef(false); // any cover showing yet
  useEffect(() => {
    if (own) return;
    // A network that drops Apple's requests rather than refusing them leaves covers loading for good: nothing in
    // five seconds, and the shipped ones show instead.
    const late = setTimeout(() => !seen.current && setCovers(SHIPPED), 5000);
    if ((kept()?.at ?? 0) > Date.now() - 864e5) return () => clearTimeout(late);
    // A day old: fetched again for next time. Nothing to show yet: the shipped ones, if Apple is out of reach.
    const fill = () => setCovers((c) => (c.length ? c : SHIPPED));
    chart(region).catch(() => chart("us")).then((all) => {
      if (!all.length) return fill();
      const c = all.map(big);
      try { localStorage.wall = JSON.stringify({ at: Date.now(), covers: c }); } catch {}
      setCovers((was) => (was.length ? was : c));
    }, fill);
    return () => clearTimeout(late);
  }, [own]);
  const all = Array.from({ length: Math.max(60, covers.length) }, (_, i) => covers[i % covers.length] ?? ""); // a short chart repeats, so no column runs out
  const cols = Array.from({ length: COLS }, (_, i) => all.filter((_, j) => j % COLS === i));
  return (
    <div aria-hidden className={`pointer-events-none absolute -inset-y-1/4 flex -rotate-6 scale-125 gap-4 opacity-90 ${full ? "inset-x-0 w-full" : "right-0 w-[min(78%,1100px)]"}`}>
      {cols.map((col, i) => (
        // Each column twice over, so sliding it by half loops without a seam; neighbours go opposite ways.
        <div key={i} className="wall-col flex h-max flex-1 flex-col self-start animate-[wall_linear_infinite]" style={{ animationDuration: `${(32 + i * 6) * (calmNow() ? 1.6 : 1)}s`, animationDirection: i % 2 ? "reverse" : "normal" }}>
          {[...col, ...col].map((src, j) => (
            <span key={j} className="mb-4 aspect-square w-full shrink-0 overflow-hidden rounded-xl outline-1 -outline-offset-1 outline-white/10">
              {src && <img src={src} alt="" loading="lazy" decoding="async" onLoad={(e) => ((seen.current = true), (e.currentTarget.style.opacity = "1"))} onError={(e) => !SHIPPED.includes(src) && (e.currentTarget.src = SHIPPED[(i * 7 + j) % SHIPPED.length])} className="size-full object-cover opacity-0 transition-opacity duration-700" />}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}
