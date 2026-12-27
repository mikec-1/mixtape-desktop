import {prepareEighthBatch} from "./expansion-eight.mjs";

function cardiTitle(title) {
  // The lead is often after the song name in this tracker.
  return title.replace(/\s+/g," ").replace(/\(Read note\)/i,"")
    .replace("Ain’t tryna hear it (Automatic) [V4]", "Automatic [V4] (aka Ain’t tryna hear it)")
    .replace("Ahora Dice Remix (Demo) Chris Jedi Feat. Cardi B","Chris Jedi - Ahora Dice [Remix] [Demo] (feat. Cardi B)")
    .replace("Motorsport (Demo) MIgos Feat. Cardi B & Nicki Minaj","Migos - Motorsport [Demo] (feat. Cardi B & Nicki Minaj)")
    .replace(/^(.+?)\s*\(([^()]+?) (?:feat|ft)\.? Cardi B\)/i,"$2 - $1 (feat. Cardi B)")
    .replace(/^([^()]+) Feat\. ([^()\n]+)/i,(_,name,guest)=>name+" (feat. "+guest.trim()+") ")
    .replace(/\(Cardi B Ver\.\]/g,"[Cardi B Version]")
    .replace(/\] (Demo|Ref) /,"] [$1] ")
    .replace(/\(Prod\. by /ig,"(prod. ").replace("(Prod. Unkown)","");
}

export function prepareNinthAndTenth(artist, aliases) {
  const prepare = prepareEighthBatch(artist, aliases);
  return row => {
    if (/^(Album|Removed|Writer's Demo)$/i.test(row.type)) return;
    let title = row.title.replace(/[\u200B\uFEFF]/g,"").replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u,"")
      .replace(/[ \t]{5,}(?=\()/g,"\n").replace(/[ \t]+/g," ").trim()
      .replace(/\*+(?=\s|$)/g,"").replace(/\(feat /ig,"(feat. ");
    if (artist === "Cardi B") {
      if (row.type === "Ref Track" || /Kehlani Solo|YG Feat\. Kash Doll|Future & Young Thug Feat\. Quavo|\] Ref /.test(title)) return;
      title = cardiTitle(title);
    }
    if (artist === "SahBabii")
      title = title.replace(/^\[Untitled #\d+\]/, "Untitled");
    if (artist === "Sheff G")
      title = title.replace("(feat. Sleepy Hallow (prod.", "(feat. Sleepy Hallow) (prod.");
    if (artist === "Fivio Foreign")
      title = title.replace("Pop Smoke - Track #2 [V1]", "Pop Smoke - Get Your Gun [V1]");
    if (artist === "Azealia Banks") {
      if (/^Demo [1-4]$/.test(title)) return;
      title = title.replace("F.L.A.P.S. (Confessions of a Freak) V1","F.L.A.P.S (Confessions of a Freak) [V1]")
        .replace("Soda(Extended)", "Soda [Extended]").replace("Paul Oakenford","Paul Oakenfold")
        .replace(/ \((PALISADEHILLSRMX|JOSH PEACE MUSTACHE REDUX|IBIZA EDITION|Luxury V1|Acoustic Cover)\)/," [$1]");
      row = {...row,era:row.era?.replace("Buisness","Business")};
    }
    if (artist === "Fifth Harmony")
      title = title.replace(/^Squeeze (V\d)/,"Squeeze [$1]");
    if (artist === "My Chemical Romance") {
      if (title.startsWith("Unknown Soundcheck Song")) return;
      title = title.replace("Hang 'Em High? [V1?]", "Hang 'Em High [V1?]")
        .replace(/^(Batman Map|Disenchanted Ghost) Demo/,"$1 [Demo]");
    }
    if (artist === "Ethel Cain" && /^x{5,}$/i.test(title.split("\n")[0])) return;
    if (artist === "Poppy") {
      title = title.replace(/ \((Stem Bounce|Charlotte Edit|Sample)\)/," [$1]");
      // Mastering notes in the alias column describe a version, not another title.
      title = title.replace(/\n\((V\d+|Mix \d+|RM REF), Final\)$/i,(_,v)=>"\n["+v+" · Final]")
        .replace(/\n\((V\d+|Unmastered Final), Ain't Me\)$/i,(_,v)=>"\n["+v+"]\n(aka Ain't Me)")
        .replace(/^([^\n]+)([\s\S]*?)\n(\[[^\n]+\])/,"$1 $3$2");
    }
    if (artist === "NIKI") {
      if (/MOONCHILD Teaser|New Recording 1174d/.test(title)) return;
      title = title.replace("Audery Hepburn", "Audrey Hepburn").replace("SomeOne Like You","Someone Like You");
      title = title.replace(/^(.+?) - (.+?) \((?:NIKI|Nicole Zefanya) Cover\)/, "$2 [Cover] [$1]")
        .replaceAll("(feat. Nicole)", "(feat. NIKI)");
    }
    return prepare({...row,title});
  };
}
