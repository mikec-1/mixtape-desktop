// Run from the Vault worktree. Only explicit catalogue fields leave the private metadata exports.
import {readFileSync, writeFileSync} from "node:fs";
import {parseTrackFields} from "./import.mjs";
import {key} from "./text.mjs";
const root = process.argv[2] ?? "../vault-review";
const read = file => JSON.parse(readFileSync(file, "utf8"));
const base = [...read("src/vault/devCatalogue.json").records, ...read("src/vault/curation-additions.json")];
const bulk = Object.values(read(root + "/bulk/store.json").records);
const kanye = readFileSync(root + "/artistgrid/catalogue/records.ndjson","utf8").split("\n")
  .filter(s=>s.includes('"trackerArtist":"Kanye West"')).map(JSON.parse);
const clean = s => s?.replace(/[\u200b\ufeff]/g,"").replace(/\s+/g," ").trim();
const metadata = /https?:|www\.|discord\.gg|\.mp3\b|\.wav\b|\.jpe?g\b|pillowcase|pixeldrain|dbree|trackerlinks/i;
const list = values => [...new Set((values ?? []).map(clean).filter(s=>s && key(s) && !metadata.test(s)
  && !/^(?:unknown|untitled|\?+|(?:some )?vocals)$/i.test(s)))];
// The legacy parser also extracted phrases following "feat." and "prod." in prose.
// Keep a note-derived credit only if a structured field corroborates the name.
const known = new Set(["Drake","Playboi Carti","Kanye West"]);
const fromNotes = new Map();
for (const row of bulk) {
  const notes = parseTrackFields({rawNotes: row.notes});
  fromNotes.set(row.recording, notes);
  known.add(row.artist);
  for (const field of ["guests","producers"]) {
    for (const name of row[field]) if (!notes[field].includes(name)) known.add(name);
  }
}
function joinNames(names) {
  if (!names.includes("Francis") || !names.some(s=>s.startsWith("the Lights"))) return names;
  return names.flatMap(s=>s==="Francis" ? ["Francis and the Lights"] : s==="the Lights" ? []
    : s==="the Lights Wallis Lane" ? ["Wallis Lane"] : [s]);
}
const artists = ["Drake","Playboi Carti","Kanye West"];
const used = new Set(base.map(r=>r.recording));
const sources = [];

function convert(r) {
  const trackerArtist = r.trackerArtist;
  if (!["Full","OG File","Snippet","Incomplete"].includes(r.completeness) || r.releaseStatus === "released") return;
  if (/^(Production|Zip|Tour Intro|Lost|High Bitrate Rip)$/i.test(r.type)) return;
  let title = clean(r.title);
  let artist = clean(r.artist);
  const notes = trackerArtist === "Kanye West" ? undefined : fromNotes.get(r.recording);
  const credits = field => joinNames(list(r[field].filter(s=>!notes?.[field].includes(s) || known.has(s))));
  const aliases = list(r.aliases).filter(x=>!/^track \d+$|^was$|^the unreleased Maaly/i.test(x));
  const guests = credits("guests");
  const producers = credits("producers");
  const refs = aliases.filter(x=>/^ref\. /i.test(x)).map(x=>x.slice(5));
  const self = name => name.split(/, | & | and /i).some(n=>key(n)===key(trackerArtist));
  const credited = guests.some(self) || refs.some(self);
  if (!credited && (!self(artist) || refs.some(x=>/[a-z]/i.test(x)))) return;
  if (!title || !artist || metadata.test(title+artist) || !key(title)) return;
  if (/\[(?:Music Video|Documentary|Movie|HBO Show|.*TV Show Pilot)\]|^(?:Beat \d+|Track \d+|\* x|DONDA Visual Album|YZY TV Documentary|(?:Justice|New|Flute) Beat|(?:Choir|Tangerine Dream|Piano|GG|TNR Son Lux) Sample)$|\b(?:instrumental|stems?|beat only)\b/i.test(title)) return;
  if (title.startsWith("¥$ - ")) {
    artist = "¥$";
    title = title.slice(5);
  }
  if (artist !== trackerArtist && !guests.includes(trackerArtist)) guests.push(trackerArtist);
  const versions = [clean(r.version)];
  title = title.replace(/\[([^\]]+)\]|\((Clean|Radio Edit)\)/gi, (_,label,edit)=>{
    versions.push(label || edit);
    return "";
  }).replace(/\*+(?=\s|$)/g,"").replace(/\s+/g," ").trim();
  if (!key(title)) return;
  const version = [...new Set(versions.filter(Boolean))].join(" · ");
  const era = clean(r.era)?.replace("HONESTLY, NEVERMIND","Honestly, Nevermind").replace(/^\?+$/, "Unknown era") || "Unknown era";
  for (const name of aliases) if (/^prod\. /i.test(name)) producers.push(name.slice(6));
  const names = list(aliases.filter(s=>!/^(?:add|ref|feat|prod|perf)\.|^\?+|\[Music Video\]/i.test(s))
    .map(s=>s.replace(/^\(([^()]*)$|^([^()]*)\)$/,"$1$2")).filter(s=>!/^(?:prod|feat|ref)\./i.test(s))).filter(s=>s!==title);
  const features = guests.filter(x=>x!==artist);
  const result = {recording:r.recording,trackerArtist,artist,title,era,completeness:r.completeness,quality:r.quality};
  if (version) result.version = version;
  if (names.length) result.aliases = names;
  if (features.length) result.guests = features;
  if (producers.length) result.producers = producers;
  if (artist==="Drake") result.artistAliases = ["Drizzy"];
  if (r.expectedSeconds > 0 && r.expectedSeconds <= 1200) result.expectedSeconds = r.expectedSeconds;
  if (r.releaseStatus && r.releaseStatus!=="unknown") result.releaseStatus = r.releaseStatus;
  if (r.type) result.type = r.type;
  if (r.releaseConflict || r.placeholderTitle || /^(?:Tour|Live|TYCOON|SNL)|Festival version|MASTER FILE|Tour Version/i.test(version)
    || r.type==="Ref Track" || refs.some(self)) result.deepCut = true;
  return result;
}

for (const artist of artists) {
  const input = artist==="Kanye West" ? kanye : bulk.filter(r=>r.trackerArtist===artist);
  const existing = base.filter(r=>r.trackerArtist===artist).map(r=>{
    const legacy = {...r};
    if (r.aliases) {
      legacy.aliases = r.aliases.filter(s=>!/^(?:ref|add|prod)\./i.test(s));
      if (!legacy.aliases.length) delete legacy.aliases;
    }
    if (r.artist!==artist && !r.guests?.includes(artist)) legacy.deepCut = true;
    legacy.title = r.title.replace(/ \[(Clean|Duet Remix)\]/, (_,v)=>{
      legacy.version = [r.version,v].filter(Boolean).join(" · ");
      return "";
    });
    return legacy;
  });
  const masters = new Set();
  const added = [];
  for (const r of input) {
    if (existing.some(x=>x.recording===r.recording)) continue;
    // The original Carti ID predates a split into two unrelated songs in different eras.
    if (existing.some(x=>r.recording.startsWith(x.recording+":") && x.era===r.era && x.expectedSeconds===r.expectedSeconds)) continue;
    const row = convert(r);
    if (!row) continue;
    if (row.version==="MASTER FILE") {
      const signature = JSON.stringify([row.artist,row.title,row.era,row.expectedSeconds,row.guests,row.producers]);
      if (masters.has(signature)) continue;
      masters.add(signature);
    }
    // The same feature may also exist in the lead artist's tracker.
    if (used.has(row.recording)) row.recording = artist.toLowerCase().replaceAll(" ","-")+":"+row.recording;
    if (metadata.test(JSON.stringify(row))) throw Error(row.recording);
    if (used.has(row.recording)) throw Error(row.recording);
    used.add(row.recording);
    added.push(row);
  }
  const records = [...existing,...added.sort((a,b)=>Number(["Snippet","Incomplete"].includes(a.completeness))-Number(["Snippet","Incomplete"].includes(b.completeness)))];
  const counts = {artist,rows:input.length,recordings:records.length,eras:new Set(records.map(r=>r.era)).size};
  console.log(counts);
  sources.push({...counts,sheet:{name:[...new Set(input.flatMap(r=>r.origins.map(x=>x.sheet)))].join(" and ")},credit:artist==="Kanye West"?"ArtistGrid":"Vault tracker exports"});
  writeFileSync("src/vault/artists/"+artist+".json","[\n"+records.map(r=>JSON.stringify(r)).join(",\n")+"\n]\n");
}
writeFileSync("vault/stress/pilotExpansion-sources.json",JSON.stringify(sources,null,2)+"\n");
