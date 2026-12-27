import {key} from "./text.mjs";

// A read-only projection. Never pool listings, source permissions or reviews.
export function groupSongs(records) {
  const partitions = new Map();
  const groups = [];
  const start = row => {
    const group = {id:row.recording, artist:row.artist, era:row.era, title:row.title, variants:[row]};
    groups.push(group);
    return group;
  };
  for (const r of records) {
    const version = key(r.version);
    const origin = r.origins?.[0];
    if (!origin?.tracker || !r.era || !r.title || r.ambiguous || r.releaseConflict || r.placeholderTitle
      || !/^(v\d+|demo|og|alternate intro|alternate take|original intro)$/.test(version)
      || /unknown|untitled|freestyle$|^intro$|^outro$/i.test(r.title)
      || /unrelated|same (?:name|title)|different song/i.test(r.notes??"")) {
      start(r);
      continue;
    }
    const signature=JSON.stringify([origin.tracker,origin.sheet,key(r.artist),key(r.title),key(r.era)]);
    if (!partitions.has(signature)) partitions.set(signature,[]);
    partitions.get(signature).push(r);
  }
  for (const rows of partitions.values()) {
    const variants = new Map();
    const fields = ["aliases","producers","guests"];
    for (const r of rows.toSorted((a,b)=>a.recording.localeCompare(b.recording))) {
      const signature=fields.map(field=>[...new Set((r[field]??[]).map(key)
        .filter(x=>x.length>=3 && ![key(r.artist),key(r.title),"unknown","none","various","tbd"].includes(x)))].sort());
      // Shared provenance, era and revision syntax still need an independent link.
      if (!signature.flat().length) { start(r); continue; }
      const k=JSON.stringify(signature);
      if (!variants.has(k)) variants.set(k,[]);
      variants.get(k).push(r);
    }
    for (const rows of variants.values()) {
      if (new Set(rows.map(r=>key(r.version))).size!==rows.length) {
        rows.forEach(start);
        continue;
      }
      const group=start(rows[0]);
      group.variants.push(...rows.slice(1));
    }
  }
  return groups;
}
