import { creditKey } from "./releaseMatch";
import type { Track } from "../yt";

// Exact alternate IDs from the artist catalogues. Credits describe each cut, not
// search terms. Never substitute a similarly named upload for either master.
export const comparisons = [
  ["trance", "Trance", "Metro Boomin, Travis Scott & Young Thug", "Drake", "travis-scott:utopia-p2:drake:trance:demo-3:5f77e61d", "Travis Scott", "Astroworld", "Travis Scott"],
  ["singapore", "Singapore", "Ken Carson & Destroy Lonely", "Playboi Carti", "ken-carson:singapore:v3:075646dd", "Playboi Carti", "Whole Lotta Red", "Playboi Carti"],
  ["paranoia", "Paranoia", "Pop Smoke, Gunna & Young Thug", "Pusha T", "pop-smoke:sftsaftm:pop-smoke:paranoia:v9:af3834cc", "Young Thug", "Birds", "Pop Smoke"],
  ["lovely", "lovely", "Billie Eilish & Khalid", "Juice WRLD", "juice-wrld:wrld-on-drugs:juice-wrld:lovely:remix:447c6307", "Billie Eilish", "Views", "Juice WRLD"],
  ["pick-up-the-phone", "Pick Up the Phone", "Young Thug, Travis Scott & Quavo", "Starrah", "travis-scott:birds:young-thug:pick-up-the-phone:demo-1:9e3357a8", "Travis Scott", "Rodeo", "Travis Scott"],
  ["everything-we-need", "Everything We Need", "Kanye West, Ty Dolla $ign & Ant Clemons", "XXXTENTACION", "kanye-west:everything-we-need:v24:5656894f:8ddc303ddeb06400", "Kanye West", "Nothing Was The Same", "Kanye West"],
  ["living-single", "Living Single", "Big Sean, Chance the Rapper & Jeremih", "Smino", "chance-the-rapper:coloring-book:big-sean:living-single:93707aca", "", "Die Lit", "Chance The Rapper"],
  ["space-cadet", "Space Cadet", "Metro Boomin & Gunna", "Travis Scott", "travis-scott:astroworld:metro-boomin:space-cadet:demo:4e0fb442", "Travis Scott", "Death Race for Love", "Travis Scott"],
  ["demons-and-angels", "Demons and Angels", "A Boogie wit da Hoodie & Juice WRLD", "Lil Skies", "juice-wrld:wrld-on-drugs:a-boogie-wit-da-hoodie:demons-and-angels:v2:c0fdfd0a", "Juice WRLD", "Scorpion", "Juice WRLD"],
  ["true-love", "True Love", "Kanye West & XXXTENTACION", "Moneybagg Yo", "kanye-west:true-love:v10:7e284357", "Kanye West", "Astroworld", "Kanye West"],
].map(([id,title,artists,guest,recording,portrait,palette,catalogue]) => ({id,title,artists,guest,recording,portrait,palette,catalogue}));

export type Comparison = typeof comparisons[number];
export type Side = "a" | "b";

// A Vault ID identifies the take even when its title only says "Demo 3".
const drakeTrance = new Set(["metro-boomin:trance:02d65f05","drake:trance:v2:6247947c","drake:trance:v3:ab46d4e6"]);

export function libraryCuts(pair:Comparison, tracks:Track[]) {
  const result:Partial<Record<Side,Track>> = {};
  const title = creditKey(pair.title), guest = creditKey(pair.guest);
  const artists = pair.artists.split(/, | & /).map(creditKey);
  for (const track of tracks) {
    if (track.vault) {
      if (pair.id === "trance" && drakeTrance.has(track.vault.recording)) result.b = track;
      else if (track.vault.recording === pair.recording && !result.b?.vault) result.b = track;
      continue;
    }
    const credits = track.artists.flatMap(a=>a.name.split(/, | & | feat\.? | ft\.? /i)).map(creditKey);
    const name = track.title.replace(/[(\[](?:feat\.?|ft\.?|featuring|with)\s+([^)\]]+)[)\]]/gi,(_,names:string)=>{
      credits.push(...names.split(/, | & | and /i).map(creditKey));
      return "";
    });
    if (creditKey(name) !== title || !artists.some(artist=>credits.includes(artist))) continue;
    if (credits.includes(guest)) result.b ??= track;
    else if (credits.includes(artists[0]) && credits.every(c=>artists.includes(c))) result.a ??= track;
  }
  return result;
}
