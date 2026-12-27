import { readFileSync } from "node:fs";
import { key } from "./text.mjs";

// Unlabelled first columns were omitted from the initial ArtistGrid exports.
// Each boundary was checked against the full title sequence on the public sheet.
const restored = { "Billie Eilish": 94, "Chris Brown": 530, "Summer Walker": 133, "Zara Larsson": 469 };

export function prepareSixthBatch(artist, data, aliases) {
  const own = new Set([artist, ...aliases].map(key));
  let sections;
  if (restored[artist]) {
    const file = artist.toLowerCase().replaceAll(" ", "-") + "-eras.json";
    sections = JSON.parse(readFileSync(new URL("./stress/"+file, import.meta.url)));
    if (data.length !== restored[artist] || sections[0][0] !== 0 ||
        sections.some(([i,era,title]) => !era || data[i]?.title.split("\n")[0] !== title))
      throw Error("Refresh era boundaries for " + artist);
  }
  return (row, i) => {
    let {title,era} = row;
    if (sections) era = sections.findLast(([start]) => start <= i)[1];
    if (/^(Full Album Copy|Live Version|Soundcheck|Production)$/i.test(row.type) || /\[(?:Album|EP|Mixtape|Zip)\]|🤖/i.test(title)) return;
    if (/\((?:TV Track|Instrumental|Jozzy ref)\)|\[Visualizer\]/i.test(title)) return;
    if (artist === "Summer Walker") {
      if (row.type === "Cover" && !/cover\)/i.test(title)) title += "\n(Cover)";
      const lead = title.match(/\n\(([^()]+) feat\. Summer Walker\)/);
      if (lead) title = lead[1] + " - " + title.replace(lead[0], "\n(feat. Summer Walker)");
    }
    if (artist === "Billie Eilish") {
      if (era === "WWAFAWDWG") era = "WHEN WE ALL FALL ASLEEP, WHERE DO WE GO?";
      if (era === "pre - don't smile at me") era = "Before don't smile at me";
      title = title.replace("(V[?])", "[V?]");
    }
    title = title.replace(/\] \?\?$/, "]").replace("[MP3 OG File]", "[OG File]");
    const vocals = [...title.matchAll(/\((perf|feat|ref|add|with)\.?\s+([^)]+)\)/gi)];
    const credited = vocals.some(m => m[2].split(/,| & /).some(n => own.has(key(n))));
    if (!credited && vocals.some(m => /^(perf|ref)$/i.test(m[1]) && /[a-z]/i.test(m[2]))) return;
    title = title.replace(/\(with\. /gi,"(with ").replace(/\(prod\.\s*\)/gi,"")
      .replace(/\((?:perf|add)\. /gi,"(feat. ")
      .replace(/ \((?:Version |V)(\d+)\)/gi, " [V$1]")
      .replace(/^[^\n]+/, line => line.replace(/ \(([^()]+)\)/g, (whole,label) =>
        /\b(?:Demo|Rough Mix|Radio Edit|Mix|Remix|Acoustic Version|Voice Memo|Worktape|Solo Version)\b/i.test(label)
          ? " [" + label.replace(/ - /g, " ") + "]" : whole));
    return {...row, title, era, leakDate:row.leakDate?.replace(/\s+/g," ")};
  };
}

// Keep the tracker ID while moving cover credits out of alternate song names.
export function normalizeSixthBatch(record) {
  if (record.trackerArtist === "Summer Walker") {
    if (record.title === "5. Santa Baby") {
      record.aliases = [...record.aliases ?? [], record.title];
      record.title = "Santa Baby";
    }
    const cover = record.aliases?.find(s => /\bcover$/i.test(s));
    if (cover) {
      record.version = [record.version,cover].filter(Boolean).join(" · ");
      record.aliases = record.aliases.filter(s => s !== cover);
      if (!record.aliases.length) delete record.aliases;
    }
  }
  if (record.trackerArtist === "Bad Bunny" && record.producers) {
    record.producers = record.producers.map(p => p.includes("“") && !p.includes("”") ? p+"”" : p);
  }
}
