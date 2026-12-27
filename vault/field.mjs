import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {createResolver} from "./resolver.mjs";
import {matchRecording} from "./match.mjs";

const read = name => readFileSync("../vault-review/"+name+".json","utf8");
const sample = read("m7/sample");
const records = JSON.parse(sample);
assert.equal(records.length,50);
assert.equal(new Set(records.map(r=>r.recording)).size,50);
assert.deepEqual(Object.values(Object.groupBy(records,r=>r.group)).map(x=>x.length),Array(10).fill(5));
const passes = ["index","focused","soundcloud"].map(n=>JSON.parse(read("m7/"+n)));
const results = [];
for (const r of records) {
  const inputs = passes.map(pool=>pool.find(x=>x.recording===r.recording));
  assert.ok(inputs.every(Boolean));
  const rows = inputs.flatMap(input=>input.rows.map(row=>({...row,query:input.query})));
  const errors = inputs.filter(i=>i.error).map(i=>({query:i.query,error:i.error}));
  const start = performance.now();
  const match = matchRecording(r,rows,{searchFailed:!!errors.length,limits:{yt:Infinity,sc:Infinity}});
  const matchMs = performance.now()-start;
  // Replay the complete fixed pool once. Native search transport remains unmeasured.
  const resolver=createResolver({providers:Object.fromEntries(["yt","sc"].map(platform=>{
    let sent=false;
    return [platform,async()=>{
      if(sent) return [];
      sent=true;
      return rows.filter(x=>x.platform===platform);
    }];
  }))});
  const replay = await resolver.resolve(r);
  assert.equal(replay.choice?.source,match.autoChoice?.source);
  results.push({artist:r.group,lead:r.artist,title:r.title,version:r.version,recording:r.recording,
    indexMs:inputs.reduce((sum,i)=>sum+i.ms,0),indexErrors:errors,nativeMs:null,nativeErrors:null,matchMs,
    selected:match.autoChoice?.source??null,abstained:!match.autoChoice,reason:match.abstainReason,
    confidence:match.shortlist[0]?.confidence??null,top3:match.shortlist,decisions:match.decisions});
}
const rejected=new Set(JSON.parse(read("pilot")).reviews.filter(x=>x.verdict==="rejected").map(x=>x.source));
const summary = pool => ({
  recordings:pool.length, listings:pool.reduce((n,r)=>n+r.decisions.length,0),
  hits:pool.filter(r=>r.selected).length,abstentions:pool.filter(r=>r.abstained).length,
  rejectedPicked:pool.filter(r=>rejected.has(r.selected)).length,
  inconclusiveLookups:pool.flatMap(r=>r.indexErrors).length, empty:pool.filter(r=>!r.decisions.length&&!r.indexErrors.length).length,
  tiers:Object.fromEntries(Object.entries(Object.groupBy(pool,r=>r.confidence??"none")).map(([k,a])=>[k,a.length]))
});
const pct = field => {
  const sorted=results.map(r=>r[field]).sort((a,b)=>a-b);
  return {median:(sorted[24]+sorted[25])/2,p95:sorted[47]};
};
console.log(JSON.stringify({sha256:createHash("sha256").update(sample).digest("hex"),
  total:summary(results),byArtist:Object.fromEntries(Object.entries(Object.groupBy(results,r=>r.artist)).map(([k,v])=>[k,summary(v)])),
  indexMs:pct("indexMs"),matchMs:pct("matchMs"),results},null,2));
