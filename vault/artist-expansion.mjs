// Normalize metadata from the Unreleased tabs only. Never carry notes, file names, or links into the app.
import { parseTrackFields, normalizeCompleteness, normalizeQuality, parseDuration } from "./import.mjs";
import { recordingId, key, slug } from "./ids.mjs";

const names = {
  "Juice WRLD": ["JuiceWRLD", "JuiceTheKidd", "Juice The Kidd"],
  "Travis Scott": ["Travi$ Scott"],
};
const unknown = /^(?:untitled|unknown|unnamed|unidentified|tba|tbd)(?:\s|$)/i;
const unsafe = /https?:|www\.|discord\.gg|\.com\/|\.mp3\b|\.wav\b/i;

export function expandTracker(trackerArtist, rows, aliases = names[trackerArtist] ?? []) {
  const own = new Set([trackerArtist, ...aliases].map(key));
  const records = new Map();
  for (const row of rows) {
    if (!row.title || !row.era || row.resurfaced || unsafe.test(row.title + row.era)) continue;
    if (!/^(?:~?Full\b|Near Full\b|OG File$|Snippet(?: -|$)|Partial\b|Tagged$|Self-Bounce$|Cut$|Stem Bounce$|Incomplete\b)/i.test(row.status)) continue;
    const era = row.era.trim().replace(/\*+$/, "");
    const lines = row.title.trim().split(/\r?\n/);
    const first = lines.shift().replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/gu, "");
    if (/\[[^\]]*(?:cover art|alt\. cover|cover concept|music video|short film|tour version|rehearsal|live version|remaster|TV track)|\[(?:January|February|March|April|May|June|July|August|September|October|November|December) \d/i.test(first)) continue;
    const split = row.literalTitle ? null : first.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    let artist = split?.[1].trim() ?? trackerArtist;
    let name = split?.[2] ?? first;
    if (own.has(key(artist))) artist = trackerArtist;
    const tags = [];
    name = name.replace(/\[([^\]]+)\]/g, (_, v) => {
      if (/^(?:pt\.|interlude)/i.test(v)) return "(" + v + ")";
      tags.push(v.trim());
      return "";
    });
    // Flatten nested alias annotations without joining separate guest and producer credits.
    const annotations = lines.map(line => {
      let depth = 0;
      const flat = line.replace(/[()]/g, ch => (ch === "(" ? depth++ : --depth) > 0 ? "" : ch);
      return flat.length > 80 && /^\((?!prod|feat|ref|with|aka)/i.test(flat) ? "(aka " + flat.slice(1) : flat;
    });
    const rawTitle = [name.trim(), ...annotations].join("\n")
      .replace(/\(ref\.\s*/gi, "(feat. ").replace(/;\s*feat\.\s*/gi, ", ").replace(/\(aka:\s*/gi, "(aka ");
    const parsed = parseTrackFields({ rawTitle, version: tags.join(" · ") });
    let { title, version } = parsed;
    const otherNames = parsed.aliases.filter(a => key(a) && !unknown.test(a) && !/^(?:ref\.|prod\.|feat\.|aka:)/i.test(a));
    if (unknown.test(title) || !key(title)) title = otherNames.shift() ?? "";
    if (!key(title) || !key(artist) || /^\?+/.test(title)) continue;
    const guests = [...new Set(parsed.guests.map(g => g.replace(/^feat\.\s*/i, "")).map(g => own.has(key(g)) ? trackerArtist : g))].filter(g => key(g) !== key(artist));
    if (artist !== trackerArtist && !guests.includes(trackerArtist)) {
      if (!artist.split(/\s+(?:&|x|and)\s+|,\s*/i).some(a => own.has(key(a)))) continue;
      guests.push(trackerArtist);
    }
    const expectedSeconds = parseDuration(row.length).seconds;
    const quality = normalizeQuality(row.quality || row.status);
    const completeness = normalizeCompleteness({ availableLength: row.status });
    const id = recordingId({ artist, title, version });
    // The same name and revision can be unrelated recordings in two different eras.
    const recording = slug(trackerArtist) + ":" + slug(era) + ":" + id;
    const result = {
      recording, trackerArtist, artist, ...(artist === trackerArtist && { artistAliases: aliases }), title,
      ...(version && { version }), era, ...(otherNames.length && { aliases: otherNames }),
      ...(guests.length && { guests }), ...(parsed.producers.length && { producers: parsed.producers }),
      completeness, quality, ...(expectedSeconds && expectedSeconds <= 1200 && { expectedSeconds }),
      ...(row.date && /\d{4}/.test(row.date) && !unsafe.test(row.date) && { leakDate: row.date.trim() }),
    };
    const old = records.get(recording);
    if (old && JSON.stringify(old) !== JSON.stringify(result)) {
      result.recording += ":" + recordingId({ artist, title, version: JSON.stringify([guests, otherNames, expectedSeconds]) }).split(":").at(-1);
    }
    records.set(result.recording, result);
  }
  return [...records.values()].sort((a,b) => Number(["Snippet","Incomplete"].includes(a.completeness)) - Number(["Snippet","Incomplete"].includes(b.completeness)));
}
