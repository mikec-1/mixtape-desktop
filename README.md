<div align="center">

<img src="public/favicon.svg" width="96" alt="Mixtape logo">

# Mixtape

**All your music. Free. No ads, ever.**

Your playlists from anywhere, lyrics timed to the syllable, and a profile that's actually yours.

**[Download for Mac or Windows](https://github.com/mikec-1/mixtape-desktop/releases/latest)** &nbsp;·&nbsp; **[Open in your browser](https://www.mixtaped.tech/app)**

[Website](https://www.mixtaped.tech) &nbsp;·&nbsp; [Discord](https://discord.gg/G8uNegkJc3) &nbsp;·&nbsp; [Report a problem](https://github.com/mikec-1/mixtape-desktop/issues)

<br>

<img src="public/site/queue.webp" alt="After Hours by The Weeknd open in Mixtape, with the queue beside it">

</div>

## Bring your library

Paste a playlist link from Spotify, Apple Music, YouTube Music, Deezer or SoundCloud and it becomes a Mixtape playlist. Your Spotify data export brings your play history along too. CSV and M3U playlists work as well.

On the desktop app, you can also drag in audio files of your own. Missing tags and artwork get filled in, and you can change any of it.

## Sing along

<img src="public/site/lyrics.webp" alt="Blinding Lights with its lyrics lighting up word by word">

Words light up as they're sung. Translate them, switch them to Latin letters, or read what a line means on Genius. When one sticks with you, save it as a lyric card.

## Make it sound how you like

<img src="public/site/nowplaying.webp" alt="The Now Playing screen, with a record sliding out of its sleeve">

There's a 10-band equaliser, crossfade and a sleep timer. On the desktop app, **Edit Song** turns any track into your own version: slowed + reverb, nightcore, 8D, bass boosted, or whatever you land on with the sliders.

## Listen together

Start a Jam and up to 25 people share one queue, in sync wherever they are. Everyone can add songs. Friends join with a link, a room code or a QR code.

## Show your taste

<img src="public/site/profile.webp" alt="A Mixtape profile with a banner, badges, top artists and a listening clock">

Give your profile a banner, a song, your colours and the widgets you want. Behind it is a diary of everything you've played, and a Wrapped you can open any day of the year.

## And the rest

- **New mixes every week:** six Daily Mixes, Discover Weekly, Release Radar, On Repeat and Time Capsule.
- **Offline downloads** in the desktop app, for flights and bad signal.
- **A mini player** that stays out of the way while you do something else.
- **Scrobbling** to Last.fm and ListenBrainz, and your song on your Discord status.
- **English, German and Russian.** Artist names and song titles stay as they were written.

## Get Mixtape

- **Mac:** [Download the `.dmg`](https://github.com/mikec-1/mixtape-desktop/releases/latest) for Apple silicon or Intel
- **Windows:** [Download the `-setup.exe`](https://github.com/mikec-1/mixtape-desktop/releases/latest) for 64-bit Windows 10 or 11
- **Browser:** [Open the web player](https://www.mixtaped.tech/app) on your computer or phone

The desktop app plays without an account. The web player needs a free one, and signing in keeps your library the same everywhere.

**First time opening it on a Mac:** drag Mixtape to Applications and open it. macOS will say it can't check the app, so click **Done**, then go to System Settings → Privacy & Security and choose **Open Anyway**.

**First time on Windows:** if SmartScreen appears, choose **More info → Run anyway**.

After that, Mixtape keeps itself up to date.

## Build it yourself

Mixtape is built with Tauri 2, React, TypeScript and Rust. You need Node 22, pnpm and Rust.

```bash
pnpm install
pnpm tauri dev
```

`pnpm tauri build` makes an installer for the computer you're on.

<details>
<summary>Optional keys</summary>
<br>

The player works without these. Put the ones you want in a `.env` file.

| Key | Turns on |
|:--|:--|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Accounts |
| `VITE_LASTFM_KEY`, `VITE_LASTFM_SECRET` | Last.fm scrobbling |
| `DISCORD_CLIENT_ID` | Discord status |

</details>

## License

All rights reserved. The code is here to read, not to reuse. See [LICENSE](LICENSE).
