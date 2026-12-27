import { key } from "./text.mjs";

export const seventhSources = { "Dr. Dre": "Dr. Dre/N.W.A", Skrillex: "Sonny Moore / Skrillex" };
const nwa = new Set(["N.W.A. And The Posse", "Straight Outta Compton", "100 Miles & Runnin'", "efiL4zaggiN"]);
const dj = {
  Skrillex: /(?:skrillex|sonny moore).*(?:remix|edit|flip|bootleg)/i,
  KAYTRANADA: /(?:kaytranada|kaytradamus).*(?:remix|edit|flip|bootleg)/i,
  Kygo: /kygo.*(?:remix|edit|flip|bootleg)/i,
  "James Blake": /harmonimix|james blake.*(?:remix|edit)/i,
};
const reversed = new Map([["DVNO","Justice"],["Window Seat","Erykah Badu"],["What You Know","Two Door Cinema Club"]]);

export function prepareSeventhBatch(artist, aliases) {
  const own = new Set([artist,...aliases].map(key));
  return row => {
    if (/^(Full Album Copy|Stems|Production|Deleted|Live Version|Soundcheck)$/i.test(row.type)) return;
    if (/🤖/.test(row.title)) return;
    let title = row.title.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/gu, "")
      .replace(/[ \t]+/g," ").replace(/ *\n */g,"\n");
    if (/^(?:placeholder|Madvillainy \[Promo Copy\]|MF Doom and Madlib - Are Madvillain)|\[(?:Album|EP|Mixtape|Zip|Full Album Copy)\]/i.test(title)) return;
    if (/^(?:ID|-[12]|0\.001 \(Mixtape\))$|\[OG Album Copy\]/i.test(title.split("\n")[0])) return;
    if (artist === "KAYTRANADA") {
      // These blocks list lead, project, and song on separate lines. Do not
      // turn a production credit into a song named after the vocalist.
      const lines = title.split("\n");
      if (lines.length >= 3 && !lines[1].startsWith("(") && !lines[2].startsWith("("))
        title = lines[0].trim() + " - " + lines.slice(2).join("\n").replace(/^[✨⭐🏆\s]+/u, "");
      if (lines[0] === "GoldLink") return;
    }
    if (artist === "Kygo") {
      title = title.replace("Ed Sheeran & Passanger", "Ed Sheeran & Passenger");
      const status = row.availableLength;
      if (status === "CDQ Snippet") row = {...row, availableLength:"Snippet",quality:"cdq"};
      if (status === "Recording") row = {...row, availableLength:"Incomplete",quality:"recording"};
    }
    title = title.replace(/\n\(([^()\n]+) \(([^()\n]+)\)$/g, "\n($1 $2)")
      .replace(" / A$AP Rocky - Wild for the Night (Dog Blood mashup)", " [Dog Blood mashup]")
      .replace(/ \((Skrillex flip|Skrillex & Virtual Riot VIP|Glitch edit)\)/gi, " [$1]");
    const vocals = [...title.matchAll(/\((perf|feat|ref|add|with)\.?\s+([^)]+)\)/gi)];
    const credited = vocals.some(m => m[2].split(/,| & | and /i).some(n => own.has(key(n))));
    if (!credited && vocals.some(m=>/^(perf|ref)$/i.test(m[1]) && /[a-z]/i.test(m[2]))) return;
    if (artist === "Dr. Dre" && nwa.has(row.era)) {
      if (!credited) return;
      if (!title.split("\n")[0].includes(" - ")) title = "N.W.A - " + title;
    }
    title = title.replace(/\((?:perf|add|with)\.? /gi, "(feat. ").replace(/\(prod\.\s*\)/gi,"");
    let [first,...notes] = title.split("\n");
    if (artist === "Kygo" && /^\(Kygo (?:Remix|Edit)\)$/i.test(notes[0])) first += " " + notes.shift();
    const split = first.match(/^(.+?) - (.+)$/);
    if (split && dj[artist]) {
      let [,lead,song] = split;
      if (artist==="KAYTRANADA" && reversed.has(lead)) {
        const original = reversed.get(lead);
        song = lead + song.slice(original.length);
        lead = original;
      }
      if (artist==="KAYTRANADA" && (row.type==="Remix" || row.era.startsWith("Remixes Vol.")) &&
          !/remix|edit|flip/i.test(song)) song += " (Remix)";
      const edit = [...song.matchAll(/\(([^()]+)\)/g)].find(m=>dj[artist].test(m[1]) ||
        (artist==="KAYTRANADA" && /^remix$/i.test(m[1])));
      if (edit) {
        // Credit the remixer without inventing a featured vocal by the original artist.
        const credit = lead.replace(/ \(feat\. ([^)]+)\)/i, (_,s)=>{notes.push("(feat. "+s+")"); return "";});
        first = song.replace(edit[0], "").trim()+" ["+edit[1]+"] ["+credit+"]";
      }
    }
    first = first.replace(/ \((?:Version |V)(\d+)\)/gi, " [V$1]")
      .replace(/ \(([^()]+)\)/g,(whole,label)=>/\b(?:demo|radio edit|rough mix|voice memo|worktape|solo version|acoustic version|extended mix|remix)\b/i.test(label)
        && !/^(?:prod|feat|with)\b/i.test(label) ? " ["+label.replace(/ - /g," ")+"]" : whole);
    return {...row,title:[first,...notes].join("\n"),leakDate:row.leakDate?.replace(/\s+/g," ")};
  };
}
