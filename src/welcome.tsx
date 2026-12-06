import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Check, ChevronLeft, ClipboardPaste, Disc3, FileJson, FileSpreadsheet, FolderPlus, Heart, Link2, ListVideo, Moon, Sparkles, Sun, Upload, UserRound, type LucideIcon } from "lucide-react";
import { calm, follow, onSysCalm, useLibrary, useSettings, useStore, type Followed, type Playlist } from "./store";
import { extractSpotifyTrackLinks, importLink, importPlaylistFile, importSpotifyClipboard, importYouTubeMusic, isLink, pickPlaylists, type PublicSpotifyPlaylist } from "./import";
import { canSignIn, setProfile, useAccount } from "./account";
import { addFolder, canHaveFiles, useLocal } from "./local";
import { Dots, openLink, pickExport, PlaylistCover, quiet, restore, solid } from "./views";
import { Logo } from "./done";
import { LANG_NAMES, LANGS, setLang, tc, useLang, useT, type PlainKey } from "./i18n";
import { connectProfile, disconnect, importPublicPlaylists, importSpotifyData, pickSpotifyData, profilePlaylists, useSpotify } from "./spotify";
import { useYtMusic } from "./yt";
import { Hello } from "./hello";
import { art, artist, findArtist, type SearchArtist, type Track } from "./yt";

// The first time it opens: sign in or carry on without, bring your music, pick a few artists. Each
// can be skipped; none comes back (Settings has all of it).
// preview: shown again from Settings → About, so it starts at sign-in even when you're signed in.
export function Welcome({ onDone, preview, devMode }: { onDone: () => void; preview?: boolean; devMode?: boolean }) {
  const tr = useT();
  const signedIn = useAccount((s) => !!s.user);
  // Sign-in is step 0 only in the preview: the app's own wall comes first, and Not now there lands on Bring your music.
  const first = preview ? 0 : 1;
  const [step, setStep] = useState(first);
  const [demo, setDemo] = useState(() => import.meta.env.DEV && new URLSearchParams(location.search).get("welcome") === "demo");
  const was = useRef(signedIn);
  useEffect(() => void (signedIn && !was.current && setStep((s) => Math.max(s, 1)), (was.current = signedIn)), [signedIn]);
  // The end says welcome, holds a moment, then fades into the app.
  const [bye, setBye] = useState<"hi" | "out">();
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const finish = () => {
    if (!preview && !devMode) {
      try { localStorage.onboarded = 1; } catch {}
      if (signedIn) setProfile({ welcomed: true });
    }
    setBye("hi");
    timers.current.push(setTimeout(() => setBye("out"), 1300), setTimeout(onDone, 1750));
  };
  if (step === 0) return <Hello onSkip={() => setStep(1)} />;
  if (bye)
    return (
      <div data-tauri-drag-region className={`fixed inset-0 z-50 grid place-items-center bg-paper ${bye === "out" ? "animate-[fade_450ms_var(--ease-out)_reverse_both]" : ""}`}>
        <h1 className="animate-[rise_600ms_var(--ease-out)_both] text-center text-[clamp(48px,7vw,96px)] leading-[0.9] text-display tracking-[-0.035em]">{tr("welcome.welcomeToBefore")}<span className="text-brand">Mixtape</span>.</h1>
      </div>
    );
  return (
    <div role="dialog" aria-modal aria-label={tr("welcome.ariaLabel")} data-tauri-drag-region className="fixed inset-0 z-50 flex flex-col items-center overflow-x-hidden overflow-y-auto bg-paper px-8 pt-16 pb-10">
      {step > first && <button onClick={() => setStep(step - 1)} aria-label={tr("common.back")} className="press absolute top-12 left-6 grid size-9 place-items-center rounded-full text-muted hover:bg-ink/[0.07] hover:text-ink"><ChevronLeft size={22} /></button>}
      <OnboardingControls demo={import.meta.env.DEV && step === 1 ? demo : undefined} onToggleDemo={import.meta.env.DEV && step === 1 ? () => setDemo((d) => !d) : undefined} />
      <div key={step} className={`my-auto flex w-full max-w-3xl animate-enter flex-col items-center text-center`}>
        {step === 1 ? (
          <BringMusic onNext={() => setStep(2)} demo={import.meta.env.DEV && demo} />
        ) : (
          <PickArtists onNext={finish} />
        )}
      </div>
      <div aria-hidden className="mt-auto flex gap-2 pt-10">
        {[0, 1, 2].slice(canSignIn ? 0 : 1).map((i) => <span key={i} className={`size-2 rounded-full transition-colors ${i === step ? "bg-ink" : "bg-ink/15"}`} />)}
      </div>
    </div>
  );
}

function OnboardingControls({ demo, onToggleDemo }: { demo?: boolean; onToggleDemo?: () => void }) {
  const tr = useT();
  const lang = useLang();
  const theme = useSettings((s) => s.theme);
  const reduceMotion = useSettings((s) => s.reduceMotion);
  const [sysDark, setSysDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  const [reduced, setReduced] = useState(() => calm());
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onTheme = () => setSysDark(mq.matches);
    mq.addEventListener("change", onTheme);
    const offCalm = onSysCalm(() => setReduced(calm()));
    return () => { mq.removeEventListener("change", onTheme); offCalm(); };
  }, []);
  useEffect(() => { setReduced(calm()); }, [reduceMotion]);
  const dark = theme === "dark" || (theme === "system" && sysDark);
  return (
    <div className="absolute top-12 right-6 z-10 flex items-center gap-1 rounded-full bg-ink/[0.06] p-1 ring-1 ring-ink/[0.08]">
      {onToggleDemo && (
        <button
          type="button"
          aria-pressed={!!demo}
          title={demo ? tr("welcome.hideExamples") : tr("welcome.previewExamples")}
          onClick={onToggleDemo}
          className={`press h-7 rounded-full px-2.5 text-[11.5px] font-semibold transition-colors ${demo ? "bg-paper text-ink shadow-xs" : "text-muted hover:text-ink"}`}
        >
          {tr("welcome.examples")}
        </button>
      )}
      <div role="group" aria-label={tr("hello.switchLanguage")} className="flex items-center">
        {LANGS.map((l) => (
          <button
            key={l}
            type="button"
            aria-label={LANG_NAMES[l]}
            title={LANG_NAMES[l]}
            aria-pressed={lang === l}
            onClick={() => setLang(l)}
            className={`press h-7 rounded-full px-2 text-[11px] font-semibold uppercase transition-colors ${lang === l ? "bg-paper text-ink shadow-xs" : "text-muted hover:text-ink"}`}
          >
            {l}
          </button>
        ))}
      </div>
      <button
        type="button"
        aria-label={reduced ? tr("hello.motionOnLabel") : tr("hello.motionOffLabel")}
        aria-pressed={!reduced}
        title={reduced ? tr("hello.motionOnTitle") : tr("hello.motionOffTitle")}
        onClick={() => useSettings.setState({ reduceMotion: reduced ? "off" : "on" })}
        className={`press grid size-7 place-items-center rounded-full transition-colors ${!reduced ? "bg-paper text-ink shadow-xs" : "text-muted hover:text-ink"}`}
      >
        <Sparkles size={14} strokeWidth={2} />
      </button>
      <button
        type="button"
        aria-label={dark ? tr("welcome.switchToLight") : tr("welcome.switchToDark")}
        title={dark ? tr("welcome.switchToLight") : tr("welcome.switchToDark")}
        onClick={() => useSettings.setState({ theme: dark ? "light" : "dark" })}
        className="press grid size-7 place-items-center rounded-full text-muted transition-colors hover:bg-ink/[0.07] hover:text-ink"
      >
        {dark ? <Sun size={14} strokeWidth={2} /> : <Moon size={14} strokeWidth={2} />}
      </button>
    </div>
  );
}

function Step({ title, about, children }: { title: string; about: ReactNode; children: ReactNode }) {
  return (
    <>
      <h1 className="text-[clamp(40px,6vw,72px)] leading-[0.95] text-display tracking-[-0.035em] text-balance">{title}</h1>
      <p className="mt-3 mb-9 max-w-lg text-lg text-balance text-muted">{about}</p>
      {children}
    </>
  );
}

// Artists most people know, by style; their pictures come in as YouTube Music answers. Past these, the row
// keeps going with who fans of the ones on it also like.
const GENRES: Record<string, string[]> = {
  "For You": ["Taylor Swift", "The Weeknd", "Billie Eilish", "Drake", "Bad Bunny", "Dua Lipa", "Kendrick Lamar", "SZA", "Arctic Monkeys", "BTS", "Daft Punk", "Frank Ocean", "Coldplay", "Rosalía", "Tyler, The Creator", "Lana Del Rey", "Fred again..", "Beyoncé", "Olivia Rodrigo", "Travis Scott", "Doja Cat"],
  Pop: ["Taylor Swift", "Dua Lipa", "Sabrina Carpenter", "Ariana Grande", "Harry Styles", "Olivia Rodrigo", "Chappell Roan", "Charli xcx", "Ed Sheeran", "Lady Gaga", "Billie Eilish", "Miley Cyrus", "Tate McRae", "Bruno Mars", "Rihanna", "Justin Bieber"],
  "Hip-Hop": ["Kendrick Lamar", "Drake", "Travis Scott", "Tyler, The Creator", "J. Cole", "Kanye West", "Playboi Carti", "Future", "21 Savage", "Metro Boomin", "Nicki Minaj", "Doechii", "A$AP Rocky", "Eminem", "Lil Uzi Vert", "Central Cee"],
  "R&B": ["SZA", "Frank Ocean", "The Weeknd", "Daniel Caesar", "Brent Faiyaz", "Summer Walker", "Jorja Smith", "H.E.R.", "Steve Lacy", "Kehlani", "Giveon", "Victoria Monét", "Usher", "Alicia Keys", "Sade", "Tems"],
  Rock: ["Arctic Monkeys", "Radiohead", "The Strokes", "Foo Fighters", "Red Hot Chili Peppers", "Queens of the Stone Age", "Nirvana", "Fleetwood Mac", "The Killers", "Linkin Park", "Paramore", "Green Day", "Royal Blood", "Muse", "The Rolling Stones", "Led Zeppelin"],
  Indie: ["Tame Impala", "Phoebe Bridgers", "Mitski", "boygenius", "Clairo", "Mac DeMarco", "Beach House", "The 1975", "Vampire Weekend", "Bon Iver", "Japanese Breakfast", "Arlo Parks", "Wet Leg", "beabadoobee", "Hozier", "Lorde"],
  Electronic: ["Fred again..", "Daft Punk", "Disclosure", "Calvin Harris", "Skrillex", "Fisher", "Peggy Gou", "Jamie xx", "Four Tet", "Kaytranada", "Bicep", "ODESZA", "Swedish House Mafia", "Charlotte de Witte", "Justice", "Aphex Twin"],
  Latin: ["Bad Bunny", "Rosalía", "Karol G", "Peso Pluma", "Feid", "J Balvin", "Rauw Alejandro", "Shakira", "Myke Towers", "Bizarrap", "Quevedo", "Anitta", "Young Miko", "Ozuna", "Tainy", "Daddy Yankee"],
  "K-Pop": ["BTS", "BLACKPINK", "NewJeans", "Stray Kids", "SEVENTEEN", "TWICE", "aespa", "LE SSERAFIM", "IVE", "Jungkook", "Jennie", "ROSÉ", "ENHYPEN", "ATEEZ", "ILLIT", "TXT"],
  Afrobeats: ["Burna Boy", "Wizkid", "Rema", "Tems", "Ayra Starr", "Davido", "Asake", "Tyla", "Omah Lay", "CKay", "Fireboy DML", "Olamide", "Victony", "Uncle Waffles", "Kizz Daniel", "Black Sherif"],
  Country: ["Morgan Wallen", "Zach Bryan", "Luke Combs", "Chris Stapleton", "Kacey Musgraves", "Lainey Wilson", "Jelly Roll", "Shaboozey", "Tyler Childers", "Luke Bryan", "Kane Brown", "Carrie Underwood", "Dolly Parton", "Post Malone", "Megan Moroney", "Sturgill Simpson"],
};
const GENRE_KEYS: Record<string, PlainKey> = {
  "For You": "welcome.genre.forYou",
  Pop: "welcome.genre.pop",
  "Hip-Hop": "welcome.genre.hipHop",
  "R&B": "welcome.genre.rnb",
  Rock: "welcome.genre.rock",
  Indie: "welcome.genre.indie",
  Electronic: "welcome.genre.electronic",
  Latin: "welcome.genre.latin",
  "K-Pop": "welcome.genre.kpop",
  Afrobeats: "welcome.genre.afrobeats",
  Country: "welcome.genre.country",
};
type Pick = SearchArtist;
// Same artist, same size and place in the river, every time.
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const RIVER = 450, LANES = [78, 225, 372]; // the river's height, and its three lanes' middles, at the smallest size
// A taller window gets a bigger river: everything grows together, up to 1.6×.
const zoom = () => Math.min(Math.max((innerHeight - 380) / RIVER, 1), 1.6);
type Body = { x: number; y: number; s: number };

function PickArtists({ onNext }: { onNext: () => void }) {
  const tr = useT();
  const [genre, setGenre] = useState("For You");
  const [shown, setShown] = useState<(Pick | string)[]>(GENRES["For You"]); // names until YouTube Music answers
  const [picked, setPicked] = useState<Pick[]>([]);
  const [z, setZ] = useState(zoom);
  const reduceMotion = useSettings((s) => s.reduceMotion);
  const [calmNow, setCalmNow] = useState(() => calm());
  useEffect(() => onSysCalm(() => setCalmNow(calm())), []);
  useEffect(() => { setCalmNow(calm()); }, [reduceMotion]);
  useEffect(() => {
    const fit = () => setZ(zoom());
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, []);
  const view = useRef<HTMLDivElement>(null), track = useRef<HTMLDivElement>(null), asked = useRef(new Set<string>()), growing = useRef(false);
  // The river is moved by hand, not scrolled: one offset that drifts on, follows a drag or a sideways swipe, and coasts after a flick.
  // to: the bubble it's gliding over to (a genre you picked), until you take hold of it.
  // dir: which way it drifts. It turns back at the end until more river comes in, so it never stands still.
  const go = useRef({ at: 0, speed: 0, held: 0, down: undefined as number | undefined, from: 0, moved: false, t: 0, to: undefined as number | undefined, dir: 1 });
  const grow = useRef(() => {});
  // Each bubble has a home along the river and floats near it; they nudge each other apart, so a picked one,
  // grown bigger, pushes its neighbours aside like Apple Music's.
  const els = useRef(new Map<string, HTMLElement>()), bodies = useRef(new Map<string, Body>());
  const keyOf = (a: Pick | string) => (typeof a === "string" ? a : a.id);
  // Homes never overlap: bubbles take turns along three lanes, each lane starting a little later, so they sit
  // like a loose honeycomb.
  const ends = [0, 66, 33];
  const homes = shown.map((a, i) => {
    const key = keyOf(a), h = hash(key), r = (44 + (h % 3) * 7) * z, lane = i % 3, x = 160 + ends[lane] * z + r;
    ends[lane] += r * 2 / z + 34;
    return { key, r, h, x, y: (LANES[lane] - 10 + ((h >> 4) % 20)) * z };
  });
  const live = useRef({ homes, picked, z, shown, calmNow });
  live.current = { homes, picked, z, shown, calmNow };
  useEffect(() => {
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const g = go.current, dt = Math.min(now - last, 50), el = track.current, box = view.current;
      last = now;
      if (el && box) {
        const { homes, picked, z, calmNow: isCalm } = live.current, end = Math.max(0, ...homes.slice(-3).map((b) => b.x)) + 200, max = Math.max(0, end - box.clientWidth);
        const want = g.to === undefined || !homes[g.to] ? undefined : Math.min(Math.max(homes[g.to].x - homes[g.to].r - 100 * z, 0), max);
        if (want !== undefined) {
          g.at += (want - g.at) * (1 - Math.pow(0.995, dt)); // fast, then easing in
          if (Math.abs(want - g.at) < 1) g.to = undefined;
        } else if (g.down === undefined) {
          g.at += g.speed * dt;
          g.speed *= Math.pow(0.995, dt); // a flick slows to a stop
          if (!isCalm && now > g.held && Math.abs(g.speed) < 0.03) g.at += 0.028 * dt * g.dir;
        }
        g.at = Math.min(Math.max(g.at, 0), max);
        g.dir = g.at >= max ? -1 : g.at <= 0 || max - g.at > 1400 ? 1 : g.dir;
        el.style.transform = `translate3d(${-g.at}px,0,0)`;
        if (max - g.at < 1400) grow.current();
        // Only the bubbles near the window float; the rest wait at home.
        // Those out of sight wait at home, so when new ones push them along they come back settled, not in a heap.
        const near = homes.filter((b) => b.x > g.at - 400 && b.x < g.at + box.clientWidth + 400);
        for (const b of homes) if (!near.includes(b)) bodies.current.set(b.key, { x: b.x, y: b.y, s: picked.some((a) => a.id === b.key) ? 1.22 : 1 });
        const k = 1 - Math.pow(0.9, dt / 16);
        for (const b of near) {
          const p = bodies.current.get(b.key) ?? { x: b.x, y: b.y, s: 0.3 }; // new ones grow in where they belong
          const on = picked.some((a) => a.id === b.key);
          p.x += (b.x - p.x) * k * 0.6;
          p.y += (b.y + (isCalm ? 0 : Math.sin(now / 1400 + b.h) * 5 * z) - p.y) * k * 0.6;
          p.s += ((on ? 1.22 : 1) - p.s) * k;
          bodies.current.set(b.key, p);
        }
        for (let n = 0; n < 3; n++)
          for (let i = 0; i < near.length; i++)
            for (let j = i + 1; j < near.length; j++) {
              const a = bodies.current.get(near[i].key)!, c = bodies.current.get(near[j].key)!;
              const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy) || 1, min = (near[i].r + 12 * z) * a.s + (near[j].r + 12 * z) * c.s + 6; // with room for the names
              if (d >= min) continue;
              const push = (min - d) / 2 / d;
              a.x -= dx * push, a.y -= dy * push, c.x += dx * push, c.y += dy * push;
            }
        for (const b of near) {
          const p = bodies.current.get(b.key)!, node = els.current.get(b.key);
          p.y = Math.min(Math.max(p.y, b.r * p.s + 4), RIVER * z - b.r * p.s - 26 * z);
          if (node) node.style.transform = `translate3d(${p.x - b.r}px,${p.y - b.r}px,0) scale(${p.s})`;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const ids = (list: (Pick | string)[]) => new Set(list.flatMap((a) => (typeof a === "string" ? [] : [a.id])));
  // Names become artists as their answers come in; ones YouTube Music doesn't know, or already in the river, drop out.
  const bring = (names: string[]) => {
    for (const name of names) findArtist(name).then((a) => setShown((l) => (a && !ids(l).has(a.id) ? l.map((x) => (x === name ? a : x)) : l.filter((x) => x !== name))), () => setShown((l) => l.filter((x) => x !== name)));
  };
  useEffect(() => bring(GENRES[genre]), [genre]);
  // Someone's fans also like: put next to them when picked, or on the end as you get there. Says how many it added.
  const fansOf = async (a: Pick, after?: string) => {
    if (asked.current.has(a.id)) return 0;
    asked.current.add(a.id);
    const fans = (await artist(a.id).catch(() => undefined))?.fans ?? [];
    // ytc is YouTube's made-up letter picture, for channels with no photo.
    const have = ids(live.current.shown), more = fans.filter((f) => !have.has(f.id) && !f.thumb?.includes("/ytc/")).slice(0, after ? 6 : 15);
    more.length -= more.length % 3; // in threes, so every bubble after them keeps its lane and just slides along
    if (more.length) setShown((l) => {
      const at = after ? l.findIndex((x) => typeof x !== "string" && x.id === after) + 1 : l.length;
      return at > 0 ? [...l.slice(0, at), ...more, ...l.slice(at)] : [...l, ...more];
    });
    return more.length;
  };
  // Near the end, the river keeps going: fans of who's on it, or the next genre's artists when they give nothing
  // (or there's no one left to ask), so a wide window never runs out of river.
  grow.current = () => {
    if (growing.current) return;
    growing.current = true;
    const l = live.current.shown, next = l.filter((x): x is Pick => typeof x !== "string").find((a) => !asked.current.has(a.id));
    void (next ? fansOf(next) : Promise.resolve(0)).then((n) => {
      if (n) return;
      const have = new Set(live.current.shown.map((a) => (typeof a === "string" ? a : a.name)));
      const more = Object.values(GENRES).map((g) => g.filter((n) => !have.has(n))).find((m) => m.length >= 3) ?? [];
      more.length -= more.length % 3;
      if (more.length) setShown((l) => [...l, ...more]), bring(more);
    }).finally(() => (growing.current = false));
  };
  // A genre swaps the whole river for its own artists, back at the start, popping in fresh. Fans of who's on it
  // still come in at the end as you get there.
  const pickGenre = (x: string) => {
    if (x === genre) return;
    bodies.current.clear(), (asked.current = new Set());
    Object.assign(go.current, { at: 0, speed: 0, to: undefined, dir: 1 });
    setGenre(x), setShown(GENRES[x]);
  };
  const toggle = (a: Pick) => (picked.some((p) => p.id === a.id) ? setPicked((p) => p.filter((x) => x.id !== a.id)) : (setPicked((p) => [...p, a]), void fansOf(a, a.id)));
  const next = () => (follow(picked), onNext());
  const g = go.current;
  return (
    <Step title={tr("welcome.pickArtistsTitle")} about={tr("welcome.pickArtistsAbout")}>
      <div role="tablist" aria-label={tr("welcome.genresAria")} className="-mt-3 flex max-w-[calc(100vw-48px)] gap-1.5 overflow-x-auto [scrollbar-width:none]">
        {Object.keys(GENRES).map((x) => <button key={x} role="tab" aria-selected={x === genre} onClick={() => pickGenre(x)} className={`press shrink-0 rounded-full px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap transition-colors duration-200 ${x === genre ? "bg-ink text-paper" : "bg-ink/[0.06] hover:bg-ink/[0.1]"}`}>{GENRE_KEYS[x] ? tr(GENRE_KEYS[x]) : x}</button>)}
      </div>
      <div
        ref={view}
        onWheel={(e) => Math.abs(e.deltaX) > Math.abs(e.deltaY) && ((g.at += e.deltaX), (g.speed = 0), (g.to = undefined), (g.held = performance.now() + 1500))}
        onPointerDown={(e) => (Object.assign(g, { down: e.clientX, from: g.at, moved: false, speed: 0, t: performance.now(), to: undefined }), view.current!.setPointerCapture(e.pointerId))}
        onPointerMove={(e) => {
          if (g.down === undefined || (!g.moved && Math.abs(e.clientX - g.down) < 5)) return;
          const now = performance.now(), at = g.from - (e.clientX - g.down);
          g.speed = (at - g.at) / Math.max(now - g.t, 1);
          Object.assign(g, { moved: true, at, t: now });
        }}
        onPointerUp={(e) => {
          const hit = g.moved ? undefined : (document.elementsFromPoint(e.clientX, e.clientY).find((n) => n instanceof HTMLButtonElement && view.current!.contains(n)) as HTMLButtonElement | undefined);
          Object.assign(g, { down: undefined, held: performance.now() + 1500 });
          const a = hit && live.current.shown.find((x) => typeof x !== "string" && els.current.get(x.id) === hit);
          if (a && typeof a !== "string") toggle(a); // capture sends the tap to the river, so it's passed on to the bubble under it
        }}
        onPointerCancel={() => (g.down = undefined)}
        onLostPointerCapture={() => (g.down = undefined)} // a drag that never sees its pointer-up mustn't hold the river still
        className="mt-6 w-screen shrink-0 cursor-grab touch-pan-y overflow-hidden select-none [mask-image:linear-gradient(90deg,transparent,black_12%,black_88%,transparent)] active:cursor-grabbing"
        style={{ height: RIVER * z }}
      >
        <div key={genre} ref={track} className="relative h-full will-change-transform">
          {shown.map((a, i) => {
            const real = typeof a !== "string", { key, r } = homes[i], b = bodies.current.get(key) ?? { ...homes[i], s: 1 }, name = real ? a.name : a, on = real && picked.some((p) => p.id === a.id);
            return (
              <button
                key={key}
                ref={(n) => void (n ? els.current.set(key, n) : els.current.delete(key))}
                onClick={(e) => real && e.detail === 0 && toggle(a)} // the keyboard; a tap comes from the river's pointer-up
                disabled={!real}
                aria-pressed={on}
                className="group absolute top-0 left-0 flex flex-col items-center outline-none disabled:cursor-default"
                style={{ width: r * 2, transform: `translate3d(${b.x - r}px,${b.y - r}px,0) scale(${b.s})` }} // where it floats now, so a re-render never snaps it home
              >
                <span className="flex w-full animate-pop flex-col items-center" style={{ animationDelay: `${(i % 12) * 30}ms` }}>
                  <span className={`relative block aspect-square w-full overflow-hidden rounded-full bg-ink/[0.06] shadow-[0_8px_24px_-12px_rgb(0_0_0/0.35)] transition-[box-shadow,filter] duration-300 group-hover:brightness-105 group-focus-visible:shadow-[0_0_0_3px_var(--color-ink)] ${on ? "shadow-[0_0_0_2.5px_var(--color-paper),0_0_0_5px_var(--color-accent),0_12px_28px_-10px_var(--color-accent)]" : ""} ${real ? "" : "animate-pulse"}`}>
                    {real && a.thumb && <img src={art(a.thumb, 240)} alt="" draggable={false} className="size-full object-cover" />}
                    {on && <span className="absolute inset-0 grid animate-enter place-items-center bg-accent/40"><Check size={r * 0.55} strokeWidth={3} className="tick text-white" /></span>}
                  </span>
                  <span className={`mt-1.5 w-[130%] truncate text-center leading-tight font-semibold transition-colors ${on ? "text-accent" : "text-ink/80"}`} style={{ fontSize: 12 * z }}>{name}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-6 flex gap-3">
        <button onClick={next} className={solid}>{picked.length ? tr("welcome.followAndStart", { n: picked.length }) : tr("welcome.startListening")}</button>
      </div>
    </Step>
  );
}

const mark = (d: string, s = "58%") => (
  <svg viewBox="0 0 24 24" style={{ width: s, height: s }} aria-hidden>
    <path d={d} fill="currentColor" fillRule="evenodd" />
  </svg>
);
const SPOTIFY_D = "M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z";
const APPLE_D = "M17.571 10.114v5.712c0 .417-.058.827-.244 1.206-.29.59-.76.962-1.388 1.14-.35.1-.706.157-1.07.173-.95.045-1.773-.6-1.943-1.536a1.88 1.88 0 011.038-2.022c.323-.16.67-.25 1.018-.324.378-.082.758-.153 1.134-.24.274-.063.457-.23.51-.516a.904.904 0 00.02-.193c0-1.815 0-3.63-.002-5.443a.725.725 0 00-.026-.185c-.04-.15-.15-.243-.304-.234-.16.01-.318.035-.475.066-.76.15-1.52.303-2.28.456l-2.325.47-1.374.278c-.016.003-.032.01-.048.013-.277.077-.377.203-.39.49-.002.042 0 .086 0 .13-.002 2.602 0 5.204-.003 7.805 0 .42-.047.836-.215 1.227-.278.64-.77 1.04-1.434 1.233-.35.1-.71.16-1.075.172-.96.036-1.755-.6-1.920-1.544-.14-.812.23-1.685 1.154-2.075.357-.15.73-.232 1.108-.31.287-.06.575-.116.86-.177.383-.083.583-.323.6-.714v-.15c0-2.96 0-5.922.002-8.882 0-.123.013-.25.042-.37.07-.285.273-.448.546-.518.255-.066.515-.112.774-.165.733-.15 1.466-.296 2.2-.444l2.27-.46c.67-.134 1.34-.27 2.01-.403.22-.043.442-.088.663-.106.31-.025.523.17.554.482.008.073.012.148.012.223.002 1.91.002 3.822 0 5.732z";
const YTM_D = "M12 5.4a6.6 6.6 0 1 1 0 13.2 6.6 6.6 0 0 1 0-13.2Zm0 1.2a5.4 5.4 0 1 0 0 10.8 5.4 5.4 0 0 0 0-10.8ZM10.1 8.9v6.2l5.3-3.1Z";
const DEEZER_D = "M18.81 4.16v3.03H24V4.16h-5.19zM6.27 8.38v3.027h5.189V8.38h-5.19zm12.54 0v3.027H24V8.38h-5.19zM6.27 12.594v3.027h5.189v-3.027h-5.19zm6.271 0v3.027h5.19v-3.027h-5.19zm6.27 0v3.027H24v-3.027h-5.19zM0 16.81v3.029h5.19v-3.03H0zm6.27 0v3.029h5.189v-3.03h-5.19zm6.271 0v3.029h5.19v-3.03h-5.19zm6.27 0v3.029H24v-3.03h-5.19Z";
const CLOUD_D = "M23.999 14.165c-.052 1.796-1.612 3.169-3.4 3.169h-8.18a.68.68 0 0 1-.675-.683V7.862a.747.747 0 0 1 .452-.724s.75-.513 2.333-.513a5.364 5.364 0 0 1 2.763.755 5.433 5.433 0 0 1 2.57 3.54c.282-.08.574-.121.868-.12.884 0 1.73.358 2.347.992s.948 1.49.922 2.373ZM10.721 8.421c.247 2.98.427 5.697 0 8.672a.264.264 0 0 1-.53 0c-.395-2.946-.22-5.718 0-8.672a.264.264 0 0 1 .53 0ZM9.072 9.448c.285 2.659.37 4.986-.006 7.655a.277.277 0 0 1-.55 0c-.331-2.63-.256-5.02 0-7.655a.277.277 0 0 1 .556 0Zm-1.663-.257c.27 2.726.39 5.171 0 7.904a.266.266 0 0 1-.532 0c-.38-2.690-.257-5.210 0-7.904a.266.266 0 0 1 .532 0Zm-1.647.77a26.108 26.108 0 0 1-.008 7.147.272.272 0 0 1-.542 0 27.955 27.955 0 0 1 0-7.147.275.275 0 0 1 .55 0Zm-1.67 1.769c.421 1.865.228 3.5-.029 5.388a.257.257 0 0 1-.514 0c-.21-1.858-.398-3.549 0-5.389a.272.272 0 0 1 .543 0Zm-1.655-.273c.388 1.897.26 3.508-.01 5.412-.026.28-.514.283-.54 0-.244-1.878-.347-3.540-.01-5.412a.283.283 0 0 1 .56 0Zm-1.668.911c.4 1.268.257 2.292-.026 3.572a.257.257 0 0 1-.514 0c-.241-1.262-.354-2.312-.023-3.572a.283.283 0 0 1 .563 0Z";
const SOURCES = [
  { id: "spotify", name: "Spotify", c: "#1ed760", bg: "#121212", k: "#1ed760", howKey: "welcome.src.spotifyHow", placeholderKey: "welcome.src.spotifyPlaceholder", glyph: mark(SPOTIFY_D, "62%") },
  { id: "apple", name: "Apple Music", c: "#fa2d48", bg: "linear-gradient(#fb5c74, #fa233b)", k: "#fff", howKey: "welcome.src.appleHow", placeholderKey: "welcome.src.applePlaceholder", glyph: mark(APPLE_D, "92%") },
  { id: "youtube", name: "YouTube Music", c: "#ff0000", bg: "#ff0000", k: "#fff", howKey: "welcome.src.youtubeHow", placeholderKey: "welcome.src.youtubePlaceholder", glyph: mark(YTM_D, "100%") },
  { id: "deezer", name: "Deezer", c: "#a238ff", bg: "#a238ff", k: "#fff", howKey: "welcome.src.deezerHow", placeholderKey: "welcome.src.deezerPlaceholder", glyph: mark(DEEZER_D, "56%") },
  { id: "soundcloud", name: "SoundCloud", c: "#ff5500", bg: "linear-gradient(#ff8800, #ff3300)", k: "#fff", howKey: "welcome.src.soundcloudHow", placeholderKey: "welcome.src.soundcloudPlaceholder", glyph: mark(CLOUD_D, "64%") },
  { id: "files", nameKey: "welcome.src.filesName", c: "var(--color-ink)", bg: "var(--color-ink)", k: "var(--color-paper)", howKey: "welcome.src.filesHow", placeholderKey: undefined, glyph: <FolderPlus className="size-[48%]" strokeWidth={2} /> },
] as const;
type SourceId = (typeof SOURCES)[number]["id"];

const demoTrack = (id: string, title: string, by: string, thumb: string): Track => ({ id: `demo:${id}`, title, artists: [{ name: by }], thumb });
const demoList = (id: string, name: string, count: number, thumbs: string[], spotifyId?: string): Playlist => ({
  id: `demo-${id}`,
  name,
  tracks: Array.from({ length: count }, (_, i) => demoTrack(`${id}-${i}`, `${name} ${i + 1}`, "Mixtape", thumbs[i % thumbs.length])),
  ...(spotifyId ? { spotify: { id: spotifyId, pull: true, base: [] } } : {}),
});
const DEMO = import.meta.env.DEV
  ? {
      playlists: [
        demoList("night", "Late Night Drive", 42, ["/wall/1.jpg", "/wall/2.jpg", "/wall/3.jpg", "/wall/4.jpg"], "demo-sp-1"),
        demoList("coffee", "Morning Coffee", 27, ["/wall/5.jpg", "/wall/6.jpg", "/wall/7.jpg", "/wall/8.jpg"], "demo-sp-2"),
        demoList("gym", "Gym Rotation", 35, ["/wall/9.jpg", "/wall/10.jpg", "/wall/11.jpg", "/wall/12.jpg"], "demo-sp-3"),
        demoList("90s", "90s Essentials", 51, ["/wall/13.jpg", "/wall/14.jpg", "/wall/15.jpg", "/wall/16.jpg"]),
      ],
      followed: ["Frank Ocean", "Daft Punk", "Tame Impala", "Sade", "Radiohead"].map((name, i): Followed => ({ id: `demo-a-${i}`, name })),
      spLists: [
        { id: "demo-sp-1", name: "Late Night Drive", images: [{ url: "/wall/1.jpg" }], tracks: { total: 42 } },
        { id: "demo-sp-2", name: "Morning Coffee", images: [{ url: "/wall/5.jpg" }], tracks: { total: 27 } },
        { id: "demo-sp-3", name: "Gym Rotation", images: [{ url: "/wall/9.jpg" }], tracks: { total: 35 } },
        { id: "demo-sp-4", name: "Sunday Crate", images: [{ url: "/wall/17.jpg" }], tracks: { total: 19 } },
      ] satisfies PublicSpotifyPlaylist[],
      spProfile: { name: "Alex Rivera", id: "alexrivera", photo: "/wall/18.jpg" },
    }
  : undefined;

function BringMusic({ onNext, demo }: { onNext: () => void; demo?: boolean }) {
  const tr = useT();
  const srcName = (x: (typeof SOURCES)[number]) => ("nameKey" in x ? tr(x.nameKey) : x.name);
  const file = useRef<HTMLInputElement>(null);
  const csvFile = useRef<HTMLInputElement>(null);
  const spFile = useRef<HTMLInputElement>(null);
  const mac = typeof navigator !== "undefined" && /Mac/i.test(navigator.userAgent);
  const songs = useLocal((s) => Object.keys(s.files).length);
  const [before] = useState(songs);
  const playlists = useLibrary((s) => s.playlists);
  const likedCount = useLibrary((s) => s.liked.length);
  const savedCount = useLibrary((s) => s.saved.length);
  const followed = useLibrary((s) => s.followed);
  const sp = useSpotify();
  const ytmConnected = useYtMusic((s) => !!(s.auth || s.cookie));

  const [at, setAt] = useState<SourceId>();
  const [hovered, setHovered] = useState<SourceId>();
  const [done, setDone] = useState<Set<SourceId>>(() => new Set());
  const [link, setLink] = useState("");
  const [linkErr, setLinkErr] = useState("");
  const [busy, setBusy] = useState<string>();
  const [spLists, setSpLists] = useState<PublicSpotifyPlaylist[]>();
  const [spOff, setSpOff] = useState<Set<string>>(() => new Set());
  const [spSwitching, setSpSwitching] = useState(false);
  const [spDemoOff, setSpDemoOff] = useState(false);
  const [spPasteOpen, setSpPasteOpen] = useState(false);
  const [spPasteInfo, setSpPasteInfo] = useState("");
  const [spPasteText, setSpPasteText] = useState("");

  const markDone = (id: SourceId) => setDone((d) => (d.has(id) ? d : new Set([...d, id])));
  const run = <T,>(key: string, job: () => Promise<T>, then: (r: T) => void) => () =>
    busy !== key && (setBusy(key), void job().then(then, (e) => setLinkErr(String(e instanceof Error ? e.message : e))).finally(() => setBusy((b) => (b === key ? undefined : b))));

  useEffect(() => {
    if (at !== "spotify" || sp.mode !== "profile" || !sp.id || spSwitching) return;
    let live = true;
    profilePlaylists().then((l) => live && setSpLists(l), (e) => live && setLinkErr(String(e instanceof Error ? e.message : e)));
    return () => { live = false; };
  }, [at, sp.mode, sp.id, spSwitching]);

  const spConnected = sp.mode === "profile" && !!sp.id;
  const spDemo = !!demo && !!DEMO && !spConnected && !spDemoOff;
  const shownSpConnected = spConnected || spDemo;
  const shownSpProfile = spConnected ? sp : spDemo ? DEMO.spProfile : undefined;
  const shownSpLists = spConnected ? spLists : spDemo ? DEMO.spLists : undefined;
  const spOAuth = !!sp.refresh;
  const viewPlaylists = demo && DEMO ? [...DEMO.playlists, ...playlists] : playlists;
  const viewLiked = demo && DEMO ? likedCount + 148 : likedCount;
  const viewSaved = demo && DEMO ? savedCount + 12 : savedCount;
  const viewFollowed = demo && DEMO ? [...DEMO.followed, ...followed] : followed;
  const viewSongs = demo && DEMO ? songs + 64 : songs;
  const addedLocal = songs - before;
  const hasAny = viewPlaylists.length > 0 || viewLiked > 0 || viewSaved > 0 || viewFollowed.length > 0 || addedLocal > 0 || viewSongs > 0 || done.size > 0;
  const srcDone = (id: SourceId) =>
    done.has(id) ||
    (!!demo && (id === "spotify" || id === "apple" || id === "files")) ||
    (id === "spotify" && ((spConnected || spOAuth) && playlists.some((p) => !!p.spotify))) ||
    (id === "youtube" && ytmConnected && playlists.some((p) => p.from === "YouTube Music")) ||
    (id === "files" && addedLocal > 0);

  const openSource = (id: SourceId) => {
    setAt(id);
    setLink("");
    setLinkErr("");
    setSpPasteInfo("");
  };

  const submitLink = () => {
    const trimmed = link.trim(), source = at;
    if (!trimmed || !source || source === "files") return;
    setLinkErr("");
    // On Spotify, accept pasted song links (⌘A, ⌘C), profile URLs, or standard playlist/album links.
    if (at === "spotify") {
      const pasted = extractSpotifyTrackLinks(trimmed);
      if (pasted.length > 1) {
        void run("link", () => importSpotifyClipboard(trimmed), (res) => {
          if (res) (markDone("spotify"), setLink(""));
          else setLinkErr(tr("welcome.errReadSpotify"));
        })();
        return;
      }
      if (/open\.spotify\.com\/(?:intl-[\w-]+\/)?user\/[^/?#\s]+/i.test(trimmed) || /^spotify:user:/i.test(trimmed)) {
        void run("link", () => connectProfile(trimmed), (p) => {
          setSpLists(p.playlists), setSpOff(new Set()), setSpSwitching(false), setLink(""), markDone("spotify");
        })();
        return;
      }
    }
    if (!isLink(trimmed)) {
      if (source === "spotify" && /^[A-Za-z0-9._-]{2,64}$/.test(trimmed)) {
        void run("link", () => connectProfile(trimmed), (p) => {
          setSpLists(p.playlists), setSpOff(new Set()), setSpSwitching(false), setLink(""), markDone("spotify");
        })();
        return;
      }
      const picked = SOURCES.find((s) => s.id === source);
      return setLinkErr(tr("welcome.errValidLink", { source: picked ? srcName(picked) : "" }));
    }
    void run(
      "link",
      () => {
        const { playlists: wasL, liked: wasK } = useLibrary.getState();
        const prevTotal = wasL.reduce((n, p) => n + p.tracks.length, 0) + wasK.length;
        return importLink(trimmed).then((id) => {
          const { playlists: nowL, liked: nowK } = useLibrary.getState();
          const nowTotal = nowL.reduce((n, p) => n + p.tracks.length, 0) + nowK.length;
          return !!(id || nowL.length > wasL.length || nowTotal > prevTotal || useSpotify.getState().mode === "profile");
        });
      },
      (ok) => {
        if (ok) markDone(source), setLink("");
        else setLinkErr(tr("welcome.errImportLink"));
      },
    )();
  };

  const pasteSpotify = async (liked: boolean, raw?: string) => {
    setLinkErr(""), setSpPasteInfo("");
    let text = raw?.trim() ?? "";
    if (!text) {
      try { text = (await navigator.clipboard.readText()).trim(); } catch {
        setSpPasteOpen(true);
        setLinkErr(tr("welcome.errClipboardBlocked", { shortcut: mac ? "⌘V" : "Ctrl+V" }));
        return;
      }
    }
    if (!extractSpotifyTrackLinks(text).length) {
      setLinkErr(tr("welcome.errNoSpotifyClipboard", { shortcut: mac ? "⌘A, ⌘C" : "Ctrl+A, Ctrl+C" }));
      return;
    }
    void run("paste", () => importSpotifyClipboard(text, { liked }), (res) => {
      if (res) (markDone("spotify"), setSpPasteText(""), setSpPasteOpen(false), setSpPasteInfo(tr("welcome.addedTo", { songs: tc("song", res.count), name: res.name })));
      else setLinkErr(tr("welcome.errReadPaste"));
    })();
  };

  const spPicked = shownSpLists?.filter((p) => !spOff.has(p.id)) ?? [];
  const activeSrc = SOURCES.find((s) => s.id === at);
  const hoverSrc = SOURCES.find((s) => s.id === hovered);
  const deg = (i: number) => (i / SOURCES.length) * 360 - 90;

  const importedSection = (compact = false) => {
    const anyLib = viewPlaylists.length > 0 || viewLiked > 0 || viewSaved > 0 || viewFollowed.length > 0 || viewSongs > 0;
    const counts = [
      viewPlaylists.length > 0 && tc("playlist", viewPlaylists.length),
      viewLiked > 0 && tc("likedSong", viewLiked),
      viewSaved > 0 && tc("album", viewSaved),
      viewFollowed.length > 0 && tc("artist", viewFollowed.length),
      viewSongs > 0 && tc("localSong", viewSongs),
    ].filter(Boolean) as string[];
    return (
      <section aria-label={tr("welcome.importedAria")} className={`w-full border-t border-ink/10 text-left ${compact ? "mt-6 pt-5" : "mt-6 pt-5"}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-xs font-bold tracking-wider text-muted uppercase">{tr("welcome.importedHeading")}</span>
          {counts.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {counts.map((c) => <span key={c} className="rounded-full bg-ink/[0.06] px-2.5 py-0.5 text-[11.5px] font-semibold text-ink/80">{c}</span>)}
            </div>
          )}
        </div>
        {anyLib ? (
          <div className="mt-3 grid max-h-44 grid-cols-1 gap-2 overflow-y-auto pr-0.5 sm:grid-cols-2">
            {viewLiked > 0 && (
              <div className="flex items-center gap-2.5 rounded-xl bg-ink/[0.04] p-2 ring-1 ring-ink/[0.07]">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#ff5e84] to-[#c4245e] text-white"><Heart size={16} className="fill-current" /></span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-semibold">{tr("welcome.likedSongs")}</div>
                  <div className="text-[11.5px] text-muted">{tc("song", viewLiked)}</div>
                </div>
                <Check size={14} className="mr-1 shrink-0 text-accent" />
              </div>
            )}
            {viewPlaylists.map((p) => (
              <div key={p.id} className="flex items-center gap-2.5 rounded-xl bg-ink/[0.04] p-2 ring-1 ring-ink/[0.07]">
                <span className="size-10 shrink-0 overflow-hidden rounded-lg ring-1 ring-ink/10"><PlaylistCover id={p.id} tracks={p.tracks} cover={p.cover} /></span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-semibold">{p.name}</div>
                  <div className="truncate text-[11.5px] text-muted">{tc("song", p.tracks.length)}</div>
                </div>
                <Check size={14} className="mr-1 shrink-0 text-accent" />
              </div>
            ))}
            {viewFollowed.length > 0 && (
              <div className="flex items-center gap-2.5 rounded-xl bg-ink/[0.04] p-2 ring-1 ring-ink/[0.07]">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-ink/[0.07] text-ink"><UserRound size={16} /></span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-semibold">{tr("welcome.followedArtists")}</div>
                  <div className="truncate text-[11.5px] text-muted">{viewFollowed.slice(0, 3).map((a) => a.name).join(", ")}{viewFollowed.length > 3 ? ` +${viewFollowed.length - 3}` : ""}</div>
                </div>
                <Check size={14} className="mr-1 shrink-0 text-accent" />
              </div>
            )}
            {viewSaved > 0 && (
              <div className="flex items-center gap-2.5 rounded-xl bg-ink/[0.04] p-2 ring-1 ring-ink/[0.07]">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-ink/[0.07] text-ink"><Disc3 size={16} /></span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-semibold">{tr("welcome.savedAlbums")}</div>
                  <div className="text-[11.5px] text-muted">{tc("album", viewSaved)}</div>
                </div>
                <Check size={14} className="mr-1 shrink-0 text-accent" />
              </div>
            )}
            {viewSongs > 0 && (
              <div className="flex items-center gap-2.5 rounded-xl bg-ink/[0.04] p-2 ring-1 ring-ink/[0.07]">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-ink/[0.07] text-ink"><FolderPlus size={16} /></span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-semibold">{tr("welcome.localFiles")}</div>
                  <div className="text-[11.5px] text-muted">{tc("song", viewSongs)}</div>
                </div>
                <Check size={14} className="mr-1 shrink-0 text-accent" />
              </div>
            )}
          </div>
        ) : (
          <p className="mt-2.5 text-[13px] text-muted">{tr("welcome.importedEmpty")}</p>
        )}
      </section>
    );
  };

  const hiddenInputs = (
    <>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => (e.target.files?.[0] && void restore(e.target.files[0]).then((ok) => ok && markDone("files")), (e.target.value = ""))} />
      <input ref={csvFile} type="file" accept=".csv,.tsv,.xml,.m3u,.m3u8,.pls,.xspf,text/csv,text/xml" multiple hidden onChange={(e) => { const fs = [...(e.target.files ?? [])]; if (fs.length) void run("csv", async () => { const ids: string[] = []; for (const f of fs) { const id = await importPlaylistFile(f); if (id) ids.push(id); } return ids; }, (ids) => ids.length && at && markDone(at))(); e.target.value = ""; }} />
      <input ref={spFile} type="file" accept=".json,.zip,application/json,application/zip" multiple hidden onChange={(e) => { const fs = [...(e.target.files ?? [])]; if (fs.length) void run("data", () => importSpotifyData(fs), (ok) => ok && markDone("spotify"))(); e.target.value = ""; }} />
    </>
  );

  if (!activeSrc) {
    return (
      <Step title={tr("welcome.bringTitle")} about={tr("welcome.bringAbout")}>
        <div data-active={hoverSrc ? "" : undefined} className="welcome-orbit relative mx-auto aspect-square w-[min(420px,82vw)]" style={{ "--c": hoverSrc?.c ?? "var(--color-accent)" } as CSSProperties}>
          <div className="pointer-events-none absolute inset-[24%] rounded-full opacity-20 blur-[54px] transition-[background] duration-500" style={{ background: hoverSrc?.c ?? "var(--color-accent)" }} />
          <span className="track size-[80%]" />
          <span aria-hidden className="halo size-[52%]" />
          <div className="spin">
            {SOURCES.map((x, i) => {
              const a = (deg(i) * Math.PI) / 180, ok = srcDone(x.id), label = srcName(x);
              return (
                <button
                  key={x.id}
                  type="button"
                  onClick={() => openSource(x.id)}
                  onMouseEnter={() => setHovered(x.id)}
                  onMouseLeave={() => setHovered((h) => (h === x.id ? undefined : h))}
                  onFocus={() => setHovered(x.id)}
                  onBlur={() => setHovered((h) => (h === x.id ? undefined : h))}
                  aria-label={label}
                  title={label}
                  className="src unspin press"
                  style={{ left: `${50 + 40 * Math.cos(a)}%`, top: `${50 + 40 * Math.sin(a)}%`, "--c": x.c, "--bg": x.bg, "--k": x.k } as CSSProperties}
                >
                  {x.glyph}
                  {ok && <span className="absolute -top-1 -right-1 grid size-6 animate-done place-items-center rounded-full bg-accent text-paper ring-2 ring-paper"><Check size={13} strokeWidth={3} /></span>}
                </button>
              );
            })}
          </div>
          <div className="pointer-events-none absolute top-1/2 left-1/2 flex size-[22%] -translate-1/2 items-center justify-center">
            <Logo className="size-full" />
          </div>
        </div>

        <p className="mt-3 min-h-[22px] text-sm font-semibold text-ink/85 transition-opacity">
          {hoverSrc ? <>{srcName(hoverSrc)} <span className="font-normal text-muted">· {tr(hoverSrc.howKey)}</span></> : <span className="font-normal text-muted">{tr("welcome.clickService")}</span>}
        </p>

        {hasAny && <div className="w-full max-w-xl">{importedSection(true)}</div>}

        <div className="mt-7 flex flex-col items-center gap-2.5">
          <button onClick={onNext} className={solid}>{hasAny ? tr("common.continue") : tr("welcome.skipForNow")}</button>
          <button type="button" onClick={() => void pickExport(file.current).then((ok) => ok && markDone("files"))} className="text-xs font-semibold text-muted hover:text-ink">{tr("welcome.restoreBackupEllipsis")}</button>
        </div>
        {hiddenInputs}
      </Step>
    );
  }

  const activeName = srcName(activeSrc);
  return (
    <div key={activeSrc.id} className="relative flex w-full max-w-2xl animate-enter flex-col items-stretch text-left" style={{ "--c": activeSrc.c } as CSSProperties}>
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={() => setAt(undefined)} className="press inline-flex items-center gap-1 rounded-full bg-ink/[0.06] px-3 py-1.5 text-xs font-semibold text-ink/85 hover:bg-ink/[0.11]">
          <ChevronLeft size={14} />{tr("welcome.allSources")}
        </button>
      </div>

      {/* Platform header */}
      <div className="mt-5 flex items-center gap-4">
        <span className="grid size-13 shrink-0 place-items-center rounded-[14px] shadow-[0_12px_28px_-12px_rgb(0_0_0/0.45)]" style={{ background: activeSrc.bg, color: activeSrc.k }}>{activeSrc.glyph}</span>
        <div className="min-w-0 flex-1">
          <h1 className="text-[clamp(30px,4.5vw,44px)] leading-none text-display tracking-[-0.03em]">{activeName}</h1>
          <p className="mt-1 text-sm text-muted">{tr(activeSrc.howKey)}</p>
        </div>
      </div>

      {/* Top link paste bar (for all streaming services) */}
      {activeSrc.id !== "files" && (
        <div className="mt-5">
          <label className="flex items-center gap-3 rounded-2xl bg-ink/[0.06] p-2.5 pl-4 ring-1 ring-ink/[0.08] transition-shadow focus-within:ring-2 focus-within:ring-accent">
            <Link2 size={17} className="shrink-0 text-muted" />
            <input
              autoFocus
              value={link}
              onChange={(e) => { setLink(e.target.value); if (linkErr) setLinkErr(""); }}
              onKeyDown={(e) => e.key === "Enter" && submitLink()}
              placeholder={tr(activeSrc.placeholderKey)}
              aria-label={tr("welcome.sourceLinkAria", { source: activeName })}
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
            />
            <button type="button" disabled={!link.trim() || busy === "link"} onClick={submitLink} className="press shrink-0 rounded-xl bg-ink px-4 py-2 text-xs font-semibold text-paper disabled:opacity-40">
              {busy === "link" ? tr("common.importing") : tr("common.import")}
            </button>
          </label>
          {linkErr && <p className="mt-1.5 px-1 text-xs font-medium text-[#ff375f]">{linkErr}</p>}
        </div>
      )}

      {/* Platform-specific actions */}
      <div className="mt-4 grid gap-3">
        {activeSrc.id === "spotify" && (
          <>
            {shownSpConnected && !spSwitching ? (
              <div className="rounded-2xl bg-ink/[0.04] p-3.5 ring-1 ring-ink/[0.08]">
                <div className="flex items-center gap-3">
                  {shownSpProfile?.photo ? <img src={shownSpProfile.photo} alt="" referrerPolicy="no-referrer" className="size-9 shrink-0 rounded-full object-cover" /> : <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#1ed760]/20 text-sm font-bold text-[#1ed760]">{[...(shownSpProfile?.name ?? "S")][0]?.toUpperCase()}</span>}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{shownSpProfile?.name}</div>
                    <div className="truncate text-xs text-muted">@{shownSpProfile?.id} · {tr("welcome.publicPlaylists")}</div>
                  </div>
                  <button type="button" onClick={() => setSpSwitching(true)} className={quiet}>{tr("common.switch")}</button>
                  <button type="button" onClick={() => (spConnected ? (disconnect(), setSpLists(undefined)) : setSpDemoOff(true))} className={quiet}>{tr("common.disconnect")}</button>
                </div>
                {shownSpLists ? (
                  shownSpLists.length > 0 ? (
                    <>
                      <div className="mt-3 flex items-center justify-between px-1 text-xs">
                        <span className="font-semibold text-muted">{tc("publicPlaylist", shownSpLists.length)}</span>
                        <button type="button" onClick={() => setSpOff(shownSpLists.every((p) => !spOff.has(p.id)) ? new Set(shownSpLists.map((p) => p.id)) : new Set())} className="font-semibold text-accent">
                          {shownSpLists.every((p) => !spOff.has(p.id)) ? tr("common.selectNone") : tr("common.selectAll")}
                        </button>
                      </div>
                      <ul className="mt-1.5 grid max-h-40 grid-cols-1 gap-1 overflow-y-auto sm:grid-cols-2">
                        {shownSpLists.map((p) => (
                          <li key={p.id}>
                            <label className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 hover:bg-ink/[0.05]">
                              {p.images?.[0]?.url ? <img src={p.images[0].url} alt="" loading="lazy" className="size-8 shrink-0 rounded-md object-cover" /> : <span className="size-8 shrink-0 rounded-md ring-1 ring-ink/10" />}
                              <span className="min-w-0 flex-1 truncate text-xs font-semibold">{p.name}</span>
                              <input type="checkbox" checked={!spOff.has(p.id)} onChange={() => setSpOff((o) => (o.has(p.id) ? new Set([...o].filter((x) => x !== p.id)) : new Set([...o, p.id])))} className="size-3.5 shrink-0 accent-accent" />
                            </label>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-3 flex justify-end">
                        <button type="button" disabled={!spPicked.length || busy === "sp-pub"} onClick={() => (spConnected ? void (setBusy("sp-pub"), importPublicPlaylists(spPicked).then((r) => r === "done" && markDone("spotify")).finally(() => setBusy(undefined))) : markDone("spotify"))} className="press rounded-full bg-[#1ed760] px-4 py-1.5 text-xs font-semibold text-black disabled:opacity-40">
                          {busy === "sp-pub" ? tr("common.importing") : tr("welcome.importCount", { count: tc("playlist", spPicked.length) })}
                        </button>
                      </div>
                    </>
                  ) : (
                    <p className="mt-2.5 text-xs text-muted">{tr("welcome.noPublicPlaylists")}</p>
                  )
                ) : (
                  <p className="mt-2.5 text-xs text-muted">{tr("welcome.loadingPublicPlaylists")}</p>
                )}
              </div>
            ) : (
              <div className="rounded-2xl bg-ink/[0.04] px-4 py-3 text-xs text-muted ring-1 ring-ink/[0.07]">
                <strong className="font-semibold text-ink/85">{tr("welcome.browsePublicBold")}</strong>{tr("welcome.browsePublicBody")}
                {spSwitching && <button type="button" onClick={() => setSpSwitching(false)} className="ml-2 font-semibold text-accent hover:underline">{tr("common.cancel")}</button>}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col justify-between rounded-2xl bg-ink/[0.05] p-4">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold"><ClipboardPaste size={16} className="text-[#1ed760]" />{tr("welcome.likedAndPrivate")}</div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{tr("welcome.selectInSpotifyBefore")}<strong className="font-semibold text-ink/80">{mac ? "⌘A, ⌘C" : "Ctrl+A, Ctrl+C"}</strong>{tr("welcome.selectInSpotifyAfter")}</p>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <button type="button" disabled={busy === "paste"} onClick={() => void pasteSpotify(true)} className="press rounded-full bg-[#1ed760] px-3 py-1.5 text-xs font-semibold text-black disabled:opacity-50">{tr("welcome.pasteToLiked")}</button>
                  <button type="button" disabled={busy === "paste"} onClick={() => void pasteSpotify(false)} className="press rounded-full bg-ink/[0.08] px-3 py-1.5 text-xs font-semibold hover:bg-ink/[0.14] disabled:opacity-50">{tr("welcome.asPlaylist")}</button>
                </div>
                {spPasteOpen && (
                  <textarea value={spPasteText} onChange={(e) => setSpPasteText(e.target.value)} onPaste={(e) => { const t = e.clipboardData.getData("text"); if (t) (e.preventDefault(), setSpPasteText(t), void pasteSpotify(true, t)); }} placeholder={tr("welcome.pasteBoxPlaceholder", { shortcut: mac ? "⌘V" : "Ctrl+V" })} rows={2} className="mt-2.5 w-full resize-none rounded-xl bg-ink/[0.06] p-2.5 text-xs outline-none placeholder:text-muted focus:ring-2 focus:ring-accent" />
                )}
                {spPasteInfo && <p className="mt-2 text-xs font-semibold text-[#1ed760]">{spPasteInfo}</p>}
              </div>

              <div className="flex flex-col justify-between rounded-2xl bg-ink/[0.05] p-4">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold"><FileJson size={16} className="text-[#1ed760]" />{tr("welcome.spotifyDataTitle")}</div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{tr("welcome.spotifyDataBody")}</p>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button type="button" disabled={busy === "data"} onClick={canHaveFiles ? run("data", pickSpotifyData, (n) => n && markDone("spotify")) : () => spFile.current?.click()} className="press rounded-full bg-ink/[0.08] px-3.5 py-1.5 text-xs font-semibold hover:bg-ink/[0.14] disabled:opacity-50">{busy === "data" ? tr("common.importing") : tr("welcome.chooseFiles")}</button>
                  <button type="button" onClick={() => openLink("https://www.spotify.com/account/privacy/")} className="text-xs font-semibold text-muted hover:text-ink">{tr("welcome.requestData")}</button>
                </div>
              </div>
            </div>
          </>
        )}

        {activeSrc.id === "apple" && (
          <Choice icon={FileSpreadsheet} title={tr("welcome.appleTitle")} busy={busy === "csv"} detail={busy === "csv" ? tr("common.importing") : tr("welcome.appleDetail")} done={false} onClick={canHaveFiles ? run("csv", pickPlaylists, (n) => n.length > 0 && markDone("apple")) : () => csvFile.current?.click()} />
        )}

        {activeSrc.id === "youtube" && (
          <Choice icon={ListVideo} title={ytmConnected ? tr("welcome.ytmChooseTitle") : tr("welcome.ytmConnectTitle")} busy={busy === "ytm"} detail={ytmConnected ? tr("welcome.ytmConnectedDetail") : tr("welcome.ytmConnectDetail")} done={ytmConnected} onClick={ytmConnected ? run("ytm", importYouTubeMusic, () => markDone("youtube")) : () => useStore.setState({ dialog: { kind: "youtube" } })} />
        )}

        {activeSrc.id === "deezer" && (
          <>
            <Choice icon={FileSpreadsheet} title={tr("welcome.deezerTitle")} busy={busy === "csv"} detail={busy === "csv" ? tr("common.importing") : tr("welcome.deezerDetail")} done={false} onClick={canHaveFiles ? run("csv", pickPlaylists, (n) => n.length > 0 && markDone("deezer")) : () => csvFile.current?.click()} />
            <p className="px-1 text-xs text-muted">{tr("welcome.deezerTipBefore")}<code className="font-mono text-ink/80">deezer.com/profile/…</code>{tr("welcome.deezerTipAfter")}</p>
          </>
        )}

        {activeSrc.id === "soundcloud" && (
          <div className="rounded-2xl bg-ink/[0.04] px-4 py-3 text-xs text-muted ring-1 ring-ink/[0.07]">
            {tr("welcome.soundcloudTipBefore")}<code className="font-mono text-ink/80">soundcloud.com/your-name</code>{tr("welcome.soundcloudTipAfter")}
          </div>
        )}

        {activeSrc.id === "files" && (
          <>
            {canHaveFiles && <Choice icon={FolderPlus} title={tr("welcome.filesFolderTitle")} busy={busy === "folder"} detail={busy === "folder" ? tr("welcome.filesFolderScanning") : addedLocal > 0 ? tr("welcome.filesFolderAdded", { songs: tc("song", addedLocal) }) : tr("welcome.filesFolderDetail")} done={addedLocal > 0} onClick={run("folder", addFolder, (ok) => ok && markDone("files"))} />}
            <Choice icon={FileSpreadsheet} title={tr("welcome.filesPlaylistTitle")} busy={busy === "csv"} detail={busy === "csv" ? tr("common.importing") : tr("welcome.filesPlaylistDetail")} done={false} onClick={canHaveFiles ? run("csv", pickPlaylists, (n) => n.length > 0 && markDone("files")) : () => csvFile.current?.click()} />
            <Choice icon={Upload} title={tr("welcome.filesBackupTitle")} busy={busy === "restore"} detail={busy === "restore" ? tr("welcome.filesBackupRestoring") : tr("welcome.filesBackupDetail")} done={false} onClick={run("restore", () => pickExport(file.current), (ok) => ok && markDone("files"))} />
          </>
        )}
      </div>

      {importedSection()}

      <div className="mt-6 flex items-center justify-between gap-3">
        <button type="button" onClick={() => setAt(undefined)} className={quiet}>{tr("welcome.otherServices")}</button>
        <button type="button" onClick={onNext} className={solid}>{hasAny ? tr("common.continue") : tr("welcome.skipForNow")}</button>
      </div>
      {hiddenInputs}
    </div>
  );
}

function Choice({ icon: Icon, title, detail, done, busy, onClick }: { icon: LucideIcon; title: string; detail: string; done: boolean; busy?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-busy={busy} className={`press flex items-center gap-4 rounded-2xl p-4 text-left transition-colors ${done ? "bg-accent/[0.09] hover:bg-accent/[0.13]" : "bg-ink/[0.05] hover:bg-ink/[0.08]"}`}>
      <Chip icon={Icon} done={done} busy={busy} />
      <span className="min-w-0">
        <span className="block font-semibold">{title}</span>
        <span className="block truncate text-sm text-muted">{detail}</span>
      </span>
    </button>
  );
}

// Finishing one mounts the accent chip over the grey one, so it fills in and draws its tick.
function Chip({ icon: Icon, done, busy }: { icon: LucideIcon; done: boolean; busy?: boolean }) {
  return (
    <span className="relative grid size-11 shrink-0 place-items-center rounded-full bg-ink/[0.07]">
      {done ? <span className="absolute inset-0 grid animate-done place-items-center rounded-full bg-accent text-paper"><Check size={20} strokeWidth={2.6} className="tick" /></span> : busy ? <Dots /> : <Icon size={20} />}
    </span>
  );
}
