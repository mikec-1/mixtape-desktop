import { SessionHeader, openSession } from "./sessions";
import { VaultHeader, EraShelf } from "./World";
import { VaultReveal, InlineVaultHeader, VersionPanel, VaultRow, eraName, eraArtwork, type VaultArt } from "./VaultDesign";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Check, ChevronDown, ChevronUp, Ellipsis, FlaskConical, Heart, ListEnd, ListMusic, ListPlus, ListStart, Loader2, Play, RefreshCw, RotateCw, Search as SearchIcon, Shuffle, SlidersHorizontal, Volume2, X } from "lucide-react";
import { alternateCuts } from "./alternateCuts";
import { cancelAlbum, playAlbum } from "./album";
import { groupVersions, songKey, versionScore } from "./versions";
import { reputation } from "./ranking";
import { vaultMenu } from "./menu";
import { sourceOf, useSourceTags } from "./feedback";
import { inApp } from "../http";
import { addToPlaylist, enqueue, likedAs, newPlaylist, next, notify, play, seekTo, toggleLike, useLibrary, usePaused, useSettings, useStore } from "../store";
import {
  formatDuration,
  loadArtistVault, peekArtistVault,
  playOrQueueVaultTrack,
  resolveVaultArtistKey,
  toTestFixtureTrack,
  toVaultTrack,
  useVault,
} from "./engine";
import { getTestAudioFixtures } from "./testAudio";
import type { VaultDecision, VaultRecord, VaultResolution } from "./types";

const TABS_TRACK = "flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-ink/[0.09] p-1 [scrollbar-width:none]";
const tabButton = (on: boolean) =>
  `press h-7 shrink-0 rounded-full px-3.5 text-[13px] font-semibold transition-colors ${on ? "bg-ink text-paper" : "text-muted hover:text-ink"}`;

const PREVIEW_LIMIT = 8;
const PAGE_SIZE = 80;

type MenuEntry =
  | { item: "Separator" }
  | { text: string; icon?: typeof Play; action?: () => void; items?: MenuEntry[] };

type Props = VaultArt & {
  profile?: boolean; session?: boolean; albumId?: string;
  initialEra?: string;
  artistName: string;
  releaseTitles?: string[];
  songs?: { title: string }[];
  singles?: { title: string }[];
  openMenu: (items: MenuEntry[]) => void;
};

export function UnreleasedSection({ profile, session, albumId, initialEra, artistName, openMenu, albums, banner, releaseTitles, songs, singles }: Props) {
  const enabled = useSettings((s) => !!s.vault);
  const modern = useSettings((s) => s.look) === "nonchalant" || !!profile;
  const artistKey = resolveVaultArtistKey(artistName);

  const [data, setData] = useState<Awaited<ReturnType<typeof loadArtistVault>>>(() => enabled && artistKey ? peekArtistVault(artistKey) : undefined);
  const [failed, setFailed] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const artwork = useMemo(() => eraArtwork(albums, artistKey), [albums, artistKey]);
  // Keep the list stable while resolving a song. Re-rank on the next visit.
  const curated = useMemo(() => modern && !session ? data?.curation : undefined, [modern, data, session]);
  const [era, setEra] = useState<string>(initialEra ?? "__all__");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(!!session);
  const selectFilter = (name: string) => { setChooserFor(null); setEra(name); setQuery(""); setExpanded(false); };
  const search = (value: string) => { setChooserFor(null); setQuery(value); if (!session) setEra("__all__"); setExpanded(!!session); };
  const [activeIndex, setActiveIndex] = useState(-1);
  const [versionsFor, setVersionsFor] = useState<string | null>(null);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [chooserFor, setChooserFor] = useState<string | null>(null);
  const [showAudioHarness, setShowAudioHarness] = useState(false);

  const mode = useVault((s) => s.mode);
  const inspectorOpen = useVault((s) => s.inspectorOpen);
  const selectedRecording = useVault((s) => s.selectedRecording);
  const resolving = useVault((s) => s.resolving);
  const resolutions = useVault((s) => s.resolutions);
  const errors = useVault((s) => s.errors);
  const tags = useSourceTags(s => s.bySource);
  const localReviews = useVault((s) => s.localReviews);
  const testFixtureSource = useVault((s) => s.testFixtureSource);

  const currentTrack = useStore((s) => s.queue[s.index]);
  const paused = usePaused();
  const liked = useLibrary((s) => s.liked);
  const playlists = useLibrary((s) => s.playlists);
  const listRef = useRef<HTMLOListElement>(null);

  // Lazy load sanitized artist records only when Vault is enabled and artist matches. Zero provider calls on open.
  useEffect(() => {
    let cancelled = false;
    setEra(initialEra ?? "__all__");
    setQuery("");
    setExpanded(!!session);
    setActiveIndex(-1);
    setChooserFor(null);
    setVersionsFor(null);
    setPicks({});
    if (!enabled || !artistKey) {
      setData(undefined);
      return;
    }
    setFailed(false);
    void loadArtistVault(artistName).then((loaded) => {
      if (!cancelled) { setData(loaded); setFailed(!loaded?.records.length); }
    }).catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, artistKey, artistName, initialEra, session]);

  // Keyboard shortcut (Alt+Shift+I) toggles the hidden developer inspector when on an artist with Vault data.
  useEffect(() => {
    if (!enabled || !data) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === "i") {
        e.preventDefault();
        useVault.getState().setInspectorOpen(!useVault.getState().inspectorOpen);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled, data]);

  const cuts = useMemo(() => data ? alternateCuts(data.records, data.releases, [
    ...(releaseTitles ?? []), ...(songs ?? []).map(s => s.title), ...(singles ?? []).map(s => s.title),
  ]) : new Set<string>(), [data, releaseTitles, songs, singles]);

  const counts = useMemo(() => {
    const byEra = new Map<string, Set<string>>();
    for (const r of data?.records ?? []) {
      const name = modern ? eraName(r.era, r.trackerArtist) : r.era?.trim() || "Other";
      if (!byEra.has(name)) byEra.set(name, new Set());
      byEra.get(name)!.add(songKey(r));
    }
    return { all: groupVersions(data?.records ?? []).size, byEra };
  }, [data, modern]);

  const extras = useMemo(() => {
    if (!profile || session || !data) return [];
    const groups = curated ? [...curated.popular, ...curated.unreleased, ...curated.deepCuts]
      : Array.from(groupVersions(data.records), ([key, versions]) => ({ key, selected: versions[0], versions }));
    const deep = curated ? [...curated.deepCuts, ...curated.unreleased.slice(5)] : groups.filter(g => g.selected.deepCut);
    return [
      { id: "__cuts__", label: "Alternate cuts", songs: groups.filter(g => cuts.has(g.key)) },
      { id: "__deep__", label: "Deep cuts", songs: deep.filter(g => !cuts.has(g.key)) },
    ].filter(s => s.songs.length > 0);
  }, [data, profile, session, curated, cuts]);

  const matches = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    if (profile && !q && (era === "__cuts__" || era === "__deep__")) {
      return extras.find(section => section.id === era)?.songs.flatMap(s => s.versions) ?? [];
    }
    if (curated && !q && era === "__all__") {
      const songs = [...curated.popular, ...curated.unreleased, ...curated.deepCuts];
      return songs.flatMap(song => cuts.has(song.key) ? [] : song.versions);
    }
    return data.records.filter((r) => {
      if (era === "__cuts__") return cuts.has(songKey(r));
      if (era === "__all__" && !q) return !cuts.has(songKey(r));
      if (era !== "__all__" && (modern ? eraName(r.era, r.trackerArtist) : r.era?.trim() || "Other") !== era) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        (r.artist !== r.trackerArtist && r.artist.toLowerCase().includes(q)) ||
        (r.era ?? "").toLowerCase().includes(q) ||
        (r.version ?? "").toLowerCase().includes(q) ||
        (r.guests ?? []).some((g) => g.toLowerCase().includes(q)) ||
        (r.producers ?? []).some((p) => p.toLowerCase().includes(q)) ||
        (r.aliases ?? []).some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [data, era, query, curated, modern, cuts, extras, profile]);

  const playingId = currentTrack?.vault?.recording;
  const groups = useMemo(() => {
    const accepted = new Set(localReviews.filter(r => r.verdict === "accepted").map(r => r.recording));
    const score = (r: VaultRecord) => {
      const res = resolutions[r.recording];
      return errors[r.recording] ? -100 : versionScore(r, res, res?.choice ? tags[res.choice.source] : [], accepted.has(r.recording));
    };
    return Array.from(groupVersions(matches), ([key, versions]) => {
      if (!curated || query.trim() || era !== "__all__") versions.sort((a, b) => score(b) - score(a));
      const selected = versions.find(r => r.recording === picks[key])
        ?? versions.find(r => r.recording === playingId) ?? versions[0];
      return { key, versions, selected };
    });
  }, [matches, resolutions, errors, tags, localReviews, playingId, picks, curated, query, era]);
  const filtered = groups.map(g => g.selected);
  const startAlbum = (shuffle: boolean) => {
    setPicks({});
    void playAlbum(filtered, shuffle, new Map(groups.map(g => [g.selected.recording, g.versions])));
  };

  // Search and album playback always use the full filtered list. Mount rows in batches on large trackers.
  const [limit, setLimit] = useState(PAGE_SIZE);
  const sentinel = useRef<HTMLButtonElement>(null);
  const open = !!(expanded || (!modern && (query.trim() || era !== "__all__")));
  const visible = filtered.slice(0, open ? limit : profile ? 5 : PREVIEW_LIMIT);
  const more = (!modern || revealed || profile) && open && visible.length < filtered.length;
  useEffect(() => {
    setVersionsFor(null);
    setLimit(PAGE_SIZE);
    setActiveIndex(-1);
  }, [artistKey, query, era, expanded]);
  useEffect(() => {
    if (!more || !sentinel.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) setLimit(n => n + PAGE_SIZE);
    }, { rootMargin: "500px" });
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, [more, visible.length]);

  if (!enabled || !artistKey) return null;
  const header = session && initialEra && <SessionHeader name={artistKey} era={initialEra} albumId={albumId} query={query} search={search} total={filtered.length} play={startAlbum}/>;
  if (!data || data.artistKey !== artistKey || !data.records.length) return profile ? (
    <div className="uw-profile vr-inline" data-session={session}><div className="uw-fold">
      {header || <VaultHeader name={artistKey} banner={banner} artwork={artwork} era={initialEra ?? "__all__"} eras={counts.byEra} query={query} search={search} select={selectFilter} play={startAlbum} total={0} expanded={false} toggle={() => {}} />}
      <p role="status">{failed ? "No recordings available for this artist." : "Loading songs…"}</p>
    </div></div>
  ) : null;

  const inspectedRecord =
    data.records.find((r) => r.recording === selectedRecording) ??
    (activeIndex >= 0 ? visible[activeIndex] : visible[0]) ??
    null;
  const inspectedRes = inspectedRecord ? resolutions[inspectedRecord.recording] : undefined;

  const ensureAndRun = async (record: VaultRecord, action: "play" | "next" | "queue" | "inspect", section?: string) => {
    if (action === "play") {
      cancelAlbum();
      setPicks(prev => ({ ...prev, [songKey(record)]: record.recording }));
      setVersionsFor(null);
      setChooserFor(null);
    }
    useVault.getState().selectRecording(record.recording);
    const res = await useVault.getState().resolveRecording(record);
    if (action === "play" && useVault.getState().selectedRecording !== record.recording) return;
    if (!res) return;
    if (action === "inspect") {
      useVault.getState().setInspectorOpen(true);
      return;
    }
    if (res.choice) {
      await playOrQueueVaultTrack(record, res, action, () => useVault.getState().selectedRecording === record.recording);
    } else if (topCandidates(res).length > 0) {
      if (section) browse(section);
      setChooserFor(record.recording);
      notify({
        text: `Pick an upload for ${record.title}`,
        detail: "No single upload passed automatic confirmation. Choose one below or try again.",
      });
    } else {
      notify({
        warn: true,
        text: `Couldn't find ${record.title}`,
        detail:
          res.status === "search_failed"
            ? "Search failed. Check your connection and try again."
            : res.mode === "snapshot"
              ? "Not in the offline browser snapshot set. Launch the desktop app (pnpm tauri dev) for live search."
              : "No clean recording found on YouTube or SoundCloud.",
        action: { label: "Retry", run: () => void useVault.getState().resolveRecording(record, { force: true }) },
      });
    }
  };

  const openTrackContextMenu = (record: VaultRecord, res?: VaultResolution) => {
    const resolvedTrack = currentTrack?.vault?.recording === record.recording ? currentTrack
      : res?.choice ? toVaultTrack(record, res.choice, res.mode, res.verification) : undefined;
    const isLiked = resolvedTrack ? !!likedAs(resolvedTrack, liked) : false;
    const userPlaylists = playlists.filter((p) => !p.made && !p.saved);

    const items: MenuEntry[] = [
      { text: "Play", icon: Play, action: () => void ensureAndRun(record, "play") },
      { text: "Play Next", icon: ListStart, action: () => void ensureAndRun(record, "next") },
      { text: "Add to Queue", icon: ListEnd, action: () => void ensureAndRun(record, "queue") },
      { item: "Separator" },
      ...(resolvedTrack
        ? [
            {
              text: isLiked ? "Remove from Liked Songs" : "Add to Liked Songs",
              icon: Heart,
              action: () => toggleLike(resolvedTrack),
            },
            {
              text: "Add to Playlist",
              icon: ListPlus,
              items: [
                { text: "New Playlist", icon: ListPlus, action: () => newPlaylist([resolvedTrack], undefined, `${record.artist} — Unreleased`) },
                ...(userPlaylists.length ? [{ item: "Separator" as const }] : []),
                ...userPlaylists.map((p) => ({ text: p.name, icon: ListMusic, action: () => addToPlaylist(p.id, [resolvedTrack]) })),
              ],
            },
            { item: "Separator" as const },
          ]
        : []),
      ...(resolvedTrack ? vaultMenu(resolvedTrack) : [{
        text: "Retry lookup", icon: RefreshCw,
        action: () => void useVault.getState().resolveRecording(record, { force: true }),
      }]),
      {
        text: "Choose another upload…",
        icon: SlidersHorizontal,
        action: () => {
          useVault.getState().selectRecording(record.recording);
          setVersionsFor(null);
          setChooserFor((cur) => (cur === record.recording ? null : record.recording));
          if (!res) void useVault.getState().resolveRecording(record);
        },
      },
      ...(import.meta.env.DEV
        ? [
            { item: "Separator" as const },
            {
              text: "Inspect match (Dev)",
              icon: FlaskConical,
              action: () => void ensureAndRun(record, "inspect"),
            },
          ]
        : []),
    ];
    openMenu(items);
  };

  const onListKeyDown = (e: React.KeyboardEvent<HTMLOListElement>) => {
    if (e.key === "Escape") setVersionsFor(null);
    if (!visible.length || (e.target !== e.currentTarget && e.key !== "Escape")) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (more && activeIndex >= visible.length - 2) setLimit(n => n + PAGE_SIZE);
      const nextIdx = Math.min((open ? filtered : visible).length - 1, activeIndex + 1);
      setActiveIndex(nextIdx);
      useVault.getState().selectRecording(filtered[nextIdx].recording);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prevIdx = Math.min(visible.length - 1, Math.max(0, activeIndex - 1));
      setActiveIndex(prevIdx);
      useVault.getState().selectRecording(visible[prevIdx].recording);
    } else if (e.key === "Enter" && activeIndex >= 0 && visible[activeIndex]) {
      e.preventDefault();
      void ensureAndRun(visible[activeIndex], "play");
    } else if (e.key === "Escape") {
      setChooserFor(null);
      setActiveIndex(-1);
    }
  };

  const browse = (name: string) => {
    selectFilter(name);
    listRef.current?.closest("[data-pages] > div")?.scrollTo(0, 0);
  };

  const isPlayingRecord = (r: VaultRecord) => !!currentTrack && currentTrack.vault?.recording === r.recording;

  return (
    <section className={profile ? "vr-inline uw-profile" : modern ? "vr-inline" : "mt-10"} aria-label={`Unreleased by ${artistName}`} data-vault-section={artistKey} data-session={session}>
      <div className={profile ? "uw-fold" : "contents"} data-expanded={expanded}>
      {header || profile && <VaultHeader name={artistKey!} banner={banner} artwork={artwork} era={era} eras={counts.byEra} query={query} search={search} select={selectFilter} play={startAlbum} total={filtered.length} expanded={expanded} toggle={() => setExpanded(!expanded)} />}
      <VaultReveal inline={modern && !profile} count={counts.all} eras={counts.byEra.size} banner={banner || artwork(eraName(curated?.popular[0]?.selected.era ?? data.records[0].era, artistKey)) || albums?.[0]?.thumb}
        revealed={revealed} toggle={() => {
          setRevealed(!revealed);
          setVersionsFor(null);
          setChooserFor(null);
        }}>
      {profile ? null : modern ? <InlineVaultHeader cuts={cuts.size} artwork={artwork} eras={counts.byEra}
        era={era} query={query} play={startAlbum} total={filtered.length}
        expanded={expanded} toggle={() => setExpanded(v => !v)} limit={PREVIEW_LIMIT}
        select={selectFilter} search={search} />
        : <>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h2 className="font-display text-[26px] leading-[1.05] font-extrabold tracking-[-0.015em] [font-stretch:87.5%] [word-spacing:0.08em]">
            Unreleased
          </h2>
          <span className="text-[13px] font-medium text-muted tabular-nums">
            {filtered.length} {filtered.length === 1 ? "song" : "songs"}
            {mode === "live"
              ? " · Live YouTube + SoundCloud"
              : inApp
                ? " · Saved snapshots"
                : " · Browser preview (saved snapshots · open desktop app for live search)"}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {!!filtered.length && (
            <>
              <button type="button" onClick={() => startAlbum(false)}
                className="press inline-flex shrink-0 items-center gap-1.5 text-[13px] font-semibold text-accent hover:underline">
                <Play size={15} fill="currentColor" /> Play all
              </button>
              <button type="button" onClick={() => startAlbum(true)} aria-label="Shuffle unreleased tracks"
                title="Shuffle" className="press text-muted hover:text-ink"><Shuffle size={16} /></button>
            </>
          )}
          {filtered.length > PREVIEW_LIMIT && era === "__all__" && !query.trim() && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="press text-[13px] font-semibold text-muted transition-colors hover:text-ink"
            >
              {expanded ? "Show less" : `Show all (${filtered.length})`}
            </button>
          )}
          {import.meta.env.DEV && (
            <button
              type="button"
              onClick={() => useVault.getState().setInspectorOpen(!inspectorOpen)}
              aria-pressed={inspectorOpen}
              title="Toggle Vault developer inspector (⌥⇧I)"
              className={`press flex h-8 items-center gap-1.5 px-2 text-[12px] font-semibold transition-colors ${
                inspectorOpen ? "text-accent" : "text-muted hover:text-ink"
              }`}
            >
              <FlaskConical size={14} aria-hidden />
              <span>Inspector</span>
            </button>
          )}
        </div>
      </div>

      {/* Song filters, eras and search */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5">
        <div role="radiogroup" aria-label="Unreleased filters" className={TABS_TRACK}>
          <button
            type="button"
            role="radio"
            aria-checked={era === "__all__" && !query.trim()}
            onClick={() => session ? search("") : selectFilter("__all__")}
            className={tabButton(era === "__all__" && !query.trim())}
          >
            All Unreleased <span className="ml-0.5 tabular-nums opacity-60">{counts.all - cuts.size}</span>
          </button>
          {cuts.size > 0 && <button type="button" role="radio" aria-checked={era === "__cuts__"}
            onClick={() => selectFilter("__cuts__")} className={tabButton(era === "__cuts__")}>
            Alternate Cuts <span className="ml-0.5 tabular-nums opacity-60">{cuts.size}</span>
          </button>}
          {data.eras.map((item) => (
            <button
              key={item.name}
              type="button"
              role="radio"
              aria-checked={era === item.name}
              onClick={() => selectFilter(item.name)}
              className={tabButton(era === item.name)}
              title={item.name}
            >
              <span className="max-w-[180px] truncate align-bottom inline-block">{item.name}</span>
              <span className="ml-1 tabular-nums opacity-60">{counts.byEra.get(item.name)?.size ?? 0}</span>
            </button>
          ))}
        </div>

        <div className="relative flex items-center">
          <SearchIcon size={14} aria-hidden className="pointer-events-none absolute left-3 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => search(e.target.value)}
            placeholder="Filter unreleased…"
            aria-label="Filter unreleased recordings"
            autoComplete="off"
            spellCheck={false}
            className="h-8 w-52 rounded-full bg-ink/[0.07] pr-7 pl-8 text-[13px] font-medium caret-accent outline-none placeholder:text-muted focus:bg-ink/[0.1] max-sm:w-full"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear filter"
              className="press absolute right-2 grid size-5 place-items-center rounded-full text-muted hover:text-ink"
            >
              <X size={13} />
            </button>
          )}
        </div>
      </div>

      </>}
      {visible.length === 0 ? (
        <div className="flex flex-col items-start gap-1 rounded-xl border border-ink/[0.08] px-5 py-6 text-left">
          <p className="text-[14px] font-semibold">No matching unreleased recordings</p>
          <p className="text-[13px] text-muted">{session ? "Try another song from these sessions." : "Try clearing the filter or switching back to All Unreleased."}</p>
          {(query || era !== "__all__") && (
            <button
              type="button"
              onClick={() => session ? search("") : selectFilter("__all__")}
              className="press mt-2 text-[13px] font-semibold text-accent hover:underline"
            >
              Reset filter
            </button>
          )}
        </div>
      ) : (
        <ol
          ref={listRef}
          role="listbox"
          aria-label={`Unreleased songs by ${artistName}`}
          tabIndex={0}
          onKeyDown={onListKeyDown}
          className="outline-none select-none"
        >
          {visible.map((record, i) => {
            const { key, versions } = groups[i];
            const versionsOpen = versionsFor === key;
            const res = resolutions[record.recording];
            const isLoading = !!resolving[record.recording];
            const err = errors[record.recording];
            const isPlaying = isPlayingRecord(record);
            const isSelected = activeIndex === i || selectedRecording === record.recording;
            const isUnavailable = !isLoading && (res?.status === "unavailable" || res?.status === "search_failed" || !!err);
            const resolvedTrack = res?.choice ? toVaultTrack(record, res.choice, res.mode, res.verification) : undefined;
            const isLiked = resolvedTrack ? !!likedAs(resolvedTrack, liked) : false;
            const durationText = formatDuration(res?.choice?.seconds ?? record.expectedSeconds);
            const upload = isPlaying && currentTrack ? sourceOf(currentTrack) : res?.choice?.source;
            const alternate = era !== "__cuts__" && cuts.has(key);
            const metaParts = [
              alternate ? "Alternate Cut" : undefined,
              versions.length > 1 ? record.version : undefined,
              ...(upload ? tags[upload] ?? [] : []),
              record.completeness === "Snippet" || record.completeness === "Incomplete" ? record.completeness : undefined,
              record.era,
              record.artist !== record.trackerArtist ? record.artist : record.guests?.length ? `feat. ${record.guests.join(", ")}` : undefined,
              record.producers?.length ? `prod. ${record.producers.slice(0, 2).join(", ")}` : undefined,
            ].filter(Boolean);
            const candidates = res ? topCandidates(res) : [];
            const chooserOpen = chooserFor === record.recording;

            return (
              <li
                key={key}
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  setActiveIndex(i);
                  useVault.getState().selectRecording(record.recording);
                }}
                onDoubleClick={e => {
                  if (!(e.target as HTMLElement).closest("button")) void ensureAndRun(record, "play");
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setActiveIndex(i);
                  useVault.getState().selectRecording(record.recording);
                  openTrackContextMenu(record, res);
                }}
                className="list-none"
              >
                {modern ? <VaultRow alternate={alternate} record={record} number={i + 1} art={artwork(eraName(record.era, record.trackerArtist))}
                  playing={isPlaying && !paused} loading={isLoading} unavailable={isUnavailable}
                  tags={upload ? tags[upload] : undefined} duration={durationText}
                  versions={versions.length} expanded={versionsOpen}
                  toggle={() => setVersionsFor(versionsOpen ? null : key)}
                  play={() => void ensureAndRun(record, "play")}
                  menu={() => openTrackContextMenu(record, res)} /> :
                <div
                  className={`group relative grid min-h-12 grid-cols-[28px_minmax(0,1fr)_auto_52px_32px] items-center gap-3 rounded-lg px-3 py-1.5 transition-colors max-sm:grid-cols-[minmax(0,1fr)_auto_32px] max-sm:gap-2 ${
                    isSelected ? "bg-ink/[0.1]" : "hover:bg-ink/[0.06]"
                  }`}
                >
                  <span className="text-right text-[13px] font-medium text-muted tabular-nums max-sm:hidden">
                    {isLoading ? <Loader2 size={14} className="ml-auto animate-spin text-accent" /> : i + 1}
                  </span>

                  <div className="flex min-w-0 items-center gap-3">
                    {/* Missing artwork: faint grey outline on a transparent square (never patterned placeholder) */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void ensureAndRun(record, "play");
                      }}
                      aria-label={`Play ${record.title}`}
                      aria-description={alternate ? "Alternate Cut" : undefined}
                      className={`press relative grid size-10 shrink-0 place-items-center rounded border border-ink/[0.14] bg-transparent text-ink/70 transition-colors hover:border-ink/30 hover:text-ink ${
                        isUnavailable ? "opacity-45" : ""
                      }`}
                    >
                      {isLoading ? (
                        <Loader2 size={16} className="animate-spin text-accent" />
                      ) : (
                        <Play
                          size={15}
                          className={`translate-x-px fill-current transition-opacity ${
                            isPlaying && !paused ? "text-accent opacity-100" : "opacity-60 group-hover:opacity-100"
                          }`}
                        />
                      )}
                    </button>

                    <div className={`min-w-0 flex-1 ${isUnavailable ? "opacity-50" : ""}`}>
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`truncate font-semibold ${isPlaying ? "text-accent" : ""}`}
                          title={record.version ? `${record.title} (${record.version})` : record.title}
                        >
                          {record.title}
                          {versions.length === 1 && record.version ? <span className="ml-1.5 font-normal text-muted">({record.version})</span> : null}
                        </span>
                      </div>
                      <div className="truncate text-[13px] font-medium text-ink/65" title={metaParts.join(" · ")}>
                        {metaParts.length ? metaParts.join(" · ") : record.artist}
                      </div>
                    </div>
                  </div>

                  {/* Calm listener state / recovery action */}
                  <div className="flex shrink-0 items-center gap-2">
                    {isLoading ? (
                      <span className="text-[12px] text-muted">Checking…</span>
                    ) : isUnavailable ? (
                      <div className="flex items-center gap-2">
                        <span className="flex items-center gap-1 text-[12px] text-muted">
                          <AlertCircle size={13} aria-hidden />
                          <span>{res?.status === "search_failed" || err ? "Lookup failed" : "Unavailable"}</span>
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void useVault.getState().resolveRecording(record, { force: true });
                          }}
                          className="press flex items-center gap-1 text-[12px] font-semibold text-ink/75 hover:text-ink"
                        >
                          <RotateCw size={12} aria-hidden /> Retry
                        </button>
                      </div>
                    ) : res?.choice ? (
                      <div className="flex items-center gap-2">
                        <span
                          className="text-[12px] text-muted max-md:hidden"
                          title={res.choice.listingTitle ?? res.choice.source}
                        >
                          {res.matchTier === "verified"
                            ? "Verified"
                            : res.matchTier === "strict"
                              ? "Matched"
                              : "Unverified"}
                          {res.choice.source.startsWith("sc:") ? " · SoundCloud" : " · YouTube"}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setVersionsFor(null);
                            setChooserFor((cur) => (cur === record.recording ? null : record.recording));
                          }}
                          title="Switch upload"
                          className="press text-[12px] font-semibold text-muted opacity-0 transition-opacity group-hover:opacity-100 hover:text-ink focus-visible:opacity-100 max-sm:opacity-100"
                        >
                          Uploads
                        </button>
                        {resolvedTrack && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleLike(resolvedTrack);
                            }}
                            aria-label={isLiked ? "Remove from Liked Songs" : "Add to Liked Songs"}
                            aria-pressed={isLiked}
                            className={`press grid size-7 place-items-center rounded-full transition-colors ${
                              isLiked ? "text-accent" : "text-muted opacity-0 group-hover:opacity-100 hover:text-ink focus-visible:opacity-100"
                            }`}
                          >
                            <Heart size={15} className={isLiked ? "fill-current" : ""} />
                          </button>
                        )}
                      </div>
                    ) : null}
                    {versions.length > 1 && (
                      <button type="button" aria-expanded={versionsOpen}
                        aria-label={`Choose from ${versions.length} versions of ${record.title}`}
                        onClick={e => {
                          e.stopPropagation();
                          setChooserFor(null);
                          setVersionsFor(versionsOpen ? null : key);
                        }}
                        className="press inline-flex h-7 items-center gap-1 rounded-full px-2 text-[12px] font-semibold text-muted hover:bg-ink/[0.08] hover:text-ink">
                        {versions.length} versions
                        {versionsOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      </button>
                    )}
                  </div>

                  <div className="text-right text-[13px] text-muted tabular-nums max-sm:hidden">{durationText ?? "–:––"}</div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveIndex(i);
                      useVault.getState().selectRecording(record.recording);
                      openTrackContextMenu(record, res);
                    }}
                    aria-label={`More options for ${record.title}`}
                    aria-haspopup="menu"
                    className="press grid size-8 place-items-center rounded-full text-muted opacity-60 transition-opacity group-hover:opacity-100 hover:text-ink focus-visible:opacity-100"
                  >
                    <Ellipsis size={17} />
                  </button>
                </div>}

                {versionsOpen && (
                  <VersionPanel modern={modern} title={record.title} close={() => setVersionsFor(null)}>
                    {versions.map((v, index) => {
                      const result = resolutions[v.recording];
                      const choice = result?.choice;
                      const duration = formatDuration(choice?.seconds);
                      const estimate = formatDuration(v.expectedSeconds);
                      const label = modern ? v.version?.replace(/^V(\d+)/i, "Version $1") || "Version " + (index + 1)
                        : v.version || "Unlabeled version";
                      const shared = choice && versions.some(other =>
                        other !== v && resolutions[other.recording]?.choice?.source === choice.source);
                      const details = [
                        shared ? "Same upload as another version" : null,
                        choice?.versionIdentity === "alternative" ? "Different version" : null,
                        v.completeness, v.quality?.toUpperCase(), v.era,
                        v.guests?.length ? "feat. " + v.guests.join(", ") : null,
                        ...(choice ? tags[choice.source] ?? [] : []),
                        result?.matchTier === "verified" ? "Verified" : result?.matchTier === "strict" ? "Matched" : null,
                        choice ? (choice.source.startsWith("sc:") ? "SoundCloud" : "YouTube") : null,
                      ].filter(Boolean).join(" · ");
                      return (
                        <button key={v.recording} type="button" aria-label={`Play ${v.title} (${label})`}
                          aria-current={v === record}
                          onClick={() => void ensureAndRun(v, "play")}
                          className="flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left text-[13px] hover:bg-ink/[0.06]">
                          <span className="grid w-5 shrink-0 place-items-center">
                            {isPlayingRecord(v) ? <Volume2 size={15} className="text-accent" /> : v === record ? <Check size={15} /> : <Play size={13} />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold">{label}</span>
                            <span className="block truncate text-[12px] text-muted" title={details}>{modern ? [
                              v.guests?.join(", ") || v.artist, v.completeness !== "Full" && v.completeness,
                              shared && "Same upload", choice?.versionIdentity === "alternative" && "Different version",
                              ...(choice ? tags[choice.source] ?? [] : []),
                            ].filter(Boolean).join(" · ") : details}</span>
                          </span>
                          <span className="text-[12px] text-muted">
                            {errors[v.recording] || result?.status === "search_failed" ? "Lookup failed"
                              : result && !choice ? "No match" : !modern && index === 0 && choice?.versionIdentity !== "alternative" ? "Recommended" : ""}
                          </span>
                          <span className="w-14 text-right tabular-nums text-muted" title={duration ? "Upload duration" : estimate ? "Tracker duration" : "Unknown duration"}>
                            {duration ?? (estimate ? "≈" + estimate : "–:––")}
                          </span>
                        </button>
                      );
                    })}
                  </VersionPanel>
                )}
                {chooserOpen && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="mx-3 mt-1 mb-2 rounded-lg border border-ink/[0.1] bg-ink/[0.03] px-3.5 py-2.5 text-[12px]"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink/85">
                        Available recordings for {record.title}
                        {res?.mode === "snapshot" ? " (saved snapshot)" : ""}
                      </span>
                      <div className="flex items-center gap-3">
                        {res?.choice && (
                          <button
                            type="button"
                            onClick={() => resolvedTrack && openMenu(vaultMenu(resolvedTrack))}
                            className="press font-semibold text-accent hover:underline"
                          >
                            Tags & replacement
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setChooserFor(null)}
                          aria-label="Close uploads"
                          className="press text-muted hover:text-ink"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>
                    {isLoading ? (
                      <p className="py-1 text-muted">Checking recordings…</p>
                    ) : !candidates.length ? (
                      <p className="py-1 text-muted">
                        No alternative recordings found in {mode === "snapshot" ? "saved snapshots" : "live search"}.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        {candidates.map((cand) => {
                          const isCurrent = res?.choice?.source === cand.source;
                          return (
                            <div
                              key={cand.source}
                              className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 hover:bg-ink/[0.05]"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="truncate font-medium text-ink">
                                  {cand.listingTitle || cand.source}
                                </div>
                                <div className="truncate text-[11px] text-muted">
                                  {tags[cand.source]?.map(tag => tag + " · ")}{cand.source}
                                  {cand.uploader ? ` · ${cand.uploader}` : ""}
                                  {formatDuration(cand.seconds) ? ` · ${formatDuration(cand.seconds)}` : ""}
                                  {cand.evidence?.length ? ` · ${cand.evidence.join(", ")}` : ""}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  cancelAlbum();
                                  const updated = useVault.getState().pickCandidate(record, cand);
                                  void playOrQueueVaultTrack(record, updated, "play");
                                }}
                                className={`press shrink-0 text-[12px] font-semibold ${
                                  isCurrent ? "text-accent" : "text-ink/80 hover:text-ink"
                                }`}
                              >
                                {isCurrent ? (
                                  <span className="inline-flex items-center gap-1">
                                    <Check size={13} /> Keep & play
                                  </span>
                                ) : (
                                  "Use & play"
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {modern && !profile && !expanded && filtered.length > PREVIEW_LIMIT && (
        <button className="vr-show" onClick={() => setExpanded(true)}>
          Show all {filtered.length.toLocaleString()} songs <ChevronDown size={15} />
        </button>
      )}
      {more && (
        <button type="button" ref={sentinel} className="press mt-2 text-[13px] font-semibold text-muted hover:text-ink"
          onClick={() => setLimit(n => n + PAGE_SIZE)}>Show more ({filtered.length - visible.length} remaining)</button>
      )}

      {/* Hidden development-only inspector */}
      {import.meta.env.DEV && inspectorOpen && (
        <div
          data-vault-inspector
          className="mt-4 rounded-xl border border-ink/[0.12] bg-ink/[0.03] p-4 text-[12px]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/[0.08] pb-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1.5 font-semibold text-ink">
                <FlaskConical size={14} className="text-accent" />
                Vault Developer Inspector
              </span>
              <div role="radiogroup" aria-label="Vault lookup mode" className="flex items-center gap-1 rounded-full bg-ink/[0.07] p-0.5">
                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === "snapshot"}
                  onClick={() => useVault.getState().setMode("snapshot")}
                  className={`press rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    mode === "snapshot" ? "bg-ink text-paper" : "text-muted hover:text-ink"
                  }`}
                >
                  Saved snapshots
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={mode === "live"}
                  disabled={!inApp}
                  title={inApp ? "Use native desktop search (off by default)" : "Live desktop search is disabled in browser preview"}
                  onClick={() => useVault.getState().setMode("live")}
                  className={`press rounded-full px-2.5 py-0.5 text-[11px] font-semibold disabled:opacity-40 ${
                    mode === "live" ? "bg-ink text-paper" : "text-muted hover:text-ink"
                  }`}
                >
                  Live desktop{!inApp ? " (app only)" : ""}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {localReviews.length > 0 && (
                <button
                  type="button"
                  onClick={() => useVault.getState().clearLocalReviews()}
                  className="press font-semibold text-muted hover:text-ink"
                >
                  Reset local corrections ({localReviews.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAudioHarness((v) => !v)}
                className="press inline-flex items-center gap-1 font-semibold text-ink/80 hover:text-ink"
              >
                <Volume2 size={13} />
                Audio test harness
                {showAudioHarness ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
              <button
                type="button"
                onClick={() => useVault.getState().setInspectorOpen(false)}
                aria-label="Close inspector"
                className="press text-muted hover:text-ink"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {/* Candidate diagnostic breakdown for selected recording */}
          <div className="mt-3">
            {inspectedRecord ? (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-ink">{inspectedRecord.title}</span>
                    {inspectedRecord.version ? <span className="ml-1 text-muted">({inspectedRecord.version})</span> : null}
                    <span className="ml-2 font-mono text-[11px] text-muted">{inspectedRecord.recording}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void useVault.getState().resolveRecording(inspectedRecord, { force: true })}
                      className="press font-semibold text-accent hover:underline"
                    >
                      {inspectedRes ? "Re-run resolver" : "Run resolver"}
                    </button>
                  </div>
                </div>

                {!inspectedRes ? (
                  <p className="mt-2 text-muted">
                    Not resolved yet (lazy on-demand). Click a row&apos;s Play button or &quot;Run resolver&quot; above.
                    {inspectedRecord.hasSnapshot ? " Saved snapshot data is present for this recording." : " No saved snapshot exists for this recording (will report unavailable in snapshot mode)."}
                  </p>
                ) : (
                  <div className="mt-2 space-y-2">
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
                      {inspectedRes.rankingReason && <span>{inspectedRes.rankingReason} · Baseline {inspectedRes.baseline?.source ?? "unmatched"}</span>}
                      <span>Trusted uploaders · {[...reputation(inspectedRecord.trackerArtist, localReviews).values()].filter(v => v.trusted).length}</span>
                      <span>Status: <b className="text-ink">{inspectedRes.status}</b></span>
                      <span>Mode: <b className="text-ink">{inspectedRes.mode}</b></span>
                      <span>Verification: <b className="text-ink">{inspectedRes.verification ?? "none"}</b></span>
                      <span>Availability: <b className="text-ink">{inspectedRes.availability ?? "unknown"}</b></span>
                      {inspectedRes.abstainReason && <span>Abstain: <b className="text-ink">{inspectedRes.abstainReason}</b></span>}
                    </div>

                    {inspectorCandidates(inspectedRes).length > 0 ? (
                      <div className="space-y-1.5">
                        {inspectorCandidates(inspectedRes).map((d, idx) => (
                          <div key={d.source} className="rounded-lg border border-ink/[0.08] bg-paper/60 px-3 py-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-semibold text-ink">
                                #{idx + 1} {d.listingTitle || d.source}
                              </span>
                              <div className="flex shrink-0 items-center gap-2">
                                <span className="font-mono text-[11px] text-muted">{d.source}</span>
                                {inspectedRes.choice?.source === d.source && (
                                  <span className="font-semibold text-accent">selected</span>
                                )}
                              </div>
                            </div>
                            <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted">
                              <span>confidence: {d.confidence}</span>
                              {d.songIdentity && <span>song: {d.songIdentity}</span>}
                              {d.versionIdentity && <span>version: {d.versionIdentity}</span>}
                              {d.evidence?.length ? <span>evidence: {d.evidence.join(", ")}</span> : null}
                              {d.reasons?.length ? <span>reasons: {d.reasons.join(", ")}</span> : null}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-muted">Zero candidate listings returned for this recording in {inspectedRes.mode} mode.</p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-muted">Select a recording above to inspect its resolution candidates.</p>
            )}
          </div>

          {/* Isolated authorized test audio harness — strictly separate from artist songs */}
          {showAudioHarness && (
            <div className="mt-4 border-t border-ink/[0.08] pt-3" data-vault-audio-harness>
              <div className="mb-2 flex items-center justify-between">
                <span className="font-semibold text-ink">Isolated Audio Pipeline Test (Authorized Synthesized WAV)</span>
                <span className="text-[11px] text-muted">Separate from artist songs · Exact-source guard active</span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {getTestAudioFixtures().map((fixture) => {
                  const activeSrcIdx = testFixtureSource[fixture.recording] ?? 0;
                  const activeSrc = fixture.sources[activeSrcIdx] ?? fixture.sources[0];
                  return (
                    <div key={fixture.recording} className="rounded-lg border border-ink/[0.08] bg-paper/60 p-2.5">
                      <div className="font-semibold text-ink">{fixture.title}</div>
                      <div className="text-[11px] text-muted">{fixture.subtitle}</div>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {fixture.sources.map((src, sIdx) => (
                          <button
                            key={src.source}
                            type="button"
                            onClick={() => useVault.getState().setTestFixtureSource(fixture.recording, sIdx)}
                            className={`press rounded px-2 py-0.5 text-[11px] font-medium ${
                              sIdx === activeSrcIdx ? "bg-ink text-paper" : "bg-ink/[0.07] text-muted hover:text-ink"
                            }`}
                          >
                            {src.label}
                          </button>
                        ))}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-[11px] font-semibold">
                        <button
                          type="button"
                          onClick={() => {
                            const tracks = getTestAudioFixtures().map((f) =>
                              toTestFixtureTrack(f, useVault.getState().testFixtureSource[f.recording] ?? 0),
                            );
                            const startAt = tracks.findIndex((t) => t.vault?.recording === fixture.recording);
                            play(tracks, Math.max(0, startAt), "vault:test-harness");
                          }}
                          className="press text-accent hover:underline"
                        >
                          Play ({activeSrc.label.split(" ")[0]})
                        </button>
                        <button
                          type="button"
                          onClick={() => enqueue([toTestFixtureTrack(fixture, activeSrcIdx)], true)}
                          className="press text-ink/80 hover:text-ink"
                        >
                          Queue Next
                        </button>
                        <button
                          type="button"
                          onClick={() => seekTo(3)}
                          className="press text-ink/80 hover:text-ink"
                        >
                          Seek 0:03
                        </button>
                        <button
                          type="button"
                          onClick={() => next()}
                          className="press text-ink/80 hover:text-ink"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
      </VaultReveal>
      </div>
      {profile && !session && <>
        <EraShelf name={artistKey} eras={counts.byEra} artwork={artwork} select={e=>openSession(artistKey,e)}/>
        <div className="uw-extras">
          {extras.map(section => <section key={section.id}>
            <div className="vh-head"><h2>{section.label}</h2>
              <button className="uw-browse" onClick={() => { browse(section.id); setExpanded(true); }}>Show all</button>
            </div>
            {section.songs.slice(0, 5).map(({ key, selected: r }) => {
              const name = eraName(r.era, artistKey), src = artwork(name);
              return <button className="uw-extra-song" key={key} onClick={() => void ensureAndRun(r, "play", section.id)} disabled={resolving[r.recording]}>
                {src ? <img src={src} loading="lazy" alt=""/> : <Play size={17}/>}
                <span><b>{r.title}</b><small>{[name, r.version || r.type].filter(Boolean).join(" · ")}</small></span>
                {resolving[r.recording] ? <Loader2 size={15} className="animate-spin"/> : <time>{formatDuration(r.expectedSeconds)}</time>}
              </button>;
            })}
          </section>)}
        </div>
      </>}
    </section>
  );
}

function inspectorCandidates(res: VaultResolution): VaultDecision[] {
  const seen = new Set<string>();
  const list: VaultDecision[] = [];
  for (const d of [res.choice, ...res.shortlist, ...res.decisions]) {
    if (!d || seen.has(d.source)) continue;
    seen.add(d.source);
    list.push(d);
    if (list.length >= 3) break;
  }
  return list;
}

function topCandidates(res: VaultResolution): VaultDecision[] {
  const seen = new Set<string>();
  const list: VaultDecision[] = [];
  // Prefer non-rejected candidates first; only show excluded entries in the Inspector, not in the listener Versions picker.
  for (const d of [res.choice, ...res.shortlist, ...res.decisions.filter((x) => x.confidence !== "rejected")]) {
    if (!d || seen.has(d.source)) continue;
    seen.add(d.source);
    list.push(d);
    if (list.length >= 3) break;
  }
  return list;
}
