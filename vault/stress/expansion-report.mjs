import { readFileSync, writeFileSync } from "node:fs";
import { batches } from "../expansion-batches.mjs";
const batch = process.env.VAULT_BATCH ?? "expansion";
if (!Object.hasOwn(batches,batch)) throw Error("Unknown batch");
const read = file => readFileSync(new URL(file,import.meta.url), "utf8");
const sources = JSON.parse(read(`./${batch}-sources.json`));
let results = read(`./${batch}-results.ndjson`).trim().split("\n").map(JSON.parse);
const transport = JSON.parse(read(`./${batch}-transport.json`));
import { expansionSample } from "./sample.mjs";
const refresh = process.env.VAULT_REFRESH_SAMPLE === "1";
let repeated = 0;
if (process.env.VAULT_INCLUDE_RECHECK === "1") {
  const replacements = read(`./${batch}-recheck-results.ndjson`).trim().split("\n").map(JSON.parse);
  if (refresh) {
    const latest = new Map([...results,...replacements].map(t => [t.recording,t]));
    results = sources.flatMap(({artist}) => {
      const rows = JSON.parse(read("../../src/vault/artists/"+artist+".json"));
      return expansionSample(rows).map(({r,cohort}) => {
        const hit = latest.get(r.recording);
        if (!hit || hit.trackerArtist !== artist || hit.title !== r.title || hit.version !== r.version)
          throw Error("Missing current search for "+r.recording);
        return {...hit,cohort};
      });
    });
    repeated = replacements.length;
  } else for (const row of replacements) {
    const i = results.findIndex(t => t.recording === row.recording);
    if (i < 0 || row.cohort !== results[i].cohort) throw Error("Recheck mismatch");
    results[i] = row;
    repeated++;
  }
  for (const [k,n] of Object.entries(JSON.parse(read(`./${batch}-recheck-transport.json`))))
    transport[k] = (transport[k] ?? 0) + n;
}
const bySource = Object.groupBy(results.filter(r => r.choice), r => r.choice.source);
const count = (rows, test) => rows.filter(test).length;
const totals = [];
const norm = s => s.trim().toLowerCase().replace(/’/g,"'").replace(/\s+/g," ");
const lines = [
  "# Vault artist expansion",
  "",
  "The field run sampled ten recordings per artist across eras, including paired revisions, features and snippets. A pick means the resolver selected an upload based on metadata. No audio was checked. See provider availability below. This sample targets difficult cases and does not estimate catalogue-wide accuracy.",
  "",
  ...(repeated && refresh ? [`Additional searches after metadata cleanup — ${repeated}. Counts use the final sample only.`, ""] : repeated ? [`After metadata cleanup, ${repeated} ${repeated===1 ? "search was" : "searches were"} repeated. Only the latest result for each recording is counted.`, ""] : []),
  "Artist | Songs | Recordings | Eras sampled / total | Auto picks | Strict picks | Alternatives only",
  "---|---:|---:|---:|---:|---:|---:",
];
for(const {artist,recordings,eras} of sources) {
  const rows = JSON.parse(read("../../src/vault/artists/"+artist+".json"));
  const ids = new Map(rows.map(r => [r.recording,r]));
  const songs = new Set(rows.map(r=>JSON.stringify([norm(r.artist),norm(r.title)]))).size;
  const test = results.filter(t => t.trackerArtist === artist);
  if(test.length !== 10 || rows.length !== recordings || test.some(t => !ids.has(t.recording))) throw Error(artist);
  const stats=[songs,recordings,new Set(test.map(t=>t.era)).size,eras,count(test,t=>t.choice),count(test,t=>t.tier==="strict"),count(test,t=>!t.choice&&t.alternatives?.length)];
  stats.forEach((n,i)=>totals[i]=(totals[i]??0)+n);
  lines.push([artist,songs,recordings,`${stats[2]} / ${eras}`,...stats.slice(4)].join(" | "));
}
const [songs,records,sampled,eras,picks,strict,alts]=totals;
lines.push(`Total | ${songs} | ${records} | ${sampled} / ${eras} | ${picks} | ${strict} | ${alts}`,
  "", "## Search findings", "",
  ...(transport["www.youtube.com / 403"] && results.every(t=>!t.choice||t.choice.source.startsWith("sc:")) ? ["YouTube returned HTTP 403. All automatic picks came from SoundCloud.", ""] : []),
  `The ${picks} picks point to ${Object.keys(bySource).length} distinct uploads. A strict song match does not confirm a specific demo.`, "");
for (const [name, rows] of Object.entries(Object.groupBy(results,r=>r.cohort))) {
  lines.push(`- ${name} — ${count(rows,t=>t.choice)}/${rows.length} automatic picks`);
}
lines.push("", "### Versions sharing an upload", "");
for (const group of Object.values(bySource).filter(g=>g.length>1))
  lines.push("- "+group[0].trackerArtist+" — "+group[0].title+" ("+group.map(t=>t.version).join(", ")+")");
const revisions = results.filter(t => t.cohort === "version" && t.choice);
const exact = count(revisions, t => t.choice.version === "exact");
lines.push("", `Of ${revisions.length} automatic picks in the paired version tests, ${exact} had exact version evidence in the listing metadata.`);
const review = results.filter(t => t.choice && /\b(?:flip|rework|remake|mashup|sped up|slowed|instrumental|nightcore|reloaded|AI cover)\b/i.test(t.choice.listing ?? ""));
if (review.length) {
  lines.push("", "### Picks worth checking in the desktop app", "",
    "These upload titles suggest edits or alternate recordings. A title alone cannot establish what the audio contains.", "");
  for (const r of review) {
    const title = r.choice.listing.replace(/[<>\n`]/g, " ").replace(/https?:\/\/\S+/g, "").trim().slice(0,100);
    lines.push(`- ${r.trackerArtist} — ${r.title} ${r.version ?? ""} (${r.era}) — “${title}”`);
  }
}
lines.push("", "## Tracker sources", "", (batch === "pilotExpansion" ? "Local Drake, Carti and Kanye West tracker exports." : "ArtistGrid exports, Unreleased tabs only.") + " Tracker row counts include unavailable material, duplicate rows and non-song entries. The packaged files contain metadata only.", "");
for (const s of sources) lines.push(`- ${s.artist} — ${s.sheet.name}, ${s.rows} source rows. Credits from the directory — ${s.credit || "unlisted"}`);
lines.push("", "## Provider requests", "", ...Object.entries(transport).map(([k,v])=>"- "+k+" — "+v));
writeFileSync(new URL(`./${batch}-report.md`,import.meta.url),lines.join("\n")+"\n");
