import { expect, it } from "vitest";
import "../import";
import expansion from "./expansion.json";
import { groupVersions } from "./versions";
import { planQueries, matchRecording } from "../../vault/match.mjs";
import { findCatalogueRecord, loadArtistVault, resolveVaultArtistKey } from "./engine";

it("plans searches and screens offline listings for the complete Juice WRLD and Travis Scott trackers", async () => {
  expect(resolveVaultArtistKey("JuiceWRLD")).toBe("Juice WRLD");
  expect(resolveVaultArtistKey("TRAVI$ SCOTT")).toBe("Travis Scott");
  const ids = new Set<string>();
  const artists = await Promise.all(["Juice WRLD", "Travis Scott"].map(loadArtistVault));
  for (const data of artists) {
    const { artistKey, records, eras } = data!;
    expect(records.length).toBeGreaterThanOrEqual(artistKey === "Juice WRLD" ? 1500 : 700);
    expect(eras.reduce((n, e) => n + e.count, 0)).toBe(records.length);
    expect(JSON.stringify(records)).not.toMatch(/https?:|www\.|discord\.gg|pillowcase|pixeldrain|trackerLinks|ogFilename/i);
    let queries = 0;
    for (const r of records) {
      if (ids.has(r.recording) || findCatalogueRecord(r.recording) !== r) throw Error("Unstable recording " + r.recording);
      ids.add(r.recording);
      if (r.artist !== artistKey && !r.guests?.includes(artistKey)) throw Error("Missing guest " + r.title);
      const plan = planQueries(r).queries;
      if (!plan.length || !plan[0].query.trim()) throw Error("Empty plan " + r.recording);
      queries += plan.length;
      const probe = { source: "yt:example0001", platform: "yt", title: [r.artist, r.title, r.version, ...r.guests ?? []].filter(Boolean).join(" "), seconds: r.expectedSeconds };
      const result = matchRecording(r, [probe, { ...probe, source: "yt:example0002", title: probe.title + " (Reaction)" }]);
      if (result.decisions.length !== 2) throw Error("Missing decisions " + r.recording);
    }
    console.info({ artistKey, recordings: records.length, eras: eras.length, queries });
  }
  expect(artists[0]!.records.filter(r => r.title === "Smile" && r.version === "V4")).toHaveLength(2);
  expect(artists[1]!.records.some(r => r.title === "Sicko Mode" && r.guests?.includes("Drake"))).toBe(true);
}, 30000);

it("loads and searches every expansion recording with intact credits, eras and version groups", async () => {
  const catalogueMinimums: Record<string, [number, number]> = {
    XXXTENTACION: [227, 23], LUCKI: [263, 15], "Baby Keem": [171, 6], "Kid Cudi": [325, 19],
    "Ski Mask the Slump God": [278, 11], "Pop Smoke": [381, 11], "Lancey Foux": [538, 9],
    Eminem: [257, 32], SZA: [319, 9], "Daniel Caesar": [680, 15],
    "Ariana Grande": [606, 14], "Charli XCX": [855, 16], "Dua Lipa": [575, 5], "Doja Cat": [329, 9],
    "Chance The Rapper": [280, 14], "Ty Dolla $ign": [1756, 33], "Gucci Mane": [361, 11],
    "J. Cole": [104, 15], "Childish Gambino": [167, 12], PinkPantheress: [283, 8],
    "50 Cent": [174, 15], Nas: [176, 21], "Jay-Z": [127, 16], "Pusha T": [222, 13],
    "Isaiah Rashad": [168, 7], "Rich Amiri": [207, 7], "Homixide Gang": [325, 8],
    Tinashe: [309, 14], "Lady Gaga": [134, 9], "Britney Spears": [215, 14],
    "Michael Jackson": [201, 14], "Justin Bieber": [577, 18], "Selena Gomez": [135, 13],
    Coldplay: [332, 12], Radiohead: [177, 11], DMX: [195, 14], Kesha: [269, 9],
    "Katy Perry": [82, 9], Usher: [265, 14], "Melanie Martinez": [217, 9],
    "Billie Eilish": [77, 6], "Chris Brown": [461, 13], "Summer Walker": [109, 11],
    "Zara Larsson": [390, 6], "Bad Bunny": [70, 9], "Demi Lovato": [240, 11],
    Clairo: [100, 7], "T.I.": [134, 11], "Shawn Mendes": [70, 5], "Earl Sweatshirt": [128, 13],
    "Dr. Dre": [159, 19], Skrillex: [504, 21], KAYTRANADA: [290, 28], "James Blake": [156, 12],
    "Ellie Goulding": [161, 6], Kygo: [216, 7], "MF DOOM": [60, 15], "Anderson .Paak": [103, 10],
    "Mariah Carey": [48, 14], Aaliyah: [51, 5],
    "Denzel Curry": [73, 11], "Steve Lacy": [37, 7], Bladee: [98, 19], "Ms. Lauryn Hill": [81, 6],
    "Tame Impala": [48, 8], "Ava Max": [165, 7], Marina: [169, 7], Mitski: [117, 8],
    "Phoebe Bridgers": [77, 7], Weezer: [208, 18],
    Che: [229, 9], SahBabii: [157, 12], ILOVEMAKONNEN: [298, 26], "Fivio Foreign": [162, 8],
    "Sheff G": [255, 11], "Vince Staples": [49, 13], Doechii: [31, 6], "Cardi B": [47, 2],
    "Azealia Banks": [94, 9], ABBA: [95, 9],
    "My Chemical Romance": [132, 8], "Ethel Cain": [93, 16], "Tove Lo": [142, 7], Grimes: [60, 11],
    "Troye Sivan": [68, 5], "Caroline Polachek": [85, 8], Ashnikko: [100, 9], Poppy: [145, 16],
    "Fifth Harmony": [80, 6], NIKI: [77, 6],
  };
  const seen = new Set<string>();
  for (const name of Object.keys(catalogueMinimums)) expect(resolveVaultArtistKey(name)).toBe(name);
  for (const [name, aliases] of Object.entries(expansion)) {
    for (const alias of aliases) expect(resolveVaultArtistKey(alias)).toBe(name);
    const { records, eras } = (await loadArtistVault(name))!;
    if (catalogueMinimums[name]) {
      const [minRecords, minEras] = catalogueMinimums[name];
      expect(records.length).toBeGreaterThanOrEqual(minRecords);
      expect(eras.length).toBeGreaterThanOrEqual(minEras);
    } else {
      expect(records.length).toBeGreaterThan(400);
      expect(eras.length).toBeGreaterThanOrEqual(9);
    }
    expect(eras.reduce((n, era) => n + era.count, 0)).toBe(records.length);
    const groups = groupVersions(records);
    // Every retained Mariah Carey and Grimes song currently has a single eligible version.
    if (name === "Mariah Carey" || name === "Grimes") expect(groups.size).toBe(records.length);
    else expect(groups.size).toBeLessThan(records.length);
    expect([...groups.values()].flat().length).toBe(records.length);
    expect(JSON.stringify(records)).not.toMatch(/https?:|www\.|discord\.gg|pillowcase|pixeldrain|trackerLinks|ogFilename|\.mp3\b|\.wav\b/i);
    for (const r of records) {
      if (seen.has(r.recording) || findCatalogueRecord(r.recording) !== r) throw Error(r.recording);
      seen.add(r.recording);
      if (r.trackerArtist !== name || (r.artist !== name && !r.guests?.includes(name))) throw Error(r.recording);
      if (!r.era || !r.title || !r.artist || /[\n\[\]]|\s{2}|\b(?:prod\.|feat\.|instrumental\b)/i.test(r.title + "|" + r.artist)) throw Error(r.recording);
      if ([...r.guests ?? [], ...r.producers ?? [], ...r.aliases ?? []].some(c => /[()\n]|\b(?:prod\.|feat\.)/i.test(c))) throw Error(r.recording);
      const plan = planQueries(r).queries;
      if (!plan.length || !plan[0].query.trim()) throw Error("Empty plan " + r.recording);
    }
    console.info({name, songs: groups.size, versions: records.length});
  }
  const lookup = async (artist: string, title: string) => (await loadArtistVault(artist))!.records.filter(r => r.title === title);
  expect(await lookup("cheRomani+", "YAK")).toHaveLength(2);
  expect(await lookup("SahBabii", "Hypnotized")).toHaveLength(1);
  expect(await lookup("I Love Makonnen", "HEY LENA")).toHaveLength(2);
  expect((await lookup("Fivio Foreign", "Get Your Gun"))[0].artist).toBe("Pop Smoke");
  expect((await lookup("Sheff G", "Automatic"))[0]).toMatchObject({guests: ["Sleepy Hallow"], producers: ["Great John"]});
  expect(await lookup("Vince Staples", "Ascension")).toHaveLength(2);
  expect(await lookup("Doechii", "Get Right")).toHaveLength(3);
  expect(await lookup("Cardi B", "Automatic")).toHaveLength(5);
  expect((await lookup("Cardi B", "Motorsport"))[0]).toMatchObject({artist: "Migos", guests: ["Cardi B", "Nicki Minaj"]});
  expect(await lookup("Azealia Banks", "F.L.A.P.S (Confessions of a Freak)")).toHaveLength(2);
  expect(await lookup("ABBA", "Rock Me")).toHaveLength(2);
  expect(await lookup("MCR", "Hang 'Em High")).toHaveLength(2);
  expect(await lookup("Ethel Cain", "Earnhardt")).toHaveLength(2);
  expect(await lookup("Tove Lo", "Habits")).toHaveLength(2);
  expect((await lookup("Grimes", "Voignamir"))[0].guests).toContain("Devon Welsh");
  expect(await lookup("Troye Sivan", "Ultraviolet")).toHaveLength(2);
  expect(await lookup("Caroline Polachek", "Door")).toHaveLength(2);
  expect((await lookup("Ashnikko", "Cry"))[0].guests).toContain("Grimes");
  expect((await lookup("Poppy", "Fountain of Youth"))[0].version).toBe("V3 · Final");
  expect(await lookup("5H", "Squeeze")).toHaveLength(2);
  expect((await lookup("Nicole Zefanya", "Vienna")).map(r => r.version).sort()).toEqual(["Cover · Billy Joel · V1", "Cover · Billy Joel · V2"]);
  expect((await lookup("Denzel Curry", "Gucci"))[0].artist).toBe("A$AP Ferg");
  expect(await lookup("Steve Lacy", "Bad Habit")).toHaveLength(2);
  expect((await lookup("Bladee", "All Fair"))[0]).toMatchObject({artist: "Yung Lean", guests: ["Ant Wam", "Bladee"], producers: ["Woesum"]});
  expect(await lookup("Lauryn Hill", "Doo Wop (That Thing)")).toHaveLength(3);
  expect(await lookup("Tame Impala", "The Bold Arrow Of Time")).toHaveLength(2);
  expect((await lookup("Ava Max", "Love Ain't Sex"))[0]).toMatchObject({guests: ["Baby E"], producers: ["Cirkut"]});
  expect(await lookup("Marina & the Diamonds", "Are You Satisfied?")).toHaveLength(2);
  expect(await lookup("Marina", "1-877-BE-KANYE")).toHaveLength(0);
  expect(await lookup("Mitski", "Abbey")).toHaveLength(15);
  expect(await lookup("Phoebe Bridgers", "Georgia")).toHaveLength(3);
  expect((await loadArtistVault("Weezer"))!.records.some(r => /^(How to |Song Title|[A-Z]$)/.test(r.title))).toBe(false);
  expect(await lookup("Weezer", "Clarinet Waltz")).toHaveLength(2);
  expect((await lookup("Dr Dre", "Approach To Danger"))[0]).toMatchObject({artist:"N.W.A", guests:expect.arrayContaining(["Dr. Dre"])});
  expect(await lookup("Dr. Dre", "Just Don't Bite It")).toHaveLength(0);
  expect((await lookup("Sonny Moore", "Cinema"))[0].version).toContain("Benny Benassi");
  expect((await lookup("KAYTRANADA", "Window Seat"))[0].version).toContain("Erykah Badu");
  expect(await lookup("KAYTRANADA", "Kali Uchis")).toHaveLength(0);
  expect((await lookup("James Blake", "A Milli"))[0].version).toContain("Harmonimix");
  expect((await lookup("Kygo", "Jolene"))[0].version).toContain("Dolly Parton");
  expect((await lookup("MFDOOM", "Checkmate"))[0].guests).toContain("MF DOOM");
  expect((await lookup("Anderson Paak", "No Rush"))[0].guests).toContain("Anderson .Paak");
  expect((await lookup("Mariah Carey", "Prisoner"))[0].version).toBe("Demo");
  expect((await lookup("Aaliyah", "Queen Bitch"))[0].artist).toBe("Lil Kim");
  expect((await lookup("Billie Eilish", "Strange")).map(r => r.version).sort()).toEqual(["V1", "V2", "V3", "V?"]);
  expect((await lookup("Chris Brown", "Nothing But Love 4 U"))[0].era).toBe("Chris Brown");
  expect((await lookup("Summer Walker", "Playa"))[0]).toMatchObject({ artist: "A Boogie wit da Hoodie", guests: ["Summer Walker"] });
  expect((await lookup("Summer Walker", "Fake Love")).every(r => r.version?.includes("Drake cover"))).toBe(true);
  expect((await lookup("Summer Walker", "Santa Baby"))[0].aliases).toContain("5. Santa Baby");
  expect((await lookup("Zara Larsson", "Right Here")).map(r => r.version)).toContain("Alok Remix Radio Mix");
  expect((await lookup("Bad Bunny", "Solita"))[0].guests).toContain("Mambo Kingz");
  expect((await lookup("Demi Lovato", "Daddy Issues")).map(r => r.version)).toContain("V2");
  expect((await lookup("T.I.P.", "Live in the Sky"))[0].artist).toBe("T.I.");
  expect((await lookup("Justin Bieber", "Rich Girl"))[0]).toMatchObject({ era: "My World 2.0", guests: ["Soulja Boy"] });
  expect((await lookup("Justin Bieber", "Bankroll"))[0].artist).toBe("RiFF RAFF");
  expect((await lookup("Selena Gomez", "Natural"))[0]).toMatchObject({ version: "Spanish Version", aliases: ["Naturally"] });
  expect((await lookup("Michael Jackson", "Say, Say, Say"))[0].artist).toBe("Paul McCartney");
  expect(await lookup("Coldplay", "Love In A Lethal Dose")).toHaveLength(7);
  expect((await lookup("Coldplay", "1000 - 1 (Ballad Of St. John)"))[0].aliases).toContain("Waltz");
  expect((await lookup("Radiohead", "(Nice Dream)")).length).toBeGreaterThan(0);
  expect((await lookup("Melanie Martinez", "EVIL"))[0].version).toBe("In-Ear Monitor Audio");
  expect((await lookup("JAY Z", "Dig A Hole"))[0]).toMatchObject({ guests: ["Just Blaze"], producers: ["Just Blaze"] });
  expect((await lookup("50 Cent", "Love Me"))[0].guests).toContain("Obie Trice");
  expect((await lookup("Nas", "Everyday Thing"))[0].guests).toContain("Nature");
  expect((await lookup("Pusha T", "I Want You"))[0]).toMatchObject({ artist: "Latrelle", guests: ["Pusha T"] });
  expect((await lookup("Rich Amiri", "Stepping On"))[0]).toMatchObject({artist: "Homixide Gang", artistAliases: expect.arrayContaining(["HXG"])});
  expect((await lookup("HXG", "G6"))[0].guests).toContain("Homixide Gang");
  expect((await lookup("Tinashe", "Feel a Vibe"))[0].guests).toEqual(["Jeremih"]);
  expect((await lookup("Lady Gaga", "Filthy Pop"))).toHaveLength(5);
  expect((await lookup("Britney Spears", "Guilty"))).toHaveLength(4);
  expect((await lookup("Britney Spears", "Toxic")).filter(r => r.version?.startsWith("Rough Demo"))).toHaveLength(3);
  expect((await lookup("Gucci Mane", "Too Loyal"))[0].guests).toEqual(["Waka Flocka Flame", "Richie Wess"]);
  expect((await lookup("Guwop", "Loving You No More"))[0]).toMatchObject({ artist: "Diddy–Dirty Money", version: "Remix · V2" });
  expect((await lookup("Charli XCX", "Von dutch")).map(r => r.version)).toContain("Remix");
  expect((await lookup("Pink Pantheress", "I Kinda Like That"))[0].aliases).toContain("Internet Baby Interlude");
  expect((await lookup("Ty Dolla Sign", "Where It's At"))[0].aliases).toContain("Where");
  expect((await lookup("J Cole", "I'm Coming Home"))[0].guests).toContain("J. Cole");
  expect((await lookup("Ariana Grande", "we can't be friends (wait for your love)"))).toHaveLength(3);
  expect((await lookup("Slim Shady", "Purple Pills"))[0]).toMatchObject({artist: "D12", guests: expect.arrayContaining(["Eminem"])});
  expect(await lookup("Eminem", "Don't Fuck With D12")).toHaveLength(0);
  expect((await lookup("LUCKI", "2 Easy - Give Up"))[0].artist).toBe("LUCKI");
  expect((await lookup("LUCKI", "Hotseat"))[0].artist).toBe("Chuckyy");
  expect((await lookup("Baby Keem", "Praise God")).some(r => r.version === "V37")).toBe(true);
  expect((await lookup("SZA", "Wavy")).some(r => r.aliases?.includes("Hi-Ways"))).toBe(true);
  expect((await lookup("XXXTENTACION", "Arms Around You")).filter(r => r.version?.includes("Skrillex"))).toHaveLength(6);
  expect((await lookup("Daniel Caesar", "Father Time")).filter(r => r.aliases?.includes("Chronos"))).toHaveLength(4);
  expect((await lookup("K-Dot", "3 Minutes of Watts"))[0].era).toBe("Training Day");
  expect((await lookup("Lil Tecca", "Ransom")).filter(r => r.version?.includes("Remix"))).toHaveLength(3);
  expect((await lookup("Chief Keef", "Shawty Say")).some(r => r.artist === "Star" && r.producers?.includes("Rickey G"))).toBe(true);
  expect((await lookup("Young Thug", "Dresser")).some(r => r.producers?.includes("J Gramm"))).toBe(true);
  expect((await lookup("The Weeknd", "The Hills")).some(r => r.version?.includes("Prince85"))).toBe(true);
}, 30000);
