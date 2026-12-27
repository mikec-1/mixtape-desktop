import { createHash } from "node:crypto";
const hash = x => createHash("sha256").update("vault-field-v1:"+x.recording).digest("hex");
export function sample(rows) {
  const pool = [...rows].sort((a,b)=>hash(a).localeCompare(hash(b)));
  const selected = new Map();
  const add = (r,cohort) => selected.set(r.recording,{r,cohort});
  for(const r of pool.slice(0,36)) add(r,"random");
  for(const group of Object.values(Object.groupBy(pool,r=>r.era))){
    if(!group.some(r=>selected.has(r.recording))) add(group.find(r=>["Full","OG File"].includes(r.completeness))??group[0],"era");
  }
  const pairs=[];
  for(const group of Object.values(Object.groupBy(pool.filter(r=>r.version && ["Full","OG File"].includes(r.completeness)),r=>[r.artist,r.title.toLowerCase(),r.era].join("|")))){
    const first=group.find(r=>selected.has(r.recording))??group[0];
    const second=group.find(r=>r.version!==first.version);
    if(second) pairs.push([first,second]);
  }
  pairs.sort((a,b)=>Number(!!selected.get(b[0].recording))-Number(!!selected.get(a[0].recording)));
  for(const pair of pairs.slice(0,5))for(const r of pair)if(!selected.has(r.recording))add(r,"version");
  for(const r of pool)if(selected.size<50&&!selected.has(r.recording))add(r,"extra");
  return [...selected.values()];
}

// Two revisions, one feature, one short recording, then full tracks across distinct eras.
export function expansionSample(rows) {
  const pool = [...rows].sort((a,b) => hash(a).localeCompare(hash(b)));
  const full = pool.filter(r => ["Full", "OG File"].includes(r.completeness));
  const picks = new Map(), eras = new Set();
  function add(r, cohort) {
    if (!r || picks.has(r.recording) || picks.size >= 10) return;
    picks.set(r.recording, {r, cohort});
    eras.add(r.era);
  }
  for (const versions of Object.values(Object.groupBy(full.filter(r => r.version), r => JSON.stringify([r.artist,r.title,r.era])))) {
    const other = versions.find(r => r.version !== versions[0].version);
    if (!other) continue;
    add(versions[0], "version");
    add(other, "version");
    break;
  }
  add(full.find(r => r.artist !== r.trackerArtist && !eras.has(r.era)), "feature");
  add(pool.find(r => r.completeness === "Snippet" && !eras.has(r.era)), "snippet");
  for (const r of full) if (!eras.has(r.era)) add(r, "era");
  for (const r of full) add(r, "extra");
  return [...picks.values()];
}
