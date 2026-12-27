import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {indexArtists, createResolver} from "./resolver.mjs";
import {matchRecording} from "./match.mjs";
import {songKey} from "./ids.mjs";

const read = name => readFileSync((process.argv[2] ?? "../vault-review") + "/" + name,"utf8");
const records = read("artistgrid/catalogue/records.ndjson").trim().split("\n").map(line=>JSON.parse(line));
const priority = records.filter(r=>r.bucket==="candidate");
records.push(...Object.values(JSON.parse(read("bulk/store.json")).records));
const start = performance.now();
const artist = indexArtists(records);
const names = new Set(records.map(r=>r.trackerArtist || r.artist));
const openTimes = [];
const largest = Math.max(...Array.from(names, name => {
  const time = performance.now();
  const count = artist(name).length;
  openTimes.push(performance.now()-time);
  return count;
}));
const indexed = performance.now();
const titles = new Set(priority.map(r=>songKey(r.artist,r.title)));
assert.ok(names.size >= 270 && titles.size >= 23437 && largest >= 500);
const before = performance.now();
for (const r of priority) {
  const result = matchRecording(r, [
    {source:"yt:abcdefghijk",title:r.artist+" - "+r.title},
    {source:"sc:100",title:r.artist+" - "+r.title+" (Type Beat)"},
  ]);
  assert.equal(result.decisions.length,2);
  assert.equal(result.autoChoice,null, r.recording);
}
const elapsed = performance.now()-before;
let calls=0;
const resolver = createResolver({providers:{yt:async()=>{calls++;return [{source:"yt:abcdefghijk",title:"Example - Midnight feat. Guest"}]}}});
const row={recording:"test",artist:"Example",title:"Midnight",guests:["Guest"]};
await Promise.all(Array.from({length:100},()=>resolver.resolve(row)));
for(let i=0;i<100;i++) assert.ok((await resolver.resolve(row)).choice);
assert.equal(calls,1);
console.log({artists:names.size,records:records.length,largest,indexAndOpenAllMs:indexed-start,slowestOpenMs:Math.max(...openTimes),priority:priority.length,
  titles:titles.size,syntheticListings:priority.length*2,matchMs:elapsed,requests:200,calls});
