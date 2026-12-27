import test from "node:test";
import assert from "node:assert/strict";
import {createResolver, indexArtists, tags} from "./resolver.mjs";
import {matchRecording} from "./match.mjs";

const r = {recording:"one", artist:"North Star", title:"Walk", guests:["Guest"]};
const a = {source:"yt:abcdefghijk", title:"North Star - Walk ft. Guest"};
const b = {...a,source:"yt:ABCDEFGHIJK"};
const delay = () => new Promise(done => setTimeout(done,5));

test("artist lookup is lazy, concurrent callers share work, and both cache tiers expire", async () => {
  let now = 0, requests = 0;
  const engine = createResolver({providers:{yt:async () => ++requests === 1 ? [a] : []}, now:()=>now, positiveMs:50,negativeMs:10});
  const artist = indexArtists([r,{...r,recording:"other",version:"V2"}]);
  assert.equal(artist(r.artist).length,2);
  assert.equal(requests,0);
  const results = await Promise.all(Array.from({length:100},()=>engine.resolve(r)));
  assert.equal(results[0].choice.source,a.source);
  assert.equal((await engine.resolve(r)).verification,null);
  assert.equal(requests,1);
  now = 51;
  assert.equal((await engine.resolve(r)).status,"unavailable");
  await engine.resolve(r);
  assert.equal(requests,3);
  now = 62;
  await engine.resolve(r);
  assert.equal(requests,5);
});

test("cancel one subscriber or an entire queued job while bounding active calls", async () => {
  let peak=0, running=0, calls=0;
  const engine = createResolver({concurrency:2,providers:{yt:async () => {
    calls++; peak=Math.max(peak,++running); await delay(); running--; return [a];
  }}});
  const controller = new AbortController();
  const first = engine.resolve(r,{signal:controller.signal});
  const shared = engine.resolve(r);
  const others = Array.from({length:12},(_,i)=>engine.resolve({...r,recording:String(i)}));
  const queued = engine.resolve({...r,recording:"last"},{signal:controller.signal});
  controller.abort();
  await Promise.all([first,queued].map(p=>assert.rejects(p,{name:"AbortError"})));
  assert.ok((await shared).choice);
  await Promise.all(others);
  assert.equal(peak,2);
  assert.equal(calls,13);
});

test("failed and partially failed searches never become negative cache hits", async () => {
  let failed=true;
  const engine = createResolver({providers:{yt:async()=>{if(failed) throw Error(); return [a]},sc:async()=>[]}});
  assert.equal((await engine.resolve(r)).status,"search_failed");
  failed=false;
  assert.equal((await engine.resolve(r)).status,"matched");
  const partial = createResolver({providers:{yt:async()=>[a], sc:async()=>{throw Error()}}});
  const out = await partial.resolve(r);
  assert.equal(out.failures.length,1);
  assert.equal(out.status,"matched");
  assert.equal(out.availability,"unknown");
});

test("source replacement never transfers verification or silently retries an excluded source", async () => {
  for (const role of ["developer","community","listener"]) {
    const engine=createResolver({providers:{yt:async()=>[b,a]},reviews:[{recording:r.recording,source:a.source,reviewerKind:role==="developer"?"team":role==="community"?"community":null,verdict:"accepted"}]});
    assert.equal((await engine.resolve(r)).verification,role);
    assert.equal((await engine.resolve({...r,recording:"two"})).verification,null);
    const next=await engine.replace(r,a.source);
    assert.equal(next.choice.source,b.source);
    assert.equal(next.verification,null);
    assert.equal((await engine.replace(r,b.source,"deleted")).status,"unavailable");
    engine.invalidate(r.recording);
    assert.equal((await engine.resolve(r)).choice,null);
  }
});

test("permalink review needs contemporaneous proof, path rejection blocks numeric ID",async()=>{
  const source="sc:pub/track";
  const providers={sc:async()=>[{...a,source:"sc:123",urn:"soundcloud:tracks:123",url:"https://soundcloud.com/pub/track"}]};
  const reviews=[{source,recording:"one",verdict:"accepted"}];
  const bindings=[{trackId:123,permalink:source,reviewedRecording:"one"}];
  assert.equal((await createResolver({providers,reviews}).resolve(r)).verification,null);
  assert.equal((await createResolver({providers,reviews,bindings}).resolve(r)).verification,"listener");
  assert.equal((await createResolver({providers,reviews:[{source,verdict:"rejected"}]}).resolve(r)).choice,null);
});

test("evidence, ambiguous names, missing fields, versions and tags",()=>{
  assert.equal(matchRecording(r,[{...a,title:"Star - Walk ft. Guest"}]).autoChoice,null);
  assert.equal(matchRecording(r,[{...a,deleted:true}]).autoChoice,null);
  assert.equal(matchRecording(r,[{...a,title:a.title+" (instruments only)"}]).autoChoice,null);
  assert.equal(matchRecording({...r,version:"V2"},[a]).autoChoice,null);
  assert.ok(matchRecording({...r,version:"V2"},[{...a,title:a.title+" V2"}]).autoChoice);
  assert.ok(matchRecording({...r,producers:["Andrew Green"]},[{...a,title:"North Star - Walk (Produced by Andrew Greenn)"}]).autoChoice);
  assert.deepEqual(tags(r),[]);
  assert.deepEqual(tags({...r,type:"Demo",version:"V2 guest verse",quality:"lq",completeness:"Incomplete"}),
    ["demo","alternate_version","guest_verse","incomplete","low_quality"]);
});

test("a supported rough performance stays selectable while a clip stays separate",()=>{
  const rough = {...a,description:"low quality"};
  const match = matchRecording(r,[rough]);
  assert.ok(match.autoChoice);
  assert.deepEqual(tags(r,match.autoChoice),["low_quality"]);
  assert.equal(matchRecording(r,[{...rough,description:"low quality clip"}]).autoChoice,null);
  assert.equal(matchRecording({...r,producers:["Other"]},[{...a,description:"Produced by @Someone"}]).autoChoice,null);
});

test("an approximate producer credit triggers the simpler fallback before caching",async()=>{
  const row={...r,guests:[],producers:["Andrew Green"]};
  const title="North Star - Walk (Produced by Andrew Greenn)";
  let calls=0;
  const resolver=createResolver({providers:{yt:async()=>++calls===1 ? [{...a,title}] :
    [{...b,title,description:"Walk produced by Andrew Greenn"}]}});
  assert.equal((await resolver.resolve(row)).choice.source,b.source);
  assert.equal(calls,2);
});

test("timeouts bound callers even when the provider ignores abort",async()=>{
  const engine=createResolver({timeoutMs:5,providers:{yt:async()=>{await new Promise(done=>setTimeout(done,30));return [a]}}});
  const result=await engine.resolve(r);
  assert.equal(result.status,"search_failed");
  assert.equal(result.failures[0].reason,"TimeoutError");
});

test("corrections can be replayed by the next session without storing provider metadata",async()=>{
  const reviews=[];
  const providers={yt:async()=>[a,b]};
  const first=createResolver({providers,onReview:v=>reviews.push(v)});
  await first.replace(r,a.source);
  assert.deepEqual(reviews,[{recording:r.recording,source:a.source,verdict:"rejected"}]);
  assert.equal((await createResolver({providers,reviews}).resolve(r)).choice.source,b.source);
});

test("version spellings match without counting a version in the song title twice",()=>{
  const version={...r,version:"V2",guests:[]};
  const listing={...a,title:"North Star - Walk (Version 2)"};
  assert.ok(matchRecording(version,[listing]).autoChoice);
  assert.equal(matchRecording({...version,title:"Walk (Version 2)"},[listing]).autoChoice,null);
  assert.equal(matchRecording({...version,version:"V3"},[listing]).autoChoice,null);
});

test("credited features with punctuation survive, ambiguous release aliases stay pending",()=>{
  const song={...r,aliases:["Other Place"],guests:["Guest $tar"]};
  assert.ok(matchRecording(song,[{...a,title:"North Star - Walk ft. Guest $tar"}]).autoChoice);
  const m=matchRecording(song,[{...a,title:"North Star - Other Place ft. Guest $tar"}]);
  assert.equal(m.autoChoice,null);
  assert.ok(m.shortlist[0].reasons.includes("alias_without_recording_evidence"));
});

test("an alias exclusive to a sibling version cannot inherit a historical pin",async()=>{
  const other={...r,recording:"two",version:"V2",aliases:["Other Place"]};
  const [row]=indexArtists([r,other])(r.artist);
  const reviews=[{recording:r.recording,source:a.source,verdict:"accepted"}];
  const engine=createResolver({reviews,providers:{yt:async()=>[{...a,title:a.title+" (Other Place)"}]}});
  const result=await engine.resolve(row);
  assert.equal(result.choice,null);
  assert.equal(result.verification,null);
  assert.ok(result.shortlist[0].reasons.includes("other_version_alias"));
  assert.equal(reviews[0].verdict,"accepted");
});
