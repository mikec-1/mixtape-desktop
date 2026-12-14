import { sameSong } from "./import";
import { scSearchTracks, type ScSearchHit } from "./soundcloud";
import { artist as ytArtist, collection, searchKind, searchYouTube, type Album, type SearchArtist, type Track } from "./yt";

export type Depth = "anthems" | "scene" | "underground";

export type Subgenre = {
  id: string;
  label: string;
  bpm?: string;
  vibe: string;
  popularArtists: string[];
  sceneArtists: string[];
  playlistQuery: Record<Depth, string>;
  scQuery: string;
  setQuery?: string;
};

export type GenreProfile = {
  id: string;
  bpm?: string;
  vibe: string;
  popularArtists: string[];
  sceneArtists: string[];
  playlistQuery: Record<Depth, string>;
  scQuery: string;
  setQuery?: string;
  subgenres: Subgenre[];
  adjacent: string[];
};

export type ExploreArtist = SearchArtist & { thumb?: string };

export type ExploreResult = {
  tracks: Track[];
  sets: Track[];
  playlists: Album[];
  artists: ExploreArtist[];
};

export const GENRE_PROFILES: Record<string, GenreProfile> = {
  House: {
    id: "House",
    bpm: "120–130 BPM",
    vibe: "Four-on-the-floor grooves from rooftop anthems to dusty white-label edits",
    popularArtists: ["Fred again..", "Disclosure", "Peggy Gou", "Daft Punk", "Calvin Harris", "FISHER"],
    sceneArtists: ["Chris Stussy", "Folamour", "Keinemusik", "DJ Seinfeld", "Mall Grab", "ANOTR"],
    playlistQuery: {
      anthems: "house music classics hits",
      scene: "deep house tech house defected anjunadeep",
      underground: "house music houseum underground vinyl",
    },
    scQuery: "house premiere",
    setQuery: "house music boiler room cercle dj set",
    adjacent: ["Electronic", "R&B", "Pop", "Latin"],
    subgenres: [
      {
        id: "deep-house",
        label: "Deep House",
        bpm: "118–124 BPM",
        vibe: "Warm chords, rolling sub-bass, late-night club hypnosis",
        popularArtists: ["Duke Dumont", "Gorgon City", "Robin Schulz", "Claptone", "Lane 8", "MK"],
        sceneArtists: ["Kerri Chandler", "Chaos in the CBD", "Jan Blomqvist", "Ben Böhmer", "Jimpster", "Fred P"],
        playlistQuery: {
          anthems: "deep house classics essentials",
          scene: "deep house innervisions anjunadeep",
          underground: "deep house vinyl houseum",
        },
        scQuery: "deep house vinyl",
        setQuery: "deep house cercle dj set",
      },
      {
        id: "tech-house",
        label: "Tech House",
        bpm: "124–128 BPM",
        vibe: "Crisp percussion, driving basslines, peak-hour club weapons",
        popularArtists: ["FISHER", "John Summit", "Dom Dolla", "Chris Lake", "Green Velvet", "James Hype"],
        sceneArtists: ["Chris Stussy", "Pawsa", "Michael Bibi", "ANOTR", "Dennis Cruz", "Mochakk"],
        playlistQuery: {
          anthems: "tech house hits",
          scene: "minimal tech house solid grooves",
          underground: "minimal deep tech vinyl mix",
        },
        scQuery: "minimal tech house",
        setQuery: "tech house boiler room dj set",
      },
      {
        id: "afro-house",
        label: "Afro House",
        bpm: "118–123 BPM",
        vibe: "Organic drums, hypnotic chants, sunlit sunset-set rhythms",
        popularArtists: ["Black Coffee", "Keinemusik", "HUGEL", "Anyma", "Adam Port", "&ME"],
        sceneArtists: ["Rampa", "Themba", "Caiiro", "Shimza", "Desiree", "Enoo Napa"],
        playlistQuery: {
          anthems: "afro house keinemusik",
          scene: "afro house sunset set",
          underground: "afro house melodic tribal",
        },
        scQuery: "afro house",
        setQuery: "afro house cercle set",
      },
      {
        id: "french-house",
        label: "French House",
        bpm: "120–126 BPM",
        vibe: "Filtered disco samples, sidechain pump, Parisian touch",
        popularArtists: ["Daft Punk", "Justice", "Modjo", "Stardust", "Cassius", "Kavinsky"],
        sceneArtists: ["Folamour", "Breakbot", "L'Impératrice", "Purple Disco Machine", "Alan Braxe", "DJ Falcon"],
        playlistQuery: {
          anthems: "french house classics",
          scene: "french touch nu disco",
          underground: "french filter house edit",
        },
        scQuery: "french house disco",
        setQuery: "french house folamour dj set",
      },
      {
        id: "uk-garage",
        label: "UK Garage",
        bpm: "130–136 BPM",
        vibe: "Skipped 2-step hi-hats, chopped R&B vocals, heavy sub pressure",
        popularArtists: ["Disclosure", "Fred again..", "Craig David", "Sammy Virji", "Jorja Smith", "PinkPantheress"],
        sceneArtists: ["Interplanetary Criminal", "Overmono", "Conducta", "MJ Cole", "Nia Archives", "Salute"],
        playlistQuery: {
          anthems: "uk garage classics hits",
          scene: "uk garage 2 step speed garage",
          underground: "uk garage dubplate mix",
        },
        scQuery: "uk garage",
        setQuery: "uk garage boiler room set",
      },
      {
        id: "melodic-house",
        label: "Melodic House",
        bpm: "120–125 BPM",
        vibe: "Emotional arps, cinematic builds, open-air festival warmth",
        popularArtists: ["RÜFÜS DU SOL", "Bicep", "Bonobo", "Caribou", "Jamie xx", "Maribou State"],
        sceneArtists: ["Ben Böhmer", "Tinlicker", "Yotto", "Innellea", "Mathame", "WhoMadeWho"],
        playlistQuery: {
          anthems: "melodic house essentials",
          scene: "melodic techno afterlife anjunadeep",
          underground: "melodic house premiere",
        },
        scQuery: "melodic house",
        setQuery: "melodic house cercle live set",
      },
      {
        id: "stutter-house",
        label: "Stutter House",
        bpm: "122–128 BPM",
        vibe: "Chopped gated vocals, euphoric chords, shimmering drops",
        popularArtists: ["Fred again..", "BUNT.", "Lavern", "Kungs", "Gryffin", "Tiësto"],
        sceneArtists: ["Disco Lines", "Tchami", "D.O.D", "Vandelux", "jigitz", "Sonny Fodera"],
        playlistQuery: {
          anthems: "stutter house hits",
          scene: "stutter house new wave",
          underground: "stutter house remix edit",
        },
        scQuery: "stutter house",
      },
      {
        id: "acid-lofi-house",
        label: "Acid & Lo-Fi",
        bpm: "120–132 BPM",
        vibe: "Squelchy 303 synths, dusty tape saturation, basement grit",
        popularArtists: ["Armand Van Helden", "Josh Wink", "The Chemical Brothers", "Phuture", "Fatboy Slim"],
        sceneArtists: ["Mall Grab", "Ross from Friends", "DJ Seinfeld", "DJ Boring", "Baltra", "Skee Mask"],
        playlistQuery: {
          anthems: "acid house classics",
          scene: "lofi house mall grab dj seinfeld",
          underground: "lofi house slav raw acid",
        },
        scQuery: "lofi house",
        setQuery: "lofi house hor berlin set",
      },
    ],
  },
  Electronic: {
    id: "Electronic",
    bpm: "125–174 BPM",
    vibe: "Modular synths, club pressure, and late-night sound design",
    popularArtists: ["Skrillex", "The Chemical Brothers", "Bicep", "Flume", "Justice", "deadmau5"],
    sceneArtists: ["Four Tet", "Floating Points", "Caribou", "Overmono", "Aphex Twin", "Kaytranada"],
    playlistQuery: { anthems: "electronic music essentials", scene: "electronic boiler room mix", underground: "experimental electronic underground" },
    scQuery: "electronic premiere",
    setQuery: "electronic boiler room live set",
    adjacent: ["House", "Indie", "Hip-Hop", "Pop"],
    subgenres: [
      { id: "techno", label: "Techno", bpm: "132–145 BPM", vibe: "Hypnotic kicks, industrial textures, dark warehouse energy", popularArtists: ["Charlotte de Witte", "Amelie Lens", "Adam Beyer", "Carl Cox", "Richie Hawtin"], sceneArtists: ["Ben Klock", "Dax J", "Klangkuenstler", "KI/KI", "Helena Hauff"], playlistQuery: { anthems: "techno hits", scene: "berlin techno bunker", underground: "raw hypnotic techno vinyl" }, scQuery: "raw techno", setQuery: "techno hor berlin set" },
      { id: "dnb", label: "Drum & Bass", bpm: "170–175 BPM", vibe: "Breakneck breakbeats, rolling liquid melodies, heavy bass", popularArtists: ["Chase & Status", "Pendulum", "Sub Focus", "Wilkinson", "Netsky"], sceneArtists: ["Calibre", "Alix Perez", "High Contrast", "Bou", "Shy FX"], playlistQuery: { anthems: "drum and bass hits", scene: "liquid drum and bass hospital", underground: "jungle dnb dubplate" }, scQuery: "liquid drum and bass", setQuery: "drum and bass boiler room set" },
      { id: "ambient", label: "Ambient & IDM", bpm: "80–120 BPM", vibe: "Floating textures, intricate glitch percussion, headphone worlds", popularArtists: ["Aphex Twin", "Brian Eno", "Boards of Canada", "Bonobo", "Four Tet"], sceneArtists: ["Autechre", "Barker", "Rival Consoles", "Oneohtrix Point Never", "Kaitlyn Aurelia Smith"], playlistQuery: { anthems: "ambient idm classics", scene: "experimental ambient electronica", underground: "modular ambient tape" }, scQuery: "ambient idm" },
      { id: "synthwave", label: "Synthwave", bpm: "95–120 BPM", vibe: "Analog arpeggios, neon nostalgia, midnight highway drive", popularArtists: ["Kavinsky", "M83", "The Midnight", "Carpenter Brut", "Perturbator"], sceneArtists: ["Timecop1983", "Gunship", "Com Truise", "FM-84", "Lorn"], playlistQuery: { anthems: "synthwave classics", scene: "retrowave darksynth mix", underground: "indie synthwave outrun" }, scQuery: "synthwave" },
      { id: "dubstep", label: "Bass & Dubstep", bpm: "140 BPM", vibe: "Half-time weight, sub-bass pressure, UK sound system roots", popularArtists: ["Skrillex", "Burial", "Zeds Dead", "James Blake", "Subtronics"], sceneArtists: ["Skream", "Mala", "Hamdi", "Benga", "Joy Orbison"], playlistQuery: { anthems: "dubstep classics", scene: "uk bass 140 dubstep", underground: "deep 140 dubplate" }, scQuery: "140 bass dubstep", setQuery: "uk bass boiler room set" },
    ],
  },
  "Hip-Hop": {
    id: "Hip-Hop",
    bpm: "75–145 BPM",
    vibe: "Boom-bap classics, 808 knock, and regional street scenes",
    popularArtists: ["Drake", "Kendrick Lamar", "Travis Scott", "Future", "J. Cole", "Kanye West"],
    sceneArtists: ["Dave", "Freddie Gibbs", "Denzel Curry", "Vince Staples", "Little Simz", "JID"],
    playlistQuery: { anthems: "hip hop rap hits", scene: "alt hip hop griselda lyrik", underground: "underground hip hop booming" },
    scQuery: "underground hip hop",
    setQuery: "tiny desk hip hop live cypher",
    adjacent: ["R&B", "House", "Pop", "Latin"],
    subgenres: [
      { id: "trap", label: "Trap", bpm: "130–145 BPM", vibe: "Rolling hi-hats, rattling 808s, Atlanta & nocturnal bounce", popularArtists: ["Travis Scott", "Future", "Playboi Carti", "21 Savage", "Young Thug"], sceneArtists: ["Ken Carson", "Destroy Lonely", "Lucki", "Don Toliver", "Yeat"], playlistQuery: { anthems: "trap hip hop hits", scene: "dark trap melodic rap", underground: "underground trap pluggnb" }, scQuery: "underground trap" },
      { id: "uk-rap", label: "UK Rap & Drill", bpm: "140–144 BPM", vibe: "Sliding 808s, cold storytelling, London street cadence", popularArtists: ["Dave", "Central Cee", "Stormzy", "Skepta", "J Hus"], sceneArtists: ["Fredo", "Ghetts", "Knucks", "K-Trap", "Headie One"], playlistQuery: { anthems: "uk rap essentials", scene: "uk drill grime freestyle", underground: "uk underground rap" }, scQuery: "uk underground rap", setQuery: "uk rap daily duppy fire in the booth" },
      { id: "deutschrap", label: "Deutschrap", bpm: "90–140 BPM", vibe: "Hard 808 bounce, melodic hooks, Berlin & NRW scenes", popularArtists: ["Apache 207", "Bonez MC", "RAF Camora", "Summer Cem", "Shirin David"], sceneArtists: ["Pashanim", "Symba", "OG Keemo", "makko", "Luciano"], playlistQuery: { anthems: "deutschrap hits", scene: "deutschrap new wave pashanim", underground: "deutschrap underground" }, scQuery: "deutschrap" },
      { id: "boom-bap", label: "Boom Bap", bpm: "85–96 BPM", vibe: "Chopped jazz/soul loops, dusty snares, lyric-first pockets", popularArtists: ["Nas", "Mobb Deep", "Wu-Tang Clan", "MF DOOM", "The Notorious B.I.G."], sceneArtists: ["Westside Gunn", "Conway the Machine", "Benny the Butcher", "Joey Bada$$", "The Alchemist"], playlistQuery: { anthems: "90s hip hop boom bap", scene: "griselda alchemist modern boom bap", underground: "underground boom bap lofi" }, scQuery: "boom bap" },
      { id: "jazz-rap", label: "Jazz Rap", bpm: "82–100 BPM", vibe: "Warm upright bass, brass chords, laid-back flows", popularArtists: ["A Tribe Called Quest", "Mac Miller", "Madvillain", "Common", "De La Soul"], sceneArtists: ["Earl Sweatshirt", "MIKE", "Navy Blue", "Noname", "Loyle Carner"], playlistQuery: { anthems: "jazz rap classics", scene: "abstract hip hop", underground: "jazz rap underground" }, scQuery: "jazz rap" },
    ],
  },
  Pop: {
    id: "Pop",
    bpm: "95–130 BPM",
    vibe: "Big choruses, slick hooks, and forward-thinking synth-pop",
    popularArtists: ["The Weeknd", "Dua Lipa", "Billie Eilish", "Taylor Swift", "Ariana Grande", "Sabrina Carpenter"],
    sceneArtists: ["Charli xcx", "Caroline Polachek", "Tove Lo", "Magdalena Bay", "Carly Rae Jepsen", "FKA twigs"],
    playlistQuery: { anthems: "pop top hits", scene: "alt pop indie pop essentials", underground: "bedroom pop underground" },
    scQuery: "synth pop indie",
    adjacent: ["R&B", "House", "Indie", "K-Pop"],
    subgenres: [
      { id: "synth-pop", label: "Synth-Pop", bpm: "110–124 BPM", vibe: "Shimmering retro synths, bright hooks, dancefloor melancholy", popularArtists: ["The Weeknd", "Dua Lipa", "Troye Sivan", "Robyn", "M83"], sceneArtists: ["Magdalena Bay", "Chvrches", "Chromeo", "Empress Of", "Roosevelt"], playlistQuery: { anthems: "synth pop hits", scene: "modern electropop indie synth", underground: "indie synth pop" }, scQuery: "synth pop" },
      { id: "hyperpop", label: "Hyperpop", bpm: "130–160 BPM", vibe: "Distorted 808s, pitched vocals, maximalist digital chaos", popularArtists: ["Charli xcx", "100 gecs", "SOPHIE", "Kim Petras", "PinkPantheress"], sceneArtists: ["A. G. Cook", "Shygirl", "Dorian Electra", "bladee", "underscores"], playlistQuery: { anthems: "hyperpop hits", scene: "pc music hyperpop", underground: "digicore glitchcore" }, scQuery: "hyperpop digicore" },
      { id: "alt-pop", label: "Alt-Pop", bpm: "90–118 BPM", vibe: "Moody hooks, left-field production, crisp minimalism", popularArtists: ["Billie Eilish", "Lorde", "Lana Del Rey", "FKA twigs", "James Blake"], sceneArtists: ["Caroline Polachek", "Sevdaliza", "Kelela", "Ethel Cain", "Remi Wolf"], playlistQuery: { anthems: "alt pop essentials", scene: "dark alt pop avant pop", underground: "emerging alt pop" }, scQuery: "alt pop" },
      { id: "dance-pop", label: "Dance-Pop", bpm: "118–128 BPM", vibe: "Euphoric builds, club-ready choruses, pure energy", popularArtists: ["Calvin Harris", "Kylie Minogue", "Rihanna", "Lady Gaga", "Becky Hill"], sceneArtists: ["SG Lewis", "Romy", "Jessie Ware", "Róisín Murphy", "Confidence Man"], playlistQuery: { anthems: "dance pop hits", scene: "nu disco club pop", underground: "dance pop edit" }, scQuery: "dance pop edit" },
    ],
  },
  Indie: {
    id: "Indie",
    bpm: "85–140 BPM",
    vibe: "Tape hiss, jangly guitars, dream-haze, and DIY songwriting",
    popularArtists: ["Tame Impala", "Arctic Monkeys", "The Strokes", "Mitski", "Mac DeMarco", "Vampire Weekend"],
    sceneArtists: ["Fontaines D.C.", "Men I Trust", "Alvvays", "Turnstile", "Wet Leg", "Slowdive"],
    playlistQuery: { anthems: "indie rock essentials", scene: "indie live kexp post punk", underground: "bedroom indie shoegaze underground" },
    scQuery: "bedroom indie",
    setQuery: "indie kexp live session",
    adjacent: ["Rock", "Electronic", "Pop", "Jazz"],
    subgenres: [
      { id: "shoegaze", label: "Shoegaze", bpm: "90–125 BPM", vibe: "Walls of fuzzy reverb, buried vocals, bittersweet haze", popularArtists: ["My Bloody Valentine", "Slowdive", "Deftones", "Cocteau Twins", "Smashing Pumpkins"], sceneArtists: ["DIIV", "Whirr", "Nothing", "julie", "Wisp"], playlistQuery: { anthems: "shoegaze classics", scene: "modern shoegaze nugaze", underground: "bedroom shoegaze" }, scQuery: "shoegaze" },
      { id: "dream-pop", label: "Dream Pop", bpm: "85–115 BPM", vibe: "Lush chorus guitars, ethereal vocals, midnight nostalgia", popularArtists: ["Beach House", "Cigarettes After Sex", "Mazzy Star", "Cocteau Twins", "The xx"], sceneArtists: ["Men I Trust", "Alvvays", "Real Estate", "Chromatics", "TOPS"], playlistQuery: { anthems: "dream pop essentials", scene: "indie dream pop", underground: "lofi dream pop" }, scQuery: "dream pop" },
      { id: "bedroom-pop", label: "Bedroom Pop", bpm: "85–110 BPM", vibe: "Intimate tape warmth, soft hooks, homemade grooves", popularArtists: ["Clairo", "Mac DeMarco", "beabadoobee", "Steve Lacy", "Rex Orange County"], sceneArtists: ["Faye Webster", "boy pablo", "Crumb", "Mk.gee", "Dijon"], playlistQuery: { anthems: "bedroom pop hits", scene: "lofi bedroom indie", underground: "bedroom indie demo" }, scQuery: "bedroom pop" },
      { id: "post-punk", label: "Post-Punk", bpm: "115–145 BPM", vibe: "Driving basslines, angular guitars, deadpan tension", popularArtists: ["Joy Division", "The Cure", "Interpol", "Bloc Party", "Talking Heads"], sceneArtists: ["Fontaines D.C.", "IDLES", "Molchat Doma", "Lebanon Hanover", "Shame"], playlistQuery: { anthems: "post punk classics", scene: "modern post punk darkwave", underground: "coldwave post punk" }, scQuery: "post punk darkwave" },
    ],
  },
  Rock: {
    id: "Rock",
    bpm: "95–150 BPM",
    vibe: "Big riffs, live grit, psych jams, and garage energy",
    popularArtists: ["Fleetwood Mac", "Queen", "Led Zeppelin", "Nirvana", "Radiohead", "Foo Fighters"],
    sceneArtists: ["Khruangbin", "King Gizzard & The Lizard Wizard", "Queens of the Stone Age", "Turnstile", "IDLES", "The Black Keys"],
    playlistQuery: { anthems: "rock classics essentials", scene: "modern psych garage rock", underground: "garage punk psych rock underground" },
    scQuery: "garage psych rock",
    setQuery: "rock kexp full performance",
    adjacent: ["Indie", "Metal", "Country", "Jazz"],
    subgenres: [
      { id: "psych-rock", label: "Psych Rock", bpm: "95–135 BPM", vibe: "Phased guitars, hypnotic grooves, kaleidoscopic jams", popularArtists: ["Tame Impala", "Pink Floyd", "The Doors", "Jimi Hendrix", "MGMT"], sceneArtists: ["King Gizzard & The Lizard Wizard", "Khruangbin", "Kikagaku Moyo", "Pond", "Unknown Mortal Orchestra"], playlistQuery: { anthems: "psychedelic rock classics", scene: "modern psych rock", underground: "neo psych garage" }, scQuery: "psychedelic rock" },
      { id: "garage-punk", label: "Garage & Punk", bpm: "130–175 BPM", vibe: "Raw amps, urgent drums, basement show sweat", popularArtists: ["The Strokes", "Green Day", "Blink-182", "The White Stripes", "The Clash"], sceneArtists: ["Turnstile", "IDLES", "Amyl and the Sniffers", "Viagra Boys", "Ty Segall"], playlistQuery: { anthems: "punk garage rock classics", scene: "modern garage punk", underground: "diy garage punk" }, scQuery: "garage punk" },
      { id: "alt-rock", label: "Alt-Rock", bpm: "95–130 BPM", vibe: "Heavy hooks, dynamic shifts, 90s grit to modern edge", popularArtists: ["Radiohead", "Nirvana", "Red Hot Chili Peppers", "Pearl Jam", "Muse"], sceneArtists: ["Nothing But Thieves", "Wet Leg", "Wolf Alice", "Highly Suspect", "Royal Blood"], playlistQuery: { anthems: "alternative rock hits", scene: "modern alternative rock", underground: "alt rock grunge revival" }, scQuery: "alternative rock" },
      { id: "classic-rock", label: "Classic & Blues", bpm: "85–130 BPM", vibe: "Timeless solos, analog warmth, arena anthems", popularArtists: ["Led Zeppelin", "Fleetwood Mac", "AC/DC", "Rolling Stones", "Dire Straits"], sceneArtists: ["Marcus King", "Gary Clark Jr.", "Rival Sons", "Greta Van Fleet", "Tedeschi Trucks Band"], playlistQuery: { anthems: "classic rock essentials", scene: "modern blues rock", underground: "blues rock jam" }, scQuery: "blues rock" },
    ],
  },
  "R&B": {
    id: "R&B",
    bpm: "65–110 BPM",
    vibe: "Silk harmonies, nocturnal 808s, neo-soul pocket",
    popularArtists: ["SZA", "Frank Ocean", "The Weeknd", "Brent Faiyaz", "Daniel Caesar", "Summer Walker"],
    sceneArtists: ["Sampha", "Cleo Sol", "Steve Lacy", "Kaytranada", "Kelela", "SiR"],
    playlistQuery: { anthems: "r&b hits essentials", scene: "alt r&b soulection neo soul", underground: "alt rnb soundcloud soulection" },
    scQuery: "rnb soulection edit",
    setQuery: "r&b colors show tiny desk",
    adjacent: ["Hip-Hop", "House", "Jazz", "Pop"],
    subgenres: [
      { id: "alt-rnb", label: "Alt R&B", bpm: "70–105 BPM", vibe: "Moody synths, atmospheric drums, late-night vulnerability", popularArtists: ["Frank Ocean", "SZA", "Brent Faiyaz", "Bryson Tiller", "6LACK"], sceneArtists: ["Sampha", "Kelela", "blood orange", "Snoho Aalegra", "Omar Apollo"], playlistQuery: { anthems: "alt r&b essentials", scene: "colors show alt r&b", underground: "alt rnb emerging" }, scQuery: "alt rnb" },
      { id: "neo-soul", label: "Neo-Soul", bpm: "72–96 BPM", vibe: "Rhodes keys, swung Dilla drums, rich vocal pocket", popularArtists: ["Erykah Badu", "D'Angelo", "Lauryn Hill", "Alicia Keys", "Anderson .Paak"], sceneArtists: ["Cleo Sol", "HIATUS KAIYOTE", "SAULT", "Yebba", "Moonchild"], playlistQuery: { anthems: "neo soul classics", scene: "modern neo soul", underground: "neo soul groove" }, scQuery: "neo soul" },
      { id: "uk-rnb", label: "UK R&B", bpm: "80–115 BPM", vibe: "London warmth, smooth two-step bounce, garage swing", popularArtists: ["Jorja Smith", "Ella Mai", "RAYE", "Mahalia", "Craig David"], sceneArtists: ["Cleo Sol", "Sault", "Olivia Dean", "Pip Millett", "ENNY"], playlistQuery: { anthems: "uk r&b hits", scene: "uk soul r&b", underground: "uk rnb emerging" }, scQuery: "uk rnb" },
      { id: "future-beats", label: "Future Beats", bpm: "90–120 BPM", vibe: "Glassy chords, bouncy flips, Soulection-style groove edits", popularArtists: ["Kaytranada", "GoldLink", "Anderson .Paak", "Channel Tres", "Disclosure"], sceneArtists: ["Monte Booker", "Sango", "J Dilla", "Masego", "FKJ"], playlistQuery: { anthems: "kaytranada future beats", scene: "soulection beats", underground: "rnb flip future beats" }, scQuery: "soulection edit" },
    ],
  },
  Jazz: {
    id: "Jazz",
    bpm: "70–180 BPM",
    vibe: "Warm horns, modal grooves, and the new London & Tokyo scenes",
    popularArtists: ["Miles Davis", "John Coltrane", "Bill Evans", "Chet Baker", "Nina Simone", "Herbie Hancock"],
    sceneArtists: ["Yussef Dayes", "Kamasi Washington", "BADBADNOTGOOD", "Ezra Collective", "Alfa Mist", "Nubya Garcia"],
    playlistQuery: { anthems: "jazz classics essentials", scene: "london uk jazz nu jazz", underground: "spiritual modal jazz underground" },
    scQuery: "nu jazz broken beat",
    setQuery: "jazz tiny desk boiler room live",
    adjacent: ["R&B", "Classical", "Indie", "Electronic"],
    subgenres: [
      { id: "nu-jazz", label: "UK & Nu-Jazz", bpm: "95–135 BPM", vibe: "Afrobeat horns, broken-beat drums, electric keys", popularArtists: ["Kamasi Washington", "BADBADNOTGOOD", "Robert Glasper", "Snarky Puppy", "GoGo Penguin"], sceneArtists: ["Yussef Dayes", "Ezra Collective", "Alfa Mist", "Nubya Garcia", "Kamaal Williams"], playlistQuery: { anthems: "modern nu jazz", scene: "london jazz explosion", underground: "broken beat nu jazz" }, scQuery: "broken beat nu jazz" },
      { id: "hard-bop", label: "Classic & Bop", bpm: "110–190 BPM", vibe: "Swinging ride cymbals, blistering solos, Blue Note smoke", popularArtists: ["Miles Davis", "John Coltrane", "Art Blakey", "Sonny Rollins", "Thelonious Monk"], sceneArtists: ["Christian McBride", "Brad Mehldau", "Joshua Redman", "Ambrose Akinmusire", "Immanuel Wilkins"], playlistQuery: { anthems: "blue note jazz classics", scene: "modern acoustic jazz", underground: "rare modal jazz" }, scQuery: "modal jazz" },
      { id: "jazz-funk", label: "Jazz-Funk", bpm: "95–120 BPM", vibe: "Slapped bass, clavinet, head-nodding 70s fusion", popularArtists: ["Herbie Hancock", "Roy Ayers", "Weather Report", "George Benson", "Donald Byrd"], sceneArtists: ["Casiopea", "Domi & JD Beck", "Thundercat", "Masayoshi Takanaka", "The Fearless Flyers"], playlistQuery: { anthems: "jazz funk classics", scene: "japanese jazz fusion", underground: "rare groove jazz funk" }, scQuery: "jazz funk" },
      { id: "ambient-jazz", label: "Ambient Jazz", bpm: "65–100 BPM", vibe: "Reverberant saxophone, sparse piano, quiet midnight rooms", popularArtists: ["Bill Evans", "Chet Baker", "Nala Sinephro", "Floating Points", "Pharoah Sanders"], sceneArtists: ["Alabaster DePlume", "Sam Gendel", "Matthew Halsall", "Sven Wunder", "Carlos Niño"], playlistQuery: { anthems: "late night quiet jazz", scene: "spiritual ambient jazz", underground: "ecm ambient jazz" }, scQuery: "ambient jazz" },
    ],
  },
  Classical: {
    id: "Classical",
    vibe: "Orchestral drama, minimalist piano, and modern film scores",
    popularArtists: ["Ludovico Einaudi", "Wolfgang Amadeus Mozart", "Frédéric Chopin", "Claude Debussy", "Johann Sebastian Bach"],
    sceneArtists: ["Max Richter", "Nils Frahm", "Ólafur Arnalds", "Joe Hisaishi", "Ryuichi Sakamoto", "Hania Rani"],
    playlistQuery: { anthems: "classical essentials masterpieces", scene: "neoclassical felt piano", underground: "modern minimalist ambient classical" },
    scQuery: "modern classical piano",
    adjacent: ["Jazz", "Indie", "Electronic"],
    subgenres: [
      { id: "neoclassical", label: "Neoclassical", vibe: "Felt piano, sweeping strings, quiet emotional weight", popularArtists: ["Ludovico Einaudi", "Max Richter", "Ólafur Arnalds", "Yiruma", "Nils Frahm"], sceneArtists: ["Hania Rani", "Joep Beving", "Fabrizio Paterlini", "Lubomyr Melnyk", "Lambert"], playlistQuery: { anthems: "neoclassical piano hits", scene: "felt piano nils frahm", underground: "minimalist ambient piano" }, scQuery: "felt piano" },
      { id: "film-scores", label: "Film Scores", vibe: "Cinematic brass, soaring themes, widescreen storytelling", popularArtists: ["Hans Zimmer", "John Williams", "Joe Hisaishi", "Ennio Morricone", "Howard Shore"], sceneArtists: ["Jóhann Jóhannsson", "Trent Reznor & Atticus Ross", "Nicholas Britell", "Colin Stetson", "Hildur Guðnadóttir"], playlistQuery: { anthems: "best film scores cinema", scene: "contemporary film scores", underground: "ambient soundtrack strings" }, scQuery: "cinematic orchestral" },
      { id: "romantic", label: "Romantic & Piano", vibe: "Expressive nocturnes, solo piano, sweeping symphonies", popularArtists: ["Frédéric Chopin", "Claude Debussy", "Sergei Rachmaninoff", "Pyotr Ilyich Tchaikovsky", "Erik Satie"], sceneArtists: ["Vikingur Ólafsson", "Seong-Jin Cho", "Daniil Trifonov", "Martha Argerich", "Yuja Wang"], playlistQuery: { anthems: "romantic piano classical", scene: "solo piano classical recital", underground: "impressionist piano" }, scQuery: "piano nocturne" },
      { id: "baroque", label: "Baroque & Chamber", vibe: "Harpsichord precision, cello suites, polyphonic clarity", popularArtists: ["Johann Sebastian Bach", "Antonio Vivaldi", "George Frideric Handel", "Yo-Yo Ma"], sceneArtists: ["Max Richter", "Jean Rondeau", "Rachel Podger", "Attacca Quartet"], playlistQuery: { anthems: "baroque classical essentials", scene: "string quartet chamber", underground: "solo cello suite" }, scQuery: "chamber strings" },
    ],
  },
  "K-Pop": {
    id: "K-Pop",
    bpm: "100–135 BPM",
    vibe: "Razor-sharp choreography beats, sleek R&B b-sides, Seoul underground",
    popularArtists: ["NewJeans", "BTS", "BLACKPINK", "aespa", "Stray Kids", "LE SSERAFIM"],
    sceneArtists: ["DEAN", "DPR LIVE", "Crush", "BIBI", "LeeHi", "Colde"],
    playlistQuery: { anthems: "k-pop top hits", scene: "k-rnb k-hip hop essentials", underground: "korean indie hongdae underground" },
    scQuery: "krnb seoul",
    adjacent: ["Pop", "R&B", "Hip-Hop", "Electronic"],
    subgenres: [
      { id: "girl-crush", label: "Pop & UKG-Pop", bpm: "118–136 BPM", vibe: "Y2K breakbeats, glossy harmonies, jersey club rhythms", popularArtists: ["NewJeans", "aespa", "LE SSERAFIM", "IVE", "TWICE"], sceneArtists: ["KISS OF LIFE", "tripleS", "XG", "ARTMS", "STAYC"], playlistQuery: { anthems: "k-pop girl groups hits", scene: "k-pop b-sides ukg", underground: "kpop remix flip" }, scQuery: "kpop edit" },
      { id: "krnb", label: "K-R&B & K-Hip-Hop", bpm: "75–120 BPM", vibe: "Seoul late-night R&B, smooth autotune, melodic rap", popularArtists: ["DEAN", "Crush", "ZICO", "Jay Park", "Heize"], sceneArtists: ["DPR LIVE", "Colde", "pH-1", "Yerin Baek", "GSoul"], playlistQuery: { anthems: "k-rnb hits", scene: "aomg h1ghr music k-rnb", underground: "korean rnb soundcloud" }, scQuery: "krnb" },
      { id: "k-indie", label: "K-Indie & Band", bpm: "85–130 BPM", vibe: "Dreamy Hongdae guitars, soft synths, warm vocals", popularArtists: ["wave to earth", "HYUKOH", "The Black Skirts", "DAY6", "SE SO NEON"], sceneArtists: ["Silica Gel", "SURL", "JANNABI", "ADOY", "Dosii"], playlistQuery: { anthems: "korean indie hits", scene: "korean indie band", underground: "hongdae indie" }, scQuery: "korean indie" },
      { id: "boys", label: "Boy Groups & Performance", bpm: "110–145 BPM", vibe: "Hard-hitting brass & 808 drops, stadium anthems", popularArtists: ["BTS", "Stray Kids", "SEVENTEEN", "ENHYPEN", "TOMORROW X TOGETHER"], sceneArtists: ["ATEEZ", "NCT 127", "RIIZE", "ZEROBASEONE", "P1Harmony"], playlistQuery: { anthems: "k-pop boy groups hits", scene: "k-pop boy group b-sides", underground: "kpop dance remix" }, scQuery: "kpop dance" },
    ],
  },
  Country: {
    id: "Country",
    bpm: "75–130 BPM",
    vibe: "Pedal steel, storytelling acoustic grit, and modern Americana",
    popularArtists: ["Morgan Wallen", "Zach Bryan", "Luke Combs", "Chris Stapleton", "Johnny Cash", "Dolly Parton"],
    sceneArtists: ["Tyler Childers", "Sierra Ferrell", "Sturgill Simpson", "Turnpike Troubadours", "Charley Crockett", "Billy Strings"],
    playlistQuery: { anthems: "country hits classics", scene: "alt country americana red dirt", underground: "appalachian folk bluegrass sessions" },
    scQuery: "americana folk",
    adjacent: ["Rock", "Indie", "Pop"],
    subgenres: [
      { id: "alt-country", label: "Alt-Country & Folk", bpm: "80–115 BPM", vibe: "Weathered acoustics, fiddle, Appalachian storytelling", popularArtists: ["Zach Bryan", "Chris Stapleton", "Tyler Childers", "Noah Kahan", "Jason Isbell"], sceneArtists: ["Charley Crockett", "Sierra Ferrell", "Turnpike Troubadours", "Wyatt Flores", "49 Winchester"], playlistQuery: { anthems: "alt country essentials", scene: "red dirt country americana", underground: "indie folk americana" }, scQuery: "indie folk" },
      { id: "outlaw", label: "90s & Outlaw", bpm: "85–125 BPM", vibe: "Honky-tonk twang, classic telecaster, whiskey bar anthems", popularArtists: ["Johnny Cash", "George Strait", "Willie Nelson", "Alan Jackson", "Waylon Jennings"], sceneArtists: ["Sturgill Simpson", "Cody Jinks", "Colter Wall", "Orville Peck", "Paul Cauthen"], playlistQuery: { anthems: "90s country outlaw classics", scene: "modern outlaw country", underground: "honky tonk western" }, scQuery: "country acoustic" },
      { id: "bluegrass", label: "Bluegrass", bpm: "110–160 BPM", vibe: "Lightning banjo picking, upright bass, high lonesome harmony", popularArtists: ["Billy Strings", "Alison Krauss", "Ricky Skaggs", "Earl Scruggs"], sceneArtists: ["Molly Tuttle", "Punch Brothers", "Watchhouse", "Trampled by Turtles", "Nickel Creek"], playlistQuery: { anthems: "bluegrass classics", scene: "progressive bluegrass jam", underground: "bluegrass flatpicking" }, scQuery: "bluegrass" },
      { id: "country-pop", label: "Country Pop", bpm: "95–128 BPM", vibe: "Arena hooks, crossover bounce, summer singalongs", popularArtists: ["Taylor Swift", "Kacey Musgraves", "Shania Twain", "Kelsea Ballerini", "Keith Urban"], sceneArtists: ["Lainey Wilson", "Megan Moroney", "Bailey Zimmerman", "Hailey Whitters"], playlistQuery: { anthems: "country pop hits", scene: "modern country crossover", underground: "acoustic country" }, scQuery: "country" },
    ],
  },
  Metal: {
    id: "Metal",
    bpm: "110–210 BPM",
    vibe: "Crushing riffs, double-kick fury, and atmospheric heaviness",
    popularArtists: ["Metallica", "Slipknot", "System Of A Down", "Deftones", "Black Sabbath", "Iron Maiden"],
    sceneArtists: ["Gojira", "Tool", "Bring Me The Horizon", "Spiritbox", "Sleep Token", "Knocked Loose"],
    playlistQuery: { anthems: "metal classics essentials", scene: "modern metalcore progressive metal", underground: "doom sludge blackgaze underground" },
    scQuery: "doom metal",
    adjacent: ["Rock", "Electronic", "Indie"],
    subgenres: [
      { id: "metalcore", label: "Modern Metalcore", bpm: "130–170 BPM", vibe: "Djent breakdowns, soaring choruses, crisp modern punch", popularArtists: ["Bring Me The Horizon", "Architects", "Bad Omens", "A Day To Remember"], sceneArtists: ["Spiritbox", "Knocked Loose", "Loathe", "Currents", "Invent Animate"], playlistQuery: { anthems: "metalcore essentials", scene: "progressive metalcore djent", underground: "underground metalcore" }, scQuery: "metalcore" },
      { id: "nu-metal", label: "Nu & Alt-Metal", bpm: "95–145 BPM", vibe: "Drop-tuned bounce, shoegaze-meets-riff heaviness", popularArtists: ["Deftones", "System Of A Down", "Korn", "Linkin Park", "Rage Against the Machine"], sceneArtists: ["Loathe", "Superheaven", "Code Orange", "Vein.fm", "Static Dress"], playlistQuery: { anthems: "nu metal classics", scene: "modern alt metal", underground: "nugaze heavy shoegaze" }, scQuery: "alt metal" },
      { id: "doom", label: "Doom & Stoner", bpm: "60–105 BPM", vibe: "Glacial fuzz riffs, mammoth slow weight, ritual atmosphere", popularArtists: ["Black Sabbath", "Sleep", "Electric Wizard", "Type O Negative"], sceneArtists: ["Monolord", "Windhand", "Uncle Acid & the Deadbeats", "Russian Circles", "Elder"], playlistQuery: { anthems: "stoner doom classics", scene: "post metal stoner rock", underground: "doom sludge metal" }, scQuery: "doom sludge" },
      { id: "prog", label: "Prog & Thrash", bpm: "130–200 BPM", vibe: "Odd-time precision, technical solos, relentless speed", popularArtists: ["Tool", "Metallica", "Megadeth", "Slayer", "Mastodon"], sceneArtists: ["Gojira", "Meshuggah", "Opeth", "Polyphia", "Animals as Leaders"], playlistQuery: { anthems: "thrash prog metal classics", scene: "technical progressive metal", underground: "instrumental djent prog" }, scQuery: "prog metal" },
    ],
  },
  Latin: {
    id: "Latin",
    bpm: "90–135 BPM",
    vibe: "Dembow knock, sunlit salsa horns, corridos tumbados, and perreo",
    popularArtists: ["Bad Bunny", "KAROL G", "Feid", "Rauw Alejandro", "Peso Pluma", "J Balvin"],
    sceneArtists: ["Young Miko", "Mora", "Tainy", "Natanael Cano", "Arca", "HUGEL"],
    playlistQuery: { anthems: "latin reggaeton top hits", scene: "corridos tumbados latin club perreo", underground: "neoperreo latin club baile funk" },
    scQuery: "latin club perreo",
    adjacent: ["House", "Pop", "Hip-Hop", "R&B"],
    subgenres: [
      { id: "reggaeton", label: "Reggaeton & Perreo", bpm: "92–100 BPM", vibe: "Heavy dembow kick-snare, bassline bounce, club heat", popularArtists: ["Bad Bunny", "Rauw Alejandro", "Feid", "KAROL G", "Daddy Yankee"], sceneArtists: ["Tainy", "Mora", "Young Miko", "Alvaro Diaz", "Rainao"], playlistQuery: { anthems: "reggaeton hits", scene: "perreo latin urban", underground: "neoperreo underground" }, scQuery: "reggaeton" },
      { id: "corridos", label: "Música Mexicana", bpm: "100–135 BPM", vibe: "Twelve-string requinto guitars, tuba bass, modern corridos", popularArtists: ["Peso Pluma", "Fuerza Regida", "Junior H", "Grupo Frontera"], sceneArtists: ["Natanael Cano", "Oscar Maydon", "Tito Double P", "Xavi", "Gabito Ballesteros"], playlistQuery: { anthems: "corridos tumbados hits", scene: "musica mexicana sierreño", underground: "corridos acusticos" }, scQuery: "corridos" },
      { id: "latin-house", label: "Latin Club & Tech", bpm: "124–134 BPM", vibe: "Raptor house, tribal percussions, dembow-meets-4x4 club cuts", popularArtists: ["HUGEL", "Gordo", "Vintage Culture", "Deorro"], sceneArtists: ["Victor Lou", "Tom & Collins", "Aaron Sevilla", "Tayhana", "Dinamarca"], playlistQuery: { anthems: "latin tech house", scene: "guaracha latin club", underground: "neoperreo raptor house" }, scQuery: "guaracha latin house" },
      { id: "bossa-samba", label: "Salsa, Baile & Bossa", bpm: "85–135 BPM", vibe: "Brazilian funk swing, classic brass, warm nylon chords", popularArtists: ["Anitta", "João Gilberto", "Willie Colón", "Marc Anthony", "Antônio Carlos Jobim"], sceneArtists: ["MC Kevin o Chris", "Ludmilla", "Tim Maia", "Marcos Valle", "DJ Mu540"], playlistQuery: { anthems: "salsa bossa nova classics", scene: "baile funk brasil hits", underground: "baile funk underground" }, scQuery: "baile funk" },
    ],
  },
};

export const profileFor = (id: string): GenreProfile | undefined => GENRE_PROFILES[id];

const leadKey = (t: Track) => (t.artists[0]?.name ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const foldName = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

const SPAM_RE = /\b(type\s*beat|sample\s*pack|loop\s*pack|drum\s*kit|free\s*download|buy\s*beats|promo\s*snippet|teaser|1\s*hour\s*loop|tutorial|how\s*to\s*make|ableton\s*project)\b/i;
const CHANNEL_NOISE_RE = /\b(various\s*artists?|unknown|boiler\s*room|cercle|houseum|slav|records?|recordings|music\s*channel|beats?|official\s*playlist|mixes|radio\s*show|premieres?|daily\s*duppy|colors)\b/i;
const SET_TITLE_RE = /\b(boiler\s*room|cercle|h[öo]r|lot\s*radio|kexp|tiny\s*desk|essential\s*mix|dj\s*set|live\s*set|full\s*set|vinyl\s*set|club\s*mix|b2b)\b/i;

/** Filters out SoundCloud/YouTube spam uploads (type beats, sample packs, tutorials). */
export const isSpamTrack = (t: Track): boolean => SPAM_RE.test(t.title);

/** Filters out channel/label accounts when building artist cards from uploads. */
export const isChannelNoise = (name: string): boolean => !name.trim() || CHANNEL_NOISE_RE.test(name);

/** True for genuine full-length DJ mixes, sets, or live studio sessions. */
export function isLiveSet(t: Track): boolean {
  if (SET_TITLE_RE.test(t.title)) return true;
  if (!t.duration) return false;
  const parts = t.duration.split(":").map(Number);
  const secs = parts.reduce((acc, n) => acc * 60 + (Number.isFinite(n) ? n : 0), 0);
  return secs >= 12 * 60;
}

/** Keeps unique tracks and limits repeats by the same lead artist for broader discovery. */
export function dedupeExploreTracks(tracks: Track[], maxPerArtist = 2): Track[] {
  const out: Track[] = [];
  const byArtist = new Map<string, number>();
  for (const t of tracks) {
    if (isSpamTrack(t)) continue;
    if (out.some((x) => sameSong(x, t))) continue;
    const k = leadKey(t);
    const seen = k ? byArtist.get(k) ?? 0 : 0;
    if (k && seen >= maxPerArtist) continue;
    if (k) byArtist.set(k, seen + 1);
    out.push(t);
  }
  return out;
}

/** Filters SoundCloud hits down to independent uploads with high like-to-play resonance. */
export function rankUnderground(hits: ScSearchHit[], maxPerArtist = 2): Track[] {
  const clean = hits.filter((h) => !isSpamTrack(h.track));
  const indie = clean.filter((h) => h.plays >= 300 && h.plays <= 450_000 && h.followers <= 150_000);
  const pool = indie.length >= 6 ? indie : clean;
  const scored = [...pool].sort((a, b) => {
    const score = (h: ScSearchHit) => (h.likes + 1) / Math.pow(h.plays + 500, 0.72);
    return score(b) - score(a);
  });
  return dedupeExploreTracks(
    scored.map((h) => h.track),
    maxPerArtist,
  );
}

/** Builds an artist discovery shelf from fetched artist objects and clean track credits. */
export function deriveExploreArtists(tracks: Track[], existing: ExploreArtist[] = [], limit = 16): ExploreArtist[] {
  const out: ExploreArtist[] = [];
  const seen = new Set<string>();
  const add = (a: ExploreArtist) => {
    const key = a.name.trim().toLowerCase();
    if (!key || seen.has(key) || isChannelNoise(a.name)) return;
    seen.add(key);
    out.push(a);
  };
  for (const a of existing) if (a.thumb) add(a);
  for (const t of tracks) {
    const lead = t.artists[0];
    if (!lead) continue;
    add({ id: lead.id ?? "", name: lead.name, thumb: t.thumb });
    if (out.length >= limit) break;
  }
  return out.slice(0, limit);
}

async function lookupArtists(names: string[]): Promise<ExploreArtist[]> {
  const got = await Promise.all(
    names.map(async (name): Promise<ExploreArtist | undefined> => {
      const target = foldName(name);
      const res = await searchKind(name, "artist").catch(() => [] as SearchArtist[]);
      return res.find((a) => foldName(a.name) === target) ?? res.find((a) => foldName(a.name).includes(target)) ?? res[0];
    }),
  );
  return got.filter((a): a is ExploreArtist => !!a);
}

async function unpackPlaylists(playlists: Album[], maxLists = 2): Promise<Track[]> {
  const cols = await Promise.all(playlists.slice(0, maxLists).map((p) => collection(p.id).catch(() => undefined)));
  const lists = cols.map((c) => (c?.tracks ?? []).filter((t) => !isSpamTrack(t) && !isLiveSet(t)));
  const out: Track[] = [];
  const maxLen = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < maxLen; i++) {
    for (const l of lists) if (l[i]) out.push(l[i]);
  }
  return out;
}

async function tracksForArtists(names: string[], perArtist = 2): Promise<Track[]> {
  const lists = await Promise.all(
    names.map(async (name) => {
      const target = foldName(name);
      const songs = await searchKind(name, "song").catch(() => [] as Track[]);
      return songs
        .filter((t) => !isSpamTrack(t) && !isLiveSet(t) && t.artists.some((a) => foldName(a.name) === target || foldName(a.name).includes(target)))
        .slice(0, perArtist);
    }),
  );
  const out: Track[] = [];
  for (let i = 0; i < perArtist; i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return out;
}

// One artist's songs in a genre or style ("Calvin Harris" in House): YouTube Music's songs for both words, kept to ones they're on.
export async function artistInGenre(name: string, style: string): Promise<Track[]> {
  const target = foldName(name);
  const songs = await searchKind(`${name} ${style}`, "song");
  return dedupeExploreTracks(songs.filter((t) => !isLiveSet(t) && t.artists.some((a) => foldName(a.name).includes(target))), 99);
}

const exploreCache = new Map<string, Promise<ExploreResult>>();
const exploreResolved = new Map<string, ExploreResult>();
const EXPLORE_TTL = 6 * 3600_000;
const exploreKey = (genreId: string, subgenreId: string | undefined, depth: Depth) => `explore:v3:${genreId}|${subgenreId ?? ""}|${depth}`;

function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    p.finally(() => clearTimeout(timer)),
    new Promise<T>((resolve) => {
      timer = setTimeout(() => resolve(fallback), ms);
    }),
  ]);
}

async function buildExplore(genreId: string, subgenreId: string | undefined, depth: Depth): Promise<ExploreResult> {
  const profile = profileFor(genreId);
  const sub = profile?.subgenres.find((s) => s.id === subgenreId);
  const src = sub ?? profile;
  const plQuery = src?.playlistQuery[depth] ?? `${genreId} ${depth === "anthems" ? "hits" : depth}`;
  const scQuery = src?.scQuery ?? genreId.toLowerCase();
  const setQuery = src?.setQuery;

  const playlistsP = withTimeout(searchKind(plQuery, "playlist").catch(() => [] as Album[]), 2400, [] as Album[]);
  const listTracksP = playlistsP.then((ps) => withTimeout(unpackPlaylists(ps, 1), 2200, [] as Track[]));

  if (depth === "anthems") {
    const seedNames = (src?.popularArtists ?? []).slice(0, 6);
    const [playlists, artists, seedTracks, listTracks] = await Promise.all([
      playlistsP,
      withTimeout(seedNames.length ? lookupArtists(seedNames.slice(0, 4)) : searchKind(sub ? sub.label : genreId, "artist").catch(() => [] as SearchArtist[]), 2400, [] as ExploreArtist[]),
      withTimeout(seedNames.length ? tracksForArtists(seedNames.slice(0, 3), 3) : Promise.resolve([] as Track[]), 2400, [] as Track[]),
      listTracksP,
    ]);
    const tracks = dedupeExploreTracks([...seedTracks, ...listTracks], 2).slice(0, 24);
    return {
      tracks,
      sets: [],
      playlists: playlists.slice(0, 12),
      artists: deriveExploreArtists(tracks, artists),
    };
  }

  if (depth === "scene") {
    const seedNames = (src?.sceneArtists ?? []).slice(0, 6);
    const [playlists, artists, seedTracks, ytSets, scHits, listTracks] = await Promise.all([
      playlistsP,
      withTimeout(seedNames.length ? lookupArtists(seedNames.slice(0, 4)) : searchKind(sub ? sub.label : genreId, "artist").catch(() => [] as SearchArtist[]), 2400, [] as ExploreArtist[]),
      withTimeout(seedNames.length ? tracksForArtists(seedNames.slice(0, 3), 2) : Promise.resolve([] as Track[]), 2400, [] as Track[]),
      setQuery ? withTimeout(searchYouTube(setQuery).catch(() => [] as Track[]), 2200, [] as Track[]) : Promise.resolve([] as Track[]),
      withTimeout(scSearchTracks(scQuery, 15).catch(() => [] as ScSearchHit[]), 2500, [] as ScSearchHit[]),
      listTracksP,
    ]);
    const scScene = scHits.filter((h) => !isSpamTrack(h.track) && h.plays >= 15_000).map((h) => h.track);
    const tracks = dedupeExploreTracks([...seedTracks, ...listTracks, ...scScene.slice(0, 6)], 2).slice(0, 24);
    const sets = dedupeExploreTracks(ytSets.filter(isLiveSet), 2).slice(0, 6);
    return {
      tracks,
      sets,
      playlists: playlists.slice(0, 12),
      artists: deriveExploreArtists(tracks, artists),
    };
  }

  // Underground: independent SoundCloud cuts + curated underground playlists + one-hop deeper similar artists.
  const seedNames = (src?.sceneArtists ?? src?.popularArtists ?? []).slice(0, 2);
  const seedArtistsP = withTimeout(seedNames.length ? lookupArtists(seedNames) : Promise.resolve([] as ExploreArtist[]), 2000, [] as ExploreArtist[]);
  const relatedGroupsP = seedArtistsP.then((sa) =>
    withTimeout(
      Promise.all(sa.map((a) => (a.id.startsWith("UC") ? ytArtist(a.id).then((r) => r.fans).catch(() => [] as SearchArtist[]) : Promise.resolve([] as SearchArtist[])))),
      2200,
      [] as SearchArtist[][],
    ),
  );

  const [scHits, playlists, seedArtists, ytSets, listTracks, relatedGroups] = await Promise.all([
    withTimeout(scSearchTracks(scQuery, 25).catch(() => [] as ScSearchHit[]), 2800, [] as ScSearchHit[]),
    playlistsP,
    seedArtistsP,
    setQuery ? withTimeout(searchYouTube(`${setQuery} underground`).catch(() => [] as Track[]), 2200, [] as Track[]) : Promise.resolve([] as Track[]),
    listTracksP,
    relatedGroupsP,
  ]);

  const scRanked = rankUnderground(scHits, 2);
  const tracks: Track[] = [];
  const maxLen = Math.max(scRanked.length, listTracks.length);
  for (let i = 0; i < maxLen; i++) {
    if (scRanked[i]) tracks.push(scRanked[i]);
    if (listTracks[i]) tracks.push(listTracks[i]);
  }
  const deduped = dedupeExploreTracks(tracks, 2).slice(0, 24);
  const sets = dedupeExploreTracks(ytSets.filter(isLiveSet), 2).slice(0, 6);

  const seedSet = new Set(seedNames.map(foldName));
  const deeperArtists = relatedGroups
    .flat()
    .filter((a) => !seedSet.has(foldName(a.name)));
  return {
    tracks: deduped,
    sets,
    playlists: playlists.slice(0, 10),
    artists: deriveExploreArtists(deduped, deeperArtists.length ? deeperArtists : seedArtists),
  };
}

function rememberExplore(key: string, data: ExploreResult) {
  exploreResolved.set(key, data);
  if (exploreResolved.size > 60) exploreResolved.delete(exploreResolved.keys().next().value!);
}

/** Returns already-loaded explore results synchronously for zero-flicker tab switching. */
export const peekExplore = (genreId: string, subgenreId: string | undefined, depth: Depth): ExploreResult | undefined =>
  exploreResolved.get(exploreKey(genreId, subgenreId, depth));

/** Loads curated tracks, sets, playlists, and artists for a genre + subgenre + depth tier. */
export function loadExplore(genreId: string, subgenreId: string | undefined, depth: Depth): Promise<ExploreResult> {
  const key = exploreKey(genreId, subgenreId, depth);
  const done = exploreResolved.get(key);
  if (done) return Promise.resolve(done);
  const hit = exploreCache.get(key);
  if (hit) return hit;

  const p = (async () => {
    if (typeof indexedDB !== "undefined") {
      const stored = await import("./store")
        .then(({ idbGet }) => idbGet<{ at: number; data: ExploreResult }>(key))
        .catch(() => undefined);
      if (stored?.data && Date.now() - stored.at < EXPLORE_TTL && stored.data.tracks.length > 0) {
        rememberExplore(key, stored.data);
        return stored.data;
      }
    }
    const data = await buildExplore(genreId, subgenreId, depth);
    rememberExplore(key, data);
    if (typeof indexedDB !== "undefined" && data.tracks.length > 0) {
      void import("./store")
        .then(({ idbPut }) => idbPut(key, { at: Date.now(), data }))
        .catch(() => {});
    }
    return data;
  })().catch((e) => {
    if (exploreCache.get(key) === p) exploreCache.delete(key);
    throw e;
  });

  exploreCache.set(key, p);
  if (exploreCache.size > 40) exploreCache.delete(exploreCache.keys().next().value!);
  return p;
}

/** Warms up sibling tabs/subgenres in the background so switching feels instant. */
export function prefetchExplore(genreId: string, subgenreId: string | undefined, depth: Depth): void {
  const key = exploreKey(genreId, subgenreId, depth);
  if (exploreResolved.has(key) || exploreCache.has(key)) return;
  void loadExplore(genreId, subgenreId, depth).catch(() => {});
}
