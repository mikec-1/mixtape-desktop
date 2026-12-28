import { expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import "../import";
import { useSettings, useStore } from "../store";
import { enterVault } from "./World";
import { UnreleasedSection } from "./UnreleasedSection";
import { loadArtistVault } from "./engine";

it("opens the artist immediately when motion is reduced", () => {
  const before = useStore.getState(), settings = useSettings.getState();
  const original = Object.getOwnPropertyDescriptor(document, "startViewTransition");
  const transition = vi.fn();
  try {
    Object.defineProperty(document, "startViewTransition", { configurable: true, value: transition });
    useSettings.setState({ vault: true, reduceMotion: "on" });
    enterVault("Travis Scott");
    expect(transition).not.toHaveBeenCalled();
    expect(useStore.getState().stack.at(-1)).toMatchObject({ name: "vault", id: "Travis Scott" });
  } finally {
    if (original) Object.defineProperty(document, "startViewTransition", original);
    else Reflect.deleteProperty(document, "startViewTransition");
    useStore.setState(before);
    useSettings.setState(settings);
  }
});

it("opens a featured era directly and expands the five-song preview", async () => {
  const enabled = useSettings.getState().vault;
  const container = document.createElement("div"), root = createRoot(container);
  try {
    useSettings.setState({ vault: true });
    await loadArtistVault("Travis Scott");
    await act(async () => root.render(createElement(UnreleasedSection, { profile: true, initialEra: "Rodeo", artistName: "Travis Scott", openMenu: () => {} })));
    expect(container.querySelector("select")?.value).toBe("Rodeo");
    expect(container.querySelectorAll(".vr-song")).toHaveLength(5);
    await act(async () => container.querySelector<HTMLButtonElement>(".uw-tools button")!.click());
    expect(container.querySelectorAll(".vr-song").length).toBeGreaterThan(5);
    expect([...container.querySelectorAll(".vr-era")].every(el => el.textContent === "Rodeo")).toBe(true);
  } finally {
    await act(async () => root.unmount());
    useSettings.setState({ vault: enabled });
  }
});

it("keeps editorial picks and alternate cuts separate without resolving any audio", async () => {
  const { homePicks } = await import("./VaultHome");
  const { useVault } = await import("./engine");
  const { songKey } = await import("./versions");
  const resolve = vi.spyOn(useVault.getState(), "resolveRecording");
  try {
    const { popular, deep, counts, previews } = await homePicks();
    expect(new Set(previews.get("Travis Scott/Astroworld")).size).toBe(3);
    expect(popular.length).toBeGreaterThanOrEqual(5);
    expect(new Set(popular.slice(0, 5).map(r => r.trackerArtist)).size).toBe(5);
    for (const r of popular.slice(0, 5)) expect(popular.filter(s => s.trackerArtist === r.trackerArtist).length).toBeGreaterThanOrEqual(5);
    expect(counts.get("Travis Scott/Astroworld")).toBeGreaterThan(0);
    expect(deep.length).toBeGreaterThanOrEqual(8);
    expect(new Set([...popular, ...deep].map(songKey)).size).toBe(popular.length + deep.length);
    expect(resolve).not.toHaveBeenCalled();
  } finally {
    resolve.mockRestore();
  }
});

it("keeps one title and one era shelf when cycling spotlights", async () => {
  const { VaultHome } = await import("./VaultHome");
  const before = useStore.getState(), settings = useSettings.getState();
  useSettings.setState({ vault: true, reduceMotion: "on" });
  const container = document.createElement("div"), root = createRoot(container);
  try {
    await act(async () => root.render(createElement(VaultHome)));
    for (const label of ["Previous artist", "Next artist", "Next eras", "Next artist"]) {
      await act(async () => container.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!.click());
      expect(container.querySelectorAll("article[data-open=true]")).toHaveLength(1);
      expect(container.querySelectorAll("article[data-open=true] .vh-preview button:not(.vh-more)")).toHaveLength(5);
      expect(container.querySelector("article[data-open=true] .vh-more")?.textContent).toContain("See more");
      expect(container.querySelectorAll("h1")).toHaveLength(1);
      expect(container.querySelectorAll(".uw-shelf")).toHaveLength(1);
    }
    const active = container.querySelector("article[data-open=true]")!;
    const id = active.querySelector("strong")!.textContent;
    await act(async () => active.querySelector<HTMLButtonElement>(".vh-more")!.click());
    expect(useStore.getState().stack.at(-1)).toMatchObject({ name: "vault", id });
  } finally {
    await act(async () => root.unmount());
    useStore.setState(before);
    useSettings.setState(settings);
  }
});

it("scrubs the mirror without changing history until the gesture commits", async () => {
  const { useMirror, useProfileMirror } = await import("./mirror");
  const before = useStore.getState(), settings = useSettings.getState();
  const el = document.createElement("div"), root = createRoot(el);
  const original = Object.getOwnPropertyDescriptor(Element.prototype, "animate");
  const anim = vi.fn(() => ({ currentTime: 0, pause: vi.fn(), cancel: vi.fn() }));
  const callbacks = new Map<number, FrameRequestCallback>();
  let id = 0;
  const finish = () => {
    for (const cb of [...callbacks.values()]) cb(performance.now()+1000);
  };
  function Preview() {
    const { ref } = useProfileMirror(false, { name: "vault", id: "Travis Scott" });
    const target = useMirror(s => s.preview);
    return createElement("div", { "data-pages": "" },
      createElement("div", null, createElement("header", { className: "art", ref })),
      target && createElement("div", { "data-mirror-target": "" }));
  }
  try {
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { callbacks.set(++id, cb); return id; });
    vi.stubGlobal("cancelAnimationFrame", (n: number) => callbacks.delete(n));
    Object.defineProperty(Element.prototype,"animate",{ configurable:true, value:anim });
    useSettings.setState({ reduceMotion:"off" });
    await act(async () => root.render(createElement(Preview)));
    const hero = el.querySelector("header")!;
    Object.defineProperty(hero.parentElement, "clientWidth", {value:1000});
    const wheel = (deltaX:number) => hero.dispatchEvent(new WheelEvent("wheel",{ bubbles:true, deltaX }));
    await act(async () => { wheel(-110); });
    expect(useMirror.getState().preview?.name).toBe("vault");
    expect(useStore.getState().stack).toBe(before.stack);
    await act(async () => { window.dispatchEvent(new Event("blur")); finish(); });
    expect(useMirror.getState().preview).toBeUndefined();
    expect(useStore.getState().stack).toBe(before.stack);
    await act(async () => { wheel(-540); finish(); });
    expect(useStore.getState().stack.at(-1)).toMatchObject({name:"vault",id:"Travis Scott"});
    expect(el.querySelector(".um-light")).toBeNull();
  } finally {
    await act(async () => root.unmount());
    if (original) Object.defineProperty(Element.prototype, "animate", original);
    else Reflect.deleteProperty(Element.prototype, "animate");
    vi.unstubAllGlobals();
    useMirror.setState({preview:undefined});
    useStore.setState(before);
    useSettings.setState(settings);
  }
});

it("links each featured session to a populated era and matches releases by artist",async()=>{
  const { eras, homePicks } = await import("./VaultHome");
  const { projects, matchSession } = await import("./sessions");
  const { counts } = await homePicks();
  for (const [artist,era] of [...eras,...projects]) expect(counts.get(artist+"/"+era),era).toBeGreaterThan(0);
  expect(matchSession("Drake","Take Care (Deluxe)")).toEqual({name:"Drake",era:"Take Care"});
  expect(matchSession("Travis Scott","ASTROWORLD")?.era).toBe("Astroworld");
  expect(matchSession("Drake","ASTROWORLD")).toBeUndefined();
});

it("keeps album sessions separate from the artist profile",async()=>{
  const enabled = useSettings.getState().vault;
  const el = document.createElement("div"), root = createRoot(el);
  try {
    useSettings.setState({vault:true});
    await loadArtistVault("Travis Scott");
    await act(async()=>root.render(createElement(UnreleasedSection,{profile:true,session:true,albumId:"test",initialEra:"Astroworld",artistName:"Travis Scott",openMenu:()=>{}})));
    expect(el.querySelector("h1")?.textContent).toBe("Astroworld");
    expect(el.querySelectorAll(".vr-song").length).toBeGreaterThan(5);
    expect(el.querySelector('[aria-label="Album catalogue"]')).toBeTruthy();
    expect(el.querySelector(".uw-extras")).toBeNull();
    expect([...el.querySelectorAll(".vr-era")].every(row=>row.textContent==="Astroworld")).toBe(true);
  } finally {
    await act(async()=>root.unmount());
    useSettings.setState({vault:enabled});
  }
});

it("cycles project artwork, plays the selected era and opens the matching sessions", async () => {
  const { VaultHome } = await import("./VaultHome");
  const album = await import("./album");
  const play = vi.spyOn(album,"playAlbum").mockResolvedValue(undefined);
  const before = useStore.getState(), settings = useSettings.getState();
  useSettings.setState({vault:true,reduceMotion:"on"});
  const el = document.createElement("div"), root = createRoot(el);
  const button = (label:string) => el.querySelector<HTMLButtonElement>('[aria-label="'+label+'"]')!;
  try {
    await act(async () => root.render(createElement(VaultHome)));
    expect([...el.querySelectorAll("h1,h2")].map(h=>h.textContent)).toEqual([
      "Narcissist", "The other side of popular albums", "Verses you’ve never heard", "Artists",
    ]);
    const sleeves = [...el.querySelectorAll<HTMLImageElement>(".vc-sleeves .vh-negative img")];
    expect(sleeves).toHaveLength(2);
    expect(sleeves[0].src).toBe(sleeves[1].src);
    const layers = el.querySelectorAll<HTMLImageElement>(".vc-sleeves .vh-tear img");
    expect(layers[0].src).toBe(sleeves[0].src);
    expect(layers[1].src).not.toBe(sleeves[1].src);
    const story = () => el.querySelector(".vp-story p[aria-hidden=false]")?.textContent;
    expect(el.querySelector(".vp-reel")?.getAttribute("aria-label")).toBe("Unreleased projects");
    expect(el.querySelector(".vp-open")?.textContent?.trim()).toBe("Explore songs");
    await act(async () => button("Next project").click());
    expect(story()).toContain("Jesus Is King");
    await act(async () => button("Previous project").click());
    await act(async () => button("Previous project").click());
    expect(story()).toContain("Legends Never Die");
    expect(el.querySelector("h1")?.textContent).toBe("The Outsiders");
    await act(async () => button("Show Narcissist").dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true})));
    expect(el.querySelector("h1")?.textContent).toBe("Narcissist");
    expect(story()).toContain("Whole Lotta Red");
    expect(story()).toMatch(/with a biker helmet and a date\. [\d,]+\sdays later, we’re starting to think it might be delayed\./);
    expect(el.querySelector(".vp-frame img[data-on=true]")?.getAttribute("data-plate")).toBe("Narcissist");
    await act(async () => button("Play Narcissist sessions").click());
    const [tracks,,versions] = play.mock.calls[0];
    expect(tracks.length).toBeGreaterThan(0);
    expect(tracks.every(t => t.trackerArtist === "Playboi Carti" && t.era?.includes("Narcissist"))).toBe(true);
    expect(versions?.size).toBe(tracks.length);
    await act(async () => el.querySelector<HTMLButtonElement>(".vp-open")!.click());
    expect(useStore.getState().stack.at(-1)).toMatchObject({name:"vault",id:"Playboi Carti",era:"Narcissist",session:true});
  } finally {
    play.mockRestore();
    await act(async () => root.unmount());
    useStore.setState(before);
    useSettings.setState(settings);
  }
});

it("moves the artist strip one portrait at a time, including wraparound and wheel momentum", async () => {
  const { VaultHome } = await import("./VaultHome");
  const { features } = await import("./SpotlightArt");
  const settings = useSettings.getState();
  useSettings.setState({ vault:true, reduceMotion:"on" });
  const el = document.createElement("div"), root = createRoot(el);
  const visible = () => [...el.querySelectorAll('.vh-panel[aria-hidden=false] .vh-spine')].map(n => n.textContent);
  const names = features.map(f => f.name);
  const next = () => el.querySelector<HTMLButtonElement>('[aria-label="Next artist"]')!.click();
  try {
    await act(async () => root.render(createElement(VaultHome)));
    expect(names).toHaveLength(9);
    for (let i=0; i<names.length; i++) {
      expect(visible()).toEqual([...names,...names].slice(i,i+5));
      const active = el.querySelector('.vh-panel[data-open=true]')!;
      expect(active.querySelector(".vh-spine")?.textContent).toBe(names[i]);
      const songs = active.querySelectorAll('.vh-preview button:not(.vh-more)');
      expect(songs,names[i]).toHaveLength(5);
      for (const song of songs) expect(song.getAttribute("aria-label")).toContain("by "+names[i]);
      await act(async () => next());
    }
    expect(visible()).toEqual(names.slice(0,5));
    const strip = el.querySelector(".vh-strip")!;
    const wheel = (x:number,y:number) => strip.dispatchEvent(new WheelEvent("wheel",{deltaX:x,deltaY:y,cancelable:true}));
    await act(async () => {
      expect(wheel(3,120)).toBe(true);
      expect(wheel(50,3)).toBe(false);
      wheel(68,0);
      wheel(60,0);
    });
    expect(visible()).toEqual(names.slice(1,6));
    await act(async () => el.querySelector<HTMLButtonElement>('[aria-label="Spotlight Drake"]')!.click());
    await act(async () => next());
    expect(el.querySelector(".vh-panel[data-open=true] .vh-spine")?.textContent).toBe("Juice WRLD");
    expect(visible()).toEqual(names.slice(2,7));
  } finally {
    await act(async () => root.unmount());
    useSettings.setState(settings);
  }
});

it("shows unranked recommendations, comparison and deep cuts with separate playback and artist actions", async () => {
  const { VaultHome, homePicks, recommendations } = await import("./VaultHome");
  const album = await import("./album");
  const { useVault } = await import("./engine");
  const before = useStore.getState(), settings = useSettings.getState(), vault = useVault.getState();
  const shuffle = vi.spyOn(album,"playAlbum").mockResolvedValue(undefined);
  const resolve = vi.spyOn(vault,"resolveRecording").mockResolvedValue(undefined);
  useSettings.setState({vault:true,reduceMotion:"on"});
  const el = document.createElement("div"), root = createRoot(el);
  const click = async (selector:string) => act(async () => el.querySelector<HTMLButtonElement>(".vc-library "+selector)!.click());
  try {
    const picks = await homePicks();
    const mix = recommendations(picks.popular,new Set(["drake"]));
    expect(mix[0].trackerArtist).toBe("Drake");
    expect(mix[1].trackerArtist).not.toBe("Drake");
    expect(new Set(mix)).toEqual(new Set(picks.popular));
    await act(async () => root.render(createElement(VaultHome)));
    expect(el.querySelectorAll(".vc-body .vc-songs li")).toHaveLength(9);
    expect(el.querySelector(".vc-heading [aria-pressed=true]")?.textContent).toBe("Recommended");
    expect(el.querySelector(".vc-body .vc-print")?.getAttribute("data-subtle")).toBe("true");
    await click(".vc-more");
    expect(el.querySelectorAll(".vc-body .vc-songs li")).toHaveLength(picks.popular.length);
    await click(".vc-heading div button:nth-child(2)");
    expect(el.querySelector(".vc-heading [aria-pressed=true]")?.textContent).toBe("For real fans");
    expect(el.querySelector(".vc-body .vc-print")?.getAttribute("data-subtle")).toBe("false");
    await click('[aria-label="Shuffle For real fans"]');
    expect(shuffle).toHaveBeenCalledWith(picks.deep,true);
    expect(el.querySelector(".vc-info h3")?.textContent).toBe("Trance");
    await click('[aria-label="Compare Singapore with Playboi Carti"]');
    expect(el.querySelector(".vc-info h3")?.textContent).toBe("Singapore");
    await click('[aria-label="Previous comparison"]');
    expect(el.querySelectorAll(".vc-info button")).toHaveLength(2);
    expect(useStore.getState().stack).toEqual(before.stack);
    expect(useStore.getState().query).toBe(before.query);
    expect(el.querySelector(".vc-alternates .vc-more")).toBeNull();
    expect(el.querySelectorAll(".vc-alternates li")).toHaveLength(9);
    expect(resolve).not.toHaveBeenCalled();
    await click(".vc-track");
    expect(resolve).toHaveBeenCalledExactlyOnceWith(picks.deep[0]);
    await click(".vc-by button");
    expect(useStore.getState().stack.at(-1)).toMatchObject({name:"vault",id:picks.deep[0].trackerArtist});
    expect(resolve).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    resolve.mockRestore();
    shuffle.mockRestore();
    useVault.setState(vault);
    useStore.setState(before);
    useSettings.setState(settings);
  }
});

it("pins ten alternate features to full catalogue records and distinct releases", async () => {
  const { comparisons } = await import("./comparisons");
  const { creditKey,releaseTitle } = await import("./releaseMatch");
  const index:import("./releaseMatch").ReleaseIndex = (await import("./releaseIndex.json")).default;
  expect(new Set(comparisons.map(p=>p.id)).size).toBe(10);
  for (const pair of comparisons) {
    const vault = await loadArtistVault(pair.catalogue);
    const record = vault?.records.find(r=>r.recording === pair.recording)!;
    expect(record?.title.toLowerCase(),pair.title).toBe(pair.title.toLowerCase());
    expect([record.artist,...record.guests ?? []]).toContain(pair.guest);
    expect(["Full","OG File"]).toContain(record.completeness);
    const credits = index[releaseTitle(pair.title)];
    expect(credits.some(c=>!c.includes(creditKey(pair.guest)) && c.includes(creditKey(pair.artists.split(/, | & /)[0]))),pair.title).toBe(true);
  }
});

it("carries the listening position between both sides of every comparison", async () => {
  const store = await import("../store");
  const { CompareCut } = await import("./CompareCut");
  const { comparisons } = await import("./comparisons");
  const { useVault } = await import("./engine");
  const before = useStore.getState(), vault = useVault.getState();
  const search = vi.spyOn(await import("../yt"),"searchSongs");
  const reader = vi.spyOn(await import("./album"),"albumReader");
  const play = vi.spyOn(store,"play").mockReturnValue(undefined);
  const clock = vi.spyOn(store,"audioSnapshot").mockReturnValue({...store.audioSnapshot(),time:24});
  const el = document.createElement("div"), root = createRoot(el);
  try {
    for (const pair of comparisons) {
      const a = {id:"release",title:pair.title,artists:pair.artists.split(/, | & /).map(name=>({name}))};
      const b = {...a,id:"alternate",vault:{recording:pair.recording,artist:pair.catalogue,mode:"live" as const}};
      search.mockResolvedValue([a]);
      reader.mockReturnValue(async()=>b);
      await act(async()=>{
        useStore.setState({queue:[a],index:0});
        root.render(createElement(CompareCut,{pair,key:pair.id}));
      });
      const [first,second] = el.querySelectorAll("button");
      expect(first.textContent).toBe("Official");
      expect(second.textContent).toBe("feat. "+pair.guest);
      await act(async()=>second.click());
      expect(reader.mock.lastCall?.[0][0].recording).toBe(pair.recording);
      expect(play).toHaveBeenLastCalledWith([b],0,undefined,false,24);
      await act(async()=>{useStore.setState({queue:[b]});});
      await act(async()=>first.click());
      expect(play).toHaveBeenLastCalledWith([a],0,undefined,false,24);
    }
  } finally {
    await act(async () => root.unmount());
    search.mockRestore();
    reader.mockRestore();
    play.mockRestore();
    clock.mockRestore();
    useVault.setState(vault);
    useStore.setState(before);
  }
});

it("matches either side independently for every comparison without swapping guest takes",async()=>{
  const { comparisons,libraryCuts } = await import("./comparisons");
  for (const pair of comparisons) {
    const original = {title:pair.title,id:"release",artists:[{name:pair.artists.split(/, | & /)[0]}]};
    const feature = {...original,id:"guest",title:pair.title+" (feat. "+pair.guest+")"};
    const vault = {...feature,title:"Demo",vault:{artist:pair.guest,recording:pair.recording,mode:"live" as const}};
    expect(libraryCuts(pair,[original])).toEqual({a:original});
    expect(libraryCuts(pair,[feature])).toEqual({b:feature});
    expect(libraryCuts(pair,[feature,original,vault])).toEqual({a:original,b:vault});
    expect(libraryCuts(pair,[{...original,title:pair.title+" (Remix)"},{...vault,vault:{...vault.vault,recording:"other"}}])).toEqual({});
  }
});


it("plays Trance from Songs and the exact Vault take without leaving Home", async()=>{
  const store = await import("../store");
  const { CompareCut } = await import("./CompareCut");
  const { comparisons } = await import("./comparisons");
  const { useVault } = await import("./engine");
  const before = useStore.getState(), vault = useVault.getState();
  const original = {id:"original",title:"Trance",artists:[{name:"Metro Boomin"},{name:"Travis Scott"},{name:"Young Thug"}]};
  const alternate = {...original,id:"alternate",title:"Trance (Demo 3)",vault:{recording:comparisons[0].recording,artist:"Travis Scott",mode:"live" as const}};
  const search = vi.spyOn(await import("../yt"),"searchSongs").mockResolvedValue([
    {...original,id:"remix",title:"Trance (Remix)"}, {...original,id:"guest",title:"Trance (with Drake)"}, original,
  ]);
  const read = vi.spyOn(await import("./album"),"albumReader").mockReturnValue(async()=>alternate);
  const toggle = vi.spyOn(store,"toggle").mockReturnValue(undefined);
  const play = vi.spyOn(store,"play").mockReturnValue(undefined);
  const el = document.createElement("div"), root = createRoot(el);
  try {
    await act(async()=>root.render(createElement(CompareCut,{pair:comparisons[0]})));
    const [a,b] = el.querySelectorAll("button");
    await act(async()=>a.click());
    expect(search).toHaveBeenCalledWith("Trance Metro Boomin");
    await act(async()=>{useStore.setState({queue:[original],index:0});});
    await act(async()=>a.click());
    expect(toggle).toHaveBeenCalledTimes(1);
    await act(async()=>b.click());
    expect(read.mock.calls[0][0][0].recording).toBe(comparisons[0].recording);
    expect(play.mock.calls.map(c=>c[0][0].id)).toEqual(["original","alternate"]);
    expect(play.mock.calls[0][0][0]).toBe(original);
    await act(async()=>{useStore.setState({queue:[alternate]});});
    let finish!: (songs:typeof original[])=>void;
    search.mockReturnValueOnce(new Promise(done=>{finish=done;}));
    await act(async()=>a.click());
    expect(a.getAttribute("aria-pressed")).toBe("true");
    await act(async()=>b.click());
    await act(async()=>finish([original]));
    expect(toggle).toHaveBeenCalledTimes(2);
    expect(play).toHaveBeenCalledTimes(2);
    expect(b.getAttribute("aria-pressed")).toBe("true");
    expect(store.useStore.getState().stack).toEqual(before.stack);
    expect(store.useStore.getState().query).toBe(before.query);
  } finally {
    await act(async()=>root.unmount());
    search.mockRestore();
    read.mockRestore();
    toggle.mockRestore();
    play.mockRestore();
    useVault.setState(vault);
    useStore.setState(before);
  }
});
