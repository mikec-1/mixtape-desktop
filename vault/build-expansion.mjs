// Run from the Vault worktree with a private ArtistGrid metadata export directory.
import { prepareNinthAndTenth } from "./expansion-nine-ten.mjs";
import { prepareEighthBatch } from "./expansion-eight.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { batches } from "./expansion-batches.mjs";
import { expandTracker } from "./artist-expansion.mjs";
import { prepareFifthBatch, normalizeFifthBatch } from "./expansion-five.mjs";
import { prepareSixthBatch, normalizeSixthBatch } from "./expansion-six.mjs";
import { seventhSources, prepareSeventhBatch } from "./expansion-seven.mjs";
const read = path => JSON.parse(readFileSync(path, "utf8"));
const root = process.argv[2] ?? "../vault-review/artistgrid";
const artists = read(root + "/catalogue/artists.json");
const batch = process.env.VAULT_BATCH ?? "expansion";
const eras = batches[batch].includes("Kendrick Lamar") ? read("vault/stress/kendrick-eras.json") : [];
const roster = read("src/vault/expansion.json");
const report = [];
for (const artist of batches[batch]) {
  const aliases = roster[artist];
  if (!aliases) throw Error("Missing artist " + artist);
  const sourceName = batch === "expansion7" ? seventhSources[artist] ?? artist : artist;
  const source = artists.find(s => s.artist === sourceName && /unreleased/i.test(s.sheet.name));
  const { data } = read(root + "/exports/" + source.tracker + ".json");
  const prepare = batch === "expansion5" ? prepareFifthBatch(artist, data)
    : batch === "expansion6" ? prepareSixthBatch(artist, data, aliases)
    : batch === "expansion7" ? prepareSeventhBatch(artist, aliases)
    : batch === "expansion8" ? prepareEighthBatch(artist, aliases)
    : ["expansion9","expansion10"].includes(batch) ? prepareNinthAndTenth(artist, aliases) : null;
  const rows = data.flatMap((r, i) => {
    if (prepare) {
      r = prepare(r,i);
      if (!r) return [];
    }
    if (/^(Album\/Zip|Music Video|Production|Compilation)$/i.test(r.type)) return [];
    let { title, era } = r;
    if (artist === "Kendrick Lamar" && !era) {
      if (eras[i]?.[0] !== title) throw Error("Kendrick tracker changed, refresh era metadata");
      era = eras[i][1];
    }
    if (batch === "expansion4") {
      if (/^(Full Album Copy|Reference|Production)$/i.test(r.type)) return [];
      title = title.replace("(feat & prod. Just Blaze)", "(feat. Just Blaze) (prod. Just Blaze)")
        .replace(/\(feat\. Jeremih$/, "(feat. Jeremih)")
        .replace("(Unoffical feat. Don Philip)", "(feat. Don Philip)")
        .replace(" [Recording Session)", " [Recording Session]")
        .replace("Mmm Papi Demo)", "Mmm Papi [Demo]")
        .replace("Video Verison", "Video Version").replace("Original Solo Verison", "Original Solo Version")
        .replace("(Unmastere)", "[Unmastered]")
        .replace(/ \((V\d*\?|Video Version|Chopped & Screwed by [^()]+)\)/gi," [$1]");
      if (artist === "Britney Spears") {
        // Retain lyric subtitles, move engineering labels into the version picker.
        title = title.replace(/^[^\n]+/, line => line.replace(/ \(([^()]+)\)/g, (whole, label) =>
          /\b(?:Ruff|Rough|Version|Mix|Remix|Reference|Demo|Vocal|Recording|Snippet|Edit|Master|Explicit|Remaster|Mastered|Megamix|BBMA|Pre-Release)\b/i.test(label)
            ? " [" + label.replace(/ - /g, " ") + "]" : whole));
      }
      // Group-era trackers sometimes include songs where this artist never performed.
      const vocals = [...title.matchAll(/\((perf|feat|ref|add)\. ([^)]*)\)/gi)];
      const credited = vocals.some(m => [artist,...aliases].some(name =>
        m[2].split(/,| & /).some(n => n.trim().toLowerCase() === name.toLowerCase())));
      if (vocals.some(m => /^perf$/i.test(m[1])) && !credited) return [];
      // Another singer's named reference is not evidence of the tracker's vocals.
      if (!credited && vocals.some(m => /^ref$/i.test(m[1]) && /[a-z]/i.test(m[2]))) return [];
      title = title.replace(/\((?:perf|add)\. /gi, "(feat. ")
        .replace(/\(prod\. artist\)/gi, "")
        .replace(/\(V(\d+)\)(?=\s|$)/g, "[V$1]");
    }
    if (batch === "expansion3") {
      if (/^(Full Album Copy|Live\/Tour|Platform Exclusive|Removed)$/i.test(r.type) || /\[(Album|EP|Mixtape|Zip)\]/i.test(title)) return [];
      title = title.replace(/\((?:add|perf)\. /gi, "(feat. ")
        .replace(/\(w\/ ([^()]+?) feat\. /gi, "(feat. $1, ")
        .replace("Diddy – Dirty Money", "Diddy–Dirty Money")
        .replace("(Internet Baby (Interlude)", "(Internet Baby Interlude)")
        .replace(" (Remix) [Remix]", " [Remix]")
        .replace(" (A.G Cook Edit)", " [A.G Cook Edit]")
        .replace("(??? (Where))", "(Where)")
        .replace(/\n\(([^\n]+?) \[V\d+\]\)$/g, "\n($1)");
    }
    if (batch === "expansion2") {
      if (r.type === "Full Album Copy" || /\[(Album|EP|Mixtape|Zip)\]|LOOK AT ME: THE ALBUM \[/i.test(title)) return [];
      if (artist === "Eminem") {
        title = title.replace(/\bM&M\b/g,"Eminem");
        const performers = title.match(/\(perf\. ([^)]*)\)/i);
        if (performers && !/\bEminem\b/i.test(performers[1]) && !/\(feat\.[^)]*\bEminem\b/i.test(title)) return [];
        if (performers && ["Devil's Night", "D12 World"].includes(era)) title = "D12 - " + title;
        title = title.replace(/\(perf\. /gi, "(feat. ");
      }
      title = title.replace(/\(add\. /gi, "(feat. ").replace("Diddy - Dirty Money - ", "Diddy–Dirty Money - ");
      if (artist === "Daniel Caesar") {
        title = title.replace("Father Time (Is No Friend Of Mine) [", "Father Time [")
          .replace("Father Time (Is No Friend Of Mine)\n", "Father Time Is No Friend Of Mine)\n")
          .replace(/Father Time \(Is No Friend Of Mine\)$/, "Father Time Is No Friend Of Mine)");
        if (title.includes("Father Time [") && !title.includes("Is No Friend Of Mine")) title += "\n(aka Father Time Is No Friend Of Mine)";
      }
      // Two titles on one line may have their own revision numbers.
      title = title.replace(/\[V(\d+)\](?:, | \/ )([^\n[]+?) \[V(\d+)\]/, (_,v,alt,w) =>
        "[V"+v+"]"+(v===w?"":" ["+alt+" V"+w+"]")+"\n(aka "+alt+")")
        .replace(/\[V(\d+)\n/, "[V$1]\n")
        .replace(/ \+ Ableton Session/, "")
        .replace(/ \(Skrillex Remix (\d+)\)/, " [Skrillex Remix $1]")
        .replace(/Song 2 ([AB]) \[BEAT 4\]( \(longer\))?/, (_,v,long) => "Song 2 [BEAT 4 "+v+(long?" Extended":"")+"]")
        .replace("Song 2 [BEAT 4] A","Song 2 [BEAT 4 A]");
    }
    if (/\bInstrumental\b/i.test(title.split("\n")[0])) return [];
    era = era?.replace(/\s+/g, " ").trim();
    // Some sheets wrap a single parenthesized credit across spreadsheet lines.
    title = title.replace(/\([^()]*\)/g, part => part.replace(/\s+/g, " "))
      .replace(/\nprod\. ([^()\n]+)\)/g, "\n(prod. $1)")
      .replace(/^([^\n]+?) \((Clean|Censored|(?:[^()\n]* )?Remix)\)(?=\s|$)/i, "$1 [$2]")
      .replace(/^Mine \[OG(?=\s|$)/, "Mine [OG]")
      .replace(/^Ransom - Remix /, "Ransom [Remix] ")
      .replace(/^Arvane & \?\?\? - /, "Arvane - ")
      .replace(/ {5,}(?=\()/g, "\n")
      .replace(/ \((Tagged|Coachella 2017 Version \d+)\)/gi, " [$1]")
      .replace(/[ \t]+/g, " ");
    if (artist === "Chief Keef" || artist === "Gucci Mane") {
      const by = title.match(/\(by (.+?)\)/i);
      if (by && r.type === "Feature") {
        const [lead, other] = by[1].split(/ feat\.? /i);
        title = lead + " - " + title.replace(by[0], "(feat. " + artist + (other ? ", " + other : "") + ")");
      } else if (by) {
        // Do not infer a vocal credit from the tracker name for another lead's song.
        return [];
      }
    }
    const status = r.availableLength?.replace(/^(HQ|LQ) Snippet$/i, "Snippet - $1");
    return [{ title, era, literalTitle: r.literalTitle || artist === "LUCKI" && /^(2 Easy - Give Up|4 - U - City Girl)/.test(title), status, quality: r.quality, length: r.trackLength, date: batch === "expansion4" ? r.leakDate?.replace(/\s+/g," ") : r.leakDate }];
  });
  const records = expandTracker(artist, rows, aliases);
  for (const record of records) {
    if (batch === "expansion5") normalizeFifthBatch(record);
    if (batch === "expansion7") record.title = record.title.replace(/\s+/g, " ");
    if (batch === "expansion6") normalizeSixthBatch(record);
    // Keep the tracker's recording ID stable while resolving a collaborator's abbreviation.
    if (batch === "expansion4" && record.artist === "HXG") {
      record.artist = "Homixide Gang";
      record.artistAliases = roster[record.artist];
    }
    if (record.aliases) {
      record.aliases = record.aliases.filter(s => !/\bprod\.|^by\s|WHAT THE TITLE FOR THIS SONG/i.test(s)).map(s => s.replace(/\s+/g," "));
      if (!record.aliases.length) delete record.aliases;
    }
  }
  const counts = { artist, rows: data.length, recordings: records.length, eras: new Set(records.map(r => r.era)).size };
  console.log(...Object.values(counts));
  report.push({...counts, tracker: source.tracker, sheet: source.sheet, credit: source.credit});
  writeFileSync("src/vault/artists/" + artist + ".json", "[\n" + records.map(r => JSON.stringify(r)).join(",\n") + "\n]\n");
}
writeFileSync(`vault/stress/${batch}-sources.json`, JSON.stringify(report, null, 2) + "\n");
