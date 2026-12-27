import { readFileSync } from "node:fs";

// Some era labels are images. Use the release names and dates from section headings.
const eras = ["Before My World (Kidrauhl)", "My World", "My World 2.0", "Our World", "My Worlds Acoustic",
  "Never Say Never", "Under the Mistletoe", "Believe", "Journals", "Bizzle", "Cody Simpson collaborations",
  "Purpose", "EDM album", "2017–2018", "Changes", "Justice", "Post-Justice", "2022 onwards"];

const names = ["Juice WRLD","A$AP Rocky","A$AP Ferg","The-Dream","The Kid LAROI","2NE1","will.i.am",
  "T.I.","DJ Khaled","DJ Snake","DaBaby","KayCyy","Rob49","DMX","B.o.B","J. Cole","JAY-Z","BTS","RiFF RAFF","Rich the Kid","Luis Fonsi"];
function credit(s) {
  return s.split(/( & |, | AND )/).map(n => names.find(a=>a.toUpperCase()===n) ??
    (n === " AND " ? " & " : n.toLowerCase().replace(/\b[a-z]/g, c=>c.toUpperCase()))).join("");
}

export function prepareFifthBatch(artist, data) {
  let sections;
  if (artist === "Justin Bieber") {
    sections = JSON.parse(readFileSync(new URL("./stress/bieber-sections.json", import.meta.url)));
    if (sections.length !== eras.length || data.length !== 781 || sections.some(([i,t])=>data[i].title!==t))
      throw Error("Refresh Bieber section boundaries for this tracker revision");
  }
  return (r, i) => {
    let {title, era, availableLength, quality} = r;
    if (/^(Full Album Copy|Production|Live Version|Soundcheck|Reference)$/i.test(r.type) ||
        /🤖|\[(?:Album|EP|Mixtape|Zip)\]| - (?:instrumental|vox)\b/i.test(title)) return;
    if (sections) {
      era = eras[sections.findLastIndex(([start])=>i>=start)];
      const available = availableLength?.match(/^(Yes|Snippet|Recording) \((HQ|LQ)\)$/);
      if (!available) return;
      availableLength = available[1] === "Yes" ? "Full" : available[1] === "Recording" ? "Incomplete" : "Snippet";
      quality = available[2];
      const by = title.match(/\(BY\.? ([^()]+)\)/);
      if (by) {
        const [lead, guests] = by[1].split(" FT. ");
        title = credit(lead)+" - "+title.replace(by[0],"").trim()+"\n(feat. Justin Bieber"+(guests?", "+credit(guests):"")+")";
      }
      title = title.replace(/\((FT\.|WITH|FEAT\.) ([^()]+)\)/g, (_,tag,s)=>"(feat. "+credit(s.replace(" FT. ", ", "))+")");
    }
    const refs = [...title.matchAll(/\(ref\. ([^)]*)\)/gi)];
    if (refs.length && !refs.some(m=>m[1].toLowerCase().includes(artist.toLowerCase())) &&
        !title.toLowerCase().includes("(feat. "+artist.toLowerCase())) return;
    title = title.replace(/\((?:perf|add)\. /gi, "(feat. ")
      .replace(/\(([^()]+) - Spanish Version\)/gi, " [Spanish Version]\n(aka $1)")
      .replace(/ \((?:Version |V)(\d+)\)/gi, " [V$1]")
      .replace(/[ \t]+/g," ");
    title = title.replace("Fix You (SNL)", "Fix You [SNL]")
      .replace(/^[^\n]+/, line => line.replace(/ \(([^()]+)\)/g, (whole,label) =>
        /\b(?:Demo|Master|Rough Take|Radio Edit|Edit|Mix|Jam|Piano|Remix|Unmixed|RikMix|Vocal)\b/i.test(label)
          ? " [" + label.replace(/ - /g, " ") + "]" : whole));
    return {...r,title,era,availableLength,quality,leakDate:r.leakDate?.replace(/\s+/g," "),literalTitle: artist==="Coldplay"};
  };
}

// Keep source recording IDs stable when relocating descriptive suffixes to the picker.
export function normalizeFifthBatch(record) {
  if (record.guests?.includes("Justin Bieber Voicemail")) {
    record.guests = record.guests.map(g => g === "Justin Bieber Voicemail" ? "Justin Bieber" : g);
    record.version = [record.version, "Voicemail"].filter(Boolean).join(" · ");
  }
  record.title = record.title.replace(/\s+/g," ").replace(/ \(Stylized as [^)]+\)$/i, "");
  const suffix = record.title.match(/^(.+?) \(([^()]+)\)$/);
  if (!suffix) return;
  const [,title,label] = suffix;
  const variant = /^(?:Acoustic|A Capp?ella|Worktape(?: \d+)?|Voice Memo|Open Chorus|Rework|Final\?|In-Ear Monitor Audio|Live|Full Monologue|.*Rehearsal|Stem Export|Loop \d+|Idea \d+|Spike Ref \d+|Stargate.*|Full Band|No Rik Beat|Version|(?:[A-Za-z]+ )?(?:19|20)\d{2})$/i;
  if (!variant.test(label)) return;
  record.title = title;
  record.version = [record.version,label].filter(Boolean).join(" · ");
}
