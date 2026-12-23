import type { Lang } from "../i18n";

export interface LandingCopy {
  pageTitle: string;
  sections: readonly [id: string, label: string][];
  nav: {
    openInBrowser: string;
    openApp: string;
    download: string;
    switchLanguage: string;
    themeAria: string;
    lightTheme: string;
    darkTheme: string;
    animationsAria: string;
    enableAnimations: string;
    reduceAnimations: string;
    animationsOffTitle: string;
    animationsOnTitle: string;
  };
  heroWords: readonly string[];
  heroAccent: string;
  heroLead: string;
  heroBold: string;
  get: {
    picks: Record<"mac" | "win" | "web", { name: string; label: string; kind: string; needs: string }>;
    downloadFor: (name: string) => string;
    openMixtape: string;
    choosePlatform: string;
    allReleases: string;
    almostThere: string;
    macInstructionsBefore: string;
    macInstructionsBold: string;
    macInstructionsAfter: string;
    winInstructionsBefore: string;
    winInstructionsBold1: string;
    winInstructionsMid: string;
    winInstructionsBold2: string;
    winInstructionsAfter: string;
  };
  showcaseTitle: string;
  showcaseSays: string;
  viewsAria: string;
  views: readonly { id: "lyrics" | "nowplaying" | "home" | "album" | "queue"; label: string; cap: string; alt: string }[];
  highlights: readonly { title: string; desc: string }[];
  live: {
    wordByWord: string;
    lineByLine: string;
    aboutThisSong: string;
    geniusNote: string;
    lrclibError: string;
    tryAgain: string;
    loadingLyrics: string;
    seek: string;
    prevLine: string;
    nextLine: string;
    pause: string;
    play: string;
  };
  importTitle: string;
  importSays: string;
  oneLibrary: string;
  sixSources: string;
  sourcesAria: string;
  sources: readonly { name: string; how: string }[];
  localFlacTag: string;
  whyTitle: string;
  whySays: string;
  compareWith: string;
  rivals: readonly [spotifyFree: string, paidApps: string, otherClients: string];
  compare: readonly [feature: string, mixtape: string, spotifyFree: string, paidApps: string, otherClients: string][];
  featuresTitle: string;
  featuresSays: string;
  editor: {
    title: string;
    says: string;
    presetsAria: string;
    playAria: string;
    pauseAria: string;
    speedLabel: string;
    pitchLabel: string;
    reverbLabel: string;
    bassLabel: string;
    muffleLabel: string;
    presetsHead: string;
    speedPitch: string;
    spaceTone: string;
    follows: string;
    hear: string;
    yours: string;
    start: string;
    end: string;
    seek: string;
    st: string;
    presets: readonly string[];
    highlights: readonly [title: string, desc: string][];
  };
  madeForYou: string;
  newEveryMonday: string;
  mixes: readonly { title: string; about: string }[];
  jamTitle: string;
  jamSays: string;
  jamListening: string;
  jamPauseAria: string;
  jamPlayAria: string;
  jam: Record<"host" | "by" | "code" | "queue" | "prev" | "next", string>;
  wrappedTitle: string;
  wrappedSays: string;
  timeframeAria: string;
  listened: string;
  spans: Record<"7d" | "90d" | "All", { label: string; hours: string }>;
  genres: { hipHop: string; germanRap: string; ukRap: string; rnb: string };
  diaryTitle: string;
  diarySays: string;
  today: string;
  yesterday: string;
  builtin: readonly [title: string, desc: string][];
  profilesTitle: string;
  profilesSays: string;
  profileAlt: string;
  notes: readonly [title: string, desc: string][];
  playlistsTitle: string;
  playlistsSays: string;
  publicPlaylist: string;
  playlistMeta: string;
  saveToLibrary: string;
  savedToLibrary: string;
  yourProfileTitle: string;
  yourProfileSays: string;
  publicPlaylistsCount: string;
  jamInvitesTitle: string;
  jamInvitesSays: string;
  jamCode: string;
  copyJamLink: string;
  copy: string;
  copied: string;
  lyricCardsTitle: string;
  lyricCardsSays: string;
  lyricCardPresetAria: string;
  faqTitle: string;
  faqPromptBefore: string;
  faqJoinDiscord: string;
  faqOr: string;
  faqAskGithub: string;
  faqPromptAfter: string;
  faq: readonly [q: string, a: string][];
  ctaTitle: string;
  ctaSays: string;
  macDmg: string;
  winExe: string;
  footerPrivacy: string;
  footerTerms: string;
  footerAllDownloads: string;
  consent: {
    aria: string;
    body: string;
    privacy: string;
    decline: string;
    allow: string;
    footerTrigger: string;
  };
}

export const LANDING: Record<Lang, LandingCopy> = {
  en: {
    pageTitle: "Mixtape — Free music player, syllable-synced lyrics & song editor",
    sections: [["lyrics", "Lyrics"], ["import", "All in one"], ["editor", "Editor"], ["why", "Why switch"], ["features", "Features"], ["profiles", "Profiles"], ["faq", "FAQ"]],
    nav: {
      openInBrowser: "Open in browser",
      openApp: "Open app",
      download: "Download",
      switchLanguage: "Switch language",
      themeAria: "Theme",
      lightTheme: "Light theme",
      darkTheme: "Dark theme",
      animationsAria: "Animations",
      enableAnimations: "Enable animations",
      reduceAnimations: "Reduce animations",
      animationsOffTitle: "Animations off — click to turn on",
      animationsOnTitle: "Animations on — click to reduce",
    },
    heroWords: ["All", "your", "music."],
    heroAccent: "Free.",
    heroLead: "Your playlists from anywhere, lyrics timed to the syllable, and a profile that’s actually yours.",
    heroBold: "No ads, ever.",
    get: {
      picks: {
        mac: { name: "macOS", label: "macOS (Universal)", kind: ".dmg", needs: "macOS 10.15+, Apple silicon and Intel" },
        win: { name: "Windows", label: "Windows (64-bit)", kind: ".exe", needs: "Windows 10 or 11, 64-bit" },
        web: { name: "Web", label: "Web browser", kind: "instant", needs: "Works in any browser" },
      },
      downloadFor: (name) => `Download for ${name}`,
      openMixtape: "Open Mixtape",
      choosePlatform: "Choose platform",
      allReleases: "All releases",
      almostThere: "Almost there.",
      macInstructionsBefore: "Open the file and drag Mixtape to Applications. The first time, go to System Settings → Privacy & Security and choose ",
      macInstructionsBold: "Open Anyway",
      macInstructionsAfter: ".",
      winInstructionsBefore: "Open the file. If Windows warns you, choose ",
      winInstructionsBold1: "More info",
      winInstructionsMid: ", then ",
      winInstructionsBold2: "Run anyway",
      winInstructionsAfter: ".",
    },
    showcaseTitle: "Synced to the syllable.",
    showcaseSays: "Word-by-word lyrics with held-note motion, translations, and Genius notes built in.",
    viewsAria: "Mixtape views",
    views: [
      { id: "lyrics", label: "Lyrics", cap: "Word-by-word lyrics, live right now", alt: "Mixtape Lyrics view: Word-by-word lyrics, live right now" },
      { id: "nowplaying", label: "Now Playing", cap: "Vinyl sleeve and waveform scrubber", alt: "Mixtape Now Playing view: Vinyl sleeve and waveform scrubber" },
      { id: "home", label: "Home", cap: "Library, mixes, and quick shuffle", alt: "Mixtape Home view: Library, mixes, and quick shuffle" },
      { id: "album", label: "Albums", cap: "Artwork-tinted album views", alt: "Mixtape Albums view: Artwork-tinted album views" },
      { id: "queue", label: "Up Next", cap: "Slide-out queue, anywhere", alt: "Mixtape Up Next view: Slide-out queue, anywhere" },
    ],
    highlights: [
      { title: "4-source engine", desc: "Pulls from Apple Music, LRCLIB, NetEase, and embedded file tags." },
      { title: "Held-note physics", desc: "Sustained notes swell and glow letter by letter as they’re sung." },
      { title: "Genius and translations", desc: "Song notes, romanisation, and live translations built right in." },
    ],
    live: {
      wordByWord: "Word-by-word",
      lineByLine: "Line-by-line",
      aboutThisSong: "About this song",
      geniusNote: "From Blonde (2016) — sparse guitar with Austin Feinstein and Yung Lean on summer nostalgia.",
      lrclibError: "Couldn’t reach LRCLIB right now.",
      tryAgain: "Try again",
      loadingLyrics: "Loading lyrics",
      seek: "Seek",
      prevLine: "Previous line",
      nextLine: "Next line",
      pause: "Pause",
      play: "Play",
    },
    importTitle: "All your music, one place.",
    importSays: "Bring playlists from 5 services or your own files. Everything plays together.",
    oneLibrary: "One library",
    sixSources: "6 sources, one queue",
    sourcesAria: "Bring your music from",
    sources: [
      { name: "Spotify", how: "Link or data export" },
      { name: "Apple Music", how: "Music app export" },
      { name: "YouTube Music", how: "Sign in or link" },
      { name: "Deezer", how: "Link or CSV" },
      { name: "SoundCloud", how: "Paste a link" },
      { name: "Your files", how: "Drag in a folder" },
    ],
    localFlacTag: "Local FLAC",
    whyTitle: "Everyone else has a catch.",
    whySays: "Ads, a monthly bill, or an app only its developer could love.",
    compareWith: "Compare with",
    rivals: ["Spotify Free", "Paid apps", "Other music clients"],
    compare: [
      ["Slowed, reverb and 8D editor", "Built in", "No", "No", "Speed, if you’re lucky"],
      ["Lyrics", "To the syllable", "Line by line", "By the word, in some", "Line by line, usually"],
      ["YouTube, SoundCloud and your files in one queue", "Yes", "No", "No", "Find a plugin first"],
      ["A profile you design", "Yes", "Photo and a name", "Photo and a name", "What profile?"],
      ["Unlimited songs and skips", "Yes", "Not on phones", "Yes", "Yes"],
      ["Ads", "Never", "Plenty", "None", "None, usually"],
      ["Looks", "Like this page", "Nice, between ads", "Nice", "Like a spreadsheet"],
      ["Price", "Free", "Free, plus the ads", "Every month, forever", "Free, and it shows"],
    ],
    featuresTitle: "Everything you’d miss, built in.",
    featuresSays: "Daily mixes, live Jams, stats any day, and your full play history.",
    editor: {
      title: "Edit any song.",
      says: "Slowed + reverb, nightcore, 8D, pitch and trim — built right into the player.",
      presetsAria: "Song editor presets",
      playAria: "Play edit preview",
      pauseAria: "Pause edit preview",
      speedLabel: "Speed",
      pitchLabel: "Pitch",
      reverbLabel: "Reverb",
      bassLabel: "Bass",
      muffleLabel: "Muffle",
      presetsHead: "Presets",
      speedPitch: "Speed & Pitch",
      spaceTone: "Space & Tone",
      follows: "Follows speed",
      hear: "Hear Original",
      yours: "Your edit",
      start: "Start",
      end: "End",
      seek: "Position",
      st: "st",
      presets: ["Original", "Slowed + Reverb", "Nightcore", "8D Audio", "Bass Boosted", "Daycore"],
      highlights: [
        ["Instant A/B", "Flip between your edit and the original with one key."],
        ["Lyrics stay synced", "Word timing stretches and shifts to match your edit."],
        ["Saved as a recipe", "Renders locally and syncs your edits across devices."],
      ],
    },
    madeForYou: "Made for you",
    newEveryMonday: "New every Monday",
    mixes: [
      { title: "Daily Mix 1", about: "Chase Atlantic, The Weeknd and more" },
      { title: "Daily Mix 2", about: "Drake, Post Malone, Travis Scott" },
      { title: "Daily Mix 3", about: "Pashanim and more German Rap" },
      { title: "Daily Mix 4", about: "Dave, Central Cee, AJ Tracey" },
      { title: "Release Radar", about: "New from the artists you play" },
      { title: "On Repeat", about: "The songs you can’t stop playing" },
    ],
    jamTitle: "Jam together",
    jamSays: "Listen in sync with friends, from anywhere.",
    jamListening: "3 listening",
    jamPauseAria: "Pause Jam preview",
    jamPlayAria: "Play Jam preview",
    jam: { host: "You’re the host", by: "Added by {name}", code: "Room code", queue: "Shared queue", prev: "Previous song", next: "Next song" },
    wrappedTitle: "Wrapped, any day",
    wrappedSays: "Live top artists and genres. Not just December.",
    timeframeAria: "Timeframe",
    listened: "listened",
    spans: { "7d": { label: "7d", hours: "14h" }, "90d": { label: "90d", hours: "142h" }, All: { label: "All", hours: "816h" } },
    genres: { hipHop: "Hip Hop", germanRap: "German Rap", ukRap: "UK Rap", rnb: "R&B" },
    diaryTitle: "A diary of every play",
    diarySays: "Every song you play, with Spotify and Last.fm history imported.",
    today: "Today",
    yesterday: "Yesterday",
    builtin: [
      ["Offline downloads", "Save songs for flights and commutes."],
      ["10-band EQ and speed", "EQ curves, speed, and sleep timer."],
      ["Mini and menu bar", "Floating player and Mac menu bar."],
      ["Discord and Last.fm", "Rich Presence and auto scrobbling."],
      ["Local files", "Covers and tags filled in for you."],
      ["Multi-select", "⌘-click, shift-click, and drag to sweep."],
    ],
    profilesTitle: "Make it yours. Share it anywhere.",
    profilesSays: "Custom banner, badges, draggable widgets, and short links anyone can play in a browser.",
    profileAlt: "A Mixtape profile: a painted banner, a round photo, the name in gradient letters, a profile song, badges, and cards for listening time, top artists and recent plays",
    notes: [
      ["Your banner", "Any art or photo behind your header."],
      ["Profile song", "Pin a track beside your name."],
      ["Badges", "Listening badges and top genres."],
      ["Widgets you arrange", "Drag your clock, artists, and recents."],
    ],
    playlistsTitle: "Playlists",
    playlistsSays: "Opens on the web, ready to play and save.",
    publicPlaylist: "Public playlist",
    playlistMeta: "mikey · 4 songs",
    saveToLibrary: "+ Save to my library",
    savedToLibrary: "Saved to your library",
    yourProfileTitle: "Your profile",
    yourProfileSays: "One short link for your bio or group chat.",
    publicPlaylistsCount: "3 public playlists",
    jamInvitesTitle: "Jam invites",
    jamInvitesSays: "Join by link, 6-letter code, or QR.",
    jamCode: "Jam code",
    copyJamLink: "Copy Jam link",
    copy: "Copy",
    copied: "Copied!",
    lyricCardsTitle: "Lyric cards",
    lyricCardsSays: "Turn your favourite lines into a story image, tinted by the cover.",
    lyricCardPresetAria: "Lyric card song preset",
    faqTitle: "Good questions.",
    faqPromptBefore: "Something else? ",
    faqJoinDiscord: "Join our Discord",
    faqOr: " or ",
    faqAskGithub: "ask on GitHub",
    faqPromptAfter: ".",
    faq: [
      ["Is it really free?", "Yes. No ads, no trial, no card."],
      ["Where does the music come from?", "YouTube Music’s 100M+ catalogue, SoundCloud links, and your own files."],
      ["Do I need an account?", "Not on desktop — download it and press play. The web player asks for a free account to stream, which also adds sync, profiles, and Jams."],
      ["Will my playlists come across?", "Yes—from Spotify, Apple Music, YouTube Music, Deezer, SoundCloud, or CSV."],
      ["Where do the lyrics come from?", "Apple Music, LRCLIB, NetEase, and your files, plus Genius notes."],
      ["Is my data private?", "Yes. No ads or cross-site tracking. The website uses cookie-free Cloudflare Web Analytics; optional Google Analytics and anonymous feature counts only run if you click Allow, and you can export, delete, or turn them off anytime."],
      ["Is there a phone app?", "Not yet. Use it in your phone’s browser for now—iOS and Android are coming."],
      ["Mac or Windows warned me. Is that normal?", "Yes, for apps outside the app stores. On Mac: System Settings → Privacy & Security → Open Anyway. On Windows: More info → Run anyway."],
    ],
    ctaTitle: "Press play.",
    ctaSays: "Mac, Windows, and the web.",
    macDmg: "macOS .dmg",
    winExe: "Windows .exe",
    footerPrivacy: "Privacy",
    footerTerms: "Terms",
    footerAllDownloads: "All downloads",
    consent: {
      aria: "Analytics consent",
      body: "Allow Google Analytics? No cookies until you do.",
      privacy: "Privacy",
      decline: "Not now",
      allow: "Allow",
      footerTrigger: "Analytics",
    },
  },
  de: {
    pageTitle: "Mixtape — Kostenloser Musikplayer, silbengenaue Lyrics & Song-Editor",
    sections: [["lyrics", "Lyrics"], ["import", "Alles in einem"], ["editor", "Editor"], ["why", "Warum wechseln"], ["features", "Features"], ["profiles", "Profile"], ["faq", "FAQ"]],
    nav: {
      openInBrowser: "Im Browser öffnen",
      openApp: "App öffnen",
      download: "Download",
      switchLanguage: "Sprache wechseln",
      themeAria: "Design",
      lightTheme: "Helles Design",
      darkTheme: "Dunkles Design",
      animationsAria: "Animationen",
      enableAnimations: "Animationen an",
      reduceAnimations: "Animationen reduzieren",
      animationsOffTitle: "Animationen aus — klicken zum Einschalten",
      animationsOnTitle: "Animationen an — klicken zum Reduzieren",
    },
    heroWords: ["All", "deine", "Musik."],
    heroAccent: "Kostenlos.",
    heroLead: "Deine Playlists von überall, Lyrics auf die Silbe genau und ein Profil, das wirklich dir gehört.",
    heroBold: "Keine Werbung, für immer.",
    get: {
      picks: {
        mac: { name: "macOS", label: "macOS (Universal)", kind: ".dmg", needs: "macOS 10.15+, Apple Silicon und Intel" },
        win: { name: "Windows", label: "Windows (64-Bit)", kind: ".exe", needs: "Windows 10 oder 11, 64-Bit" },
        web: { name: "Browser", label: "Webbrowser", kind: "sofort", needs: "Läuft in jedem Browser" },
      },
      downloadFor: (name) => `Für ${name} herunterladen`,
      openMixtape: "Mixtape öffnen",
      choosePlatform: "Plattform wählen",
      allReleases: "Alle Versionen",
      almostThere: "Fast da.",
      macInstructionsBefore: "Öffne die Datei und zieh Mixtape in „Programme“. Beim ersten Start: Systemeinstellungen → Datenschutz & Sicherheit → ",
      macInstructionsBold: "Dennoch öffnen",
      macInstructionsAfter: ".",
      winInstructionsBefore: "Öffne die Datei. Falls Windows warnt, klick auf ",
      winInstructionsBold1: "Weitere Informationen",
      winInstructionsMid: " und dann ",
      winInstructionsBold2: "Trotzdem ausführen",
      winInstructionsAfter: ".",
    },
    showcaseTitle: "Lyrics auf die Silbe genau.",
    showcaseSays: "Wortgenaue Lyrics mit gehaltenen Vocals, Übersetzungen und Genius-Infos direkt eingebaut.",
    viewsAria: "Mixtape-Ansichten",
    views: [
      { id: "lyrics", label: "Lyrics", cap: "Wortgenaue Lyrics, live im Takt", alt: "Mixtape Lyrics-Ansicht: Wortgenaue Lyrics, live im Takt" },
      { id: "nowplaying", label: "Läuft gerade", cap: "Vinyl-Cover und Wellenform-Leiste", alt: "Mixtape „Läuft gerade“: Vinyl-Cover und Wellenform-Leiste" },
      { id: "home", label: "Start", cap: "Mediathek, Mixe und schneller Shuffle", alt: "Mixtape Start-Ansicht: Mediathek, Mixe und schneller Shuffle" },
      { id: "album", label: "Alben", cap: "Vom Cover gefärbte Album-Ansichten", alt: "Mixtape Alben-Ansicht: Vom Cover gefärbte Album-Ansichten" },
      { id: "queue", label: "Queue", cap: "Ausklappbare Queue überall", alt: "Mixtape Queue: Ausklappbare Queue überall" },
    ],
    highlights: [
      { title: "4-Quellen-Engine", desc: "Holt Lyrics von Apple Music, LRCLIB, NetEase und aus eingebetteten Datei-Tags." },
      { title: "Gehaltene Vocals", desc: "Lange Töne bauen sich beim Mitsingen Buchstabe für Buchstabe auf." },
      { title: "Genius & Übersetzungen", desc: "Song-Hintergründe, Umschrift und Live-Übersetzungen direkt an Bord." },
    ],
    live: {
      wordByWord: "Wort für Wort",
      lineByLine: "Zeile für Zeile",
      aboutThisSong: "Über diesen Song",
      geniusNote: "Aus Blonde (2016) — reduzierte Gitarre mit Austin Feinstein und Yung Lean über Sommernostalgie.",
      lrclibError: "LRCLIB ist gerade nicht erreichbar.",
      tryAgain: "Nochmal versuchen",
      loadingLyrics: "Lädt Lyrics",
      seek: "Position",
      prevLine: "Vorherige Zeile",
      nextLine: "Nächste Zeile",
      pause: "Pause",
      play: "Play",
    },
    importTitle: "All deine Musik an einem Ort.",
    importSays: "Hol Playlists aus 5 Diensten oder deine eigenen Dateien rüber. Alles läuft zusammen.",
    oneLibrary: "Eine Mediathek",
    sixSources: "6 Quellen, eine Queue",
    sourcesAria: "Musik importieren von",
    sources: [
      { name: "Spotify", how: "Link oder Datenexport" },
      { name: "Apple Music", how: "Export der Musik-App" },
      { name: "YouTube Music", how: "Anmelden oder Link" },
      { name: "Deezer", how: "Link oder CSV" },
      { name: "SoundCloud", how: "Link einfügen" },
      { name: "Deine Dateien", how: "Ordner reinziehen" },
    ],
    localFlacTag: "Lokales FLAC",
    whyTitle: "Bei allen anderen gibt’s einen Haken.",
    whySays: "Werbung, ein Abo oder eine App, die nur ihr Entwickler schön findet.",
    compareWith: "Vergleichen mit",
    rivals: ["Spotify Free", "Bezahl-Apps", "Andere Musik-Clients"],
    compare: [
      ["Editor für Slowed, Reverb und 8D", "Eingebaut", "Nein", "Nein", "Tempo, mit Glück"],
      ["Lyrics", "Auf die Silbe genau", "Zeilenweise", "Teils Wort für Wort", "Meist zeilenweise"],
      ["YouTube, SoundCloud und deine Dateien in einer Warteschlange", "Ja", "Nein", "Nein", "Erst Plugin suchen"],
      ["Ein Profil, das du gestaltest", "Ja", "Foto und Name", "Foto und Name", "Welches Profil?"],
      ["Unbegrenzt Songs und Skips", "Ja", "Nicht am Handy", "Ja", "Ja"],
      ["Werbung", "Nie", "Reichlich", "Keine", "Meist keine"],
      ["Aussehen", "Wie diese Seite", "Schön, zwischen der Werbung", "Schön", "Wie eine Excel-Tabelle"],
      ["Preis", "Kostenlos", "Kostenlos, plus Werbung", "Jeden Monat, für immer", "Kostenlos, und das sieht man"],
    ],
    featuresTitle: "Alles drin, was du sonst vermisst.",
    featuresSays: "Tägliche Mixe, Live-Jams, tägliche Statistiken und dein kompletter Hörverlauf.",
    editor: {
      title: "Bearbeite jeden Song.",
      says: "Slowed + Reverb, Nightcore, 8D, Tonhöhe und Schnitt — direkt im Player.",
      presetsAria: "Song-Editor-Presets",
      playAria: "Edit-Vorschau abspielen",
      pauseAria: "Edit-Vorschau pausieren",
      speedLabel: "Tempo",
      pitchLabel: "Tonhöhe",
      reverbLabel: "Reverb",
      bassLabel: "Bass",
      muffleLabel: "Dumpf",
      presetsHead: "Presets",
      speedPitch: "Tempo & Tonhöhe",
      spaceTone: "Raum & Klang",
      follows: "Folgt dem Tempo",
      hear: "Original hören",
      yours: "Dein Edit",
      start: "Anfang",
      end: "Ende",
      seek: "Position",
      st: "HT",
      presets: ["Original", "Slowed + Reverb", "Nightcore", "8D-Audio", "Bass Boosted", "Daycore"],
      highlights: [
        ["Sofortiger A/B-Vergleich", "Mit einer Taste zwischen Edit und Original wechseln."],
        ["Lyrics bleiben synchron", "Das Wort-Timing passt sich deinem Edit automatisch an."],
        ["Als Rezept gespeichert", "Wird lokal gerendert und synct zwischen deinen Geräten."],
      ],
    },
    madeForYou: "Für dich erstellt",
    newEveryMonday: "Jeden Montag neu",
    mixes: [
      { title: "Daily Mix 1", about: "Chase Atlantic, The Weeknd und mehr" },
      { title: "Daily Mix 2", about: "Drake, Post Malone, Travis Scott" },
      { title: "Daily Mix 3", about: "Pashanim und mehr Deutschrap" },
      { title: "Daily Mix 4", about: "Dave, Central Cee, AJ Tracey" },
      { title: "Release Radar", about: "Neuheiten deiner meistgehörten Künstler" },
      { title: "On Repeat", about: "Die Songs, von denen du nicht genug bekommst" },
    ],
    jamTitle: "Zusammen jammen",
    jamSays: "Synchron mit Freunden hören, egal wo ihr seid.",
    jamListening: "3 hören mit",
    jamPauseAria: "Jam-Vorschau pausieren",
    jamPlayAria: "Jam-Vorschau abspielen",
    jam: { host: "Du bist Host", by: "Von {name}", code: "Raumcode", queue: "Gemeinsame Warteschlange", prev: "Vorheriger Song", next: "Nächster Song" },
    wrappedTitle: "Wrapped, jeden Tag",
    wrappedSays: "Live-Top-Künstler und Genres. Nicht erst im Dezember.",
    timeframeAria: "Zeitraum",
    listened: "gehört",
    spans: { "7d": { label: "7 T.", hours: "14 h" }, "90d": { label: "90 T.", hours: "142 h" }, All: { label: "Alle", hours: "816 h" } },
    genres: { hipHop: "Hip-Hop", germanRap: "Deutschrap", ukRap: "UK Rap", rnb: "R&B" },
    diaryTitle: "Dein kompletter Hörverlauf",
    diarySays: "Jeder gespielte Song — inklusive importiertem Verlauf von Spotify und Last.fm.",
    today: "Heute",
    yesterday: "Gestern",
    builtin: [
      ["Offline-Downloads", "Songs für Flüge und unterwegs speichern."],
      ["10-Band-EQ & Tempo", "EQ-Presets, Tempo und Sleep-Timer."],
      ["Mini & Menüleiste", "Schwebender Player und Mac-Menüleiste."],
      ["Discord & Last.fm", "Rich Presence und automatisches Scrobbling."],
      ["Lokale Dateien", "Cover und Tags automatisch ergänzt."],
      ["Mehrfachauswahl", "⌘-Klick, Shift-Klick und Rahmen aufziehen."],
    ],
    profilesTitle: "Mach’s zu deinem. Teil es überall.",
    profilesSays: "Eigenes Banner, Abzeichen, verschiebbare Widgets und kurze Links für jeden Browser.",
    profileAlt: "Ein Mixtape-Profil: gemaltes Banner, rundes Foto, Name in Verlaufsschrift, Profilsong, Abzeichen und Karten für Hörzeit, Top-Künstler und Verlauf",
    notes: [
      ["Dein Banner", "Jedes Artwork oder Foto hinter deinem Header."],
      ["Profilsong", "Hefte einen Lieblingssong neben deinen Namen."],
      ["Abzeichen", "Hör-Abzeichen und deine Top-Genres."],
      ["Eigene Widgets", "Hör-Uhr, Künstler und Verlauf frei anordnen."],
    ],
    playlistsTitle: "Playlists",
    playlistsSays: "Öffnet sich im Browser — sofort abspielbar und speicherbar.",
    publicPlaylist: "Öffentliche Playlist",
    playlistMeta: "mikey · 4 Songs",
    saveToLibrary: "+ In Mediathek speichern",
    savedToLibrary: "In Mediathek gespeichert",
    yourProfileTitle: "Dein Profil",
    yourProfileSays: "Ein kurzer Link für deine Bio oder den Gruppenchat.",
    publicPlaylistsCount: "3 öffentliche Playlists",
    jamInvitesTitle: "Jam-Einladungen",
    jamInvitesSays: "Beitreten per Link, 6-stelligen Code oder QR.",
    jamCode: "Jam-Code",
    copyJamLink: "Jam-Link kopieren",
    copy: "Kopieren",
    copied: "Kopiert!",
    lyricCardsTitle: "Lyric-Karten",
    lyricCardsSays: "Mach aus deinen Lieblingszeilen ein Story-Bild in den Farben des Covers.",
    lyricCardPresetAria: "Beispielsong für Lyric-Karte",
    faqTitle: "Gute Fragen.",
    faqPromptBefore: "Noch was offen? ",
    faqJoinDiscord: "Komm auf unseren Discord",
    faqOr: " oder ",
    faqAskGithub: "frag auf GitHub",
    faqPromptAfter: ".",
    faq: [
      ["Ist es wirklich kostenlos?", "Ja. Keine Werbung, kein Testabo, keine Kreditkarte."],
      ["Woher kommt die Musik?", "Aus YouTube Musics Katalog mit über 100 Mio. Songs, SoundCloud-Links und deinen eigenen Dateien."],
      ["Brauche ich einen Account?", "Auf dem Desktop nicht — einfach runterladen und Play drücken. Im Webplayer brauchst du zum Streamen einen kostenlosen Account, der auch Sync, Profile und Jams freischaltet."],
      ["Kommen meine Playlists mit?", "Ja — von Spotify, Apple Music, YouTube Music, Deezer, SoundCloud oder per CSV."],
      ["Woher kommen die Lyrics?", "Von Apple Music, LRCLIB, NetEase und deinen Dateien, plus Genius-Infos."],
      ["Bleiben meine Daten privat?", "Ja. Keine Werbung und kein seitenübergreifendes Tracking. Die Website nutzt cookie-freies Cloudflare Web Analytics; optionale Google Analytics und anonyme Funktionszählungen laufen nur nach deinem Klick auf Erlauben und lassen sich jederzeit abschalten."],
      ["Gibt es eine Handy-App?", "Noch nicht. Nutz bis dahin einfach den Browser am Handy — iOS und Android sind in Arbeit."],
      ["Mac oder Windows hat gewarnt. Ist das normal?", "Ja, bei Apps außerhalb der App Stores. Auf dem Mac: Systemeinstellungen → Datenschutz & Sicherheit → Dennoch öffnen. Unter Windows: Weitere Informationen → Trotzdem ausführen."],
    ],
    ctaTitle: "Drück auf Play.",
    ctaSays: "Für Mac, Windows und im Browser.",
    macDmg: "macOS .dmg",
    winExe: "Windows .exe",
    footerPrivacy: "Datenschutz",
    footerTerms: "Nutzungsbedingungen",
    footerAllDownloads: "Alle Downloads",
    consent: {
      aria: "Analyse-Einwilligung",
      body: "Google Analytics erlauben? Bis dahin keine Cookies.",
      privacy: "Datenschutz",
      decline: "Nicht jetzt",
      allow: "Erlauben",
      footerTrigger: "Analyse",
    },
  },
  ru: {
    pageTitle: "Mixtape — Бесплатный плеер с пословными текстами и редактором",
    sections: [["lyrics", "Тексты"], ["import", "Всё в одном"], ["editor", "Редактор"], ["why", "Сравнение"], ["features", "Возможности"], ["profiles", "Профили"], ["faq", "Вопросы"]],
    nav: {
      openInBrowser: "Открыть в браузере",
      openApp: "Открыть",
      download: "Скачать",
      switchLanguage: "Сменить язык",
      themeAria: "Тема",
      lightTheme: "Светлая тема",
      darkTheme: "Тёмная тема",
      animationsAria: "Анимации",
      enableAnimations: "Включить анимации",
      reduceAnimations: "Уменьшить анимации",
      animationsOffTitle: "Анимации выкл — нажми, чтобы включить",
      animationsOnTitle: "Анимации вкл — нажми, чтобы уменьшить",
    },
    heroWords: ["Вся", "твоя", "музыка."],
    heroAccent: "Бесплатно.",
    heroLead: "Плейлисты откуда угодно, тексты с точностью до слога и профиль, который действительно твой.",
    heroBold: "Никакой рекламы.",
    get: {
      picks: {
        mac: { name: "macOS", label: "macOS (Universal)", kind: ".dmg", needs: "macOS 10.15+, Apple Silicon и Intel" },
        win: { name: "Windows", label: "Windows (64-bit)", kind: ".exe", needs: "Windows 10 или 11, 64-bit" },
        web: { name: "Веб", label: "В браузере", kind: "сразу", needs: "Работает в любом браузере" },
      },
      downloadFor: (name) => `Скачать для ${name}`,
      openMixtape: "Открыть Mixtape",
      choosePlatform: "Выбрать платформу",
      allReleases: "Все релизы",
      almostThere: "Почти готово.",
      macInstructionsBefore: "Открой файл и перетащи Mixtape в «Программы». При первом запуске зайди в Системные настройки → Конфиденциальность и безопасность и нажми ",
      macInstructionsBold: "Всё равно открыть",
      macInstructionsAfter: ".",
      winInstructionsBefore: "Открой файл. Если Windows покажет предупреждение, нажми ",
      winInstructionsBold1: "Подробнее",
      winInstructionsMid: ", затем ",
      winInstructionsBold2: "Выполнить в любом случае",
      winInstructionsAfter: ".",
    },
    showcaseTitle: "Синхрон до каждого слога.",
    showcaseSays: "Пословный текст с живыми протяжными нотами, переводом и заметками Genius прямо внутри.",
    viewsAria: "Экраны Mixtape",
    views: [
      { id: "lyrics", label: "Текст", cap: "Пословный текст прямо в такт", alt: "Экран текста в Mixtape: пословный текст прямо в такт" },
      { id: "nowplaying", label: "Сейчас играет", cap: "Винил и полоса с волной", alt: "Экран «Сейчас играет»: винил и полоса с волной" },
      { id: "home", label: "Главная", cap: "Медиатека, миксы и быстрый шаффл", alt: "Главная в Mixtape: медиатека, миксы и быстрый шаффл" },
      { id: "album", label: "Альбомы", cap: "Страницы альбомов в цветах обложки", alt: "Альбомы в Mixtape: страницы в цветах обложки" },
      { id: "queue", label: "Далее", cap: "Выдвижная очередь где угодно", alt: "Очередь в Mixtape: выдвижная очередь где угодно" },
    ],
    highlights: [
      { title: "4 источника текстов", desc: "Загружает из Apple Music, LRCLIB, NetEase и встроенных тегов файлов." },
      { title: "Протяжные ноты", desc: "Длинные ноты плавно тянутся и подсвечиваются буква за буквой." },
      { title: "Genius и переводы", desc: "Истории треков, транслитерация и живой перевод прямо под рукой." },
    ],
    live: {
      wordByWord: "По словам",
      lineByLine: "По строкам",
      aboutThisSong: "О треке",
      geniusNote: "Из Blonde (2016) — минималистичная гитара с Austin Feinstein и Yung Lean о летней ностальгии.",
      lrclibError: "Сейчас не удалось связаться с LRCLIB.",
      tryAgain: "Повторить",
      loadingLyrics: "Загрузка текста",
      seek: "Перемотка",
      prevLine: "Предыдущая строка",
      nextLine: "Следующая строка",
      pause: "Пауза",
      play: "Воспроизвести",
    },
    importTitle: "Вся музыка в одном месте.",
    importSays: "Перенеси плейлисты из 5 сервисов или свои файлы. Всё играет вместе.",
    oneLibrary: "Одна медиатека",
    sixSources: "6 источников, одна очередь",
    sourcesAria: "Откуда перенести музыку",
    sources: [
      { name: "Spotify", how: "Ссылка или архив данных" },
      { name: "Apple Music", how: "Экспорт из «Музыки»" },
      { name: "YouTube Music", how: "Вход или ссылка" },
      { name: "Deezer", how: "Ссылка или CSV" },
      { name: "SoundCloud", how: "Вставь ссылку" },
      { name: "Твои файлы", how: "Перетащи папку" },
    ],
    localFlacTag: "Локальный FLAC",
    whyTitle: "У всех остальных есть подвох.",
    whySays: "Реклама, ежемесячный счёт или приложение, которое нравится только его автору.",
    compareWith: "Сравнить с",
    rivals: ["Spotify Free", "Платные", "Другие клиенты"],
    compare: [
      ["Редактор: Slowed, Reverb и 8D", "Встроен", "Нет", "Нет", "Скорость, если повезёт"],
      ["Тексты", "До слога", "По строкам", "Кое-где по словам", "Обычно по строкам"],
      ["YouTube, SoundCloud и твои файлы в одной очереди", "Да", "Нет", "Нет", "Сначала найди плагин"],
      ["Профиль, который оформляешь ты", "Да", "Фото и имя", "Фото и имя", "Какой профиль?"],
      ["Треки и пропуски без лимита", "Да", "Не на телефоне", "Да", "Да"],
      ["Реклама", "Никогда", "Полно", "Нет", "Обычно нет"],
      ["Внешний вид", "Как эта страница", "Красиво, между рекламой", "Красиво", "Как таблица Excel"],
      ["Цена", "Бесплатно", "Бесплатно, плюс реклама", "Каждый месяц, всегда", "Бесплатно, и это видно"],
    ],
    featuresTitle: "Всё нужное уже внутри.",
    featuresSays: "Миксы дня, совместные джемы, статистика в любой день и полная история.",
    editor: {
      title: "Редактируй любой трек.",
      says: "Slowed + Reverb, Nightcore, 8D, тональность и обрезка — прямо в плеере.",
      presetsAria: "Пресеты редактора треков",
      playAria: "Включить предпросмотр эдита",
      pauseAria: "Пауза предпросмотра эдита",
      speedLabel: "Скорость",
      pitchLabel: "Тон",
      reverbLabel: "Реверб",
      bassLabel: "Бас",
      muffleLabel: "Приглушение",
      presetsHead: "Пресеты",
      speedPitch: "Скорость и тон",
      spaceTone: "Пространство и тембр",
      follows: "Следует за скоростью",
      hear: "Слушать оригинал",
      yours: "Твой эдит",
      start: "Начало",
      end: "Конец",
      seek: "Позиция",
      st: "пт",
      presets: ["Оригинал", "Slowed + Reverb", "Nightcore", "8D-аудио", "Bass Boosted", "Daycore"],
      highlights: [
        ["Мгновенный A/B", "Переключайся между оригиналом и ремиксом одной клавишей."],
        ["Тексты в синхроне", "Пословный тайминг сам подстраивается под твой эдит."],
        ["Сохраняется рецептом", "Рендерится локально и синхронизируется между устройствами."],
      ],
    },
    madeForYou: "Для тебя",
    newEveryMonday: "Обновляется по понедельникам",
    mixes: [
      { title: "Микс дня 1", about: "Chase Atlantic, The Weeknd и другие" },
      { title: "Микс дня 2", about: "Drake, Post Malone, Travis Scott" },
      { title: "Микс дня 3", about: "Pashanim и немецкий рэп" },
      { title: "Микс дня 4", about: "Dave, Central Cee, AJ Tracey" },
      { title: "Радар новинок", about: "Свежее от тех, кого ты слушаешь" },
      { title: "На повторе", about: "Треки, которые ты не выключаешь" },
    ],
    jamTitle: "Слушайте вместе",
    jamSays: "Синхронный джем с друзьями из любой точки мира.",
    jamListening: "Слушают 3",
    jamPauseAria: "Пауза предпросмотра джема",
    jamPlayAria: "Включить предпросмотр джема",
    jam: { host: "Ты — хост", by: "От {name}", code: "Код комнаты", queue: "Общая очередь", prev: "Предыдущий трек", next: "Следующий трек" },
    wrappedTitle: "Итоги в любой день",
    wrappedSays: "Живой топ исполнителей и жанров. Не только в декабре.",
    timeframeAria: "Период",
    listened: "прослушано",
    spans: { "7d": { label: "7 д.", hours: "14 ч" }, "90d": { label: "90 д.", hours: "142 ч" }, All: { label: "Всё", hours: "816 ч" } },
    genres: { hipHop: "Хип-хоп", germanRap: "Немецкий рэп", ukRap: "Британский рэп", rnb: "R&B" },
    diaryTitle: "Полная история прослушиваний",
    diarySays: "Весь журнал треков с импортом из Spotify и Last.fm.",
    today: "Сегодня",
    yesterday: "Вчера",
    builtin: [
      ["Офлайн-загрузка", "Сохраняй треки для перелётов и поездок."],
      ["10-полосный EQ и скорость", "Кривые эквалайзера, темп и таймер сна."],
      ["Мини-плеер и строка меню", "Плавающее окно и меню на Mac."],
      ["Discord и Last.fm", "Статус в Discord и авто-скробблинг."],
      ["Локальные файлы", "Обложки и теги подбираются сами."],
      ["Выделение списка", "⌘-клик, Shift-клик и выделение рамкой."],
    ],
    profilesTitle: "Сделай своим. Делись где угодно.",
    profilesSays: "Свой баннер, значки, перетаскиваемые виджеты и короткие ссылки, которые открываются прямо в браузере.",
    profileAlt: "Профиль Mixtape: баннер, круглое фото, имя градиентом, трек профиля, значки и карточки времени, топа исполнителей и недавних треков",
    notes: [
      ["Твой баннер", "Любая обложка или фото в шапке профиля."],
      ["Трек профиля", "Закрепи любимую песню прямо под именем."],
      ["Значки", "Открываются за часы музыки и любимые жанры."],
      ["Твои виджеты", "Расставляй часы, артистов и недавнее как хочешь."],
    ],
    playlistsTitle: "Плейлисты",
    playlistsSays: "Открываются в браузере — можно сразу слушать и сохранять.",
    publicPlaylist: "Публичный плейлист",
    playlistMeta: "mikey · 4 трека",
    saveToLibrary: "+ В медиатеку",
    savedToLibrary: "Сохранено в медиатеку",
    yourProfileTitle: "Твой профиль",
    yourProfileSays: "Короткая ссылка для описания профиля или чата.",
    publicPlaylistsCount: "3 публичных плейлиста",
    jamInvitesTitle: "Приглашения в джем",
    jamInvitesSays: "Вход по ссылке, 6-значному коду или QR.",
    jamCode: "Код джема",
    copyJamLink: "Скопировать ссылку на джем",
    copy: "Копировать",
    copied: "Скопировано!",
    lyricCardsTitle: "Карточки со строками",
    lyricCardsSays: "Преврати любимые строчки в картинку для сторис в цветах обложки.",
    lyricCardPresetAria: "Выбор трека для карточки",
    faqTitle: "Частые вопросы.",
    faqPromptBefore: "Остались вопросы? ",
    faqJoinDiscord: "Заходи в наш Discord",
    faqOr: " или ",
    faqAskGithub: "спроси на GitHub",
    faqPromptAfter: ".",
    faq: [
      ["Это правда бесплатно?", "Да. Без рекламы, пробных периодов и карты."],
      ["Откуда берётся музыка?", "Из каталога YouTube Music (100+ млн треков), по ссылкам SoundCloud и из твоих файлов."],
      ["Нужен ли аккаунт?", "На компьютере нет — просто скачай и слушай. В браузере нужен бесплатный аккаунт для стриминга, а заодно он даёт синхронизацию, профиль и джемы."],
      ["Мои плейлисты перенесутся?", "Да — из Spotify, Apple Music, YouTube Music, Deezer, SoundCloud или CSV."],
      ["Откуда берутся тексты?", "Из Apple Music, LRCLIB, NetEase и твоих файлов, плюс заметки Genius."],
      ["Как насчёт приватности?", "Никакой рекламы и межсайтового трекинга. Сайт использует Cloudflare Web Analytics без cookie; опциональная Google Analytics и анонимный подсчёт функций включаются только с твоего согласия и отключаются в любой момент."],
      ["Есть ли мобильное приложение?", "Пока нет. На телефоне можно пользоваться веб-версией — iOS и Android уже в планах."],
      ["Mac или Windows показал предупреждение. Это нормально?", "Да, так бывает с приложениями не из App Store или Microsoft Store. На Mac: Системные настройки → Конфиденциальность и безопасность → Всё равно открыть. На Windows: Подробнее → Выполнить в любом случае."],
    ],
    ctaTitle: "Включай.",
    ctaSays: "Для Mac, Windows и браузера.",
    macDmg: "macOS .dmg",
    winExe: "Windows .exe",
    footerPrivacy: "Конфиденциальность",
    footerTerms: "Условия",
    footerAllDownloads: "Все загрузки",
    consent: {
      aria: "Согласие на аналитику",
      body: "Разрешить Google Analytics? До этого никаких cookie.",
      privacy: "Конфиденциальность",
      decline: "Не сейчас",
      allow: "Разрешить",
      footerTrigger: "Аналитика",
    },
  },
};
