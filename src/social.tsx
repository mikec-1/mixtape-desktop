import { memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import qrcode from "qrcode-generator";
import { ArrowDown, ArrowUp, AudioLines, Bell, Check, ChevronRight, ChevronDown, Copy, EyeOff, Heart, Laptop, Music2, Pause, Play, Plus, Share2, SkipBack, SkipForward, Radio, RefreshCw, Search as SearchIcon, Speaker, Trash2, UserCheck, UserPlus, X } from "lucide-react";
import { canSignIn, publicProfile, useAccount, type PublicProfile } from "./account";
import { canHaveFiles } from "./local";
import { avatarSrc } from "./avatar";
import { ago, dismissJamInvite, sendJamInvite, followList, followUser, markInboxSeen, refreshFriends, searchPeople, unfollowUser, useFollowers, useFriends, useInbox, type JamInvite, type Person } from "./friends";
import { hostAt, jamCurrent, jamAdd, jamHere, jamJump, jamKick, jamLike, jamSelf, jamLink, jamMove, jamRemove, jamSkip, jamSpectrum, jamToggle, joinJam, leaveJam, parseJamCode, startJam, useJam, type JamState } from "./jam";
import { sameSong } from "./import";
import { calm, go, likedAs, LOGO, notify, open, play, skipped, useHistory, useLibrary, usePrivate, useSettings, useStore } from "./store";
import { art, charts, home, lastHome, radio, type Track } from "./yt";
import { Artists, SongName } from "./views/core";
import { fmtNumber, tcWord, useLang, useT } from "./i18n";

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const closeDialog = () => useStore.setState({ dialog: undefined });

function SocialModal({ label, onClose, className, children }: { label: string; onClose: () => void; className: string; children: ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && (e.preventDefault(), onClose());
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [onClose]);
  return createPortal(
    <div onPointerDown={(e) => e.target === e.currentTarget && onClose()} className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-6 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        data-panel
        onKeyDown={(e) => (e.stopPropagation(), e.key === "Escape" && onClose())}
        className={`flex max-h-full animate-enter flex-col overflow-hidden rounded-2xl bg-paper text-ink shadow-2xl ring-1 shadow-black/30 ring-ink/10 ${className}`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

// Keep every module and four modules of quiet space, including on the small room-code card.
const JamQr = memo(function JamQr({ url }: { url: string }) {
  const t = useT();
  const qr = qrcode(0, "M");
  qr.addData(url, /^[A-Z0-9]{6}$/.test(url) ? "Alphanumeric" : "Byte");
  qr.make();
  const n = qr.getModuleCount();
  const dots: string[] = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (qr.isDark(y, x)) dots.push(`M${x} ${y}h1v1h-1z`);
    }
  }
  return <svg viewBox={`-4 -4 ${n + 8} ${n + 8}`} role="img" aria-label={t("social.jamQrLabel")} className="size-full" shapeRendering="crispEdges">
    <rect x="-4" y="-4" width={n + 8} height={n + 8} fill="white" />
    <path d={dots.join("")} fill="#121212" />
  </svg>;
});

export function PersonAvatar({ profile, className = "size-9" }: { profile?: { avatar?: string; handle?: string; name?: string }; className?: string }) {
  return <img src={avatarSrc(profile)} alt="" className={`shrink-0 rounded-full bg-ink/[0.06] object-cover ${className}`} />;
}

// Right-side Friend Activity panel, matching QueuePanel's calm frame and resize handle.
export function FriendsPanel() {
  const t = useT(), lang = useLang();
  const me = useAccount((s) => s.user?.id);
  const profile = useAccount(s => s.profile);
  const searchBox = useRef<HTMLInputElement>(null);
  const discord = useSettings(s => s.discordRpc);
  const lastfm = useSettings(s => !!s.lastfmSessionKey);
  const listenBrainz = useSettings(s => !!s.listenBrainzToken);
  const linkedAccounts = () => { go("settings", true); useStore.setState({pane: "linked"}); };
  const [showSharing, setShowSharing] = useState(false);
  const { items, loading, invites, error } = useFriends();
  const activeRoom = useJam(s => s.code), members = useJam(s => s.members);
  const jammed = (f: Person) => !!activeRoom && members.some((m) => m.user_id === f.id || (!!f.handle && m.handle === f.handle)); // in your Jam: their song is the Jam's
  const on = (f: Person & { updated_at?: string }) => !!f.updated_at && Date.now() - Date.parse(f.updated_at) < 3 * 60e3;
  const isLive = (f: Person & { playing: boolean; updated_at?: string }) => f.playing && on(f);
  const [, tick] = useState(0);
  useEffect(() => { const timer = setInterval(() => tick((n) => n + 1), 30e3); return () => clearInterval(timer); }, []); // so people drop out of Online on time
  const priv = usePrivate((s) => s.on);
  const shareActivity = useSettings((s) => s.shareActivity);
  const width = useSettings((s) => s.queueWidth);
  const ns = useSettings((s) => s.look) === "nonchalant";
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Person[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [retry, setRetry] = useState(0);
  const following = useFriends((s) => s.following);

  useEffect(() => {
    if (me) void refreshFriends();
  }, [me]);

  useEffect(() => {
    setSearchError(false);
    setFound([]);
    if (!q.trim()) return setFound([]), setSearching(false);
    let gone = false;
    setSearching(true);
    const timer = setTimeout(() => {
      void searchPeople(q)
        .then((res) => !gone && (setFound(res), setSearching(false)))
        .catch(() => { if (!gone) { setSearchError(true); setSearching(false); } });
    }, 220);
    return () => ((gone = true), clearTimeout(timer));
  }, [q, retry]);

  const [resizing, setResizing] = useState(false), live = useRef(0);
  const sizing = (isOn: boolean) => (setResizing(isOn), (document.documentElement.style.cursor = isOn ? "col-resize" : ""), document.documentElement.classList.toggle("resizing", isOn));

  const toggleFollow = (p: Person) => {
    const isFollowing = following[p.id] ?? !!p.following;
    void (isFollowing ? unfollowUser(p.id, p.name) : followUser(p.id, p.name)).catch((e) => notify({ text: e instanceof Error ? e.message : t("social.followErr"), warn: true }));
  };

  return (
    <aside aria-label={t("app.friendActivity")} data-liquid="1" style={{ width }} className={`friends-rail relative flex shrink-0 flex-col max-md:fixed max-md:inset-0 max-md:z-45 max-md:!w-full max-md:!max-w-none max-md:rounded-none max-md:pt-[var(--sat)] max-md:pb-[var(--sab)] ${ns ? "rounded-(--frame) bg-(--rail) ns-queue" : "bg-transparent max-md:bg-paper"}`}>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={t("social.resizeFriends")}
        tabIndex={0}
        onPointerDown={(e) => e.button === 0 && (e.currentTarget.setPointerCapture(e.pointerId), sizing(true))}
        onPointerMove={(e) => {
          if (!resizing) return;
          const el = e.currentTarget.parentElement!, w = el.getBoundingClientRect().right - e.clientX;
          if (w < 200) return (live.current = 0), sizing(false), useSettings.setState({ friends: false });
          live.current = Math.round(Math.min(480, Math.max(260, w)));
          el.style.width = `${live.current}px`;
        }}
        onLostPointerCapture={() => (sizing(false), live.current && useSettings.setState({ queueWidth: live.current }), (live.current = 0))}
        className={`absolute inset-y-0 ${ns ? "-left-2 z-10" : "-left-1 z-30"} w-2 cursor-col-resize outline-none before:absolute before:inset-y-6 before:left-[3px] before:w-0.5 before:rounded-full before:bg-accent before:transition-opacity hover:before:opacity-100 focus-visible:before:opacity-100 max-md:hidden ${resizing ? "before:opacity-100" : "before:opacity-0"}`}
      />

      <div className="flex items-center gap-1.5 px-5 pt-5">
        <h2 className="friends-title flex-1 font-display leading-none font-extrabold tracking-tight">{t("social.friends")}</h2>
        <button onClick={() => useStore.setState({ dialog: { kind: "people" } })} aria-label={t("social.findPeople")} title={t("social.findPeople")} className="press grid size-8 place-items-center rounded-full text-muted hover:bg-ink/[0.06] hover:text-ink">
          <UserPlus size={17} />
        </button>
        <button onClick={() => useSettings.setState({ friends: false })} aria-label={t("social.closeFriends")} className="press -mr-2 grid size-8 place-items-center rounded-full text-muted hover:bg-ink/[0.06] hover:text-ink">
          <X size={18} />
        </button>
      </div>

      {me && (
        <div className="px-4 pt-3">
          <label className="friends-search flex h-10 items-center gap-2 rounded-lg bg-ink/[0.06] px-3 text-muted focus-within:text-accent">
            <SearchIcon size={14} className="shrink-0 text-muted" />
            <input
              ref={searchBox}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("social.searchFriendsPlaceholder")}
              aria-label={t("social.findPeople")}
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-muted"
            />
            {q && (
              <button onClick={() => { setQ(""); searchBox.current?.focus(); }} aria-label={t("social.clearSearch")} className="press grid size-5 place-items-center rounded-full text-muted hover:text-ink">
                <X size={13} />
              </button>
            )}
          </label>
        </div>
      )}

      {me && invites.map(invite => <JamInviteCard key={invite.id} invite={invite} busy={!!activeRoom} />)}
      {me && (priv || !shareActivity) && (
        <div className="mx-4 mt-2.5 flex items-center gap-2 rounded-lg bg-ink/[0.05] px-2.5 py-2 text-[12px] text-muted">
          <EyeOff size={14} className="shrink-0" />
          <span>{priv ? t("social.privateHidden") : t("social.activityOffPrivacy")}</span>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-4">
        {!me ? (
          <div className="px-2 py-8 text-center text-[13px] text-muted">
            <p className="font-semibold text-ink">{t("social.signInFriendsTitle")}</p>
            <p className="mt-1">{t("social.signInFriendsSub")}</p>
          </div>
        ) : q.trim() ? (
          <div className="flex flex-col gap-1">
            {searching && !found.length && <p className="px-2 py-4 text-[13px] text-muted">{t("social.searchingEllipsis")}</p>}
            {searchError && <p role="status" className="px-2 py-3 text-xs text-muted">{t("social.peopleSearchUnavailable")} <button className="press text-accent" onClick={() => setRetry(n => n + 1)}>{t("common.tryAgain")}</button></p>}
            {!searchError && !searching && !found.length && <p className="px-2 py-4 text-[13px] text-muted">{t("social.noOneFound", { query: q.trim() })}</p>}
            {found.map((p) => {
              const isFollowing = following[p.id] ?? !!p.following;
              return (
                <div key={p.id} className="flex items-center gap-2.5 rounded-xl px-2 py-2 hover:bg-ink/[0.05]">
                  <button onClick={() => open({ name: "profile", id: p.handle ? `@${p.handle}` : p.id })} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                    <PersonAvatar profile={p} className="size-9" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-semibold">{p.name}</div>
                      {p.handle && <div className="truncate text-[12px] text-muted">@{p.handle}</div>}
                    </div>
                  </button>
                  <button
                    onClick={() => toggleFollow(p)}
                    className={`press flex h-7 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold transition-colors ${isFollowing ? "text-accent hover:bg-ink/[0.06]" : "text-muted hover:bg-ink/[0.06] hover:text-ink"}`}
                  >
                    {isFollowing ? <><UserCheck size={13} />{t("social.following")}</> : <><UserPlus size={13} />{t("social.follow")}</>}
                  </button>
                </div>
              );
            })}
          </div>
        ) : loading && !items.length ? (
          <p className="px-2 py-6 text-[13px] text-muted">{t("social.loadingFriends")}</p>
        ) : !items.length ? (
          <div className="friends-welcome">
            <button className="friends-find group" onClick={() => searchBox.current?.focus()} aria-label={t("social.findFriendLabel")}>
              <span className="friends-pair" aria-hidden="true"><PersonAvatar profile={profile} className="size-11" /><span><UserPlus size={19} /></span></span>
              <span className="block font-display text-[23px] leading-tight font-extrabold tracking-tight">{t("social.findYourPeople")}</span>
              <span className="mt-1.5 block max-w-64 text-[13px] leading-snug text-muted">{t("social.findYourPeopleSub")}</span>
              <span className="friends-find-link">{t("social.findFriendLink")} <ChevronRight size={14} /></span>
            </button>
            {error && <p className="px-2 pt-2 text-xs text-muted">{error} <button className="text-accent" onClick={() => void refreshFriends()}>{t("social.retry")}</button></p>}
          </div>
        ) : (
          // Who's playing right now first, then who's been on in the last 3 minutes (paused, say), then everyone else.
          ([["now", t("social.rightNow"), items.filter((f) => isLive(f) || jammed(f))], ["online", t("social.online"), items.filter((f) => !isLive(f) && !jammed(f) && on(f))], ["earlier", t("social.earlier"), items.filter((f) => !isLive(f) && !jammed(f) && !on(f))]] as const).map(([key, title, list]) => list.length > 0 && <section key={key} className="friends-group">
            <h3>{title} <span>{fmtNumber(list.length, undefined, lang)}</span></h3>
            {list.map((f) => (
              <div key={f.id} className="friend-card">
                <div className="flex items-center gap-3">
                  <button onClick={() => open({ name: "profile", id: f.handle ? `@${f.handle}` : f.id })} className="relative shrink-0">
                    <PersonAvatar profile={f} className="size-11" />
                    {isLive(f) && <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full bg-accent ring-2 ring-(--rail)" />}
                  </button>
                  <button onClick={() => open({ name: "profile", id: f.handle ? `@${f.handle}` : f.id })} className="min-w-0 flex-1 text-left">
                    <div className="truncate text-[15px] font-semibold leading-tight">{f.name}</div>
                    {f.handle && <div className="mt-0.5 truncate text-[12px] text-muted">@{f.handle}</div>}
                  </button>
                  <span className={`flex shrink-0 items-center gap-1 text-[12px] font-semibold ${isLive(f) || jammed(f) ? "text-accent" : "text-muted"}`}>
                    {jammed(f) ? <><Radio size={13} />{t("social.inYourJam")}</> : isLive(f) ? <><AudioLines size={13} />{t("social.live")}</> : on(f) ? <><i className="size-[7px] rounded-full bg-[#3ecf6e]" />{t("social.online")}</> : ago(f.updated_at)}
                  </span>
                </div>
                {f.track && (() => {
                  const localOnly = f.track.id === "local" || f.track.id.startsWith("file:");
                  const qSong = `${f.track.title} ${f.track.artists.map((a) => a.name).join(" ")}`.trim();
                  return (
                    <button
                      onClick={() => (jammed(f) ? useStore.setState({ dialog: { kind: "jam" } }) : localOnly ? (useStore.setState({ query: qSong }), go("search")) : play([f.track!], 0))}
                      title={jammed(f) ? t("social.openJam") : localOnly ? t("social.searchSong", { title: f.track.title }) : t("social.playSong", { title: f.track.title })}
                      className="friend-track"
                    >
                      <div className="size-12 shrink-0 overflow-hidden rounded-lg bg-ink/[0.08]">
                        {f.track.thumb && <img src={art(f.track.thumb, 120)} alt="" className="size-full object-cover" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14px] font-semibold leading-snug">{f.track.title}</div>
                        <div className="mt-0.5 truncate text-[12.5px] text-muted"><Artists list={f.track.artists} /></div>
                      </div>
                    </button>
                  );
                })()}
              </div>
            ))}
          </section>)
        )}
        {me && !q.trim() && <div className="friends-actions">
          <button className="friends-action" onClick={() => useStore.setState({ dialog: { kind: "jam" } })}>
            <Radio size={15} /><span><strong>{activeRoom ? t("social.openYourJam") : t("social.startOrJoinJam")}</strong></span><ChevronRight size={13} />
          </button>
          <button className="friends-action" aria-expanded={showSharing} aria-controls="friends-sharing" onClick={() => setShowSharing(v => !v)}>
            <AudioLines size={15} /><span><strong>{t("social.listeningActivity")}</strong></span><ChevronDown size={13} />
          </button>
          {showSharing && <div id="friends-sharing" className="friends-sharing">
            <button role="switch" aria-label={t("social.shareWithFollowers")} aria-checked={shareActivity} onClick={() => useSettings.setState({shareActivity: !shareActivity})}><span>{t("social.mixtapeFollowers")}</span><small>{priv ? t("social.privateSession") : shareActivity ? t("social.on") : t("common.off")}</small></button>
            {canHaveFiles && <button role="switch" aria-label={t("social.shareOnDiscord")} aria-checked={discord} onClick={() => useSettings.setState({discordRpc: !discord})}><span>{t("social.discordStatus")}</span><small>{discord ? t("social.on") : t("common.off")}</small></button>}
            <button onClick={linkedAccounts}><span>Last.fm</span><small>{lastfm ? t("social.manage") : t("social.connect")} ↗</small></button>
            <button onClick={linkedAccounts}><span>ListenBrainz</span><small>{listenBrainz ? t("social.manage") : t("social.connect")} ↗</small></button>
          </div>}
        </div>}
      </div>
    </aside>
  );
}

// Find People modal: opened from Avatar menu or Friend Activity.
export function FindPeopleDialog() {
  const t = useT();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Person[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    setError(false);
    setResults([]);
    if (!q.trim()) return setLoading(false);
    let gone = false;
    setLoading(true);
    const timer = setTimeout(() => {
      void searchPeople(q)
        .then((res) => !gone && (setResults(res), setLoading(false)))
        .catch(() => !gone && (setError(true), setLoading(false)));
    }, 200);
    return () => ((gone = true), clearTimeout(timer));
  }, [q, retry]);

  return (
    <SocialModal label={t("social.findPeople")} onClose={closeDialog} className="w-[440px] max-w-full">
      <div className="flex items-center justify-between px-5 pt-4 pb-3">
        <h2 className="text-[17px] font-bold tracking-tight">{t("social.findPeople")}</h2>
        <button onClick={closeDialog} aria-label={t("common.close")} className="press grid size-8 place-items-center rounded-full text-muted hover:bg-ink/[0.06] hover:text-ink">
          <X size={18} />
        </button>
      </div>
      <div className="px-5 pb-3">
        <label className="flex h-10 items-center gap-2.5 rounded-xl bg-ink/[0.06] px-3 ring-accent/60 focus-within:ring-2">
          <SearchIcon size={15} className="shrink-0 text-muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("social.searchHandleName")}
            spellCheck={false}
            className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted"
          />
          {q && <button onClick={() => setQ("")} aria-label={t("common.clear")} className="press text-muted hover:text-ink"><X size={14} /></button>}
        </label>
      </div>
      <div className="max-h-[360px] min-h-[160px] overflow-y-auto px-3 pb-4">
        {!q.trim() ? (
          <p className="px-3 py-8 text-center text-[13px] text-muted">{t("social.findPeopleHint")}</p>
        ) : error ? (
          <p role="status" className="px-3 py-8 text-center text-[13px] text-muted">{t("social.peopleSearchUnavailable")} <button className="press text-accent" onClick={() => setRetry((n) => n + 1)}>{t("common.tryAgain")}</button></p>
        ) : loading && !results.length ? (
          <p className="px-3 py-8 text-center text-[13px] text-muted">{t("social.searchingEllipsis")}</p>
        ) : !results.length ? (
          <p className="px-3 py-8 text-center text-[13px] text-muted">{t("social.noPeopleMatched", { query: q.trim() })}</p>
        ) : (
          <div className="flex flex-col gap-1">
            {results.map((p) => <PersonRow key={p.id} p={p} onOpen={closeDialog} />)}
          </div>
        )}
      </div>
    </SocialModal>
  );
}

// One person in a list: their picture and name open their profile, and the button follows or unfollows them.
function PersonRow({ p, onOpen }: { p: Person; onOpen: () => void }) {
  const t = useT();
  const me = useAccount((s) => s.user?.id), on = useFriends((s) => s.following[p.id] ?? !!p.following);
  const toggle = () => void (on ? unfollowUser(p.id, p.name) : followUser(p.id, p.name)).catch((e) => notify({ text: e instanceof Error ? e.message : t("social.followErr"), warn: true }));
  return (
    <div className="flex items-center gap-3 rounded-xl px-2.5 py-2 hover:bg-ink/[0.05]">
      <button onClick={() => (onOpen(), open({ name: "profile", id: p.handle ? `@${p.handle}` : p.id }))} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <PersonAvatar profile={p} className="size-10" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold">{p.name}</div>
          {p.handle && <div className="truncate text-[12px] text-muted">@{p.handle}</div>}
        </div>
      </button>
      {p.id !== me && <button onClick={toggle} className={`press flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition-colors ${on ? "text-accent hover:bg-ink/[0.06]" : "text-muted hover:bg-ink/[0.06] hover:text-ink"}`}>
        {on ? <><UserCheck size={14} />{t("social.following")}</> : <><UserPlus size={14} />{t("social.follow")}</>}
      </button>}
    </div>
  );
}

// A profile's Followers and Following, as Instagram's: two tabs over one list, and a search that narrows it.
export function FollowsDialog({ id, name, start, counts, onClose }: { id: string; name: string; start: "followers" | "following"; counts: [number, number]; onClose: () => void }) {
  const t = useT(), lang = useLang();
  const [tab, setTab] = useState(start), [q, setQ] = useState("");
  const [lists, setLists] = useState<Partial<Record<typeof tab, Person[]>>>({}), [failed, setFailed] = useState(false);
  useEffect(() => { if (!lists[tab]) void followList(id, tab).then((l) => setLists((s) => ({ ...s, [tab]: l })), () => setFailed(true)); }, [id, tab]);
  const list = lists[tab], n = q.trim().toLowerCase().replace(/^@/, "");
  const shown = list?.filter((p) => !n || p.name.toLowerCase().includes(n) || p.handle?.includes(n));
  return (
    <SocialModal label={tab === "followers" ? t("social.followersOf", { name }) : t("social.followingOf", { name })} onClose={onClose} className="follows w-[440px] max-w-full">
      <div className="flex items-center justify-between px-5 pt-4 pb-1">
        <h2 className="truncate text-[17px] font-bold tracking-tight">{name}</h2>
        <button onClick={onClose} aria-label={t("common.close")} className="press grid size-8 place-items-center rounded-full text-muted hover:bg-ink/[0.06] hover:text-ink"><X size={18} /></button>
      </div>
      <div role="tablist" className="follows-tabs">
        {(["followers", "following"] as const).map((k, i) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => (setTab(k), setFailed(false))}><b>{fmtNumber(counts[i], undefined, lang)}</b> {k === "followers" ? cap(tcWord("follower", counts[0], lang)) : t("social.following")}</button>)}
      </div>
      <div className="px-5 pt-3 pb-3">
        <label className="flex h-10 items-center gap-2.5 rounded-xl bg-ink/[0.06] px-3 ring-accent/60 focus-within:ring-2">
          <SearchIcon size={15} className="shrink-0 text-muted" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("social.search")} aria-label={tab === "followers" ? t("social.searchFollowers") : t("social.searchFollowing")} spellCheck={false} className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted" />
          {q && <button onClick={() => setQ("")} aria-label={t("common.clear")} className="press text-muted hover:text-ink"><X size={14} /></button>}
        </label>
      </div>
      <div className="h-[400px] max-h-[60vh] overflow-y-auto px-3 pb-4">
        {failed ? <p className="px-3 py-8 text-center text-[13px] text-muted">{t("social.listLoadError")}</p>
          : !shown ? <p className="px-3 py-8 text-center text-[13px] text-muted">{t("common.loadingEllipsis")}</p>
          : !shown.length ? <p className="px-3 py-8 text-center text-[13px] text-muted">{n ? t("social.noPeopleMatched", { query: q.trim() }) : tab === "followers" ? t("social.noFollowersYet") : t("social.notFollowingYet")}</p>
          : <div className="flex flex-col gap-1">{shown.map((p) => <PersonRow key={p.id} p={p} onOpen={onClose} />)}</div>}
      </div>
    </SocialModal>
  );
}

// The bar clips its artwork, so the popover is positioned from the button and drawn on the body.
function JamPopover({ children }: { children: ReactNode }) {
  const t = useT();
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = panel.current!;
    const bar = document.querySelector<HTMLElement>("[data-player]");
    // The bar's, Now Playing's or the lyrics' Jam button: whichever is showing.
    const trigger = () => [...document.querySelectorAll<HTMLButtonElement>("[data-jam-trigger]")].find(b => b.checkVisibility({ opacityProperty: true }));
    const place = () => {
      const button = trigger()?.getBoundingClientRect();
      const top = Math.min(button?.height ? button.top : Infinity, bar?.checkVisibility({ opacityProperty: true }) ? bar.getBoundingClientRect().top : Infinity, innerHeight - 72);
      const middle = button?.width ? button.left + button.width / 2 : innerWidth - 36;
      const left = Math.max(8, Math.min(innerWidth - el.offsetWidth - 8, middle - el.offsetWidth / 2));
      el.style.left = left + "px";
      el.style.bottom = Math.max(8, innerHeight - top + 8) + "px";
      el.style.maxHeight = Math.max(0, top - 15) + "px";
      el.style.transformOrigin = (middle - left) + "px bottom";
    };
    place();
    const resize = new ResizeObserver(place);
    if (bar) resize.observe(bar);
    const button = trigger();
    if (button) resize.observe(button);
    addEventListener("resize", place);
    el.focus({ preventScroll: true });
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Element && !el.contains(e.target) && !trigger()?.contains(e.target) && !e.target.closest("[aria-modal]")) closeDialog();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("[aria-modal]")) { e.preventDefault(); closeDialog(); trigger()?.focus({ preventScroll: true }); }
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape, true);
    return () => {
      resize.disconnect();
      removeEventListener("resize", place);
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape, true);
    };
  }, []);
  return createPortal(<div ref={panel} role="dialog" aria-label={t("social.jam")} id="jam-popover" tabIndex={-1} data-panel
    onKeyDown={e => e.stopPropagation()} className="jam-popover">{children}</div>, document.body);
}

// Radios of the playing song and the last two added (guests' too), mixed in turn, one song per artist,
// nothing already in the Jam. The Home feed, charts, then your likes only fill in when radio comes up short.
const radios = new Map<string, Promise<Track[]>>();
type RecPool = "radio" | "feed" | "charts" | "recent" | "liked";
function JamRecommendations({ queue, now }: { queue: Track[]; now?: Track }) {
  const t = useT(), lang = useLang();
  const liked = useLibrary(s => s.liked);
  const recent = useHistory(s => s.recent);
  const seeds = [now, ...queue.slice(-2).reverse()].filter((trk, i, a): trk is Track => !!trk && /^[\w-]{11}$/.test(trk.id) && a.findIndex(x => x?.id === trk.id) === i);
  const key = seeds.map(trk => trk.id).join();
  const [related, setRelated] = useState<Track[][]>([]);
  const [feed, setFeed] = useState(() => lastHome?.flatMap(s => s.tracks) ?? []);
  const [chartTracks, setChartTracks] = useState<Track[]>([]);
  const [chartLoading, setChartLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [shut, shutNow] = useState(() => { try { return localStorage.jamRecs === "shut"; } catch { return false; } }); // folded stays folded
  const setShut = (v: boolean) => { shutNow(v); try { localStorage.jamRecs = v ? "shut" : ""; } catch { /* kept for this visit only */ } };
  const [retry, setRetry] = useState(0);
  const [page, setPage] = useState(0);
  const [pending, setPending] = useState<string[]>([]);
  const timers = useRef(new Map<string, number>());
  useEffect(() => {
    const active = timers.current;
    return () => { for (const timer of active.values()) clearTimeout(timer); };
  }, []);
  useEffect(() => {
    let live = true;
    setLoading(true);
    setPage(0);
    const ids = key ? key.split(",") : [];
    for (const id of ids) if (!radios.has(id)) radios.set(id, radio(id).catch(() => (radios.delete(id), [])));
    void Promise.allSettled([
      Promise.all(ids.map(id => radios.get(id)!)).then(ls => { if (live) setRelated(ls); }),
      home().then(shelves => { if (live) setFeed(shelves.flatMap(s => s.tracks)); }),
    ]).then(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [key, retry]);

  // Each radio's songs in turn, so every seed gets a say.
  const mixed = Array.from({ length: Math.max(0, ...related.map(l => l.length)) }, (_, i) => related.flatMap(l => (l[i] ? [l[i]] : []))).flat();
  const all: [Track, RecPool][] = [], artists = new Set<string>();
  for (const [pool, from] of [[mixed, "radio"], [feed, "feed"], [chartTracks, "charts"], [recent, "recent"], [liked, "liked"]] as [Track[], RecPool][]) {
    for (const trk of pool) {
      const artist = trk.artists?.[0]?.name?.toLowerCase() ?? "";
      if (!trk.file && !trk.local && trk.title && artist && !skipped(trk) && !likedAs(trk, queue) && !artists.has(artist) && !all.some(([pick]) => sameSong(pick, trk))) { all.push([trk, from]); artists.add(artist); }
    }
  }
  const pages = Math.floor(all.length / 3) || (all.length ? 1 : 0), shown = all.slice((page % (pages || 1)) * 3, (page % (pages || 1)) * 3 + 3), picks = shown.map(([trk]) => trk);
  const from = shown[0]?.[1];
  const because = from === "radio"
    ? t("social.jamBecauseOf", { titles: new Intl.ListFormat(lang, { style: "long", type: "conjunction" }).format(seeds.slice(0, 2).map((trk) => trk.title)) })
    : from === "feed" ? t("social.recPopular")
    : from === "charts" ? t("social.recTrending")
    : from === "recent" ? t("social.recRecent")
    : from === "liked" ? t("social.recLiked")
    : undefined;
  const needCharts = !loading && all.length < 6 && chartTracks.length === 0;
  useEffect(() => {
    if (!needCharts) return;
    let live = true;
    setChartLoading(true);
    void charts().then(shelves => { if (live) setChartTracks(shelves.flatMap(s => s.tracks)); })
      .catch(() => {}).finally(() => { if (live) setChartLoading(false); });
    return () => { live = false; };
  }, [needCharts, retry]);
  const add = async (trk: Track, playNow = false) => {
    if (timers.current.has(trk.id)) return;
    const clear = () => {
      clearTimeout(timers.current.get(trk.id));
      timers.current.delete(trk.id);
      setPending(ids => ids.filter(id => id !== trk.id));
    };
    // Keep a guest's button disabled until the host echoes the queue or the request times out.
    timers.current.set(trk.id, window.setTimeout(clear, 5000));
    setPending(ids => [...ids, trk.id]);
    try { await jamAdd(trk, false, playNow); }
    catch { clear(); notify({ text: t("social.jamAddErr"), warn: true }); }
  };
  return <section aria-label={t("social.recommendedSongs")} className="px-3 pt-2.5 pb-2">
    <div className={`flex items-center gap-2 ${shut ? "" : "mb-2"}`}>
      <button type="button" onClick={() => setShut(!shut)} aria-expanded={!shut} className="press group min-w-0 flex-1 text-left">
        <h3 className="flex items-center gap-1 text-xs font-bold text-muted group-hover:text-ink">{t("social.recommended")}<ChevronDown size={13} className={`transition-transform duration-150 ${shut ? "-rotate-90" : ""}`} /></h3>
        {because && !shut && <p className="truncate text-[11px] text-muted/80">{because}</p>}
      </button>
      {pages > 1 && !shut && <button type="button" onClick={() => setPage(page + 1)} aria-label={t("social.showOtherSongs")} title={t("social.showOthers")} className="press grid size-7 shrink-0 place-items-center rounded-full text-muted hover:text-ink"><RefreshCw size={14} /></button>}
    </div>
    {shut ? null : picks.length ? <div className="grid grid-cols-3 gap-2">
      {picks.map(trk => <div key={trk.id} className="jam-pick min-w-0 text-left">
        <span className="relative block aspect-square w-full">
          <span className="grid size-full place-items-center overflow-hidden rounded-lg bg-ink/[0.06] text-muted">{trk.thumb ? <img src={art(trk.thumb, 240)} alt="" className="size-full object-cover" /> : <Music2 size={18} />}</span>
          <button type="button" onClick={() => void add(trk)} disabled={pending.includes(trk.id) || queue.length >= 120} aria-label={t("social.addToJam", { title: trk.title })} title={t("social.addToQueue")} className="jam-add-mark bottom-1.5 left-1.5"><Plus size={14} /></button>
          <button type="button" onClick={() => void add(trk, true)} disabled={pending.includes(trk.id) || queue.length >= 120} aria-label={t("social.playNowTitle", { title: trk.title })} title={t("social.playNow")} className="jam-add-mark right-1.5 top-1.5"><Play size={12} className="fill-current" /></button>
        </span>
        <span className="mt-1.5 block truncate text-xs leading-tight font-semibold"><SongName t={trk} /></span>
        <span className="block truncate text-[11px] text-muted"><Artists list={trk.artists} /></span>
      </div>)}
    </div> : <div role="status" className="flex items-center gap-2 text-xs text-muted">{loading || (needCharts && chartLoading) ? t("social.findingSongs") : <>{t("social.noRecs")} <button className="press text-accent" onClick={() => setRetry(v => v + 1)}>{t("social.retry")}</button></>}</div>}
  </section>;
}

// Interpolate the six measured frequency bands across the strip, bass on the left and treble on the right.
const mmss = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "–:––");
// The song's progress on the host's clock: played bars lit, the rest faint, moving to the music.
function JamWave({ track, state }: { track: string; state: JamState }) {
  const strip = useRef<HTMLDivElement>(null), clock = useRef<HTMLSpanElement>(null), still = useSettings(calm), playing = state.playing, dur = state.duration || NaN;
  useEffect(() => {
    const bars = Array.from(strip.current!.children) as HTMLElement[];
    let frame = 0, last = -Infinity;
    const paint = (time: number) => {
      if (time - last >= 32) {
        const heard = playing && !calm() ? jamSpectrum(track) : [], levels = heard.length ? heard : LOGO; // still, it rests in the logo's shape
        const pos = Math.min(hostAt(state), dur || Infinity), cut = pos / dur * bars.length; // no length: every bar lit
        bars.forEach((bar, i) => {
          const at = i * 5 / (bars.length - 1), band = Math.floor(at), mix = at - band;
          const level = levels[band] * (1 - mix) + levels[Math.min(5, band + 1)] * mix;
          bar.style.transform = `scaleY(${0.12 + level * .88})`;
          bar.style.opacity = i >= cut ? ".28" : "1";
        });
        clock.current!.textContent = mmss(pos);
        last = time;
      }
      if (playing) frame = requestAnimationFrame(paint);
    };
    paint(performance.now());
    return () => cancelAnimationFrame(frame);
  }, [track, state, still]);
  return <><span ref={clock} className="jam-time">0:00</span><div ref={strip} className="jam-wave" aria-hidden="true">{Array.from({length: 26}, (_, i) => <i key={i} />)}</div><span className="jam-time">{mmss(dur)}</span></>;
}

function JamFriendPicker({ code }: { code: string }) {
  const t = useT();
  const { items, loading, error } = useFriends();
  const members = useJam((s) => s.members);
  const [sent, setSent] = useState<string[]>([]);
  const [pending, setPending] = useState<string[]>([]);
  useEffect(() => { void refreshFriends(); }, []);
  const available = items.filter((f) => !members.some((m) => m.user_id === f.id));
  const send = async (friend: Person) => {
    setPending(ids => [...ids, friend.id]);
    try { await sendJamInvite(friend.id, code); setSent(ids => [...ids, friend.id]); }
    catch (e) { notify({ text: t("social.inviteErr"), detail: e instanceof Error ? e.message : undefined, warn: true }); }
    finally { setPending(ids => ids.filter(id => id !== friend.id)); }
  };
  return <section aria-label={t("social.inviteFriend")} className="border-b border-ink/10 px-3 py-2">
    <h3 className="text-xs font-bold text-muted">{t("social.inviteFriend")}</h3>
    <div className="mt-1 max-h-32 overflow-y-auto">
      {available.map(friend => <button key={friend.id} disabled={pending.includes(friend.id) || sent.includes(friend.id)} onClick={() => void send(friend)} className="press flex w-full items-center gap-2 rounded-lg px-1 py-1 text-xs hover:bg-ink/5">
        <PersonAvatar profile={friend} className="size-6" /><span className="flex-1 truncate text-left">{friend.name}{friend.handle && <span className="text-muted"> (@{friend.handle})</span>}</span><span className="text-accent">{sent.includes(friend.id) ? t("social.invited") : pending.includes(friend.id) ? t("social.sendingEllipsis") : t("social.invite")}</span>
      </button>)}
      {!available.length && <p className="py-2 text-xs text-muted">{loading ? t("social.loadingFriends") : error ? t("social.inviteFriendsErr") : items.length ? t("social.allFriendsInJam") : t("social.followSomeoneToInvite")}</p>}
    </div>
  </section>;
}

// Jam sheet: start or join a Jam, then share code + QR + faces + live shared queue.
export function JamDialog({ initialCode }: { initialCode?: string }) {
  const t = useT(), lang = useLang();
  const me = useAccount((s) => s.user?.id);
  const { code, role, members, state, connecting, error, here } = useJam();
  const liked = useLibrary((s) => s.liked);
  const [joinInput, setJoinInput] = useState(initialCode ?? "");
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string>();
  const [copied, setCopied] = useState<"" | "code" | "link">("");
  const [expandedRoom, setExpandedRoom] = useState<string>();
  useEffect(() => setExpandedRoom(undefined), [code]);
  const [friendPicker, setFriendPicker] = useState(false);
  const [people, setPeople] = useState(false);
  useEffect(() => (setFriendPicker(false), setPeople(false)), [code]);
  useEffect(() => {
    if (initialCode && me && !code && !connecting) {
      setJoinInput(initialCode);
    }
  }, [initialCode, me, code, connecting]);

  const copy = async (kind: "code" | "link", text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(""), 1800);
      return true;
    } catch { notify({ text: t("social.copyErr"), warn: true }); }
  };

  const inviteUrl = code ? jamLink(code) : undefined;
  // Copies just the invite link (the room code if there's no link) and says so.
  const shareInvite = async () => {
    if (!code) return;
    if (await copy("link", inviteUrl ?? code)) notify({ text: inviteUrl ? t("social.inviteLinkCopied") : t("social.roomCodeCopied", { code }) });
  };

  const handleStart = async () => {
    setBusy(true);
    setLocalError(undefined);
    // A new Jam's invite goes straight to the clipboard. WebKit only lets the click itself write there, so the write starts
    // now and gets the link once the room exists.
    const made = startJam(), invite = made.then((c) => jamLink(c) ?? c);
    navigator.clipboard.write([new ClipboardItem({ "text/plain": invite.then((txt) => new Blob([txt], { type: "text/plain" })) })])
      .then(() => invite.then((txt) => notify({ text: t("social.jamStarted"), detail: txt.startsWith("http") ? t("social.inviteLinkCopiedShort") : t("social.roomCodeCopied", { code: txt }) })), () => {});
    try { await made; } catch (e) { setLocalError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  const handleJoin = async () => {
    const parsed = parseJamCode(joinInput);
    if (!parsed) return setLocalError(t("social.enterCodeOrLink"));
    setBusy(true);
    setLocalError(undefined);
    try { await joinJam(parsed); } catch (e) { setLocalError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };

  const err = localError || error;
  const now = jamCurrent(state);

  return (
    <JamPopover>
      <div className="jam-mast">
        <header className="relative flex h-11 shrink-0 items-center gap-2 px-3.5">
          <Radio size={16} className="text-accent" />
          <h2 className="text-[15px] font-bold tracking-tight">{t("social.jam")}</h2>
          {code && role === "host" && <span className="text-[11px] text-muted">{t("social.youreHost")}</span>}
          <span className="flex-1" />
          {code && <button onClick={() => void leaveJam()} className="press px-1.5 py-1 text-xs font-semibold text-muted hover:text-tomato-ink">{role === "host" ? t("social.endJam") : t("social.leave")}</button>}
          <button onClick={() => { closeDialog(); document.querySelector<HTMLButtonElement>("[data-jam-trigger]")?.focus(); }} aria-label={t("social.closeJam")} className="press grid size-7 place-items-center rounded-full text-muted hover:text-ink"><X size={16} /></button>
        </header>
        {code && now && <div className="relative px-4 pb-3">
          <div className="flex items-center gap-3">
            <div className="size-14 shrink-0 overflow-hidden rounded-[10px] bg-ink/[0.05] grid place-items-center">{now.thumb ? <img src={art(now.thumb, 160)} alt="" className="size-full object-cover" /> : <Music2 size={22} className="text-muted" />}</div>
            <div key={now.id} className="min-w-0 flex-1 animate-enter">
              <p className="truncate text-[18px] leading-tight font-extrabold tracking-tight"><SongName t={now} /></p>
              <p className="mt-0.5 truncate text-xs text-muted"><Artists list={now.artists} /></p>
              {now.by && <p className="truncate text-[11px] text-muted">{t("social.addedBy", { name: now.by.name })}</p>}
            </div>
            <button onClick={() => jamLike(now)} aria-label={t("social.likeSong")} aria-pressed={!!likedAs(now, liked)} className="press p-2 text-muted aria-pressed:text-accent"><Heart size={16} className={likedAs(now, liked) ? "fill-current" : ""} /></button>
          </div>
          {state && <div className="jam-wave-strip">
          <div className="jam-transport" role="group" aria-label={t("social.jamPlayback")}>
            <button aria-label={t("social.previousTrack")} title={t("common.previous")} onClick={() => jamSkip("prev")}><SkipBack size={14} className="fill-current" /></button>
            <button aria-label={state.playing ? t("common.pause") : t("common.play")} title={state.playing ? t("common.pause") : t("common.play")} onClick={jamToggle}>{state.playing ? <Pause size={16} className="fill-current" /> : <Play size={16} className="fill-current" />}</button>
            <button aria-label={t("social.nextTrack")} title={t("common.next")} onClick={() => jamSkip("next")}><SkipForward size={14} className="fill-current" /></button>
          </div>
          <JamWave track={now.id} state={state} /></div>}
        </div>}
        {code && role === "guest" && <div className="relative flex items-center justify-between gap-2 border-t border-ink/[0.07] px-4 py-1.5">
          <span className={`text-[11px] ${here === undefined ? "font-semibold text-ink" : "text-muted"}`}>{here === undefined ? t("social.whereShouldPlay") : t("social.playingOn")}</span>
          <div role="group" aria-label={t("social.whereJamPlays")} className="flex items-center gap-1 text-[12px] font-semibold">
            {([[true, "this", t("social.thisDevice"), Laptop], [false, "host", t("social.hostsDevice"), Speaker]] as const).map(([on, key, name, Icon]) => <button key={key} aria-pressed={here === on} onClick={() => jamHere(on)}
              className="press flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-muted transition-colors hover:text-ink aria-pressed:bg-ink/[0.1] aria-pressed:text-ink"><Icon size={14} />{name}</button>)}
          </div>
        </div>}
        {/* Just joined: ask where it plays before anything else. Closing it keeps the default, this device. */}
        {code && role === "guest" && here === undefined && <SocialModal label={t("social.whereShouldJamPlay")} onClose={() => jamHere(true)} className="w-[340px] max-w-full p-5">
          <Radio size={22} className="text-accent" />
          <p className="mt-3 text-[17px] leading-snug font-semibold tracking-[-0.01em]">{t("social.whereShouldJamPlay")}</p>
          <p className="mt-1 text-[13px] text-muted">{t("social.changeAnyTime")}</p>
          <div className="mt-5 flex gap-2">
            <button onClick={() => jamHere(false)} className="press h-9 flex-1 rounded-lg bg-ink/[0.07] text-[13px] font-semibold transition-colors hover:bg-ink/[0.12]">{t("social.hostsDevice")}</button>
            <button autoFocus onClick={() => jamHere(true)} className="press h-9 flex-1 rounded-lg bg-accent text-[13px] font-semibold text-paper transition-[filter] hover:brightness-110">{t("social.thisDevice")}</button>
          </div>
        </SocialModal>}
        {code && <div className="relative flex items-center justify-between gap-2 border-t border-ink/[0.07] px-4 py-1.5">
          <button type="button" aria-controls="jam-room-details" aria-expanded={expandedRoom === code}
            aria-label={t("social.roomCodeDetails", { code })} onClick={() => setExpandedRoom(expandedRoom === code ? undefined : code)}
            className="press group flex items-center gap-2 rounded py-1 text-left">
            <span className="text-[11px] text-muted">{t("social.roomCode")}</span>
            <span className="font-mono text-sm font-bold tracking-widest">{code}</span>
            <ChevronDown size={14} className="text-muted motion-safe:transition-transform group-aria-expanded:rotate-180" />
          </button>
              <div className="flex items-center gap-1.5">
                <button onClick={() => (setPeople(!people), setFriendPicker(false))} aria-expanded={people} aria-label={t("social.inJamCount", { n: fmtNumber(members.length, undefined, lang) })} title={t("social.inJamCount", { n: fmtNumber(members.length, undefined, lang) })} className="press flex items-center py-1 pl-1">
                  {members.slice(0, 3).map(m => <span key={m.user_id} className="relative -ml-1 shrink-0 rounded-full ring-2 ring-paper"><PersonAvatar profile={m} className="size-6" /></span>)}
                  {members.length > 3 && <span className="ml-1 text-[11px] font-semibold text-muted">+{members.length - 3}</span>}
                </button>
                <button onClick={() => (setFriendPicker(!friendPicker), setPeople(false))} title={t("social.inviteMixtapeFriend")} aria-label={t("social.inviteMixtapeFriend")} aria-expanded={friendPicker} className="press grid size-6 place-items-center rounded-full border border-accent/50 text-accent hover:bg-accent/10"><Plus size={15} /></button>
                <button onClick={() => void shareInvite()} title={t("social.copyInviteLink")} aria-label={t("social.copyInviteLink")} className="press grid size-6 place-items-center rounded-full text-muted hover:text-accent">
                  {copied === "link" ? <Check size={14} /> : <Share2 size={14} />}
                  <span className="sr-only" aria-live="polite">{copied === "link" ? t("social.inviteLinkCopiedShort") : t("social.copyInviteLink")}</span>
                </button>
              </div>
        </div>}
      </div>
      {!canSignIn || !me ? (
        <div className="p-6 text-center">
          <p className="text-[15px] font-semibold">{t("social.signInJamTitle")}</p>
          <p className="mt-1 text-[13px] text-muted">{t("social.signInJamSub")}</p>
          {canSignIn && <button onClick={() => useStore.setState({dialog: {kind: "join"}})} className="press mt-3 font-semibold text-accent">{t("signin.signIn")}</button>}
        </div>
      ) : !code ? (
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4">
          <div>
            <p className="text-[14px] font-semibold">{t("social.listenTogether")}</p>
            <p className="mt-1 text-[13px] text-muted">{t("social.listenTogetherSub")}</p>
            <button
              onClick={() => void handleStart()}
              disabled={busy || connecting}
              className="press mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-accent text-[14px] font-bold text-paper transition-opacity disabled:opacity-50"
            >
              <Radio size={16} />
              {busy || connecting ? t("social.startingEllipsis") : t("social.startJam")}
            </button>
          </div>

          <div className="border-t border-ink/[0.08] pt-4">
            <p className="text-[13px] font-semibold">{t("social.joinFriendsJam")}</p>
            <div className="mt-2 flex gap-2">
              <input
                value={joinInput}
                onChange={(e) => (setJoinInput(e.target.value), setLocalError(undefined))}
                onKeyDown={(e) => e.key === "Enter" && void handleJoin()}
                placeholder={t("social.codeOrLinkPlaceholder")}
                spellCheck={false}
                className="h-10 min-w-0 flex-1 rounded-xl bg-ink/[0.06] px-3.5 font-mono text-[14px] font-semibold tracking-wider uppercase outline-none ring-accent/60 placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:normal-case focus:ring-2"
              />
              <button
                onClick={() => void handleJoin()}
                disabled={busy || connecting || !joinInput.trim()}
                className="press h-10 shrink-0 rounded-xl px-4 text-[13px] font-semibold text-ink hover:bg-ink/[0.08] disabled:opacity-40"
              >
                {t("social.join")}
              </button>
            </div>
            {err && <p className="mt-2 text-[12px] font-medium text-tomato-ink">{err}</p>}
          </div>
        </div>
      ) : (
        <>
          <section id="jam-room-details" hidden={expandedRoom !== code} aria-label={t("social.roomInvite")} className="jam-invite hidden:hidden motion-safe:animate-enter flex shrink-0 items-center gap-3 border-y border-ink/[0.08] px-3.5 py-2.5">
            <div className="size-[78px] shrink-0 overflow-hidden rounded-[10px] bg-white"><JamQr url={inviteUrl || code} /></div>
            <div className="min-w-0 flex-1">
              <button onClick={() => void copy("code", code)} aria-label={t("social.copyRoomCodeArg", { code })} className="press block rounded text-left">
                <span aria-live="polite" className="block text-[11px] font-semibold text-muted">{copied === "code" ? t("social.codeCopied") : t("social.copyRoomCode")}</span>
                <span className="flex items-center gap-2 font-mono text-[20px] leading-tight font-bold tracking-[0.12em]">{code}{copied === "code" ? <Check size={14} className="text-accent" /> : <Copy size={14} className="text-muted" />}</span>
              </button>
            </div>
          </section>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {friendPicker && <JamFriendPicker key={code} code={code} />}
          {people && <section aria-label={t("social.peopleInJam")} className="border-b border-ink/10 px-3 py-2">
            <h3 className="text-xs font-bold text-muted">{t("social.inJamHeader", { n: fmtNumber(members.length, undefined, lang) })}</h3>
            <div className="mt-1 max-h-40 overflow-y-auto">
              {members.map(m => <div key={m.user_id} className="flex items-center gap-2 rounded-lg px-1 py-1 text-[13px] hover:bg-ink/5">
                <button onClick={() => (closeDialog(), open({ name: "profile", id: m.handle ? `@${m.handle}` : m.user_id }))} className="press flex min-w-0 flex-1 items-center gap-2 text-left">
                  <PersonAvatar profile={m} className="size-7" /><span className="truncate font-semibold">{m.name}</span>{m.user_id === jamSelf() && <span className="text-muted">{t("social.you")}</span>}
                </button>
                {m.host ? <span className="text-[11px] font-bold text-accent">{t("social.host")}</span>
                  : role === "host" && <button onClick={() => void jamKick(m.user_id)} className="press rounded px-1 text-[11px] font-semibold text-muted hover:text-tomato-ink">{t("nonstop.remove")}</button>}
              </div>)}
            </div>
          </section>}
          <JamRecommendations key={code} now={now} queue={state?.queue ?? []} />
          {/* Shared Queue */}
          <div className="px-2 pt-1 pb-2">
            <div className="px-1 pb-1 text-xs font-bold text-muted">{t("social.sharedQueue")}</div>
            {!state?.queue.length ? (
              <p className="px-2 py-3 text-[13px] text-muted">{t("social.queueEmpty")}</p>
            ) : (
              <div className="flex flex-col gap-0.5">
                {state.queue.map((trk, i) => {
                  const current = i === state.index;
                  const isLiked = !!likedAs(trk, liked);
                  return (
                    <div key={`${trk.id}-${i}`} className={`group flex items-center gap-2.5 rounded-xl px-2 py-1.5 ${current ? "bg-accent/10" : "hover:bg-ink/[0.05]"}`}>
                      <button onClick={() => jamJump(i, trk.id)} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                        <div className="size-9 shrink-0 overflow-hidden rounded-md bg-ink/[0.08]">
                          {trk.thumb && <img src={art(trk.thumb, 96)} alt="" className="size-full object-cover" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className={`truncate text-[13px] font-semibold ${current ? "text-accent" : ""}`}>{trk.title}</div>
                          <div className="truncate text-[11px] text-muted">
                            <Artists list={trk.artists} />
                            {trk.by && <> · {trk.by.name}</>}
                          </div>
                        </div>
                      </button>
                      <div className="flex items-center gap-0.5">
                        <button onClick={() => jamLike(trk)} aria-label={t("social.like")} className={`press grid size-7 place-items-center rounded-full ${isLiked ? "text-accent" : "text-muted opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 hover:text-ink"}`}>
                          <Heart size={13} className={isLiked ? "fill-current" : ""} />
                        </button>
                        {!current && i > 0 && i !== state.index + 1 && (
                          <button onClick={() => jamMove(i, i - 1, trk.id)} aria-label={t("social.moveUp")} className="press grid size-7 place-items-center rounded-full text-muted opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 hover:text-ink">
                            <ArrowUp size={13} />
                          </button>
                        )}
                        {!current && i < state.queue.length - 1 && i !== state.index - 1 && (
                          <button onClick={() => jamMove(i, i + 1, trk.id)} aria-label={t("social.moveDown")} className="press grid size-7 place-items-center rounded-full text-muted opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 hover:text-ink">
                            <ArrowDown size={13} />
                          </button>
                        )}
                        {!current && (
                          <button onClick={() => jamRemove(i, trk.id)} aria-label={t("social.removeFromJam")} className="press grid size-7 place-items-center rounded-full text-muted opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 hover:text-tomato-ink">
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        </>
      )}
    </JamPopover>
  );
}

// Player bar Jam control: bare icon when idle (one-filled-control rule), live Jam pill when active.
export function JamPill() {
  const t = useT(), lang = useLang();
  const { code, members } = useJam();
  const expanded = useStore(s => s.dialog?.kind === "jam");
  const openJam = () => useStore.setState({ dialog: expanded ? undefined : { kind: "jam" } });
  const trigger = { "data-jam-trigger": "", "aria-expanded": expanded, "aria-controls": expanded ? "jam-popover" : undefined, "aria-haspopup": "dialog" as const };
  if (!canSignIn) return null;
  if (!code) {
    return (
      <button {...trigger} onClick={openJam} aria-label={t("social.jam")} title={t("social.startOrJoinJamTitle")} className="press grid size-8 shrink-0 place-items-center rounded-full text-ink/60 hover:text-ink">
        <Radio size={17} />
      </button>
    );
  }
  const listening = fmtNumber(members.length || 1, undefined, lang);
  return (
    <button
      {...trigger} onClick={openJam}
      aria-label={t("social.jamCodeAria", { code })}
      title={t("social.jamCodeTitle", { code, n: listening })}
      className="press flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-accent/15 px-2.5 text-[12px] font-bold text-accent transition-colors hover:bg-accent/25"
    >
      <span className="size-1.5 animate-pulse rounded-full bg-accent" />
      <span>{t("social.jam")}</span>
      <span className="tabular-nums opacity-80">{listening}</span>
    </button>
  );
}

// A new follower slides in at the top right like a notification: their face, ringed by the time it has left
// (hovering holds it), and a Follow Back; clicking it opens their profile. More than one waits stacked behind.
export function FollowCard() {
  const t = useT(), lang = useLang();
  const cards = useFollowers((s) => s.cards), card = cards[0];
  const following = useFriends((s) => (card ? s.following[card.id] : false));
  if (!card) return null;
  const { id, profile, back } = card, name = profile.name || (profile.handle ? `@${profile.handle}` : t("signins.someone"));
  const done = () => useFollowers.setState((s) => ({ cards: s.cards.slice(1) }));
  const view = () => (done(), open({ name: "profile", id: profile.handle ? `@${profile.handle}` : id }));
  return <div role="status" aria-live="polite" className="fixed top-12 right-4 z-[61] w-[320px] max-w-[calc(100vw-32px)]">
    {cards.length > 1 && <div aria-hidden className="absolute inset-x-3 -bottom-1.5 h-full rounded-2xl bg-raised opacity-70 shadow-lg ring-1 ring-ink/[0.08]" />}
    <div key={id} data-silver className="follow-card group relative flex items-center gap-3.5 rounded-2xl bg-raised p-3.5 pr-4 text-ink shadow-[0_20px_44px_-16px_rgb(0_0_0/0.45)] ring-1 ring-ink/[0.08]">
      <button onClick={view} aria-label={t("social.viewName", { name })} className="press flex min-w-0 flex-1 items-center gap-3.5 text-left">
      <span className="follow-face relative grid size-[60px] shrink-0 place-items-center">
        <svg viewBox="0 0 36 36" aria-hidden className="absolute inset-0 -rotate-90 text-accent"><circle cx="18" cy="18" r="17" pathLength="100" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="follow-ring" onAnimationEnd={done} /></svg>
        <PersonAvatar profile={profile} className="size-[50px]" />
        <span className="absolute -right-0.5 -bottom-0.5 grid size-5 place-items-center rounded-full bg-accent text-paper ring-2 ring-raised"><UserPlus size={11} strokeWidth={2.75} /></span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] leading-tight font-bold">{name}</p>
        <p className="mt-0.5 truncate text-[13px] text-muted">{cards.length > 1 ? t("social.followedYouMore", { count: fmtNumber(cards.length - 1, undefined, lang) }) : t("social.followedYou")}</p>
      </div>
      </button>
      {!(back || following) && <button onClick={() => (done(), void followUser(id, name).catch(() => {}))} className="press h-8 shrink-0 self-end rounded-full bg-accent px-3.5 text-[13px] font-semibold text-paper transition-[filter] hover:brightness-110">{t("social.followBack")}</button>}
      <button onClick={done} aria-label={t("social.dismiss")} className="press absolute top-2 right-2 grid size-6 place-items-center rounded-full text-muted opacity-0 transition-opacity group-hover:opacity-100 hover:text-ink focus-visible:opacity-100"><X size={14} /></button>
    </div>
  </div>;
}

function acceptJamInvite(invite: JamInvite) {
  useStore.setState({ dialog: { kind: "jam", code: invite.code } });
  void joinJam(invite.code).then(
    () => void dismissJamInvite(invite.id).catch(() => {}),
    (e) => {
      const msg = e instanceof Error ? e.message : String(e);
      if (/ended|not exist|not found/i.test(msg)) void dismissJamInvite(invite.id).catch(() => {});
    },
  );
}

type ProfileHint = { name?: string; handle?: string; avatar?: string };

// A Jam invite at the top of Friends: who's asking, big enough to notice, one Join button.
function JamInviteCard({ invite, busy }: { invite: JamInvite; busy: boolean }) {
  const t = useT();
  const hint = invite.name || invite.handle ? { name: invite.name, handle: invite.handle, avatar: invite.avatar } : undefined;
  const { profile: looked } = useProfile(invite.sender, !!hint);
  const profile = hint ?? looked, name = profile?.name || (profile?.handle ? `@${profile.handle}` : t("social.aFriend"));
  return <div className="relative mx-4 mt-2 flex items-center gap-3 overflow-hidden rounded-xl bg-accent/[0.14] p-3 ring-1 ring-accent/25 ring-inset">
    <span className="relative shrink-0"><PersonAvatar profile={profile} className="size-11" /><span className="absolute -right-1 -bottom-1 grid size-5 place-items-center rounded-full bg-accent text-paper ring-2 ring-paper"><Radio size={11} strokeWidth={2.6} /></span></span>
    <p className="min-w-0 flex-1 text-[14px] leading-snug"><b className="font-semibold">{name}</b><span className="block text-[12px] text-muted">{t("social.invitedYouToJam")}</span></p>
    <button disabled={busy} title={busy ? t("social.leaveCurrentJamFirst") : undefined} onClick={() => acceptJamInvite(invite)} className="press h-8 shrink-0 rounded-full bg-accent px-4 text-[13px] font-semibold text-paper hover:brightness-110 disabled:opacity-40">{t("social.join")}</button>
    <button aria-label={t("social.dismissInvitation")} onClick={() => void dismissJamInvite(invite.id).catch(() => notify({ text: t("social.dismissInviteErr"), warn: true }))} className="press -mr-1 grid size-7 shrink-0 place-items-center rounded-full text-muted hover:text-ink"><X size={15} /></button>
  </div>;
}

// Someone's name and face for a notification, looked up once when the inbox item doesn't already carry them.
// Answers are kept per account, so switching accounts or blocking clears stale caches.
const people = new Map<string, Promise<PublicProfile | null>>(), known = new Map<string, PublicProfile>();
useAccount.subscribe((s, was) => {
  if (s.user?.id !== was.user?.id) {
    people.clear();
    known.clear();
  }
});
const lookUp = (id: string) => {
  if (!people.has(id)) people.set(id, publicProfile(id).then((x) => (x ? known.set(id, x) : people.delete(id), x), () => (people.delete(id), null)));
  return people.get(id)!;
};
function useProfile(id: string, skip = false) {
  const [p, setP] = useState<PublicProfile | null | undefined>(() => (skip ? undefined : known.get(id)));
  useEffect(() => {
    if (skip) return;
    let live = true;
    void lookUp(id).then((x) => live && setP(x));
    return () => { live = false; };
  }, [id, skip]);
  return { profile: skip ? undefined : p?.profile, loading: !skip && p === undefined };
}

// One notification. The whole row is a button: it opens the person's profile, or does what the row is about (`go`).
function Note({ who, hint, at, children, action, go: goAction, label }: { who: string; hint?: ProfileHint; at?: string; children: ReactNode; action?: ReactNode; go?: () => void; label?: string }) {
  const t = useT();
  const hasHint = !!(hint?.name || hint?.handle);
  const { profile: looked, loading } = useProfile(who, hasHint);
  const profile = hasHint ? hint : looked;
  if (!hasHint && !loading && !profile) return null;
  const name = profile?.name || (profile?.handle ? `@${profile.handle}` : t("signins.someone"));
  // Hidden (but holding its place) until the name's in, so it never says "Someone" first.
  return <div className={`flex items-center gap-3 rounded-xl pr-2 hover:bg-ink/[0.05] ${loading ? "invisible" : ""}`}>
    <button onClick={goAction ?? (() => open({ name: "profile", id: profile?.handle ? `@${profile.handle}` : who }))} aria-label={label ?? t("social.openProfileAria", { name })} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-2 pl-2 text-left">
      <PersonAvatar profile={profile} className="size-10 shrink-0" />
      <span className="min-w-0 flex-1 text-[14px] leading-snug"><b className="font-semibold">{name}</b> {children}{at && <span className="block text-[12px] text-muted">{ago(at)}</span>}</span>
    </button>
    {action}
  </div>;
}

// The bell at the top right, beside Friend Activity: follows and Jam invites now, shared playlists later. A dot counts what's new.
export function NotificationsButton({ className }: { className: string }) {
  const t = useT(), lang = useLang();
  const follows = useInbox((s) => s.follows), seen = useInbox((s) => s.seen);
  const invites = useFriends((s) => s.invites), following = useFriends((s) => s.following), inJam = useJam((s) => !!s.code);
  const [shown, setShown] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const notes = [
    ...follows.map((f) => ({ key: "f" + f.id, at: f.at, follow: f })),
    ...invites.map((i) => ({ key: "j" + i.id, at: i.created_at ?? "", invite: i })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const fresh = notes.filter((n) => n.at > seen).length, newest = notes[0]?.at ?? "";
  useEffect(() => { if (shown && newest) markInboxSeen(newest); }, [shown, newest]);
  useEffect(() => {
    if (!shown) return;
    const out = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setShown(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && (e.preventDefault(), setShown(false));
    document.addEventListener("pointerdown", out, true), addEventListener("keydown", esc);
    return () => (document.removeEventListener("pointerdown", out, true), removeEventListener("keydown", esc));
  }, [shown]);
  return <div ref={box} className="relative">
    <button onClick={() => setShown(!shown)} aria-label={fresh ? t("social.notificationsNew", { n: fmtNumber(fresh, undefined, lang) }) : t("social.notifications")} aria-expanded={shown} title={t("social.notifications")} className={className}>
      <Bell size={18} />
      {fresh > 0 && <span className="absolute -top-0.5 -right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[11px] font-bold text-paper ring-2 ring-paper">{fresh > 9 ? "9+" : fresh}</span>}
    </button>
    {shown && <div role="dialog" aria-label={t("social.notifications")} data-panel onClick={(e) => (e.target as Element).closest("button") && !(e.target as Element).closest("[data-keep]") && setShown(false)}
      className="absolute top-12 right-0 flex max-h-[min(480px,70vh)] w-[min(360px,calc(100vw-32px))] animate-enter flex-col overflow-hidden rounded-2xl bg-paper text-ink shadow-2xl ring-1 ring-ink/10">
      <p className="px-4 pt-4 pb-2 font-bold tracking-tight">{t("social.notifications")}</p>
      {notes.length ? <div className="min-h-0 overflow-y-auto px-2 pb-2">
        {notes.map((n) => "invite" in n ? <Note key={n.key} who={n.invite.sender} hint={n.invite} at={n.at || undefined} go={inJam ? undefined : () => acceptJamInvite(n.invite)} label={inJam ? undefined : t("social.joinJam")}
            action={<div className="flex shrink-0 items-center gap-1"><button disabled={inJam} title={inJam ? t("social.leaveCurrentJamFirst") : undefined} onClick={() => acceptJamInvite(n.invite)} className="press h-8 rounded-full bg-accent px-3.5 text-[13px] font-semibold text-paper hover:brightness-110 disabled:opacity-40">{t("social.join")}</button>
              <button data-keep aria-label={t("social.dismissInvitation")} onClick={() => void dismissJamInvite(n.invite.id).catch(() => notify({ text: t("social.dismissInviteErr"), warn: true }))} className="press grid size-8 place-items-center rounded-full text-muted hover:text-ink"><X size={15} /></button></div>}>{t("social.invitedYouToJam")}</Note>
          : <Note key={n.key} who={n.follow.id} hint={n.follow} at={n.at} action={!following[n.follow.id] && <button data-keep onClick={() => void followUser(n.follow.id).catch(() => {})} className="press h-8 shrink-0 self-end rounded-full bg-accent px-3.5 text-[13px] font-semibold text-paper hover:brightness-110">{t("social.followBack")}</button>}>{t("social.followedYou")}</Note>)}
      </div> : <div className="grid place-items-center px-6 pt-6 pb-8 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-ink/[0.06] text-muted"><Bell size={20} /></span>
        <p className="mt-3 text-[14px] font-semibold">{t("social.nothingNew")}</p>
        <p className="mt-1 text-[13px] text-muted">{t("social.nothingNewSub")}</p>
      </div>}
    </div>}
  </div>;
}
