import type { ReactNode } from "react";
import type { Lang } from "../i18n";

export type LegalPath = "/privacy" | "/terms";
export type LegalPage = { title: string; short: string[]; sections: [id: string, heading: string, body: ReactNode][] };

const MAIL = "legal@mixtaped.tech";
const Mail = () => <a href={`mailto:${MAIL}`}>{MAIL}</a>;
const Out = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} target="_blank" rel="noopener">{children}</a>;

export const LEGAL_UI: Record<Lang, { updatedPrefix: string; updatedDate: string; shortVersion: string; switchLanguage: string; governingNote?: string }> = {
  en: {
    updatedPrefix: "Last updated",
    updatedDate: "14 December 2026",
    shortVersion: "The short version",
    switchLanguage: "Switch language",
  },
  de: {
    updatedPrefix: "Zuletzt aktualisiert am",
    updatedDate: "14. Dezember 2026",
    shortVersion: "Kurzfassung",
    switchLanguage: "Sprache wechseln",
    governingNote: "Diese Übersetzung dient der Orientierung; im Zweifel gilt die englische Fassung.",
  },
  ru: {
    updatedPrefix: "Последнее обновление:",
    updatedDate: "14 декабря 2026",
    shortVersion: "Кратко",
    switchLanguage: "Сменить язык",
    governingNote: "Этот перевод приведён для удобства; при расхождениях приоритет имеет английская версия.",
  },
};

export const LEGAL: Record<Lang, Record<LegalPath, LegalPage>> = {
  en: {
    "/privacy": {
      title: "Privacy Policy",
      short: [
        "Mixtape has no ads and no cross-site tracking; optional web analytics (Google Analytics) stay off unless you allow them.",
        "Mixtape needs an account. Your library syncs with it through Supabase, and you can export or delete it all from Settings → Account.",
        "Your listening history and settings stay on your device.",
        "To find and play songs, Mixtape asks services like YouTube Music and Apple Music directly, so they see your IP address and what you looked up.",
        "Crash reports, scrobbling and Spotify history are off until you turn them on.",
      ],
      sections: [
        ["who", "Who runs Mixtape", <>
          <p>Mixtape is a free music player made and run by one private person in Austria, not a company. For this policy that person is the controller: the one who decides what happens to your data. Write to <Mail /> about anything here, including any of the rights below. You’ll get an answer within a month.</p>
        </>],
        ["what", "What Mixtape handles, and why", <>
          <h3>On your device</h3>
          <p>Your library (songs, playlists, likes, folders), listening history, recent searches, settings, edits to song info, your own lyrics, and songs you download for offline (encrypted with a key that stays on the device). Local audio files are read where they are and never uploaded. Only what the sections below describe leaves your device.</p>
          <h3>Your account</h3>
          <p>Mixtape needs an account to work. To make one you give an email address and password, or sign in with Google, which shares your name, email address and profile picture with Mixtape. Your profile starts with that name and picture; you can change both. Mixtape keeps a copy of your library, your lyrics and timing edits, and your profile so it can sync them between your devices. Signing in also leaves the usual technical records with the account service (your IP address, browser or app version, and when you signed in), which it uses to keep accounts secure.</p>
          <h3>Your @handle and what you share</h3>
          <p>Your @handle, display name and picture are public, so people can find and follow you. A playlist you share, or your public profile, can be opened by anyone with the link. You choose what to share and can stop sharing at any time.</p>
          <h3>Spotify (if you connect it)</h3>
          <p>Connecting Spotify lets Mixtape import your playlists and saved songs. Mixtape also keeps a Spotify sign-in token on its server and, every half hour, fetches the last songs you played on Spotify into your History. Sign out of Spotify in Mixtape’s Spotify import to stop this and delete the token.</p>
          <h3>Finding and playing music</h3>
          <p>When you search, play a song, or open lyrics, artwork or song details, Mixtape asks the service that has them, straight from your device: YouTube Music (songs, search, artwork), Apple Music, the iTunes Search API and Deezer (song details, artwork and charts), LRCLIB, binimum, lrc.red and NetEase Cloud Music (lyrics), and Google Translate (only when you translate lyrics). They see your IP address and what was asked for, such as a search term or song title. Identifying a local song sends Shazam a short audio fingerprint made from the file, never sound from your microphone.</p>
          <p>In the web version, browsers block most of these requests, so they go through Mixtape’s own relay (a Supabase Edge Function), which passes them on without your cookies or sign-in details. Mixtape doesn’t store them; Supabase keeps short-lived request logs. Playing a song in the web version also sends its YouTube ID, and nothing else about you, to Mixtape’s resolver, which finds a playable stream.</p>
          <h3>Things you turn on</h3>
          <p><strong>Scrobbling:</strong> connect Last.fm or ListenBrainz and Mixtape tells them each song you play. <strong>Discord:</strong> turn on Discord status (both in Settings → Linked Accounts) and Mixtape shows the current song on your Discord profile through the Discord app on your computer.</p>
          <p><strong>Crash reports:</strong> off until you turn them on in Settings → Privacy (Mixtape asks once, after its first crash). Reports go to Sentry with your email, passwords, tokens, file paths and song and playlist names removed. Send Feedback uses Sentry too while reports are on, otherwise your email app.</p>
          <p><strong>Anonymous usage counts:</strong> aggregated daily tallies of which features get used and whether songs succeed or fail to play (plus platform and app version), with no user IDs, cookies, or song names. On the web, Mixtape asks once in a consent bar before sending them; on desktop they can be turned off at any time in Settings → Privacy.</p>
          <p><strong>Google Analytics (optional on the web):</strong> on the website and web player, Google Analytics only loads after you click Allow in the consent bar (it never runs in the desktop app). When enabled, it sets <code>_ga</code> cookies to measure pageviews, referrers and download clicks, with Google Signals and ad personalisation turned off.</p>
          <h3>Email, the website and updates</h3>
          <p>When you email Mixtape, your message and address are kept as long as needed to answer you. The website is hosted by Cloudflare, which keeps short-lived server logs (including IP addresses) to run it and fend off attacks, and runs cookie-free Cloudflare Web Analytics to count aggregate pageviews, referrers and page performance. The site also records anonymous daily aggregate visit and download counts at the edge by country, OS family and referring domain or campaign, with no cookies, IP addresses or user IDs stored. The app checks GitHub for updates, so GitHub sees your IP address.</p>
        </>],
        ["bases", "Legal bases", <>
          <ul>
            <li><strong>Providing what you asked for</strong> (GDPR Art. 6(1)(b)): your account, syncing, sharing, Spotify import and history, and finding and playing music.</li>
            <li><strong>Your consent</strong> (Art. 6(1)(a)): crash reports, optional Google Analytics and anonymous usage counts on the web, scrobbling and Discord status. You can withdraw it at any time by turning them off; that doesn’t undo what was already sent.</li>
            <li><strong>Legitimate interests</strong> (Art. 6(1)(f)): keeping the website and accounts running and secure, cookie-free Cloudflare Web Analytics on the website, checking for updates, and answering your emails.</li>
          </ul>
        </>],
        ["services", "Services Mixtape relies on", <>
          <p>These process data for Mixtape: <strong>Supabase</strong> (accounts, sync, the web relay), <strong>Cloudflare</strong> (website, cookie-free Web Analytics, and email), <strong>Google Analytics</strong> (web only, and only if you click Allow), <strong>Sentry</strong> (crash reports, only if on) and <strong>GitHub</strong> (updates). The music services above, plus Spotify, Last.fm, ListenBrainz and Discord, are independent services that you reach through Mixtape. Their own privacy policies apply to what they receive.</p>
          <p>Several of these are based in the United States. Transfers there rely on the EU–US Data Privacy Framework where the company is certified, or on the European Commission’s Standard Contractual Clauses.</p>
          <p>Mixtape never sells your data, never shares it for advertising, and doesn’t use it to profile you.</p>
        </>],
        ["retention", "How long things are kept", <>
          <ul>
            <li>Everything on your device stays until you remove it: clear your history, remove songs, or uninstall Mixtape (or clear the site’s data in your browser).</li>
            <li>Your account and everything synced with it stay until you delete the account, which removes them for good, Spotify plays and token included.</li>
            <li>Spotify plays fetched for your History stay until you clear your history or delete your account. The Spotify token goes when you sign out of Spotify in Mixtape.</li>
            <li>Sentry deletes crash reports within 90 days. Server logs at Supabase and Cloudflare last days to weeks.</li>
          </ul>
        </>],
        ["storage", "Cookies and storage on your device", <>
          <p>Mixtape sets no cookies by default and has no advertising or cross-site tracking. If you click Allow on the website or web player, Google Analytics sets <code>_ga</code> cookies (cleared if you later opt out). Mixtape also keeps data in your browser or app storage (local storage and IndexedDB): your sign-in, so you stay signed in; your library, history and settings; where you were in a song; copies of artwork and lyrics so they load quickly; and whether you answered the web analytics and usage-counts prompt. Crash reporting loads only after you turn it on, and on the web Google Analytics and anonymous usage counts stay off until you choose Allow.</p>
        </>],
        ["rights", "Your rights", <>
          <p>You can ask to see your data, get a copy, have it corrected or deleted, restrict or object to how it’s used, and withdraw consent. Most of this is built in:</p>
          <ul>
            <li><strong>Copy of your data:</strong> Settings → Account → Export Your Data.</li>
            <li><strong>Delete everything:</strong> Settings → Account → Delete Account.</li>
            <li><strong>Correct it:</strong> edit your profile, name and @handle in Settings → Account.</li>
            <li><strong>Withdraw consent:</strong> turn off crash reports or anonymous usage counts / web analytics in Settings → Privacy (or via the Analytics link in the website footer), disconnect Last.fm, ListenBrainz or Discord in Settings → Linked Accounts, and sign out of Spotify in the Spotify import.</li>
            <li><strong>History:</strong> clear it, turn it off, or use a Private Session in Settings → Privacy.</li>
          </ul>
          <p>For anything else, write to <Mail />. If you think your data is mishandled, you can complain to a data protection authority. In Austria that’s the Datenschutzbehörde (<Out to="https://dsb.gv.at">dsb.gv.at</Out>); you can also go to the one where you live.</p>
        </>],
        ["age", "Age", <>
          <p>You need to be at least 14 to make a Mixtape account. Mixtape doesn’t knowingly hold accounts of younger children; write in and it’ll be deleted.</p>
        </>],
        ["changes", "Changes", <>
          <p>If Mixtape starts handling your data differently, this page changes first, with a new date at the top.</p>
        </>],
      ],
    },
    "/terms": {
      title: "Terms of Use",
      short: [
        "Mixtape is free and in beta: use it as it is, and expect things to change.",
        "Mixtape doesn’t host music. Songs come from YouTube Music and your own files, and belong to their owners.",
        "Be decent with your @handle and anything you share, and don’t abuse Mixtape’s servers.",
        "You can delete your account any time.",
      ],
      sections: [
        ["agreement", "These terms", <>
          <p>These terms apply when you use Mixtape, the app or the website at mixtaped.tech. By using it you agree to them. The <a href="/privacy">Privacy Policy</a> says what happens to your data.</p>
        </>],
        ["service", "What Mixtape is", <>
          <p>Mixtape is a free music player run by one private person, not a company. It plays songs from YouTube Music and audio files on your device, and can import libraries from Spotify, Apple Music and Deezer. It’s in beta: features can change, break or go away, and there’s no guarantee it will always be available.</p>
        </>],
        ["music", "Music and other services", <>
          <p>Mixtape doesn’t host, sell or own any music. Songs, artwork and lyrics come from other services and stay the property of their rights holders. Those services set their own rules, and they can stop working with Mixtape at any time. You’re responsible for the files you add and for how you use what you play.</p>
        </>],
        ["account", "Your account", <>
          <p>You need an account to use Mixtape. Keep your password to yourself; you’re responsible for what happens on your account. You need to be at least 14 to make one.</p>
          <p>Your @handle and display name are public. Don’t pick ones that impersonate someone, mislead, or offend. Mixtape can change or take back a handle that does.</p>
        </>],
        ["sharing", "What you share", <>
          <p>Playlists, names, pictures and descriptions you share stay yours. By sharing them you let Mixtape store and show them to the people you share with, for as long as you keep sharing. Don’t share anything you don’t have the right to, or that’s illegal, hateful or meant to harass someone.</p>
        </>],
        ["use", "Fair use", <>
          <p>Don’t use Mixtape’s servers for anything other than using Mixtape: no scraping, no automated bulk requests, no using the web relay or resolver for other apps, and no trying to get into other people’s accounts or break Mixtape’s security.</p>
        </>],
        ["ending", "Ending", <>
          <p>You can stop using Mixtape and delete your account at any time in Settings → Account. Mixtape can suspend or delete accounts that break these terms, and will say why when it can.</p>
        </>],
        ["liability", "Warranty and liability", <>
          <p>Mixtape is free and provided as it is, without promises that it’s error-free or always available. Back up anything you can’t afford to lose; Export Your Data in Settings makes a copy.</p>
          <p>Mixtape is liable without limit for harm caused on purpose or through gross negligence, and for injury to life, body or health. For slight negligence, it’s liable only for breaching essential duties, and only for harm that was typical and foreseeable. Nothing here limits rights you have by law as a consumer.</p>
        </>],
        ["law", "Law", <>
          <p>Austrian law applies, except where the law of the country you live in gives you, as a consumer, protections that can’t be signed away. You can bring a claim in the courts where you live.</p>
        </>],
        ["changes", "Changes and contact", <>
          <p>These terms can change as Mixtape does. The date at the top says when they last did. Questions? Write to <Mail />.</p>
        </>],
      ],
    },
  },
  de: {
    "/privacy": {
      title: "Datenschutzerklärung",
      short: [
        "Mixtape hat keine Werbung und kein seitenübergreifendes Tracking; optionale Web-Analyse (Google Analytics) bleibt aus, bis du sie erlaubst.",
        "Für Account-Funktionen synct Mixtape deine Mediathek über Supabase; unter Einstellungen → Account kannst du alles exportieren oder löschen.",
        "Dein Hörverlauf und deine Einstellungen bleiben auf deinem Gerät.",
        "Um Songs zu finden und abzuspielen, fragt Mixtape Dienste wie YouTube Music und Apple Music direkt an — diese sehen dabei deine IP-Adresse und Suchanfrage.",
        "Absturzberichte, Scrobbling und Spotify-Verlauf bleiben aus, bis du sie einschaltest.",
      ],
      sections: [
        ["who", "Wer Mixtape betreibt", <>
          <p>Mixtape ist ein kostenloser Musikplayer, der von einer Privatperson in Österreich entwickelt und betrieben wird, nicht von einem Unternehmen. Diese Person ist im Sinne dieser Erklärung Verantwortlicher. Bei Fragen oder zur Ausübung deiner Rechte schreib an <Mail />. Du bekommst innerhalb eines Monats eine Antwort.</p>
        </>],
        ["what", "Welche Daten Mixtape verarbeitet und warum", <>
          <h3>Auf deinem Gerät</h3>
          <p>Deine Mediathek (Songs, Playlists, Lieblingssongs, Ordner), dein Hörverlauf, letzte Suchen, Einstellungen, Bearbeitungen an Song-Infos, eigene Lyrics sowie Offline-Downloads (verschlüsselt mit einem Schlüssel, der auf dem Gerät bleibt). Lokale Audiodateien werden direkt von der Festplatte gelesen und nie hochgeladen. Nur die unten beschriebenen Daten verlassen dein Gerät.</p>
          <h3>Dein Account</h3>
          <p>Für Account- und Sync-Funktionen braucht Mixtape einen Account. Bei der Registrierung gibst du E-Mail und Passwort an oder meldest dich mit Google an — dabei werden Name, E-Mail-Adresse und Profilbild an Mixtape übermittelt. Dein Profil startet mit diesem Namen und Bild; beides kannst du ändern. Mixtape speichert eine Kopie deiner Mediathek, deiner Lyrics und Timing-Anpassungen sowie deines Profils für den Sync zwischen Geräten. Beim Anmelden entstehen beim Account-Dienst die üblichen technischen Protokolle (IP-Adresse, Browser- oder App-Version, Anmeldezeitpunkt) zur Absicherung des Accounts.</p>
          <h3>Dein @Benutzername und geteilte Inhalte</h3>
          <p>Dein @Benutzername, Anzeigename und Profilbild sind öffentlich, damit andere dich finden und dir folgen können. Eine geteilte Playlist oder dein öffentliches Profil kann jeder mit dem Link öffnen. Du entscheidest, was du teilst, und kannst Freigaben jederzeit beenden.</p>
          <h3>Spotify (falls verbunden)</h3>
          <p>Wenn du Spotify verbindest, kann Mixtape deine Playlists und gespeicherten Songs importieren. Außerdem speichert Mixtape einen Spotify-Anmeldetoken auf dem Server und holt alle 30 Minuten deine zuletzt auf Spotify gehörten Songs in deinen Verlauf. Meld dich im Spotify-Import von Mixtape ab, um das zu stoppen und den Token zu löschen.</p>
          <h3>Musik finden und abspielen</h3>
          <p>Wenn du suchst, einen Song abspielst oder Lyrics, Cover oder Details öffnest, fragt Mixtape die jeweiligen Dienste direkt von deinem Gerät aus an: YouTube Music (Songs, Suche, Cover), Apple Music, iTunes Search API und Deezer (Song-Infos, Cover und Charts), LRCLIB, binimum, lrc.red und NetEase Cloud Music (Lyrics) sowie Google Übersetzer (nur beim Übersetzen von Lyrics). Diese Dienste sehen deine IP-Adresse und deine Anfrage, etwa Suchbegriff oder Songnamen. Beim Erkennen lokaler Dateien geht ein kurzer Audio-Fingerabdruck aus der Datei an Shazam — niemals Mikrofonton.</p>
          <p>Im Browser blockieren Browser die meisten dieser Anfragen direkt, weshalb sie über das eigene Relay von Mixtape (eine Supabase Edge Function) laufen, das sie ohne deine Cookies oder Anmeldedaten weiterleitet. Mixtape speichert diese Anfragen nicht; Supabase hält kurzlebige Zugriffsprotokolle vor. Beim Abspielen im Browser geht außerdem die YouTube-ID — und sonst nichts über dich — an den Resolver von Mixtape, um einen abspielbaren Stream zu finden.</p>
          <h3>Funktionen, die du einschaltest</h3>
          <p><strong>Scrobbling:</strong> Verbindest du Last.fm oder ListenBrainz, meldet Mixtape jeden gespielten Song dorthin. <strong>Discord:</strong> Machst du den Discord-Status an (beides unter Einstellungen → Verknüpfte Accounts), zeigt Mixtape den aktuellen Song über die Discord-App auf deinem Computer in deinem Profil an.</p>
          <p><strong>Absturzberichte:</strong> Ausgeschaltet, bis du sie unter Einstellungen → Datenschutz einschaltest (Mixtape fragt einmalig nach dem ersten Absturz). Berichte gehen an Sentry — E-Mail, Passwörter, Tokens, Dateipfade sowie Song- und Playlistnamen werden vorher entfernt. Auch „Feedback schicken“ nutzt Sentry, solange Berichte an sind, sonst dein E-Mail-Programm.</p>
          <p><strong>Anonyme Nutzungszählung:</strong> Zusammengefasste Tageswerte dazu, welche Features genutzt werden und ob Songs abspielen (plus Plattform und App-Version) — ohne Nutzer-IDs, Cookies oder Songnamen. Im Browser fragt Mixtape vorab in einer Einwilligungsleiste; auf dem Desktop kannst du das jederzeit unter Einstellungen → Datenschutz ausschalten.</p>
          <p><strong>Google Analytics (optional im Web):</strong> Auf der Website und im Webplayer lädt Google Analytics erst, wenn du in der Einwilligungsleiste auf „Erlauben“ klickst (in der Desktop-App läuft es nie). Wenn aktiviert, setzt es <code>_ga</code>-Cookies zur Messung von Seitenaufrufen, Verweisen und Download-Klicks; Google Signals und Anzeigenpersonalisierung sind deaktiviert.</p>
          <h3>E-Mail, Website und Updates</h3>
          <p>Wenn du Mixtape eine E-Mail schreibst, bleiben Nachricht und Adresse so lange gespeichert, wie es zur Beantwortung nötig ist. Die Website läuft über Cloudflare, das kurzlebige Server-Logs (inklusive IP-Adressen) für Betrieb und Schutz vor Angriffen führt und cookie-freies Cloudflare Web Analytics für aggregierte Seitenaufrufe, Verweise und Ladezeiten nutzt. Zudem zählt die Website direkt am Edge anonyme tägliche Gesamtsummen für Besuche und Downloads nach Land, Betriebssystem-Familie sowie verweisender Domain oder Kampagne — ohne Cookies, IP-Speicherung oder Nutzer-IDs. Die App prüft auf GitHub nach Updates; dabei sieht GitHub deine IP-Adresse.</p>
        </>],
        ["bases", "Rechtsgrundlagen", <>
          <ul>
            <li><strong>Vertragserfüllung</strong> (DSGVO Art. 6 Abs. 1 lit. b): dein Account, Sync, Freigaben, Spotify-Import und -Verlauf sowie das Finden und Abspielen von Musik.</li>
            <li><strong>Deine Einwilligung</strong> (Art. 6 Abs. 1 lit. a): Absturzberichte, optionale Google Analytics und anonyme Nutzungszählung im Browser, Scrobbling und Discord-Status. Du kannst sie jederzeit durch Ausschalten widerrufen; bereits Übermitteltes bleibt davon unberührt.</li>
            <li><strong>Berechtigte Interessen</strong> (Art. 6 Abs. 1 lit. f): sicherer und stabiler Betrieb von Website und Accounts, cookie-freies Cloudflare Web Analytics auf der Website, Update-Checks sowie Beantwortung deiner Mails.</li>
          </ul>
        </>],
        ["services", "Eingesetzte Dienste", <>
          <p>Folgende Dienste verarbeiten Daten für Mixtape: <strong>Supabase</strong> (Accounts, Sync, Web-Relay), <strong>Cloudflare</strong> (Website, cookie-freies Web Analytics und E-Mail), <strong>Google Analytics</strong> (nur im Web und nur mit deiner Einwilligung), <strong>Sentry</strong> (Absturzberichte, nur wenn aktiviert) und <strong>GitHub</strong> (Updates). Die oben genannten Musikdienste sowie Spotify, Last.fm, ListenBrainz und Discord sind eigenständige Dienste, die du über Mixtape nutzt; für sie gelten deren eigene Datenschutzrichtlinien.</p>
          <p>Einige dieser Anbieter sitzen in den Vereinigten Staaten. Datenübermittlungen stützen sich auf das EU–US Data Privacy Framework, sofern das Unternehmen zertifiziert ist, oder auf die Standardvertragsklauseln der Europäischen Kommission.</p>
          <p>Mixtape verkauft deine Daten niemals, gibt sie nicht für Werbung weiter und erstellt keine Nutzungsprofile.</p>
        </>],
        ["retention", "Speicherdauer", <>
          <ul>
            <li>Alles auf deinem Gerät bleibt dort, bis du es löschst: Verlauf leeren, Songs entfernen oder Mixtape deinstallieren (bzw. Websitedaten im Browser löschen).</li>
            <li>Dein Account und alle gesyncten Daten bleiben bestehen, bis du den Account löschst — dann wird alles endgültig entfernt, inklusive Spotify-Verlauf und -Token.</li>
            <li>Abgerufene Spotify-Plays bleiben da, bis du den Verlauf leerst oder deinen Account löschst. Der Spotify-Token wird beim Abmelden von Spotify in Mixtape gelöscht.</li>
            <li>Sentry löscht Absturzberichte innerhalb von 90 Tagen. Server-Logs bei Supabase und Cloudflare bleiben Tage bis Wochen bestehen.</li>
          </ul>
        </>],
        ["storage", "Cookies und Speicher auf deinem Gerät", <>
          <p>Mixtape setzt standardmäßig keine Cookies und betreibt weder Werbung noch seitenübergreifendes Tracking. Wenn du auf der Website oder im Webplayer „Erlauben“ wählst, setzt Google Analytics <code>_ga</code>-Cookies (die bei Widerruf gelöscht werden). Daten werden im Browser- bzw. App-Speicher (Local Storage und IndexedDB) abgelegt: deine Anmeldung, damit du angemeldet bleibst; Mediathek, Verlauf und Einstellungen; deine letzte Position im Song; zwischengespeicherte Cover und Lyrics für schnelles Laden sowie deine Antwort auf die Web-Analyse- und Nutzungsabfrage. Absturzberichte laden erst nach Aktivierung, und im Browser bleiben Google Analytics und Nutzungszählung aus, bis du „Erlauben“ wählst.</p>
        </>],
        ["rights", "Deine Rechte", <>
          <p>Du kannst Auskunft verlangen, eine Kopie erhalten, Daten berichtigen oder löschen lassen, die Verarbeitung einschränken oder ihr widersprechen sowie Einwilligungen widerrufen. Vieles geht direkt in der App:</p>
          <ul>
            <li><strong>Datenkopie:</strong> Einstellungen → Account → Daten exportieren.</li>
            <li><strong>Alles löschen:</strong> Einstellungen → Account → Account löschen.</li>
            <li><strong>Berichtigen:</strong> Profil, Namen und @Benutzernamen unter Einstellungen → Account bearbeiten.</li>
            <li><strong>Einwilligung widerrufen:</strong> Absturzberichte, Nutzungszählung oder Web-Analyse unter Einstellungen → Datenschutz ausschalten (oder über „Analyse“ im Website-Footer), Last.fm, ListenBrainz oder Discord unter Einstellungen → Verknüpfte Accounts trennen und Spotify im Spotify-Import abmelden.</li>
            <li><strong>Verlauf:</strong> leeren, abschalten oder unter Einstellungen → Datenschutz eine Private Session nutzen.</li>
          </ul>
          <p>Für alles Weitere schreib an <Mail />. Wenn du meinst, dass deine Daten unrechtmäßig verarbeitet werden, kannst du dich bei einer Datenschutzbehörde beschweren. In Österreich ist das die Datenschutzbehörde (<Out to="https://dsb.gv.at">dsb.gv.at</Out>); du kannst dich auch an die Behörde an deinem Wohnort wenden.</p>
        </>],
        ["age", "Mindestalter", <>
          <p>Um einen Mixtape-Account zu erstellen, musst du mindestens 14 Jahre alt sein. Mixtape speichert wissentlich keine Accounts jüngerer Kinder; schreib uns und wir löschen einen solchen Account.</p>
        </>],
        ["changes", "Änderungen", <>
          <p>Wenn Mixtape Daten künftig anders verarbeitet, aktualisieren wir zuerst diese Seite und setzen oben ein neues Datum.</p>
        </>],
      ],
    },
    "/terms": {
      title: "Nutzungsbedingungen",
      short: [
        "Mixtape ist kostenlos und in der Beta: Nutz es so, wie es ist, und rechne damit, dass sich Dinge ändern.",
        "Mixtape hostet keine Musik. Songs stammen von YouTube Music und deinen eigenen Dateien und gehören ihren Rechteinhabern.",
        "Geh respektvoll mit deinem @Benutzernamen und geteilten Inhalten um und missbrauch keine Server von Mixtape.",
        "Du kannst deinen Account jederzeit löschen.",
      ],
      sections: [
        ["agreement", "Diese Bedingungen", <>
          <p>Diese Bedingungen gelten für die Nutzung von Mixtape — sowohl der App als auch der Website unter mixtaped.tech. Mit der Nutzung stimmst du ihnen zu. Wie mit deinen Daten umgegangen wird, steht in der <a href="/privacy">Datenschutzerklärung</a>.</p>
        </>],
        ["service", "Was Mixtape ist", <>
          <p>Mixtape ist ein kostenloser Musikplayer, betrieben von einer Privatperson, nicht von einem Unternehmen. Er spielt Songs von YouTube Music und lokale Audiodateien auf deinem Gerät ab und kann Mediatheken aus Spotify, Apple Music und Deezer importieren. Die App ist in der Beta: Features können sich ändern, ausfallen oder wegfallen, und es gibt keine Garantie auf ständige Verfügbarkeit.</p>
        </>],
        ["music", "Musik und andere Dienste", <>
          <p>Mixtape hostet, verkauft und besitzt keine Musik. Songs, Cover und Lyrics stammen von Drittanbietern und bleiben Eigentum ihrer Rechteinhaber. Diese Dienste legen ihre eigenen Regeln fest und können jederzeit nicht mehr mit Mixtape funktionieren. Du bist für hinzugefügte Dateien und die Nutzung dessen, was du abspielst, selbst verantwortlich.</p>
        </>],
        ["account", "Dein Account", <>
          <p>Für bestimmte Funktionen brauchst du einen Account. Halt dein Passwort geheim; du bist verantwortlich für das, was über deinen Account läuft. Für die Registrierung musst du mindestens 14 Jahre alt sein.</p>
          <p>Dein @Benutzername und Anzeigename sind öffentlich. Wähl keine Namen, die andere nachahmen, in die Irre führen oder beleidigen. Mixtape kann solche Namen ändern oder einziehen.</p>
        </>],
        ["sharing", "Geteilte Inhalte", <>
          <p>Playlists, Namen, Bilder und Beschreibungen, die du teilst, bleiben deine Inhalte. Durchs Teilen erlaubst du Mixtape, sie zu speichern und den Empfängern anzuzeigen, solange die Freigabe aktiv bleibt. Teil nichts, wofür du keine Rechte hast oder das rechtswidrig, hasserfüllt oder belästigend ist.</p>
        </>],
        ["use", "Faire Nutzung", <>
          <p>Nutz die Server von Mixtape ausschließlich für Mixtape selbst: kein Scraping, keine automatisierten Massenabfragen, keine Nutzung von Web-Relay oder Resolver für fremde Apps und keine Versuche, in fremde Accounts einzudringen oder Sicherheitsmechanismen zu umgehen.</p>
        </>],
        ["ending", "Beendigung", <>
          <p>Du kannst Mixtape jederzeit beenden und deinen Account unter Einstellungen → Account löschen. Mixtape kann Accounts sperren oder löschen, die gegen diese Bedingungen verstoßen, und nennt nach Möglichkeit den Grund.</p>
        </>],
        ["liability", "Gewährleistung und Haftung", <>
          <p>Mixtape ist kostenlos und wird so bereitgestellt, wie es ist — ohne Zusage auf Fehlerfreiheit oder ständige Verfügbarkeit. Sichere alles, was du nicht verlieren willst — über „Daten exportieren“ in den Einstellungen kannst du dir eine Kopie anlegen.</p>
          <p>Mixtape haftet unbeschränkt bei Vorsatz und grober Fahrlässigkeit sowie bei Schäden an Leben, Körper oder Gesundheit. Bei leichter Fahrlässigkeit besteht Haftung nur bei Verletzung wesentlicher Vertragspflichten und begrenzt auf typische, vorhersehbare Schäden. Zwingende gesetzliche Verbraucherrechte bleiben unberührt.</p>
        </>],
        ["law", "Anwendbares Recht", <>
          <p>Es gilt österreichisches Recht, soweit nicht das Recht deines Wohnsitzstaates dir als Verbraucher unverzichtbare Schutzrechte gibt. Ansprüche kannst du vor den Gerichten an deinem Wohnort geltend machen.</p>
        </>],
        ["changes", "Änderungen und Kontakt", <>
          <p>Diese Bedingungen können sich mit Mixtape weiterentwickeln. Das Datum oben zeigt die letzte Änderung. Fragen? Schreib an <Mail />.</p>
        </>],
      ],
    },
  },
  ru: {
    "/privacy": {
      title: "Политика конфиденциальности",
      short: [
        "В Mixtape нет рекламы и межсайтового трекинга; опциональная веб-аналитика (Google Analytics) выключена, пока вы её не разрешите.",
        "Для аккаунта используется Supabase: медиатека синхронизируется там, а экспортировать или удалить её целиком можно в Настройках → Аккаунт.",
        "История прослушиваний и настройки хранятся на вашем устройстве.",
        "Для поиска и воспроизведения Mixtape обращается напрямую к сервисам вроде YouTube Music и Apple Music, поэтому они видят ваш IP-адрес и запрос.",
        "Отчёты о сбоях, скробблинг и история Spotify выключены, пока вы сами их не включите.",
      ],
      sections: [
        ["who", "Кто управляет Mixtape", <>
          <p>Mixtape — бесплатный музыкальный плеер, созданный и поддерживаемый частным лицом в Австрии, а не компанией. Для целей этой политики это лицо является оператором (контролёром) данных. По любым вопросам и для реализации ваших прав пишите на <Mail />. Ответ придёт в течение месяца.</p>
        </>],
        ["what", "Какие данные обрабатывает Mixtape и зачем", <>
          <h3>На вашем устройстве</h3>
          <p>Ваша медиатека (треки, плейлисты, лайки, папки), история прослушиваний, недавние запросы, настройки, правки сведений о треках, собственные тексты песен и треки, сохранённые для офлайна (в зашифрованном виде, ключ остаётся на устройстве). Локальные аудиофайлы читаются с диска и никуда не загружаются. Устройство покидает только то, что описано ниже.</p>
          <h3>Ваш аккаунт</h3>
          <p>Для работы онлайн-функций нужен аккаунт. При создании вы указываете email и пароль либо входите через Google, что передаёт Mixtape ваше имя, email и аватар. Профиль начинается с этого имени и фото; оба можно изменить. Mixtape хранит копию вашей медиатеки, текстов и таймингов песен, а также профиля для синхронизации между устройствами. При входе сервис авторизации фиксирует стандартные технические сведения (IP-адрес, версию браузера или приложения, время входа) для защиты аккаунта.</p>
          <h3>Ваш @никнейм и публичный доступ</h3>
          <p>Ваш @никнейм, отображаемое имя и аватар публичны, чтобы люди могли находить вас и подписываться. Плейлист, которым вы поделились, или публичный профиль открывается любому по ссылке. Вы сами решаете, чем делиться, и можете закрыть доступ в любой момент.</p>
          <h3>Spotify (если подключён)</h3>
          <p>Подключение Spotify позволяет импортировать плейлисты и сохранённые треки. Mixtape также хранит токен входа Spotify на сервере и каждые полчаса подтягивает недавно прослушанные в Spotify треки в вашу Историю. Выйдите из Spotify в окне импорта Mixtape, чтобы остановить это и удалить токен.</p>
          <h3>Поиск и воспроизведение музыки</h3>
          <p>Когда вы ищете музыку, запускаете трек, открываете текст, обложку или сведения о песне, Mixtape запрашивает их напрямую с вашего устройства у соответствующих сервисов: YouTube Music (треки, поиск, обложки), Apple Music, iTunes Search API и Deezer (сведения, обложки и чарты), LRCLIB, binimum, lrc.red и NetEase Cloud Music (тексты песен), а также Google Переводчик (только при переводе текста). Они видят ваш IP-адрес и содержание запроса (поисковую фразу или название трека). Распознавание локального трека отправляет в Shazam короткий аудио-отпечаток из файла, но никогда не звук с микрофона.</p>
          <p>В веб-версии браузеры блокируют большинство прямых запросов, поэтому они идут через ретранслятор Mixtape (Supabase Edge Function), который передаёт их дальше без ваших cookie и данных входа. Mixtape не сохраняет их; Supabase ведёт кратковременные логи запросов. При запуске трека в веб-версии на резолвер Mixtape отправляется только его YouTube ID — без каких-либо иных сведений о вас — для получения аудиопотока.</p>
          <h3>Дополнительные функции</h3>
          <p><strong>Скробблинг:</strong> подключите Last.fm или ListenBrainz, и Mixtape будет отправлять туда каждый прослушанный трек. <strong>Discord:</strong> включите статус Discord (оба пункта в Настройках → Связанные сервисы), и текущий трек отобразится в вашем профиле через приложение Discord на компьютере.</p>
          <p><strong>Отчёты о сбоях:</strong> выключены, пока вы не включите их в Настройках → Конфиденциальность (Mixtape спросит один раз после первого сбоя). Отчёты уходят в Sentry без email, паролей, токенов, путей к файлам и названий треков или плейлистов. Отправка отзыва также использует Sentry при включённых отчётах, иначе — ваш почтовый клиент.</p>
          <p><strong>Анонимный подсчёт использования:</strong> ежедневная сводная статистика того, какие функции используются и удаётся ли воспроизвести треки (плюс платформа и версия приложения), без ID пользователей, cookie и названий песен. В веб-версии Mixtape спрашивает согласие один раз перед отправкой; на компьютере это можно отключить в Настройках → Конфиденциальность.</p>
          <p><strong>Google Analytics (опционально в вебе):</strong> на сайте и в веб-плеере Google Analytics загружается только после нажатия «Разрешить» (в настольном приложении не запускается никогда). При включении сервис ставит cookie <code>_ga</code> для учёта посещений, переходов и загрузок; Google Signals и персонализация рекламы отключены.</p>
          <h3>Почта, сайт и обновления</h3>
          <p>Если вы пишете в Mixtape по почте, письмо и адрес хранятся столько, сколько нужно для ответа. Сайт размещён на Cloudflare, который ведёт кратковременные логи сервера (включая IP-адреса) для работы и защиты от атак, а также использует Cloudflare Web Analytics без cookie для сводного подсчёта посещений и скорости загрузки. Сайт также ведёт анонимные суточные счётчики посещений и скачиваний на сервере Cloudflare по стране, семейству ОС и источнику перехода или кампании — без cookie, хранения IP-адресов и идентификаторов пользователей. Приложение проверяет обновления на GitHub, поэтому GitHub видит ваш IP-адрес.</p>
        </>],
        ["bases", "Правовые основания", <>
          <ul>
            <li><strong>Исполнение договора / предоставление сервиса</strong> (ст. 6(1)(b) GDPR): аккаунт, синхронизация, публикация плейлистов, импорт и история Spotify, поиск и воспроизведение музыки.</li>
            <li><strong>Ваше согласие</strong> (ст. 6(1)(a)): отчёты о сбоях, опциональная Google Analytics и анонимный подсчёт использования в вебе, скробблинг и статус Discord. Вы можете отозвать согласие в любой момент, отключив эти функции; это не отменяет уже переданное.</li>
            <li><strong>Законные интересы</strong> (ст. 6(1)(f)): поддержание работы и безопасности сайта и аккаунтов, веб-аналитика Cloudflare без cookie на сайте, проверка обновлений и ответы на ваши письма.</li>
          </ul>
        </>],
        ["services", "Сервисы, на которых работает Mixtape", <>
          <p>Данные для работы Mixtape обрабатывают: <strong>Supabase</strong> (аккаунты, синхронизация, веб-ретранслятор), <strong>Cloudflare</strong> (сайт, Web Analytics без cookie и почта), <strong>Google Analytics</strong> (только в вебе и только с вашего согласия), <strong>Sentry</strong> (отчёты о сбоях, только если включены) и <strong>GitHub</strong> (обновления). Упомянутые выше музыкальные сервисы, а также Spotify, Last.fm, ListenBrainz и Discord являются независимыми сервисами; к переданным им данным применяются их собственные политики конфиденциальности.</p>
          <p>Часть этих провайдеров расположена в США. Передача данных туда опирается на EU–US Data Privacy Framework (если компания сертифицирована) либо на Стандартные договорные положения Европейской комиссии.</p>
          <p>Mixtape никогда не продаёт ваши данные, не передаёт их для рекламы и не строит рекламные профили.</p>
        </>],
        ["retention", "Срок хранения данных", <>
          <ul>
            <li>Всё на вашем устройстве остаётся на нём, пока вы не удалите это: очистите историю, удалите треки или удалите Mixtape (или данные сайта в браузере).</li>
            <li>Аккаунт и всё, что с ним синхронизировано, хранятся до удаления аккаунта — после этого они стираются полностью, включая историю прослушиваний Spotify и токен.</li>
            <li>Подтянутая из Spotify история хранится до очистки истории или удаления аккаунта. Токен Spotify удаляется при выходе из Spotify в Mixtape.</li>
            <li>Sentry удаляет отчёты о сбоях в течение 90 дней. Логи серверов Supabase и Cloudflare хранятся от нескольких дней до нескольких недель.</li>
          </ul>
        </>],
        ["storage", "Cookie и хранилище на устройстве", <>
          <p>По умолчанию Mixtape не устанавливает cookie и не использует рекламу или межсайтовый трекинг. Если на сайте или в веб-плеере вы нажмёте «Разрешить», Google Analytics установит cookie <code>_ga</code> (они удаляются при отзыве согласия). Данные хранятся в локальном хранилище браузера или приложения (localStorage и IndexedDB): сессия входа, медиатека, история, настройки, текущая позиция в треке, кэш обложек и текстов для быстрой загрузки, а также ответ на запрос о веб-аналитике и статистике. Модуль отчётов о сбоях загружается только после включения, а в вебе Google Analytics и подсчёт использования отключены до нажатия «Разрешить».</p>
        </>],
        ["rights", "Ваши права", <>
          <p>Вы можете запросить доступ к своим данным, получить их копию, исправить или удалить их, ограничить обработку, возразить против неё и отозвать согласие. Большинство действий доступно прямо в приложении:</p>
          <ul>
            <li><strong>Копия данных:</strong> Настройки → Аккаунт → Экспорт данных.</li>
            <li><strong>Удалить всё:</strong> Настройки → Аккаунт → Удалить аккаунт.</li>
            <li><strong>Исправить данные:</strong> измените профиль, имя и @никнейм в Настройках → Аккаунт.</li>
            <li><strong>Отозвать согласие:</strong> отключите отчёты о сбоях, статистику или веб-аналитику в Настройках → Конфиденциальность (или по ссылке «Аналитика» в подвале сайта), отключите Last.fm, ListenBrainz или Discord в Настройках → Связанные сервисы и выйдите из Spotify в окне импорта.</li>
            <li><strong>История:</strong> очистите её, отключите запись или включите приватную сессию в Настройках → Конфиденциальность.</li>
          </ul>
          <p>По всем остальным вопросам пишите на <Mail />. Если вы считаете, что ваши данные обрабатываются неправомерно, вы можете подать жалобу в орган по защите данных. В Австрии это Datenschutzbehörde (<Out to="https://dsb.gv.at">dsb.gv.at</Out>); вы также можете обратиться в надзорный орган по месту жительства.</p>
        </>],
        ["age", "Возраст", <>
          <p>Для создания аккаунта Mixtape вам должно быть не менее 14 лет. Mixtape сознательно не хранит аккаунты детей младшего возраста; напишите нам, и такой аккаунт будет удалён.</p>
        </>],
        ["changes", "Изменения", <>
          <p>Если порядок обработки данных в Mixtape изменится, сначала обновится эта страница и дата в её начале.</p>
        </>],
      ],
    },
    "/terms": {
      title: "Условия использования",
      short: [
        "Mixtape бесплатен и находится в бете: используйте его как есть и учитывайте, что всё может меняться.",
        "Mixtape не хранит музыку на своих серверах. Треки воспроизводятся с YouTube Music и из ваших файлов и принадлежат их правообладателям.",
        "Соблюдайте уважение в @никнейме и публичных плейлистах и не злоупотребляйте серверами Mixtape.",
        "Вы можете удалить аккаунт в любой момент.",
      ],
      sections: [
        ["agreement", "Настоящие условия", <>
          <p>Эти условия применяются при использовании приложения Mixtape и сайта mixtaped.tech. Пользуясь ими, вы соглашаетесь с условиями. Как обрабатываются данные, описано в <a href="/privacy">Политике конфиденциальности</a>.</p>
        </>],
        ["service", "Что такое Mixtape", <>
          <p>Mixtape — бесплатный музыкальный плеер, поддерживаемый частным лицом, а не компанией. Он воспроизводит треки с YouTube Music и аудиофайлы на вашем устройстве, а также импортирует медиатеки из Spotify, Apple Music и Deezer. Приложение находится в стадии беты: функции могут меняться, временно ломаться или исчезать, а бесперебойная работа не гарантируется.</p>
        </>],
        ["music", "Музыка и сторонние сервисы", <>
          <p>Mixtape не размещает, не продаёт и не владеет музыкой. Треки, обложки и тексты поступают из сторонних сервисов и остаются собственностью их правообладателей. Эти сервисы устанавливают собственные правила и могут в любой момент прекратить работу с Mixtape. Вы сами отвечаете за добавляемые файлы и использование воспроизводимого контента.</p>
        </>],
        ["account", "Ваш аккаунт", <>
          <p>Для работы некоторых функций требуется аккаунт. Храните пароль в тайне; вы отвечаете за действия в своём аккаунте. Создавать аккаунт разрешено с 14 лет.</p>
          <p>Ваш @никнейм и отображаемое имя публичны. Не выбирайте имена, которые выдают себя за других людей, вводят в заблуждение или оскорбляют. Mixtape вправе изменить или изъять такой никнейм.</p>
        </>],
        ["sharing", "Чем вы делитесь", <>
          <p>Плейлисты, названия, изображения и описания, которыми вы делитесь, остаются вашими. Делясь ими, вы разрешаете Mixtape хранить и показывать их тем, с кем вы поделились, пока доступ открыт. Не публикуйте то, на что у вас нет прав, а также незаконный, враждебный или оскорбительный контент.</p>
        </>],
        ["use", "Добросовестное использование", <>
          <p>Не используйте серверы Mixtape ни для чего, кроме работы самого Mixtape: запрещены скрапинг, массовые автоматические запросы, использование веб-ретранслятора или резолвера сторонними приложениями, а также попытки взлома чужих аккаунтов или обхода защиты.</p>
        </>],
        ["ending", "Прекращение использования", <>
          <p>Вы можете перестать пользоваться Mixtape и удалить аккаунт в любое время в Настройках → Аккаунт. Mixtape может приостановить или удалить аккаунты, нарушающие эти условия, по возможности указав причину.</p>
        </>],
        ["liability", "Гарантии и ответственность", <>
          <p>Mixtape предоставляется бесплатно и «как есть», без гарантий отсутствия ошибок или постоянной доступности. Делайте резервные копии важных списков — в Настройках есть экспорт данных и резервная копия.</p>
          <p>Mixtape несёт неограниченную ответственность за умышленный вред, грубую неосторожность, а также за вред жизни, телу или здоровью. При лёгкой неосторожности ответственность наступает только за нарушение существенных обязательств и ограничивается типичным предсказуемым ущербом. Ничто здесь не ограничивает ваши законные права как потребителя.</p>
        </>],
        ["law", "Применимое право", <>
          <p>Применяется право Австрии, если только законы страны вашего проживания не предоставляют вам как потребителю неотчуждаемых гарантий защиты. Вы можете подавать иски в суды по месту своего жительства.</p>
        </>],
        ["changes", "Изменения и контакты", <>
          <p>Условия могут обновляться вместе с Mixtape. Дата последнего обновления указана вверху страницы. Вопросы? Пишите на <Mail />.</p>
        </>],
      ],
    },
  },
};
