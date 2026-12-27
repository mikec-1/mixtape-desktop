import { expect, it, vi } from "vitest";

const transport = vi.hoisted(() => vi.fn());
vi.mock("./http", async original => ({...await original<typeof import("./http")>(), fetch: transport}));
vi.mock("youtubei.js/web", async original => ({
  ...await original<typeof import("youtubei.js/web")>(),
  Innertube: { create: async () => ({ search: async () => ({ results: { filterType: () => [
    { video_id:"abcdefghijk", title:"Example - Midnight", author:{name:"Publisher"},
      duration:{text:"2:00",seconds:120}, thumbnails:[], description_snippet:"Produced by Alice" },
  ] } }) }) },
}));

it("runs both native search normalizers against offline responses", async () => {
  transport.mockResolvedValueOnce(new Response('<script src="https://a-v2.sndcdn.com/assets/example.js"></script>'))
    .mockResolvedValueOnce(new Response('client_id:"' + "x".repeat(32) + '"'))
    .mockResolvedValueOnce(Response.json({collection:[
      {kind:"track", id:42, urn:"soundcloud:tracks:42", permalink_url:"https://soundcloud.com/test/song",
        title:"Example - Midnight ft. Guest", publisher_metadata:{artist:"Example"}, description:"Feat. Guest", duration:120000, user:{username:"Publisher"}, likes_count:10, playback_count:200},
      {kind:"track", id:43, title:"Example - Midnight", policy:"BLOCK"},
    ]}));
  const entry = "../vault/mixtape.mjs";
  const {mixtapeResolver} = await import(entry);
  const onSearch=vi.fn();
  const engine = await mixtapeResolver({youtube:true,soundcloud:true,onSearch});
  expect(transport).not.toHaveBeenCalled();
  const result = await engine.resolve({recording:"one", artist:"Example",title:"Midnight",guests:["Guest"],producers:["Alice"]});
  expect(result.failures).toEqual([]);
  expect(onSearch).toHaveBeenCalledWith(expect.objectContaining({platform:"yt",count:1,fields:expect.objectContaining({description:1,uploader:1,artists:1,seconds:1})}));
  expect(onSearch).toHaveBeenCalledWith(expect.objectContaining({platform:"sc",count:2,fields:expect.objectContaining({description:1,publisherArtist:1,artists:1,seconds:1})}));
  expect(result.decisions).toMatchObject([
    {source:"yt:abcdefghijk", evidence:["producer"]},
    {source:"sc:42", evidence:["guest"], engagement:0.05, link:"https://soundcloud.com/test/song"},
    {source:"sc:43", confidence:"rejected"},
  ]);
  expect(result.choice.source).toBe("sc:42");
});

it("retains detailed metadata from the installed video parser without inventing duration", async () => {
  const { YTNodes } = await import("youtubei.js/web");
  const video = new YTNodes.Video({
    videoId: "abcdefghijk", title: { simpleText: "Example - Midnight" },
    ownerText: { runs: [{text:"Publisher"}] }, thumbnail: {thumbnails:[]},
    detailedMetadataSnippets: [{snippetText:{simpleText:"Produced by Alice"}}],
  });
  const entry = "../vault/native.mjs";
  const {nativeProviders} = await import(entry);
  const {yt} = nativeProviders({searchYouTube: async (_query: string, see: (v: typeof video)=>void) => {
    see(video);
    return [{id:video.video_id}];
  }});
  expect(await yt("Example Midnight")).toMatchObject([{description:"Produced by Alice",seconds:null}]);
});

it("opens, resolves, reopens, queues and replaces an unavailable reviewed fixture", async () => {
  const entry = "../vault/resolver.mjs";
  const {createResolver,indexArtists} = await import(entry);
  const {gate,enqueue,removeFromQueue,useStore,audio,seekTo} = await import("./store");
  const r = {recording:"fixture",artist:"Example",title:"Midnight",producers:["Alice"]};
  const listing = (source:string) => ({source,title:"Example - Midnight (Prod. Alice)"});
  const a=listing("yt:abcdefghijk"), b=listing("yt:ABCDEFGHIJK");
  const provider=vi.fn(async()=>[a,b]);
  const engine=createResolver({providers:{yt:provider},reviews:[{recording:r.recording,source:a.source,verdict:"accepted",reviewerKind:"team"}]});
  const artist=indexArtists([r]);
  const [recording]=artist("Example");
  expect(provider).not.toHaveBeenCalled();
  const first=await engine.resolve(recording);
  expect(first.verification).toBe("developer");
  expect(await engine.resolve(artist("Example")[0])).toBe(first);
  expect(provider).toHaveBeenCalledTimes(1);
  const track=(id:string)=>({id,title:r.title,artists:[{name:r.artist}],file:"fixture-"+id});
  const before=useStore.getState(), guest=gate.guest;
  try {
    gate.guest=()=>false;
    useStore.setState({queue:[track("current")],index:0,added:0});
    enqueue([track(first.choice.source)],true,true);
    expect(useStore.getState().queue[1].id).toBe(a.source);
    audio.src="blob:fixture";
    seekTo(23);
    expect(audio.currentTime).toBe(23);
    const next=await engine.replace(r,a.source,"deleted");
    expect(next.verification).toBeNull();
    expect(next.availability).toBe("unknown");
    expect(next.choice.source).toBe(b.source);
    removeFromQueue(1);
    enqueue([track(next.choice.source)],true,true);
    expect(useStore.getState().queue.map(t=>t.id)).toEqual(["current",b.source]);
    expect((await engine.resolve(r)).choice.source).toBe(b.source);
    expect(provider).toHaveBeenCalledTimes(2);
  } finally {
    audio.removeAttribute("src");
    gate.guest=guest;
    useStore.setState(before);
  }
});

it("distinguishes provider errors from empty results through the native bridge", async () => {
  const entry = "../vault/mixtape.mjs";
  const {mixtapeResolver} = await import(entry);
  const onSearch = vi.fn();
  const engine = await mixtapeResolver({soundcloud:true,onSearch});
  transport.mockRejectedValueOnce(new TypeError("offline fixture"));
  const row = {recording:"offline",artist:"Example",title:"Midnight"};
  expect((await engine.resolve(row)).status).toBe("search_failed");
  expect(onSearch).toHaveBeenCalledWith(expect.objectContaining({platform:"sc",error:"TypeError"}));
  transport.mockImplementation(async (url: URL | string) => {
    if (String(url)==="https://soundcloud.com/") return new Response('<script src="https://a-v2.sndcdn.com/assets/test.js"></script>');
    if (String(url).endsWith("test.js")) return new Response('client_id:"' + "x".repeat(32) + '"');
    return Response.json({collection:[]});
  });
  expect((await engine.resolve(row)).status).toBe("unavailable");
  expect(onSearch).toHaveBeenLastCalledWith(expect.objectContaining({platform:"sc",count:0}));
  transport.mockReset();
});
