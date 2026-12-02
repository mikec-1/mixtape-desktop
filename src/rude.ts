// Slurs and swear words, kept out of what other people see: profiles and public playlists.
// Each word matches with its letters repeated ("fuuuck"), through look-alikes (f*ck, sh1t, $lut) and spaced out (f u c k).
// ponytail: a word list, not a classifier; misses new spellings and other languages. Add words here, or a server check if people get around it.

// Whole words, with common endings: short ones that hide inside innocent words (class, cocktail, Dickens, raccoon).
const WORDS = "ass arse dick cock fag coon spic spick paki twat prick chink gook kike dyke cum tit piss jizz nonce skank pussy pussies";
// Words whose common -ed/-er/-es/-ing forms are ordinary English words ("spices", "cocker", "pricked").
const BARE_WORDS = new Set(["cock", "spic", "tit", "prick"]);
// Starts of words: long enough that they don't begin anything innocent.
const STARTS = "fuck fuk fck phuck shit cunt bitch bastard bollock wank whore slut asshole arsehole motherfuck nigger nigga nigguh fagot retard tranny trannie wetback beaner towelhead raghead sandnigger porchmonkey jigaboo chingchong spastic";
const EXCEPT = /^(?:shiitake|fukuoka|fukushima|retardant)/;

// Counted quantifiers (c{2,}) instead of repeated c+c+ to avoid quadratic backtracking on long runs.
const fold = (w: string) => w.replace(/(.)\1*/g, (m, c: string) => (m.length > 1 ? `${c}{${m.length},}` : `${c}+`));
const ENDS = "(?:s|es|ed|er|ers|ing|head|heads|hole|holes|face|faces|sucker|suckers|bag|bags|wad|wads)?";
const SHORT_ENDS = "(?:s|head|heads|hole|holes|face|faces|sucker|suckers|bag|bags|wad|wads)?";
const wordList = WORDS.split(" ").filter((w) => !BARE_WORDS.has(w));
const word = new RegExp(`^(?:${wordList.map(fold).join("|")})${ENDS}$`);
const bare = new RegExp(`^(?:${[...BARE_WORDS].map(fold).join("|")})${SHORT_ENDS}$`);
const start = new RegExp(`^(?:${STARTS.split(" ").map(fold).join("|")})`);
const LOOKS: Record<string, string> = { "0": "o", "1": "i", "!": "i", "|": "i", "3": "e", "4": "a", "@": "a", "5": "s", "$": "s", "7": "t", "+": "t", "8": "b", "9": "g" };

export function rude(text?: string) {
  if (!text) return false;
  const plain = text.normalize("NFKD").replace(/[\p{M}\p{Cf}]/gu, "").toLowerCase().replace(/[0-9!|@$+]/g, (c) => LOOKS[c] ?? c);
  // f*ck and sh*t: a star inside a word stands for a letter, so try each vowel.
  const words = plain.split(/[^a-z*]+/).flatMap((w) => (w.includes("*") ? [..."aeiou"].map((v) => w.replaceAll("*", v)) : [w]));
  // f u c k / f_u_c_k: single letters in a row read as one word (avoid \b since _ is a word char).
  const spaced = Array.from(plain.matchAll(/(?:^|[^a-z])([a-z](?:[\s.*_-]+[a-z])+)(?=$|[^a-z])/g), (m) => m[1].replace(/[^a-z]/g, ""));
  return [...words, ...spaced].some((w) => w && (word.test(w) || bare.test(w) || (start.test(w) && !EXCEPT.test(w))));
}

// What to say when something is refused.
export const RUDE = "Mixtape doesn’t allow slurs or swearing in what other people see.";
