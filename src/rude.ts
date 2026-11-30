// Slurs and swear words, kept out of what other people see: profiles and public playlists.
// Each word matches with its letters repeated ("fuuuck"), through look-alikes (f*ck, sh1t, $lut) and spaced out (f u c k).
// ponytail: a word list, not a classifier; misses new spellings and other languages. Add words here, or a server check if people get around it.

// Whole words, with common endings: short ones that hide inside innocent words (class, cocktail, Dickens, raccoon).
const WORDS = "ass arse dick cock fag coon spic spick paki twat prick chink gook kike dyke cum tit piss jizz nonce skank pussy pussies";
// Starts of words: long enough that they don't begin anything innocent.
const STARTS = "fuck fuk fck phuck shit cunt bitch bastard bollock wank whore slut asshole arsehole motherfuck nigger nigga nigguh fagot retard tranny trannie wetback beaner towelhead raghead sandnigger porchmonkey jigaboo chingchong spastic";

const fold = (w: string) => [...w].map((c) => `${c}+`).join(""); // each letter as many times as you like
const ENDS = "(?:s|es|ed|er|ers|ing|head|heads|hole|holes|face|faces|sucker|suckers|bag|bags|wad|wads)?";
const word = new RegExp(`^(?:${WORDS.split(" ").map(fold).join("|")})${ENDS}$`), start = new RegExp(`^(?:${STARTS.split(" ").map(fold).join("|")})`);
const LOOKS: Record<string, string> = { "0": "o", "1": "i", "!": "i", "|": "i", "3": "e", "4": "a", "@": "a", "5": "s", "$": "s", "7": "t", "+": "t", "8": "b", "9": "g" };

export function rude(text?: string) {
  if (!text) return false;
  const plain = text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[0-9!|@$+]/g, (c) => LOOKS[c] ?? c);
  // f*ck and sh*t: a star inside a word stands for a letter, so try each vowel.
  const words = plain.split(/[^a-z*]+/).flatMap((w) => (w.includes("*") ? [..."aeiou"].map((v) => w.replaceAll("*", v)) : [w]));
  // f u c k: single letters in a row read as one word.
  const spaced = (plain.match(/\b[a-z](?:[\s.*_-]+[a-z]\b)+/g) ?? []).map((s) => s.replace(/[^a-z]/g, ""));
  return [...words, ...spaced].some((w) => w && (word.test(w) || start.test(w)));
}

// What to say when something is refused.
export const RUDE = "Mixtape doesn’t allow slurs or swearing in what other people see.";
