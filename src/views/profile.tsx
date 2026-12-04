import { type Profile, type Snap, useAccount, canSignIn, publicProfile, syncSoon, setProfile, sharedPlaylist, playlistLink, sharedLink, profileLink, claimHandle, cleanHandle } from "../account";
import { avatarSrc, safeImageUrl } from "../avatar";
import { type LucideIcon, Moon, Sunrise, Heart, Compass, Flame, Disc3, Music2, Flag, Ban, Sprout, ListMusic, Sparkles, Play, ListStart, ListEnd, Link, PinOff, Pin, Lock, Globe, Copy, Trash2, Pencil, UserCheck, UserPlus, Ellipsis, GripVertical, ChevronRight, ImagePlus, ImageOff, Plus, MapPin, CalendarDays, EyeOff, X, Palette, CaseSensitive, Sparkle, UserRound, LayoutGrid } from "lucide-react";
import { open, useSettings, plays, useOnline, useLibrary, hueOf, notify, report, libraryKey, enqueue, setPublic, duplicatePlaylist, deletePlaylist, showLibrary, play, useStore, usePaused, toggle } from "../store";
import { type CSSProperties, useState, useEffect, useId, type ReactNode, useRef, useLayoutEffect } from "react";
import { type Track, art } from "../yt";
import { slimTrack } from "../jam";
import { useFriends, reportUser, unblockUser, blockUser, unfollowUser, followUser } from "../friends";
import { FollowsDialog } from "../social";
import { useFree } from "../signin";
import { rude, RUDE } from "../rude";
import { openLink, Switch } from "./settings";
import { readTaste, genreFor, useAsync, Lost, PageLoader, pick, warn, popup, playList, listItems, copyLink, PlaylistCover, count, Section, type Crop, pickImage, Cropper, trackMenu, SongName, Artists, ago, loadArtist, Eq } from "./core";
import { Modal } from "./dialogs";

// A picture, or a deterministic blob avatar made from your @handle (Mixtape §16).
export function Avatar({ profile, className }: { profile?: Profile; className: string }) {
  return <img src={avatarSrc(profile)} alt="" className={`shrink-0 rounded-full bg-ink/[0.06] object-cover ${className}`} />;
}
// Someone's profile: their name, picture and bio, and the playlists they've made public. Your own shows all your
// playlists, public ones first, and Edit Profile opens Discord's kind of editor: choices on the left, your page live on the right.
// Before Mixtape 1.0 (22 Dec 2026), everyone here is early.
const ONE_POINT_OH = Date.UTC(2026, 11, 22);
// Theme pairs for the banner and the page's wash, like a Discord profile theme. "Auto" takes the picture's colour.
const THEMES: [string, string][] = [["#ff5a1f", "#ffb020"], ["#ff3d7f", "#7a5cff"], ["#2fb5ff", "#20e3b2"], ["#7a5cff", "#1b1b3a"], ["#20c46b", "#d6f25c"], ["#ffd166", "#ef476f"], ["#111114", "#4a4a52"], ["#f2efe9", "#c9b8a6"]];
// Name styles (Discord's Display Name Style), from the app's own display font stretched and squeezed, plus a serif and a mono.
const FONTS: [string, string][] = [["", "Bold"], ["wide", "Wide"], ["tall", "Tall"], ["serif", "Serif"], ["mono", "Mono"], ["fade", "Gradient"]];
// Name colours: your theme's first, then a few bright ones. The theme one follows your theme as it changes.
const INKS = ["var(--profile-tone)", "#ff5a1f", "#ff3d7f", "#7a5cff", "#2fb5ff", "#20c46b", "#ffd166"];
// Frames around your picture (Discord's avatar decoration): a ring in your theme turning, a soft glow, or a ring of ticks beating like a speaker.
const FRAMES: [string, string][] = [["", "None"], ["halo", "Halo"], ["glow", "Glow"], ["wave", "Beat"]];
// Flair your listening earns, worked out from your plays (snapOf) and shown beside your badges once you pick it.
const FLAIR: Record<string, [string, string, LucideIcon]> = {
  night: ["Night Owl", "A third of your plays are after 10 pm", Moon],
  early: ["Early Bird", "A fifth of your plays are before 9 am", Sunrise],
  fan: ["Superfan", "A quarter of your plays are one artist", Heart],
  explorer: ["Explorer", "50 artists or more in 90 days", Compass],
  marathon: ["Marathoner", "10 hours or more in a week", Flame],
  digger: ["Crate Digger", "You play your own music files", Disc3],
  genre: ["Top Genre", "The genre you play most", Music2],
};
// Flair that names something: the artist you're a superfan of, or your genre.
const flairName = (k: string, snap?: Snap) => k === "fan" && snap?.fan ? `${snap.fan} Superfan` : k === "genre" && snap?.genre ? snap.genre : FLAIR[k][0];
// Widgets: cards made from your listening, off until you switch them on.
const WIDGETS: [string, string, string][] = [["stats", "Listening Clock", "Your hours this week and when in the day you listen"], ["top", "Top Artists", "Your five most played artists lately"], ["repeat", "On Repeat", "Five songs you can't stop playing"], ["recent", "Recently Played", "The last songs you played"]];
// The bio links what it can: web addresses open in the browser, and @someone opens their profile.
const richBio = (text: string) => text.split(/(https?:\/\/[^\s]+|@[a-z0-9_.]{3,30})/gi).map((s, i) =>
  i % 2 === 0 ? s : s.startsWith("@") ? <button key={i} onClick={() => open({ name: "profile", id: s.toLowerCase() })} className="profile-link">{s}</button> : <button key={i} onClick={() => openLink(s)} className="profile-link">{s.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}</button>);
const HEX = /^#[0-9a-f]{6}$/i;
const safeColor = (c?: string, allowTone = false) => (c && (HEX.test(c) || (allowTone && c === "var(--profile-tone)")) ? c : undefined);
const safeBanner = (u?: string) => safeImageUrl(u, { maxData: 1_000_000, allowHttps: false });
const toneOf = (p: Profile, hue?: string) => { const tone = safeColor(p.colors?.[0]) ?? hue ?? "var(--color-accent)"; return { "--profile-tone": tone, "--profile-tone2": safeColor(p.colors?.[1]) ?? tone } as CSSProperties; };
// Your widgets' and flair's numbers, from the plays Home reads (readTaste). Nothing when history is off.
async function snapOf(): Promise<Snap | undefined> {
  if (!useSettings.getState().history) return;
  const t = await readTaste(), genre = (await genreFor(t).catch(() => undefined))?.name, n = Math.max(1, t.total), h = t.hours, peak = Math.max(1, ...h), at = (hs: number[]) => hs.reduce((s, i) => s + h[i], 0) / n, enough = t.total >= 20;
  const earned = Object.keys(FLAIR).filter((k) => ({ night: enough && at([22, 23, 0, 1, 2, 3]) >= 1 / 3, early: enough && at([5, 6, 7, 8]) >= 0.2, fan: enough && (t.top[0]?.n ?? 0) / n >= 0.25, explorer: t.artists >= 50, marathon: t.week >= 36e3, digger: t.local >= 5, genre: !!genre })[k]);
  // The last five different songs, newest first, with when each was played.
  const recent: { t: Track; at: number }[] = [];
  let looked = 0;
  await plays((p) => (!recent.some((r) => r.t.id === p.t.id) && recent.push({ t: slimTrack(p.t), at: p.at }), recent.length < 5 && ++looked < 200)).catch(() => {});
  return { genre, recent, top: t.top.slice(0, 5).map((a) => ({ name: a.name, id: a.id, thumb: a.tracks[0]?.thumb })), repeat: (t.repeat.length ? t.repeat : t.most).slice(0, 5).map(slimTrack), week: Math.round(t.week / 60), songs: t.played.size, artists: t.artists, hours: h.map((x) => Math.round((x / peak) * 100)), earned, ...(earned.includes("fan") && { fan: t.top[0].name }) };
}
type Badge = [string, string, LucideIcon];
export function ProfilePage({ id }: { id: string }) {
  const online = useOnline(), ns = useSettings((s) => s.look) === "nonchalant";
  const me = useAccount((s) => s.user?.id);
  const mine = useAccount((s) => s.user?.id === id || (!!s.profile?.handle && id === `@${s.profile.handle}`));
  const synced = useAccount((s) => (mine ? s.synced : 0)); // your own: as it is after each sync
  const own = useAccount((s) => (mine ? s.profile : undefined)), playlists = useLibrary((s) => s.playlists);
  const followingMap = useFriends((s) => s.following);
  const { data, error } = useAsync(() => (canSignIn ? publicProfile(id) : Promise.reject(new Error("Accounts aren’t set up"))), [id, online, synced]);
  const profile = own ?? data?.profile;
  const pic = profile && avatarSrc(profile), { data: hue } = useAsync(() => (pic ? hueOf(pic) : Promise.resolve(undefined)), [pic]);
  // What they're playing now: yours from the player, a friend's from their shared activity.
  const friendNow = useFriends((s) => s.items.find((f) => f.id === data?.id && f.playing && !!f.updated_at && Date.now() - Date.parse(f.updated_at) < 3 * 60e3)?.track);
  // On someone else's profile: which of the people you follow follow them too, computed server-side.
  const mutuals = !mine ? data?.mutuals : undefined;
  const mutual = !mutuals?.count || !mutuals.names.length
    ? undefined
    : mutuals.count === 1
      ? `Followed by ${mutuals.names[0]}`
      : mutuals.count === 2
        ? `Followed by ${mutuals.names[0]} and ${mutuals.names[1]}`
        : `Followed by ${mutuals.names[0]}, ${mutuals.names[1]} and ${mutuals.count - 2} other${mutuals.count - 2 === 1 ? "" : "s"} you follow`;
  const [editing, setEditing] = useState(false), [blockedNow, setBlocked] = useState<boolean>(), [follows, setFollows] = useState<"followers" | "following">();
  // Your widgets and flair keep up with your listening: worked out again each visit, published only when they changed.
  const showing = !!(own?.widgets?.length || own?.flair?.length);
  useEffect(() => void (mine && showing && snapOf().then((snap) => JSON.stringify(snap) !== JSON.stringify(useAccount.getState().profile?.snap) && setProfile({ snap }))), [mine, showing]);
  if (data === null) return <Lost title="No profile here" text="There’s no Mixtape profile here any more." />;
  if (!data && error) return <Lost why={error} title="Couldn’t open this profile" text="Check your connection and try again." />;
  if (!data || !profile) return <PageLoader say="Knocking on their door…" />;
  const name = profile.name || "Mixtape Listener";
  const uid = data.id;
  const isFollowing = uid ? (followingMap[uid] ?? !!data.is_following) : false;
  const followerCount = (data.followers ?? 0) + (uid && followingMap[uid] !== undefined && followingMap[uid] !== !!data.is_following ? (followingMap[uid] ? 1 : -1) : 0);
  const blocked = blockedNow ?? !!data.blocked, failed = (e: unknown) => notify({ text: e instanceof Error ? e.message : "Something went wrong", warn: true });
  // Block asks first; Report picks a reason and sends it, nothing more.
  const reasons = ["Offensive name or picture", "Offensive playlists", "Spam", "Pretending to be someone", "Something else"];
  const more = (e: { currentTarget: HTMLElement }) => uid && pick([
    { text: "Report…", icon: Flag, items: reasons.map((r) => ({ text: r, action: () => void reportUser(uid, r).catch(failed) })) },
    blocked ? { text: `Unblock ${name}`, icon: Ban, action: () => void unblockUser(uid, name).then(() => setBlocked(false), failed) }
      : { text: `Block ${name}`, icon: Ban, action: () => warn(`Block ${name}?`, "Block", () => void blockUser(uid, name).then(() => setBlocked(true), failed), "You’ll stop following each other, and they won’t find you, see your profile or what you play, or ask you to Jam. They aren’t told.") },
  ], e.currentTarget);
  const toggleFollowPerson = () => {
    if (!uid) return;
    void (isFollowing ? unfollowUser(uid, name) : followUser(uid, name)).catch((e) => notify({ text: e instanceof Error ? e.message : "Couldn’t update follow", warn: true }));
  };
  // Yours: every playlist, split into public and private. Theirs: only what they've made public.
  type Tile = { id: string; name: string; cover?: string; count: number; tracks: Track[]; public: boolean };
  const shown: Tile[] = mine ? playlists.map((p) => ({ id: p.id, name: p.name, cover: p.cover, count: p.tracks.length, tracks: p.tracks, public: !!p.public })) : data.playlists.map((p) => ({ ...p, tracks: p.thumbs.map((thumb, i) => ({ id: `${i}`, title: "", artists: [], thumb: thumb ?? undefined })), public: true }));
  const pub = shown.filter((p) => p.public), priv = shown.filter((p) => !p.public);
  // Pinned, like Liner's: up to three public playlists shown big above the rest.
  const pins = (profile.pinned ?? []).map((k) => pub.find((p) => p.id === k)).filter((p): p is Tile => !!p), rest = pub.filter((p) => !pins.includes(p));
  const pin = (p: Tile) => { const now = profile.pinned ?? []; setProfile({ pinned: now.includes(p.id) ? now.filter((k) => k !== p.id) : [...now.filter((k) => pub.some((q) => q.id === k)), p.id].slice(-3) }); };
  const stats: [string, number][] = [[pub.length === 1 ? "Public Playlist" : "Public Playlists", pub.length], [followerCount === 1 ? "Follower" : "Followers", Math.max(0, followerCount)], ["Following", data.following ?? 0]];
  // Badges come from what anyone can see, so they mean the same on every profile.
  const badges = ([
    profile.since && profile.since < ONE_POINT_OH && ["Early Listener", "Here before Mixtape 1.0", Sprout],
    pub.length >= 5 && ["Curator", "Five or more public playlists", ListMusic],
    followerCount >= 10 && ["Crowd Favourite", "Ten or more followers", Sparkles],
  ].filter(Boolean)) as Badge[];
  const go = (p: { id: string }) => open(mine ? { name: "playlist", id: p.id } : { name: "shared", id: `${uid ?? id}/${p.id}` });
  // Like the playlist's own ⋯ menu, cut down: play it, queue it, share it, and for yours, show or hide it here.
  const theirs = (p: Tile, use: (ts: Track[]) => void) => () => void sharedPlaylist(`${uid ?? id}/${p.id}`).then((d) => d && use(d.playlist.tracks), report);
  const menu = (p: Tile) => {
    const from = libraryKey("playlist", p.id), link = mine ? playlistLink(p.id) : sharedLink(`${uid ?? id}/${p.id}`);
    popup([
      { text: "Play", icon: Play, action: mine ? () => playList(p.tracks, from) : theirs(p, (ts) => playList(ts)) },
      ...(mine ? listItems(p.tracks, from, p.id) : [{ text: "Play Next", icon: ListStart, action: theirs(p, (ts) => enqueue(ts, true)) }, { text: "Add to Queue", icon: ListEnd, action: theirs(p, (ts) => enqueue(ts, false)) }]),
      { item: "Separator" as const },
      ...(p.public ? [{ text: "Copy Link", icon: Link, action: () => copyLink(link) }] : []),
      ...(mine && p.public ? [pins.includes(p) ? { text: "Unpin from Profile", icon: PinOff, action: () => pin(p) } : { text: "Pin to Profile", icon: Pin, action: () => pin(p) }] : []),
      ...(mine ? [
        p.public ? { text: "Make Private", icon: Lock, action: () => setPublic(p.id, false) } : { text: "Make Public", icon: Globe, action: () => (setPublic(p.id, true), syncSoon(0)) },
        { text: "Duplicate", icon: Copy, action: () => open({ name: "playlist", id: duplicatePlaylist(p.id)! }) },
        { item: "Separator" as const },
        { text: "Delete Playlist", icon: Trash2, action: () => warn(`Delete “${p.name}” from Library?`, "Delete", () => deletePlaylist(p.id), "This will delete it from your Library.") },
      ] : []),
    ]);
  };
  const grid = (list: Tile[]) => (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-5 gap-y-6">
      {list.map((p) => (
        <li key={p.id} className="relative" onContextMenu={(e) => (e.preventDefault(), menu(p))}>
          <button onClick={() => go(p)} aria-label={`Open ${p.name}`} className="hit" />
          <div className="pointer-events-none relative aspect-square w-full overflow-hidden rounded-xl bg-ink/[0.06] shadow-sm"><PlaylistCover id={p.id} cover={p.cover} tracks={p.tracks} /></div>
          <div className="sys pointer-events-none mt-2.5 truncate text-[16px] font-semibold tracking-[-0.01em]">{p.name}</div>
          <div className="sys pointer-events-none truncate text-[14px] text-muted">{count(p.count)}</div>
        </li>
      ))}
    </ul>
  );
  return (
    <div className={`profile-page animate-enter ${ns ? "ns-page" : ""}`} style={toneOf(profile, hue)}>
      <ProfileFace profile={profile} stats={stats} badges={badges} mine={mine} mutual={mutual} onCounts={me && uid ? setFollows : undefined} onEdit={() => setEditing(true)} now={mine ? <MyNow /> : friendNow && <NowCard t={friendNow} paused={false} />} pinned={pins.length > 0 && (
        // Pinned playlists like Liner's: big covers with the name on them, a card of their own beside the rest.
        <section key="pins" className="profile-card profile-pinned">
          <h2>Pinned Playlists</h2>
          <ul>{pins.map((p) => (
            <li key={p.id} onContextMenu={(e) => (e.preventDefault(), menu(p))}>
              <button onClick={() => go(p)} aria-label={`Open ${p.name}`}>
                <PlaylistCover id={p.id} cover={p.cover} tracks={p.tracks} />
                <span className="profile-pin" aria-hidden="true"><Pin size={13} className="fill-current" /></span>
                <span className="profile-pin-name"><b>{p.name}</b><small>{count(p.count)}</small></span>
              </button>
            </li>
          ))}</ul>
        </section>
      )} actions={<>
        {mine && <button onClick={() => setEditing(true)}><Pencil size={15} />Edit profile</button>}
        {!mine && me && uid && (blocked ? <button onClick={() => void unblockUser(uid, name).then(() => setBlocked(false), failed)}><Ban size={15} />Unblock</button>
          : <button onClick={toggleFollowPerson} aria-pressed={isFollowing}>{isFollowing ? <UserCheck size={16} /> : <UserPlus size={16} />}{isFollowing ? "Following" : "Follow"}</button>)}
        <button onClick={() => copyLink(profileLink(id, profile.handle))}><Link size={15} />Copy link</button>
        {!mine && me && uid && <button onClick={more} aria-label="More" title="More"><Ellipsis size={16} /></button>}
        {mine && <span className="profile-tip"><GripVertical size={14} aria-hidden /><b>Tip</b> Drag a card to rearrange</span>}
      </>} />
      <div className="profile-collection">
        {(rest.length > 0 || !pins.length) && <Section title="Public Playlists">
          {rest.length ? grid(rest) : (
            <div className="profile-empty">
              <span className="profile-sleeve" aria-hidden="true"><Disc3 size={32} strokeWidth={1.2} /></span>
              <div><p className="font-semibold">{!mine ? "No public playlists yet" : shown.length ? "Nothing public yet" : "Make your first playlist"}</p>
                {mine && <><p className="mt-1 text-sm text-muted">{shown.length ? "Right-click a playlist below and choose Make Public to show it here." : "Playlists you make show here, and you choose which ones everyone can see."}</p>
                {!shown.length && <button onClick={() => showLibrary("playlists")} className="press mt-2 inline-flex items-center gap-1 text-sm font-semibold text-accent">Open library <ChevronRight size={14} /></button>}</>}
              </div>
            </div>
          )}
        </Section>}
        {mine && priv.length > 0 && <Section title="Private Playlists">{grid(priv)}</Section>}
      </div>
      {follows && uid && <FollowsDialog id={uid} name={name} start={follows} counts={[stats[1][1], stats[2][1]]} onClose={() => setFollows(undefined)} />}
      {editing && <ProfileSheet profile={profile} lists={pub} hue={hue} stats={stats} badges={badges} ns={ns} onClose={() => setEditing(false)} />}
    </div>
  );
}
// The top of a profile: banner, picture and status, name and badges, then the cards. The page and Edit Profile's
// live preview both draw it; mine adds the edit buttons, which the preview leaves out.
// The Beat frame: 48 bars round the picture, each with its own tempo and start so they never move as one.
const BEAT = Array.from({ length: 48 }, (_, i) => [i * 7.5, .38 + ((i * 37) % 29) / 40, -((i * 53) % 41) / 30]);
function Beat() {
  const id = useId();
  return <svg className="profile-beat" viewBox="0 0 100 100" aria-hidden>
    <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--profile-tone)" /><stop offset="1" stopColor="var(--profile-tone2)" /></linearGradient></defs>
    <g fill={`url(#${id})`}>{BEAT.map(([a, d, w]) => <g key={a} transform={`rotate(${a} 50 50)`}><rect x="49.1" y="1.5" width="1.8" height="10" rx=".9" style={{ "--d": `${d}s`, "--w": `${w}s` } as CSSProperties} /></g>)}</g>
  </svg>;
}
// Their local time, kept current to the minute.
function LocalTime({ tz }: { tz: string }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 3e4); return () => clearInterval(t); }, []);
  try { return <>{new Date().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", timeZone: tz })}</>; } catch { return null; }
}
function ProfileFace({ profile, stats, badges, mine, onEdit, actions, now, pinned, mutual, onCounts }: { profile: Profile; stats: [string, number][]; badges: Badge[]; mine?: boolean; mutual?: string; onEdit?: () => void; onCounts?: (which: "followers" | "following") => void; actions?: ReactNode; now?: ReactNode; pinned?: ReactNode }) {
  const song = profile.song, { data: songHue } = useAsync(() => { const src = song && art(song.thumb, 120); return src ? hueOf(src) : Promise.resolve(undefined); }, [song?.thumb]);
  const [crop, setCrop] = useState<Crop>(), cropPicture = (image: Blob) => setCrop({ image, wide: 1, size: 256, use: (avatar) => setProfile({ avatar }) }), cropBanner = (image: Blob) => setCrop({ image, wide: 3, size: 960, use: (banner) => setProfile({ banner }) });
  const picture = useRef<HTMLInputElement>(null), choosePicture = () => pickImage(picture.current, cropPicture);
  const banner = useRef<HTMLInputElement>(null), chooseBanner = () => pickImage(banner.current, cropBanner);
  const snap = profile.snap, [statusing, setStatusing] = useState(false);
  const hide = (w: string, name: string): ProfileCard[3] => mine && [`Hide ${name}`, () => setProfile({ widgets: profile.widgets?.filter((x) => x !== w) })];
  const flair = (profile.flair ?? []).filter((f) => FLAIR[f] && snap?.earned.includes(f));
  const safeProfileBanner = safeBanner(profile.banner), safeInk = safeColor(profile.ink, true);
  return <>
    {/* The banner: your picture, or your theme's two colours, fading into the page. */}
    <div className="profile-banner group/banner" style={safeProfileBanner ? { backgroundImage: `url("${safeProfileBanner}")` } : undefined}>
      {mine && <>
        <button onClick={() => (profile.banner ? popup([{ text: "Choose Banner…", icon: ImagePlus, action: chooseBanner }, { text: "Remove Banner", icon: ImageOff, action: () => setProfile({ banner: undefined }) }]) : chooseBanner())} className="profile-banner-edit"><ImagePlus size={15} />{profile.banner ? "Change Banner" : "Add Banner"}</button>
        <input ref={banner} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && cropBanner(e.target.files[0]), (e.target.value = ""))} />
        {crop && <Cropper {...crop} onClose={() => setCrop(undefined)} />}
      </>}
    </div>
    <header className="profile-mast">
      <div className="profile-avatar" data-frame={profile.frame || undefined}>
        {profile.frame === "wave" && <Beat />}
        {mine ? <>
          {/* Yours: hover shows it's changeable, as in Account. */}
          <button onClick={() => (profile.avatar ? popup([{ text: "Choose Picture…", icon: ImagePlus, action: choosePicture }, { text: "Remove Picture", icon: ImageOff, action: () => warn("Remove your picture?", "Remove", () => setProfile({ avatar: undefined })) }]) : choosePicture())} aria-label="Change Picture" title="Change Picture" className="press group/avatar relative rounded-full">
            <Avatar profile={profile} className="profile-portrait" />
            <span className="absolute inset-0 grid place-items-center rounded-full bg-black/50 text-white opacity-0 transition-opacity group-hover/avatar:opacity-100"><ImagePlus size={26} /></span>
          </button>
          <input ref={picture} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && cropPicture(e.target.files[0]), (e.target.value = ""))} />
        </> : <Avatar profile={profile} className="profile-portrait" />}
        {/* The status bubble, as Discord's: what's on your mind, or for you an invitation to set one. */}
        {(profile.status || (mine && onEdit)) && (mine
          ? <button onClick={() => setStatusing(true)} className={`profile-status ${profile.status ? "" : "profile-status-empty"}`}>{profile.status || <><Plus size={13} />Song of the day?</>}</button>
          : <p className="profile-status">{profile.status}</p>)}
        {statusing && <StatusSheet profile={profile} onClose={() => setStatusing(false)} />}
      </div>
      <div className="profile-identity">
        <div className="profile-namerow">
          <h1 data-font={profile.font || undefined} style={safeInk ? { "--name-ink": safeInk } as CSSProperties : undefined}>{profile.name || "Mixtape Listener"}</h1>
          {/* The profile song, MySpace-style, right by your name: the whole chip plays it (only when asked). */}
          {song && <ProfileTune song={song} hue={songHue} />}
        </div>
        <div className="profile-line">
          {profile.handle && <span className="profile-handle"><i>@</i>{profile.handle}</span>}
          {profile.pronouns && <span className="profile-pronouns">{profile.pronouns}</span>}
          <span>{onCounts ? <button onClick={() => onCounts("followers")} className="profile-count"><b>{stats[1][1].toLocaleString()}</b> {stats[1][0].toLowerCase()}</button> : <><b>{stats[1][1].toLocaleString()}</b> {stats[1][0].toLowerCase()}</>}</span>
          {profile.place && <span className="profile-place"><MapPin size={13} />{profile.place}{profile.tz && <> · <LocalTime tz={profile.tz} /></>}</span>}
          {profile.since && <span>Joined {new Date(profile.since).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</span>}
        </div>
        {/* Badges and the flair you chose, on a row of their own under the facts. */}
        {badges.length + flair.length > 0 && <ul className="profile-badges">
            {badges.map(([label, why, Icon]) => <li key={label} title={`${label}: ${why}`}><Icon size={13} strokeWidth={2.25} /><span>{label}</span></li>)}
            {flair.map((f) => { const [, why, Icon] = FLAIR[f]; return <li key={f} className="profile-flair" title={f === "fan" && snap?.fan ? `Superfan of ${snap.fan}` : why}><Icon size={13} strokeWidth={2.25} /><span>{flairName(f, snap)}</span></li>; })}
        </ul>}
        {mutual && <p className="profile-mutual">{mutual}</p>}
        {actions && <div className="profile-actions">{actions}</div>}
      </div>
    </header>
    {/* Two columns, each card dropped into the shorter one by a rough height, so the tops line up and nothing overlaps. */}
    <ProfileCards order={profile.order} onOrder={mine ? (order) => setProfile({ order }) : undefined} list={[
      ["about", <section key="about" className="profile-card profile-about">
        <h2>About me</h2>
        {mine ? <BioField bio={profile.bio} /> : profile.bio ? <p className="profile-bio">{richBio(profile.bio)}</p> : <p className="profile-bio text-muted">No bio yet.</p>}
        <dl className="profile-stats">{stats.map(([label, n], i) => <div key={label} className={i && onCounts ? "profile-count relative" : undefined}>{i > 0 && onCounts && <button onClick={() => onCounts(i === 1 ? "followers" : "following")} aria-label={`${n} ${label}`} className="hit" />}<dt>{label}</dt><dd>{n.toLocaleString()}</dd></div>)}</dl>
        {profile.since && <p className="profile-since"><CalendarDays size={14} />Member since {new Date(profile.since).toLocaleDateString(undefined, { month: "short", year: "numeric" })}</p>}
      </section>, 220],
      !!pinned && ["pinned", pinned, 280, mine && ["Unpin All", () => setProfile({ pinned: [] })]],
      !!now && ["now", now, 140],
      /* Widgets, like Liner's modules: in the order you switched them on. */
      ...(snap ? profile.widgets ?? [] : []).map((w): ProfileCard | false | null => !snap ? null : w === "stats" ? snap.songs > 0 && [w, <ClockCard key={w} snap={snap} />, 260, hide(w, "Listening Clock")]
        : w === "top" && snap.top.length ? [w,
        <section key={w} className="profile-card">
          <h2>Top artists</h2>
          <ol className="profile-top">{snap.top.map((a, i) => <li key={a.name}><button onClick={() => a.id && open({ name: "artist", id: a.id, by: a.name })} title={a.name}><ArtistPic a={a} /><b>{i + 1}</b><span>{a.name}</span></button></li>)}</ol>
        </section>, 250, hide(w, "Top Artists")] : w === "repeat" && snap.repeat.length ? [w,
        <section key={w} className="profile-card">
          <h2>On repeat</h2>
          <ol className="profile-repeat">{snap.repeat.map((t, i) => <li key={t.id}><button onClick={() => play(snap.repeat, i)} onContextMenu={(e) => (e.preventDefault(), trackMenu(t))}><b>{i + 1}</b><span className="profile-repeat-art"><img src={art(t.thumb, i ? 80 : 160)} alt="" /><Play size={i ? 14 : 18} className="fill-current" /></span><span className="min-w-0 flex-1"><span className="block truncate font-semibold"><SongName t={t} /></span><span className="block truncate text-[13px] text-muted"><Artists list={t.artists} /></span></span></button></li>)}</ol>
        </section>, 90 + 52 * snap.repeat.length, hide(w, "On Repeat")] : w === "recent" && snap.recent?.length ? [w,
        <section key={w} className="profile-card">
          <h2>Recently played</h2>
          <ol className="profile-repeat profile-recent">{snap.recent.map(({ t, at }, i, all) => <li key={t.id}><button onClick={() => play(all.map((r) => r.t), i)} onContextMenu={(e) => (e.preventDefault(), trackMenu(t))}><span className="profile-repeat-art"><img src={art(t.thumb, 80)} alt="" /><Play size={14} className="fill-current" /></span><span className="min-w-0 flex-1"><span className="block truncate font-semibold"><SongName t={t} /></span><span className="block truncate text-[13px] text-muted"><Artists list={t.artists} /></span></span><time className="text-[12px] text-muted tabular-nums">{ago(at)}</time></button></li>)}</ol>
        </section>, 70 + 50 * snap.recent.length, hide(w, "Recently Played")] : null),
      /* Yours with no widgets yet: Discord's nudge to show off a bit more. */
      mine && !!onEdit && !profile.widgets?.length && ["nudge",
        <button key="nudge" onClick={onEdit} className="profile-card profile-song-empty profile-nudge">
          <span className="profile-nudge-art" aria-hidden="true"><i /><i /><i /></span>
          <span className="font-semibold text-ink">Show off your listening</span>
          <span className="text-sm text-muted">Add your top artists, what’s on repeat, and your listening clock.</span>
        </button>, 130],
    ]} />
  </>;
}
// A card can carry a way to hide it, offered on right-click (a song or artist inside keeps its own menu).
type ProfileCard = [string, ReactNode, number, ([string, () => void] | false)?];
// Yours can be dragged into a new order: the card lifts and follows the pointer, a dashed outline holds the slot it
// would land in, and the others slide aside (FLIP), as Home's cards do. order: the keys as you last left them.
function ProfileCards({ list, order, onOrder }: { list: (false | null | undefined | 0 | ProfileCard)[]; order?: string[]; onOrder?: (order: string[]) => void }) {
  const cards = list.filter((c): c is ProfileCard => !!c), rank = (k: string, i: number) => { const n = order?.indexOf(k) ?? -1; return n < 0 ? 1e3 + i : n; };
  const [drag, setDrag] = useState<{ k: string; keys: string[]; x: number; y: number; w: number; h: number }>();
  const box = useRef<HTMLDivElement>(null), moved = useRef(false), flipFrom = useRef<Map<string, DOMRect>>(undefined);
  const sorted = drag ? drag.keys.flatMap((k) => cards.filter((c) => c[0] === k)) : cards.map((c, i) => [c, rank(c[0], i)] as const).sort((a, b) => a[1] - b[1]).map(([c]) => c);
  // The lifted card's slide home starts from where it hangs, not from its outline.
  const snap = (home?: boolean) => (flipFrom.current = new Map([...box.current!.querySelectorAll("[data-card]")].map((el) => [el.getAttribute("data-card")!, (home && el.querySelector(".profile-slot") && box.current!.querySelector(".profile-lift") || el).getBoundingClientRect()])));
  useLayoutEffect(() => {
    const m = flipFrom.current;
    flipFrom.current = undefined;
    box.current?.querySelectorAll("[data-card]").forEach((el) => { const r = m?.get(el.getAttribute("data-card")!), n = el.getBoundingClientRect(), dx = r ? r.left - n.left : 0, dy = r ? r.top - n.top : 0; if (dx || dy) el.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], { id: "flip", duration: 300, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }); });
  });
  const grab = (k: string) => (e: React.PointerEvent<HTMLElement>) => {
    moved.current = false;
    if (e.button || e.pointerType === "touch" || (e.target as Element).closest("input, textarea, [contenteditable]")) return; // a finger scrolls
    const r = e.currentTarget.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY, dx = x0 - r.left, dy = y0 - r.top;
    let keys = sorted.map((c) => c[0]), last: string | null | undefined;
    // Placed against the cards' box, which holds absolutely placed things (its container query contains it).
    const go = (ev: PointerEvent) => {
      if (!moved.current && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return;
      moved.current = true;
      document.documentElement.classList.add("dragging");
      const b = box.current!.getBoundingClientRect(), still = (n: Element) => !n.getAnimations().some((a) => a.id === "flip"); // a card still sliding aside doesn't count yet
      const over = document.elementsFromPoint(ev.clientX, ev.clientY).find((n) => n.hasAttribute("data-card") && still(n))?.getAttribute("data-card");
      // One swap per card you move onto: after it, the pointer has to leave that card first, or the two trade places back and forth.
      if (over !== last && (last = over) && over !== k) { const to = keys.indexOf(over), from = keys.indexOf(k); keys = keys.filter((x) => x !== k); keys.splice(from < to ? keys.indexOf(over) + 1 : keys.indexOf(over), 0, k); snap(); }
      setDrag({ k, keys, x: ev.clientX - b.left - dx, y: ev.clientY - b.top - dy, w: r.width, h: r.height });
    };
    const end = () => {
      removeEventListener("pointermove", go), removeEventListener("pointerup", end), removeEventListener("pointercancel", end);
      if (!moved.current) return;
      document.documentElement.classList.remove("dragging");
      snap(true), setDrag(undefined), onOrder?.(keys);
    };
    addEventListener("pointermove", go), addEventListener("pointerup", end), addEventListener("pointercancel", end);
  };
  const cols: ReactNode[][] = [[], []], h = [0, 0];
  sorted.forEach(([key, node, height, hide], i) => {
    const k = h[1] < h[0] ? 1 : 0, lifted = drag?.k === key;
    h[k] += height + 14;
    cols[k].push(<div key={key} data-card={key} style={{ order: i }} onPointerDown={onOrder && grab(key)} onClickCapture={(e) => moved.current && (e.stopPropagation(), (moved.current = false))} onContextMenu={hide ? (e) => void (!e.defaultPrevented && (e.preventDefault(), popup([{ text: hide[0], icon: EyeOff, action: hide[1] }]))) : undefined}>
      {lifted ? <div className="profile-slot" style={{ height: drag.h }} /> : node}
    </div>);
  });
  // The lifted card sits outside the columns, so the cards sliding aside never carry it or paint over it.
  const held = drag && cards.find((c) => c[0] === drag.k)?.[1];
  return <div ref={box} className="profile-cards"><div className="profile-grid">{cols.map((c, i) => <div key={i} className="profile-col">{c}</div>)}</div>{held && <div className="profile-lift" style={{ left: drag.x, top: drag.y, width: drag.w }}>{held}</div>}</div>;
}
// Listening Clock: a day as 24 bars, the busiest hour lit in your theme, with this week's hours above.
function ClockCard({ snap }: { snap: Snap }) {
  const peak = snap.hours.indexOf(Math.max(...snap.hours)), when = peak >= 22 || peak < 4 ? "after dark" : peak < 9 ? "in the morning" : peak < 17 ? "in the daytime" : "in the evening";
  const hour = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: "numeric" });
  return (
    <section className="profile-card profile-clock">
      <h2>Listening clock</h2>
      <dl className="profile-stats !mt-0 !border-0 !pt-0">
        <div><dt>This week</dt><dd>{snap.week >= 60 ? `${Math.round(snap.week / 6) / 10} h` : `${snap.week} min`}</dd></div>
        <div><dt>Songs · 90 days</dt><dd>{snap.songs.toLocaleString()}</dd></div>
        <div><dt>Artists</dt><dd>{snap.artists.toLocaleString()}</dd></div>
      </dl>
      <div className="profile-bars" role="img" aria-label={`Listens most ${when}, around ${hour(peak)}`}>{snap.hours.map((v, h) => <i key={h} data-peak={h === peak || undefined} style={{ height: `${Math.max(6, v)}%` }} />)}</div>
      <p className="profile-bars-axis" aria-hidden="true"><span>{hour(0)}</span><span>{hour(6)}</span><span>{hour(12)}</span><span>{hour(18)}</span></p>
      <p className="mt-2 text-[13px] text-muted">Mostly {when}, around {hour(peak)}.</p>
    </section>
  );
}
// An artist's photo when YouTube Music has one, else the cover of their song you play most.
function ArtistPic({ a }: { a: Snap["top"][number] }) {
  const { data: p } = useAsync(() => (a.id?.startsWith("UC") ? loadArtist(a.id, a.name).page : Promise.resolve(undefined)), [a.id]);
  const src = p?.banner ? art(p.banner, 160) : a.thumb && art(a.thumb, 160);
  return src ? <img src={src} alt="" /> : <span className="profile-top-none" />;
}
// The profile song in a rounded box as tall as your name: cover, title and artist, tinted by the cover. Click to
// play or pause; the cover shows an EQ while it plays. It reads the player itself, so ticks don't redraw the page.
function ProfileTune({ song, hue }: { song: Track; hue?: string }) {
  const on = useStore((s) => s.queue[s.index]?.id === song.id), paused = usePaused(), spin = on && !paused;
  return <button onClick={() => (on ? toggle() : play([song], 0))} onContextMenu={(e) => (e.preventDefault(), trackMenu(song))} aria-label={spin ? `Pause ${song.title}` : `Play ${song.title}`} title="Profile song" data-on={spin || undefined} className="profile-tune" style={hue ? { "--song-tone": hue } as CSSProperties : undefined}>
    {/* A record with the cover as its label, always turning; the label shows Play, or the EQ while it plays. */}
    <span className="profile-disc"><i><img src={art(song.thumb, 160)} alt="" /></i><span>{spin ? <Eq paused={false} /> : <Play size={14} className="fill-current" />}</span></span>
    <span className="min-w-0"><b className="block truncate"><SongName t={song} /></b><span className="block truncate"><Artists list={song.artists} /></span></span>
  </button>;
}
// Listening Now: the song playing, with the EQ moving. Yours reads the player in its own component, so its ticks don't redraw the page.
const NowCard = ({ t, paused }: { t: Track; paused: boolean }) => (
  <section className="profile-card profile-now" onContextMenu={(e) => (e.preventDefault(), trackMenu(t))}>
    <h2>Listening now<Eq paused={paused} /></h2>
    <div className="flex items-center gap-3">
      <img src={art(t.thumb, 120)} alt="" className="size-12 shrink-0 rounded-md bg-disc object-cover" />
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold"><SongName t={t} /></div>
        <div className="truncate text-sm text-muted"><Artists list={t.artists} /></div>
      </div>
    </div>
  </section>
);
function MyNow() {
  const t = useStore((s) => s.queue[s.index]), paused = usePaused();
  return t && !paused ? <NowCard t={t} paused={paused} /> : null;
}
// Set Status, as Discord's: its own little sheet with your picture and the bubble changing as you type, so it
// doesn't send you scrolling through Edit Profile. One tap fills in what's playing.
// Your own bio edits in place: click the prompt (or the pencil once there's a bio) and it becomes a box right there. Enter or clicking away saves, Esc backs out.
function BioField({ bio }: { bio?: string }) {
  const [on, setOn] = useState(false), [text, setText] = useState(""), open = () => (setText(bio ?? ""), setOn(true));
  if (!on) return bio ? <div className="profile-bio-view"><p className="profile-bio">{richBio(bio)}</p><button onClick={open} aria-label="Edit Bio" title="Edit Bio"><Pencil size={14} /></button></div> : <button onClick={open} className="profile-bio text-left text-muted hover:text-ink">Say something about you and your music…</button>;
  const done = (keep: boolean) => (setOn(false), keep && text.trim() !== (bio ?? "") && setProfile({ bio: text.trim() || undefined }));
  return <div className="profile-bio-edit"><textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} onBlur={() => done(true)} onKeyDown={(e) => { if (e.key === "Escape") (e.stopPropagation(), done(false)); else if (e.key === "Enter" && !e.shiftKey) (e.preventDefault(), done(true)); }} maxLength={190} rows={3} placeholder={"A few lines about you and your music.\nLinks and @usernames work."} aria-label="Bio" className="profile-bio" /><span>{text.length}/190 · Enter to save</span></div>;
}
function StatusSheet({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const [text, setText] = useState(profile.status ?? ""), t = useStore((s) => s.queue[s.index]);
  const save = (status = text.trim()) => (setProfile({ status: status || undefined }), onClose());
  return <Modal label="Set your status" onClose={onClose} className="w-[420px] p-6">
    <h2 className="text-[19px] font-bold tracking-[-0.01em]">Set your status</h2>
    <div className="status-preview"><Avatar profile={profile} className="size-16 rounded-full" /><p className={`profile-status ${text.trim() ? "" : "profile-status-empty"}`}>{text.trim() || "Song of the day?"}</p></div>
    <form onSubmit={(e) => (e.preventDefault(), save())}>
      <input autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={60} placeholder="🎧 Song of the day? Mood?" aria-label="Status" autoComplete="off" className="h-11 w-full rounded-xl bg-ink/[0.07] px-4 text-[14px] outline-none ring-accent focus:ring-2" />
      {t && <button type="button" onClick={() => setText(`🎧 ${t.title} – ${t.artists.map((a) => a.name).join(", ")}`.slice(0, 60))} className="press mt-2 flex max-w-full items-center gap-2 rounded-full bg-ink/[0.06] py-1 pr-3 pl-1 text-[12px] font-medium text-muted hover:text-ink"><img src={art(t.thumb, 60)} alt="" className="size-5 rounded-full object-cover" /><span className="truncate">Use what's playing: {t.title}</span></button>}
      <div className="mt-6 flex justify-end gap-2">
        {profile.status && <button type="button" onClick={() => save("")} className="press mr-auto rounded-full px-4 py-2 text-[13px] font-semibold text-muted hover:text-ink">Clear Status</button>}
        <button type="button" onClick={onClose} className="press rounded-full bg-ink/[0.07] px-5 py-2 text-[13px] font-semibold hover:bg-ink/[0.12]">Cancel</button>
        <button className="press rounded-full bg-accent px-5 py-2 text-[13px] font-semibold text-paper">Save</button>
      </div>
    </form>
  </Modal>;
}
// Edit Profile, as Discord's: every choice down the left, and on the right your page as everyone will see it,
// changing as you go. Nothing is saved until Save.
function ProfileSheet({ profile, lists, hue, stats, badges, ns, onClose }: { profile: Profile; lists: { id: string; name: string }[]; hue?: string; stats: [string, number][]; badges: Badge[]; ns: boolean; onClose: () => void }) {
  const [edit, setEdit] = useState({ name: profile.name, handle: profile.handle ?? "", pronouns: profile.pronouns ?? "", place: profile.place ?? "", status: profile.status ?? "", bio: profile.bio ?? "", avatar: profile.avatar, banner: profile.banner, colors: profile.colors, song: profile.song, font: profile.font ?? "", ink: profile.ink, frame: profile.frame ?? "", widgets: profile.widgets ?? [], flair: profile.flair ?? [], pinned: (profile.pinned ?? []).filter((k) => lists.some((l) => l.id === k)) });
  const set = (p: Partial<typeof edit>) => setEdit((e) => ({ ...e, ...p }));
  const { data: snap } = useAsync(() => snapOf(), []);
  const picture = useRef<HTMLInputElement>(null), banner = useRef<HTMLInputElement>(null);
  const handleChanged = edit.handle !== (profile.handle ?? ""), free = useFree(handleChanged ? edit.handle : "");
  const bad = handleChanged && (edit.handle.length < 3 || free === false);
  const [busy, setBusy] = useState(false), rudeField = [edit.name, edit.handle, edit.bio, edit.status, edit.pronouns, edit.place].some(rude);
  const [crop, setCrop] = useState<Crop>(), picked = (image: Blob) => setCrop({ image, wide: 1, size: 256, use: (avatar) => set({ avatar }) }), pickedBanner = (image: Blob) => setCrop({ image, wide: 3, size: 960, use: (banner) => set({ banner }) });
  const showing = !!(edit.widgets.length || edit.flair.length);
  const next: Profile = { ...profile, name: edit.name.trim() || profile.name, handle: edit.handle || profile.handle, pronouns: edit.pronouns.trim() || undefined, place: edit.place.trim() || undefined, tz: edit.place.trim() ? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined, status: edit.status.trim() || undefined, bio: edit.bio.trim() || undefined, avatar: edit.avatar, banner: edit.banner, colors: edit.colors, song: edit.song, font: edit.font || undefined, ink: edit.ink, frame: edit.frame || undefined, widgets: edit.widgets.length ? edit.widgets : undefined, flair: edit.flair.length ? edit.flair : undefined, pinned: edit.pinned.length ? edit.pinned : undefined, snap: showing ? (snap ?? profile.snap) : undefined };
  const save = () => {
    if (bad || busy || (handleChanged && free === undefined)) return;
    const { handle: _, ...rest } = next;
    setProfile(rest);
    if (!handleChanged) return onClose();
    setBusy(true);
    void claimHandle(edit.handle).then(() => {
      if (profile.handle) {
        const prev = `@${profile.handle.toLowerCase()}`;
        useStore.setState((s) => ({
          stack: s.stack.map((v, i) => (i === s.stack.length - 1 && v.name === "profile" && v.id.toLowerCase() === prev ? { ...v, id: `@${edit.handle}` } : v)),
        }));
      }
      onClose();
    }, report).finally(() => setBusy(false));
  };
  const tone = edit.colors?.[0] ?? hue ?? "var(--color-accent)", tone2 = edit.colors?.[1] ?? tone;
  const setColor = (i: 0 | 1, c: string) => setEdit((e) => { const pair: [string, string] = [...(e.colors ?? [hue ?? "#ff5a1f", hue ?? "#ff5a1f"])] as [string, string]; pair[i] = c; return { ...e, colors: pair }; });
  const toggle = (k: "widgets" | "flair" | "pinned", v: string) => setEdit((e) => ({ ...e, [k]: e[k].includes(v) ? e[k].filter((x) => x !== v) : [...e[k], v] }));
  const row = "flex items-center gap-3 px-3.5 focus-within:bg-ink/[0.03]", field = "min-w-0 flex-1 bg-transparent py-2.5 outline-none placeholder:text-muted/60", key = "w-[4.5rem] shrink-0 text-[13px] text-muted";
  return (
    <Modal label="Edit Profile" onClose={onClose} className="h-[min(820px,100%)] w-[min(1120px,100%)]">
      <div className="flex min-h-0 flex-1" style={{ "--profile-tone": tone, "--profile-tone2": tone2 } as CSSProperties}>
        <div className="pe-side">
          <header className="flex items-center gap-2 px-5 pt-5 pb-3">
            <h2 className="flex-1 text-[22px] font-display font-extrabold tracking-[-0.02em] [font-stretch:87.5%]">Edit Profile</h2>
            <button onClick={onClose} aria-label="Close" className="press grid size-8 shrink-0 place-items-center rounded-full bg-ink/[0.08] hover:bg-ink/[0.14]"><X size={16} /></button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
            <section className="pe-sec">
              <h3>Picture & Banner</h3>
              <div className="grid grid-cols-[96px_1fr] gap-2.5">
                <button onClick={() => (edit.avatar ? popup([{ text: "Choose Picture…", icon: ImagePlus, action: () => pickImage(picture.current, picked) }, { text: "Remove Picture", icon: ImageOff, action: () => set({ avatar: undefined }) }]) : pickImage(picture.current, picked))} className="pe-tile group/t" aria-label={edit.avatar ? "Change Picture" : "Add Picture"}>
                  <Avatar profile={{ ...profile, avatar: edit.avatar }} className="size-16" />
                  <span className="pe-tile-over"><ImagePlus size={18} /></span>
                </button>
                <button onClick={() => (edit.banner ? popup([{ text: "Choose Banner…", icon: ImagePlus, action: () => pickImage(banner.current, pickedBanner) }, { text: "Remove Banner", icon: ImageOff, action: () => set({ banner: undefined }) }]) : pickImage(banner.current, pickedBanner))} className="pe-tile pe-banner group/t" style={safeBanner(edit.banner) ? { backgroundImage: `url("${safeBanner(edit.banner)}")` } : undefined} aria-label={edit.banner ? "Change Banner" : "Add Banner"}>
                  <span className="pe-tile-over"><ImagePlus size={18} />{edit.banner ? "Change Banner" : "Add Banner"}</span>
                </button>
              </div>
              <input ref={picture} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && picked(e.target.files[0]), (e.target.value = ""))} />
              <input ref={banner} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && pickedBanner(e.target.files[0]), (e.target.value = ""))} />
              {crop && <Cropper {...crop} onClose={() => setCrop(undefined)} />}
            </section>
            <section className="pe-sec">
              <h3><Palette size={14} />Theme</h3>
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={() => set({ colors: undefined })} aria-pressed={!edit.colors} className="profile-swatch grid place-items-center text-[10px] font-semibold" style={{ background: hue ?? "var(--color-accent)" }}>Auto</button>
                {THEMES.map((pair) => <button key={pair.join()} onClick={() => set({ colors: pair })} aria-pressed={edit.colors?.join() === pair.join()} aria-label={`Theme ${pair.join(" and ")}`} className="profile-swatch" style={{ background: `linear-gradient(135deg, ${pair[0]} 50%, ${pair[1]} 50%)` }} />)}
                <label className="profile-swatch relative overflow-hidden" title="Your own colours" style={{ background: `conic-gradient(from 45deg, ${tone}, ${tone2}, ${tone})` }}>
                  <input type="color" value={edit.colors?.[0] ?? "#ff5a1f"} onChange={(e) => setColor(0, e.target.value)} aria-label="First colour" className="absolute inset-0 h-full w-1/2 cursor-pointer opacity-0" />
                  <input type="color" value={edit.colors?.[1] ?? "#ffb020"} onChange={(e) => setColor(1, e.target.value)} aria-label="Second colour" className="absolute inset-y-0 right-0 h-full w-1/2 cursor-pointer opacity-0" />
                </label>
              </div>
            </section>
            <section className="pe-sec">
              <h3><CaseSensitive size={15} />Name Style</h3>
              <div className="grid grid-cols-3 gap-2">{FONTS.map(([k, label]) => <button key={label} onClick={() => set({ font: k })} aria-pressed={edit.font === k} className="pe-choice"><span className="pe-name" data-font={k || undefined} style={edit.ink ? { "--name-ink": edit.ink } as CSSProperties : undefined}>{(edit.name || profile.name || "Aa").split(" ")[0]}</span><small>{label}</small></button>)}</div>
              {/* The name's colour: plain ink, your theme's, a few bright ones, or your own. */}
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button onClick={() => set({ ink: undefined })} aria-pressed={!edit.ink} aria-label="Default colour" className="profile-swatch grid place-items-center text-[10px] font-semibold text-paper" style={{ background: "var(--color-ink)" }}>Aa</button>
                {INKS.map((c) => <button key={c} onClick={() => set({ ink: c })} aria-pressed={edit.ink === c} aria-label={c === INKS[0] ? "Theme colour" : `Name colour ${c}`} className="profile-swatch" style={{ background: c }} />)}
                <label className="profile-swatch relative overflow-hidden" title="Your own colour" style={{ background: edit.ink && !INKS.includes(edit.ink) ? edit.ink : "conic-gradient(red, yellow, lime, aqua, blue, magenta, red)" }}>
                  <input type="color" value={edit.ink?.startsWith("#") ? edit.ink : "#ff5a1f"} onChange={(e) => set({ ink: e.target.value })} aria-label="Your own name colour" className="absolute inset-0 cursor-pointer opacity-0" />
                </label>
              </div>
            </section>
            <section className="pe-sec">
              <h3><Sparkle size={14} />Picture Frame</h3>
              <div className="grid grid-cols-4 gap-2">{FRAMES.map(([k, label]) => <button key={label} onClick={() => set({ frame: k })} aria-pressed={edit.frame === k} className="pe-choice"><span className="profile-avatar block" data-frame={k || undefined}><Avatar profile={{ ...profile, avatar: edit.avatar }} className="size-10" />{k === "wave" && <Beat />}</span><small>{label}</small></button>)}</div>
            </section>
            <section className="pe-sec">
              <h3><UserRound size={14} />About You</h3>
              <div className="divide-y divide-ink/10 overflow-hidden rounded-xl bg-ink/[0.04] text-[14px]">
                <label className={row}><span className={key}>Name</span><input value={edit.name} onChange={(e) => set({ name: e.target.value })} maxLength={40} placeholder="Your name" name="profile-name" autoComplete="off" className={field} /></label>
                <label className={row}>
                  <span className={key}>Username</span>
                  <span className="-mr-2.5 text-muted">@</span>
                  <input value={edit.handle} onChange={(e) => set({ handle: cleanHandle(e.target.value) })} placeholder="username" name="username" autoComplete="off" spellCheck={false} className={field} />
                  {handleChanged && <span className={`shrink-0 text-[12px] ${bad ? "text-tomato-ink" : "text-muted"}`}>{edit.handle.length < 3 ? "Too short" : free === false ? "Taken" : free === true ? "Available" : free === "error" ? "Try saving" : "Checking…"}</span>}
                </label>
                <label className={row}><span className={key}>Pronouns</span><input value={edit.pronouns} onChange={(e) => set({ pronouns: e.target.value })} maxLength={24} placeholder="Add your pronouns" name="pronouns" autoComplete="off" className={field} /></label>
                <label className={row}><span className={key}>Location</span><input value={edit.place} onChange={(e) => set({ place: e.target.value })} maxLength={32} placeholder="Your city, with your local time" name="place" autoComplete="address-level2" className={field} /></label>
                <label className={row}><span className={key}>Status</span><input value={edit.status} onChange={(e) => set({ status: e.target.value })} maxLength={60} placeholder="🎧 Song of the day? Mood?" name="status" autoComplete="off" className={field} /></label>
                <label className="flex items-start gap-3 px-3.5 focus-within:bg-ink/[0.03]">
                  <span className={`${key} py-2.5`}>Bio</span>
                  <span className="min-w-0 flex-1">
                    <textarea value={edit.bio} onChange={(e) => set({ bio: e.target.value })} onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && save()} maxLength={190} rows={4} placeholder={"A few lines about you and your music.\nLinks and @usernames work."} name="bio" className={`${field} w-full resize-none`} />
                    <span className="block pb-2 text-right text-[11px] text-muted tabular-nums">{edit.bio.length}/190</span>
                  </span>
                </label>
                <div className={row}>
                  <span className={`${key} py-2.5`}>Song</span>
                  {edit.song ? <>
                    <img src={art(edit.song.thumb, 80)} alt="" className="size-7 shrink-0 rounded bg-disc object-cover" />
                    <span className="min-w-0 flex-1 truncate py-2.5">{edit.song.title}</span>
                    <button onClick={() => set({ song: undefined })} aria-label="Remove Profile Song" className="press shrink-0 text-muted hover:text-ink"><X size={15} /></button>
                  </> : <span className="min-w-0 flex-1 py-2.5 text-[13px] text-muted">Right-click a song → Set as Profile Song</span>}
                </div>
              </div>
            </section>
            <section className="pe-sec">
              <h3><Sparkles size={14} />Flair</h3>
              <p className="pe-hint">Earned from how you listen. Pick up to three to wear.</p>
              <ul className="flex flex-wrap gap-1.5">{Object.entries(FLAIR).map(([k, [, why, Icon]]) => {
                const earned = !!snap?.earned.includes(k), on = edit.flair.includes(k);
                return <li key={k}><button onClick={() => earned && (on || edit.flair.length < 3) && toggle("flair", k)} disabled={!earned} aria-pressed={on} title={earned ? why : `Locked: ${why.charAt(0).toLowerCase()}${why.slice(1)}`} className="pe-flair">{earned ? <Icon size={13} strokeWidth={2.25} /> : <Lock size={12} />}{flairName(k, snap)}</button></li>;
              })}</ul>
            </section>
            <section className="pe-sec">
              <h3><Pin size={14} />Pinned Playlists</h3>
              <p className="pe-hint">{lists.length ? "Up to three public playlists, shown big at the top of your playlists." : "Make a playlist public to pin it here."}</p>
              {lists.length > 0 && <ul className="flex flex-wrap gap-1.5">{lists.map((l) => { const on = edit.pinned.includes(l.id); return <li key={l.id}><button onClick={() => (on || edit.pinned.length < 3) && toggle("pinned", l.id)} aria-pressed={on} className="pe-flair">{on && <Pin size={12} strokeWidth={2.25} />}{l.name}</button></li>; })}</ul>}
            </section>
            <section className="pe-sec">
              <h3><LayoutGrid size={14} />Widgets</h3>
              <p className="pe-hint">{useSettings.getState().history ? "Cards made from your listening, shown in the order you switch them on." : "Turn on listening history in Settings → Privacy to use widgets."}</p>
              <div className="divide-y divide-ink/10 overflow-hidden rounded-xl bg-ink/[0.04]">{WIDGETS.map(([k, label, about]) => <div key={k} className="flex items-center gap-3 px-3.5 py-2.5"><span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold">{label}</span><span className="block text-[12px] text-muted">{about}</span></span><Switch label={label} on={edit.widgets.includes(k)} onChange={() => snap && toggle("widgets", k)} /></div>)}</div>
            </section>
          </div>
          <footer className="flex items-center justify-end gap-2 border-t border-ink/10 px-5 py-3">
            <button onClick={onClose} className="press rounded-full px-5 py-2 font-semibold hover:bg-ink/[0.06]">Cancel</button>
            {rudeField && <p className="mr-auto text-[12.5px] text-red-400">{RUDE}</p>}
            <button onClick={save} disabled={bad || busy || rudeField} className="press rounded-full bg-accent px-6 py-2 font-semibold text-paper disabled:opacity-50">{busy ? "Saving…" : "Save"}</button>
          </footer>
        </div>
        {/* The live preview: your page as others see it, at this size. */}
        <div className="pe-stage">
          <p className="pe-stage-label">Preview</p>
          <div className={`profile-page pe-page ${ns ? "ns-page" : ""}`} inert>
            <ProfileFace profile={next} stats={stats} badges={badges} />
          </div>
        </div>
      </div>
    </Modal>
  );
}
