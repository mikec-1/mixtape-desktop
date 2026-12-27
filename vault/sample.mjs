import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {songKey} from "./ids.mjs";
const read = name => readFileSync("../vault-review/"+name,"utf8");
const json = name => JSON.parse(read(name+".json"));
const records = [...Object.values(json("bulk/store").records), ...read("artistgrid/catalogue/records.ndjson").trim().split("\n").map(JSON.parse)];
const used = new Set([...json("pilot").rows, ...["pilot-benchmark","carti-unseen"].flatMap(n=>json("research/snapshots/"+n).map(s=>s.recording))]
  .map(r=>songKey(r.artist,r.title.split(" (")[0])));
for(const row of read("SELECTION.md").split("\n")) {
  const suffix = row.match(/^\d+\. (.*?) —/u)?.[1];
  if(suffix) for(const r of records) if(suffix.toLowerCase().startsWith(r.title.toLowerCase())) used.add(songKey(r.artist,r.title));
}
const artists = ["Drake","Lil Uzi Vert","Playboi Carti","Travis Scott","Kanye West","Future","Juice WRLD","Young Thug","The Weeknd","Frank Ocean"];
const hash = r => createHash("sha256").update("m7:"+r.recording).digest("hex");
const sample = [];
for(const artist of artists) {
  const eligible = records.filter(r=>(r.artist===artist || (artist==="Frank Ocean" && r.guests.includes(artist)))
    && (r.bucket ? r.bucket==="candidate" : ["Full","OG File"].includes(r.completeness) && !r.released)
    && !r.placeholderTitle && !r.pilotId && !r.ambiguous && !r.releaseConflict && !r.released
    && !/unknown|untitled|interlude|instrumental|remaster|beat only/i.test(r.title+" "+r.type)
    && r.title.length>=3 && r.title.length<=48).sort((a,b)=>Number(b.artist===artist)-Number(a.artist===artist)||hash(a).localeCompare(hash(b)));
  for(const [stratum,test] of Object.entries({
    distinctive:r=>r.title.split(" ").length>=3 && !r.version,
    ambiguous:r=>!r.title.includes(" ") && r.title.length<=8,
    alternate:r=>r.version,
    collaboration:r=>r.guests.length,
    other:r=>!r.version
  })) {
    const pool = eligible.filter(r=>!used.has(songKey(r.artist,r.title)));
    const r = pool.find(test) ?? pool[0];
    if(!r) throw Error(artist);
    used.add(songKey(r.artist,r.title));
    const {recording,title,version,guests,producers,aliases,artistAliases,expectedSeconds,era,releaseStatus,quality,completeness,notes} = r;
    sample.push({group:artist, stratum:test(r)?stratum:"fallback",recording,title,artist:r.artist,trackerArtist:artist,version,guests,producers,aliases,artistAliases,expectedSeconds,era,releaseStatus,quality,completeness,notes});
  }
}
console.log(JSON.stringify(sample,null,2));
