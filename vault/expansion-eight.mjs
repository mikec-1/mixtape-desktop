import {prepareSeventhBatch} from "./expansion-seven.mjs";

export function prepareEighthBatch(artist, aliases) {
  const prepare = prepareSeventhBatch(artist, aliases);
  return row => {
    if (/^(Released|Deleted content|Production|Upcoming)$/i.test(row.type)) return;
    let title = row.title.trim().replace(/[ \t]+/g," ");
    if (/^Song Title\b|\[Full Setlist\]|\(Music Video\)|^Raditude \(Early Mixes\)/i.test(title)) return;
    // The Weezer template marks its instructions and alphabet dividers as full tracks.
    if (artist === "Weezer") {
      if (row.era === "Before Weezer" && /^How to /.test(title)) return;
      if (/^[A-Z]$/.test(title) && !row.trackLength) return;
      title = title.replace("High As a Kite", "High as a Kite").replace("Clarinet Waltz (slow)", "Clarinet Waltz [Slow]");
    }
    // The Marina sheet retains example entries from the Ye tracker.
    if (artist === "Marina" && ["Graduation","My Beautiful Dark Twisted Fantasy"].includes(row.era)) return;
    if (artist === "Mitski") title = title.replace("Ryans Hemsworth","Ryan Hemsworth");
    // Some trackers put multiple roles inside one annotation.
    title = title.replace(/\((prod|feat|ref)\.[ ]*/gi,"($1. ")
      .replace(/[,;] (feat|ref|prod)\. */gi,") ($1. ")
      .replace(/\(prod\. (?:\?+|unknown)\)/gi,"")
      .replace(/\(prod\.\?\)/gi,"")
      .replace(/\(with\. /gi,"(feat. ");
    if (artist === "Ms. Lauryn Hill")
      title = title.replace(/ +💎/g,"").replace("Doo Wop [V2]", "Doo Wop (That Thing) [V2]");
    if (artist === "Tame Impala") {
      if (title === "???\n(Track 1)") return;
      title = title.replace(/^Bold Arrow Of Time /, "The Bold Arrow Of Time ").replace("(add. vox. ???)", "");
    }
    if (artist === "Bladee") {
      if (title.includes("Music Video Dir Cut")) return;
      title = title.replace("As the World Unfolds (Rainbow (OG)", "As the World Unfolds [OG] (aka Rainbow)")
        .replace("Not My Friend* ft Uli K (Ancient?)","Not My Friend (feat. Uli K) (aka Ancient)")
        .replace("Ona Boat v1","Ona Boat [V1]").replace(/^Yung lean - /,"Yung Lean - ");
      title = title.replace(/^Yung Lean ft\. Bladee - (.+)/,"Yung Lean - $1 (feat. Bladee)")
        .replace("Ant Wam & Bladee (Prod.", "Ant Wam & Bladee) (Prod.")
        .replace("Virus [Felix Lee]", "Virus").replace("Shan Ti [Yves Tumor]", "Shan Ti")
        .replace(/^Friday Nite (Demo|V1)/,"Friday Nite [$1]")
        .replace(/\* (?=\()/g," ");
      row = {...row,era:row.era?.replace("Working on Dying","Working On Dying").replace("Pyskos","Psykos")};
    }
    title = title.replace(/^[^\n]+/,first=>first.replace(/ \(([^()]+)\)/g,(whole,label)=>{
      if (/^(?:feat|prod|ref|aka|with)\b/i.test(label)) return whole;
      if (/\b(?:demo|version|mix|rework|no autotune|OG|extended intro|radio edit)\b/i.test(label))
        return " ["+label.replace(/ - /g," ")+"]";
      return whole;
    }));
    return prepare({...row,title});
  };
}
