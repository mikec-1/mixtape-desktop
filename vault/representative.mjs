import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {key,songKey} from "./ids.mjs";
const read = name => readFileSync("../vault-review/"+name,"utf8");
const json = name => JSON.parse(read(name+".json"));
const records = [...Object.values(json("bulk/store").records), ...read("artistgrid/catalogue/records.ndjson").trim().split("\n").map(JSON.parse)];
const used = new Set([...json("pilot").rows,...json("m7/sample"), ...["pilot-benchmark","carti-unseen"].flatMap(n=>json("research/snapshots/"+n).map(s=>s.recording))]
  .map(r=>songKey(r.artist,r.title.split(" (")[0])));
for(const row of read("SELECTION.md").split("\n")) {
  const suffix = row.match(/^\d+\. (.*?) —/u)?.[1];
  if(suffix) for(const r of records) if(suffix.toLowerCase().startsWith(r.title.toLowerCase())) used.add(songKey(r.artist,r.title));
}
const artists = ["Drake","Lil Uzi Vert","Playboi Carti","Travis Scott","Kanye West","Future","Juice WRLD","Young Thug","The Weeknd","Frank Ocean"];
const hash = r => createHash("sha256").update("m71:"+r.recording).digest("hex");
const sample=[];
const titles=new Set([...used].map(s=>JSON.parse(s)[1]));
const tests={
  straightforward:r=>r.title.length>=10 && r.title.split(" ").length>=2 && !r.version && !r.guests.length && !/[{}[\]()]/.test(r.title),
  alias:r=>r.aliases.some(a=>a.length>=5 && !r.title.includes(a)),
  difficult:r=>!r.title.includes(" ") && r.title.length<=7,
  collaboration:r=>r.guests.some(g=>g!==r.artist),
  alternate:r=>!!r.version,
};
const dedicated=artists.filter(name=>records.some(r=>r.trackerArtist===name));
for (const group of artists){
  const index=dedicated.indexOf(group);
  const pool=records.filter(r=>(r.artist===group || (index<0 && r.guests.includes(group)))
    && (r.bucket ? (r.bucket==="candidate" || (r.artist===group && r.bucket==="low_quality" && r.completeness==="Full")) : ["Full","OG File"].includes(r.completeness))
    && !r.pilotId && !r.placeholderTitle && !r.ambiguous && !r.releaseConflict && !r.released
    && !/unknown|untitled|instrumental|remaster|beat only|cover|freestyle \d+|\[.*\]/i.test(r.title+" "+r.type)
    && r.title.length>=3 && r.title.length<=46);
  const slots=index<0 ? ["collaboration","collaboration","collaboration","alternate",group===artists.at(-1)?"difficult":"alternate"]
    : [...Array(index<4?4:3).fill("straightforward"),...(index<5?["alias"]:[]),...Array(index<4?0:index===4?1:2).fill("difficult")];
  if(index===6) slots[4]="collaboration";
  for(const category of slots){
    const candidates=pool.filter(r=>tests[category](r)&&!titles.has(key(r.title))&&!used.has(songKey(r.artist,r.title)));
    const cost=r=>Number(r.artist!==group)*2+Number(!!r.version);
    const r=candidates.sort((a,b)=>cost(a)-cost(b)||hash(a).localeCompare(hash(b)))[0];
    if(!r) throw Error(group+" "+category);
    used.add(songKey(r.artist,r.title));
    titles.add(key(r.title));
    sample.push({group,category,recording:r.recording,artist:r.artist,title:r.title,
      quality:r.quality,version:r.version,aliases:r.aliases,guests:r.guests,producers:r.producers,
      evaluation:"unevaluated"});
  }
}
console.log(JSON.stringify(sample,null,2));
