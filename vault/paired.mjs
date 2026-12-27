import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {matchRecording} from "./match.mjs";

const read = name => JSON.parse(readFileSync("../vault-review/"+name+".json","utf8"));
const passes = ["index","focused","soundcloud"].map(n=>read("m7/"+n));
const samples = {
  historical:read("research/snapshots/pilot-benchmark"),
  difficult:read("m7/sample").map(recording=>({recording,listings:passes.flatMap(p=>{
    const input=p.find(x=>x.recording===recording.recording);
    return input.rows.map(row=>({...row,query:input.query}));
  })})),
  controls:passes[0].slice(50).map((input,i)=>({recording:{recording:input.recording,
    artist:i?"The Weeknd":"Drake",title:i?"Blinding Lights":"Hotline Bling"}, listings:input.rows})),
};
function run({recording:r,listings},mode) {
  const record = mode==="noProducers" ? {...r,producers:[]} : r;
  const pool = listings.map(l=>({...l,description:mode==="noDescriptions"?undefined:l.description,
    seconds:mode==="noDuration"?undefined:l.seconds}));
  const m=matchRecording(record,pool,{limits:{yt:Infinity,sc:Infinity}});
  const d=m.autoChoice;
  return {id:r.recording,artist:r.group??r.artist,category:r.stratum??(r.version?"version":r.guests?.length?"collaboration":"other"),
    selected:d?.source??null,top3:m.shortlist.map(l=>l.source),strong:m.decisions.some(l=>(l.songIdentity??l.confidence)==="high"),
    exact:!!d?.signals.versionMatch,version:d?.versionIdentity??null,reason:m.abstainReason,
    available:m.decisions.map(l=>l.source)};
}
const report={};
for(const [name,rows] of Object.entries(samples)){
  const runs = {};
  for(const mode of ["full","noDescriptions","noDuration","noProducers"]) runs[mode]=rows.map(r=>run(r,mode));
  report[name]={hash:createHash("sha256").update(JSON.stringify(rows)).digest("hex"),runs};
}
// Truth is joined only after ranking.
const reviews = read("pilot").reviews;
const rejected=new Set(reviews.filter(x=>x.verdict==="rejected").map(x=>x.source));
function counts(rows){
  const verdict=r=>reviews.find(x=>x.recording===r.id);
  const positives=rows.filter(r=>verdict(r)?.verdict==="accepted" && r.available.includes(verdict(r).source));
  const picks=rows.filter(r=>r.selected);
  return {n:rows.length,selected:picks.length,available:positives.length,
    recovered:positives.filter(r=>r.selected===verdict(r).source).length,
    top3:positives.filter(r=>r.top3.includes(verdict(r).source)).length,
    rejected:picks.filter(r=>rejected.has(r.selected)).length,strong:rows.filter(r=>r.strong).length,
    exact:picks.filter(r=>r.exact).length,uncertain:picks.filter(r=>!r.exact).length,
    abstain:rows.length-picks.length,unknown:picks.filter(r=>r.selected!==verdict(r)?.source).length};
}
for(const value of Object.values(report)){
  const summarize=groups=>Object.fromEntries(Object.entries(groups).map(([key,rows])=>[key,counts(rows)]));
  value.metrics=summarize(value.runs);
  for(const field of ["artist","category"]) value[field]=summarize(Object.groupBy(value.runs.full,r=>r[field]));
}
console.log(JSON.stringify(report,null,2));
