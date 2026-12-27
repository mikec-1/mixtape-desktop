import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "../import";
import {
  finalizeResolution,
  recoverVaultTrack,
  rejectedTrack,
  loadArtistVault,
  resetResolverCache,
  resolveVaultArtistKey,
  toTestFixtureTrack,
  toVaultTrack,
  useVault,
} from "./engine";
import { hasConflictingLeadArtist, isBeatmakerUploader, listenerExclusionReason } from "./filter";
import { getTestAudioFixtures } from "./testAudio";
import { useSourceTags } from "./feedback";
import { vaultMenu } from "./menu";
import { UnreleasedSection } from "./UnreleasedSection";
import { audio, enqueue, evictCache, gate, next, removeFromQueue, seekTo, useLibrary, useSettings, useStore } from "../store";

describe("Vault runtime & artist catalogue", () => {
  beforeEach(() => {
    localStorage.removeItem("vault-reviews-v1");
    resetResolverCache();
    useVault.setState({
      mode: "snapshot",
      inspectorOpen: false,
      selectedRecording: null,
      resolving: {},
      resolutions: {},
      errors: {},
      localReviews: [],
      testFixtureSource: {},
    });
  });

  it("loads sanitized catalogues for Drake, Lil Uzi Vert, Playboi Carti and Kanye West with zero raw file hosts", async () => {
    expect(resolveVaultArtistKey("Drake")).toBe("Drake");
    expect(resolveVaultArtistKey("Ye")).toBe("Kanye West");
    expect(resolveVaultArtistKey("Unknown Artist 12345")).toBeUndefined();

    for (const artist of ["Drake", "Lil Uzi Vert", "Playboi Carti", "Kanye West"]) {
      const loaded = await loadArtistVault(artist);
      expect(loaded).toBeDefined();
      expect(loaded!.records.length).toBeGreaterThanOrEqual(25);
      expect(loaded!.eras.length).toBeGreaterThanOrEqual(4);
      const serialized = JSON.stringify(loaded!.records);
      expect(serialized).not.toMatch(/dbree|pillows\.su|docs\.google\.com/i);
    }
  });

  it("replays real Drake and Uzi snapshots faithfully: accepted, rejected, and unavailable", async () => {
    const drake = await loadArtistVault("Drake");
    const slime = drake!.records.find((r) => r.recording === "pilot:13")!;
    const vital = drake!.records.find((r) => r.recording === "pilot:1")!;

    const slimeRes = await useVault.getState().resolveRecording(slime);
    expect(slimeRes?.status).toBe("matched");
    expect(slimeRes?.matchTier).toBe("verified");
    expect(slimeRes?.mode).toBe("snapshot");
    expect(slimeRes?.choice?.source).toBe("yt:PL68EHjd9sk");
    expect(slimeRes?.verification).toBe("developer");

    const vitalRes = await useVault.getState().resolveRecording(vital);
    expect(vitalRes?.choice?.source).not.toBe("yt:CYN6Q6JHKa4");

    // Clean solo tracks without producer/description credits promote as plausible unverified picks, while all-excluded tracks stay unavailable
    const ykyk = drake!.records.find((r) => r.recording === "pilot:14")!;
    const ykykRes = await useVault.getState().resolveRecording(ykyk);
    expect(ykykRes?.status).toBe("matched");
    expect(ykykRes?.matchTier).toBe("plausible");
    expect(ykykRes?.verification).toBeNull();

    const luckyLefty = drake!.records.find((r) => r.recording === "pilot:2")!;
    const luckyRes = await useVault.getState().resolveRecording(luckyLefty);
    expect(luckyRes?.status).toBe("unavailable");
    expect(luckyRes?.choice).toBeNull();

    // Browser preview prefers a playable YouTube candidate over an unstreamable SoundCloud candidate when both are clean
    const browserPick = finalizeResolution(
      {
        choice: { source: "sc:12345", confidence: "high", outcome: "shortlisted", signals: { titleMatch: true, artistMatch: true, artistInTitleOrSlug: true } },
        shortlist: [
          { source: "sc:12345", confidence: "high", outcome: "shortlisted", score: 8, signals: { titleMatch: true, artistMatch: true, artistInTitleOrSlug: true } },
          { source: "yt:abcdefghijk", confidence: "medium", outcome: "shortlisted", score: 6, signals: { titleMatch: true, artistMatch: true, artistInTitleOrSlug: true } },
        ],
        decisions: [],
        verification: "developer",
      },
      "snapshot",
      false,
    );
    expect(browserPick.choice?.source).toBe("yt:abcdefghijk");
    expect(browserPick.verification).toBeNull();

    const noSnap = drake!.records.find((r) => !r.hasSnapshot && !["Vital", "Pistols", "Zodiac Sign"].includes(r.title))!;
    const missingRes = await useVault.getState().resolveRecording(noSnap);
    expect(missingRes?.status).toBe("unavailable");
    expect(missingRes?.choice).toBeNull();

    // Verify Lil Uzi Vert works identically with no Drake-specific assumptions
    const uzi = await loadArtistVault("Lil Uzi Vert");
    const loot = uzi!.records.find((r) => r.recording === "pilot:40")!;
    const lootRes = await useVault.getState().resolveRecording(loot);
    expect(lootRes?.status).toBe("matched");
    expect(lootRes?.choice?.source).toBe("yt:kEWdp4VAHjs");
    expect(lootRes?.verification).toBe("developer");

    // Verify Kanye West (no saved snapshots) honestly reports unavailable without fabricating matches
    const kanye = await loadArtistVault("Kanye West");
    const kanyeRes = await useVault.getState().resolveRecording(kanye!.records[0]);
    expect(kanyeRes?.status).toBe("unavailable");
    expect(kanyeRes?.choice).toBeNull();
  });

  it("persists local rejections across resolver resets and never carries verification to a replacement", async () => {
    const drake = await loadArtistVault("Drake");
    const slime = drake!.records.find((r) => r.recording === "pilot:13")!;

    const first = await useVault.getState().resolveRecording(slime);
    expect(first?.choice?.source).toBe("yt:PL68EHjd9sk");
    expect(first?.verification).toBe("developer");

    // Mark the verified source incorrect -> persists rejection locally and never carries verification over
    const replaced = await useVault.getState().replaceRecordingSource(slime, "yt:PL68EHjd9sk", "incorrect");
    expect(replaced?.choice?.source).not.toBe("yt:PL68EHjd9sk");
    expect(replaced?.verification).toBeNull();
    expect(useVault.getState().localReviews).toContainEqual(
      expect.objectContaining({ recording: "pilot:13", source: "yt:PL68EHjd9sk", verdict: "rejected" }),
    );

    // Simulating a fresh session: resetting resolver cache keeps the local rejection active
    resetResolverCache();
    useVault.setState({ resolutions: {} });
    const afterReload = await useVault.getState().resolveRecording(slime, { force: true });
    expect(afterReload?.choice?.source).not.toBe("yt:PL68EHjd9sk");
    expect(afterReload?.verification).toBeNull();
  });

  it("produces exact-source Tracks and exercises isolated authorized test audio through queue, seek, next and replacement", () => {
    const fixtures = getTestAudioFixtures();
    expect(fixtures).toHaveLength(2);
    expect(fixtures[0].sources[0].file).toMatch(/^data:audio\/wav;base64,/);

    const alphaV1 = toTestFixtureTrack(fixtures[0], 0);
    const alphaV2 = toTestFixtureTrack(fixtures[0], 1);
    const betaV1 = toTestFixtureTrack(fixtures[1], 0);
    expect(alphaV1.exact).toBe(true);
    expect(alphaV1.vault?.mode).toBe("test");
    expect(alphaV1.vault?.verification).toBeNull();

    const before = useStore.getState();
    const origGuest = gate.guest;
    const origExplicit = useSettings.getState().explicit;
    try {
      gate.guest = () => false;
      useSettings.setState({ explicit: "clean" });
      useStore.setState({ queue: [alphaV1], index: 0, added: 0 });
      enqueue([betaV1], true, true);
      expect(useStore.getState().queue.map((t) => t.id)).toEqual([alphaV1.id, betaV1.id]);

      // Seek on active player
      audio.src = alphaV1.file!;
      seekTo(3);
      expect(audio.currentTime).toBe(3);

      // Replace Alpha Take A with Take B in queue & evict old cache cleanly
      evictCache(alphaV1.id);
      removeFromQueue(0);
      useStore.setState((s) => ({ queue: [alphaV2, ...s.queue], index: 0 }));
      expect(useStore.getState().queue[0].id).toBe(alphaV2.id);
      expect(useStore.getState().queue[0].exact).toBe(true);
      expect(useStore.getState().queue[0].vault?.verification).toBeNull();

      // Advance to Next track in queue
      next();
      expect(useStore.getState().queue[useStore.getState().index]?.id).toBe(betaV1.id);
    } finally {
      audio.removeAttribute("src");
      gate.guest = origGuest;
      useSettings.setState({ explicit: origExplicit });
      useStore.setState(before);
    }
  });

  it("marks Vault tracks with exact=true and never mutates verification when picking an alternate candidate", async () => {
    const drake = await loadArtistVault("Drake");
    const record = drake!.records.find((r) => r.title === "Friends With Money" && r.hasSnapshot)!;
    const res = await useVault.getState().resolveRecording(record);
    expect(res?.choice).toBeTruthy();

    const track = toVaultTrack(record, res!.choice!, res!.mode, res!.verification);
    expect(track.exact).toBe(true);
    expect(track.vault?.recording).toBe(record.recording);
    expect(track.vault?.verification).toBe("developer");

    const alt = res!.shortlist.find((d) => d.source !== res!.choice!.source && d.source.startsWith("yt:"));
    expect(alt).toBeDefined();
    const picked = useVault.getState().pickCandidate(record, alt!);
    expect(picked.choice?.source).toBe(alt!.source);
    expect(picked.verification).toBeNull();
  });

  it("protects exact-source tracks from cleanCopy, releasedCut, and SoundCloud-to-YouTube substitution", async () => {
    // Verify store's exact-source SoundCloud permalink never silently falls back to YouTube
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const before = useStore.getState();
    const origGuest = gate.guest;
    try {
      gate.guest = () => false;
      const scPermalinkTrack = {
        id: "sc:sharieldn/i-could-never-drake-ft-jorja",
        title: "I Could Never",
        artists: [{ name: "Drake" }],
        explicit: true as const,
        exact: true as const,
        vault: { recording: "pilot:17", artist: "Drake", mode: "snapshot" as const, verification: "developer" as const },
      };
      useSettings.setState({ explicit: "clean" });
      // songBytes invokes fetchCached directly — must reject cleanly without calling youtubeId/cleanCopy/findSong
      const { songBytes } = await import("../store");
      await expect(songBytes(scPermalinkTrack)).rejects.toThrow(/SoundCloud/i);
    } finally {
      warnSpy.mockRestore();
      gate.guest = origGuest;
      useStore.setState(before);
    }
  });

  it("blocks instrumentals, BPM/free beats, beatmaker channels, SoundCloud beat tags/genres, AI covers and wrong lead artists", () => {
    const drakeRecord = {
      recording: "test:vital",
      trackerArtist: "Drake",
      artist: "Drake",
      title: "Vital",
      producers: ["Cardo Got Wings"],
      guests: ["21 Savage"],
    };

    // Instrumentals & beatmakers must be blocked
    expect(listenerExclusionReason(drakeRecord, { title: "[FREE] Drake - Vital | 140 BPM" })).toBe("instrumental_or_beat");
    expect(listenerExclusionReason(drakeRecord, { title: "Drake - Vital (Open Verse)" })).toBe("instrumental_or_beat");
    expect(listenerExclusionReason(drakeRecord, { title: "Drake - Vital", genre: "Instrumental" })).toBe("instrumental_genre");
    expect(listenerExclusionReason(drakeRecord, { title: "Drake - Vital", tags: "drake typebeat" })).toBe("instrumental_or_beat");
    expect(listenerExclusionReason(drakeRecord, { title: "Drake - Vital", tags: "drake beats" })).toBe("instrumental_tag");
    expect(listenerExclusionReason(drakeRecord, { title: "Drake - Vital", uploader: "ProdBy808Beats" })).toBe("beatmaker_uploader");
    // Known tracker producer uploading the song is NOT flagged as a random beatmaker
    expect(isBeatmakerUploader(drakeRecord, "Cardo Got Wings")).toBe(false);

    // AI covers & wrong lead artists must be blocked
    expect(listenerExclusionReason(drakeRecord, { title: "Drake - Vital (RVC AI Cover)" })).toBe("cover_or_ai");
    expect(hasConflictingLeadArtist(drakeRecord, "Lil Random - Vital (Drake)")).toBe(true);
    expect(listenerExclusionReason(drakeRecord, { title: "Lil Random - Vital (Drake)" })).toBe("different_lead_artist");
    expect(listenerExclusionReason(drakeRecord, { title: "Drake - Vital", publisherArtist: "Random Rapper" })).toBe("conflicting_publisher_artist");

    // Genuine Drake vocal leak formats pass cleanly
    expect(listenerExclusionReason(drakeRecord, { title: "Drake - Vital (Unreleased Full Song)", uploader: "OVO Archive" })).toBeNull();
    expect(listenerExclusionReason(drakeRecord, { title: "Vital - Drake (CDQ Leak)", uploader: "Drizzy Vault" })).toBeNull();
    expect(listenerExclusionReason(drakeRecord, { title: "21 Savage & Drake - Vital", uploader: "Leak Hub" })).toBeNull();

    // finalizeResolution drops an unverified beatmaker/instrumental autoChoice and promotes the clean vocal leak
    const rawListings = new Map([
      ["yt:beat1234567", { platform: "yt" as const, source: "yt:beat1234567", title: "[FREE] Drake - Vital 140 BPM", uploader: "RandomBeats" }],
      ["yt:real1234567", { platform: "yt" as const, source: "yt:real1234567", title: "Drake - Vital (Unreleased Full Song)", uploader: "OVO Vault" }],
    ]);
    const filtered = finalizeResolution(
      {
        choice: { source: "yt:beat1234567", confidence: "high", outcome: "shortlisted", score: 9, signals: { titleMatch: true, artistMatch: true, artistInTitleOrSlug: true } },
        shortlist: [
          { source: "yt:beat1234567", confidence: "high", outcome: "shortlisted", score: 9, signals: { titleMatch: true, artistMatch: true, artistInTitleOrSlug: true } },
          { source: "yt:real1234567", confidence: "medium", outcome: "shortlisted", score: 6, signals: { titleMatch: true, artistMatch: true, artistInTitleOrSlug: true } },
        ],
        decisions: [
          { source: "yt:beat1234567", confidence: "high", outcome: "shortlisted", score: 9, signals: { titleMatch: true, artistMatch: true, artistInTitleOrSlug: true } },
          { source: "yt:real1234567", confidence: "medium", outcome: "shortlisted", score: 6, signals: { titleMatch: true, artistMatch: true, artistInTitleOrSlug: true } },
        ],
        verification: null,
      },
      "live",
      true,
      drakeRecord,
      rawListings,
    );
    expect(filtered.choice?.source).toBe("yt:real1234567");
    expect(filtered.decisions.find((d) => d.source === "yt:beat1234567")?.confidence).toBe("rejected");
  });

  it("persists source tags without rejecting an upload or tagging its replacement", async () => {
    const r = (await loadArtistVault("Drake"))!.records.find(x => x.recording === "pilot:13")!;
    const res = (await useVault.getState().resolveRecording(r))!;
    const t = toVaultTrack(r, res.choice!, res.mode, null);
    const menu = vaultMenu(t);
    for (const tag of ["Snippet", "Poor quality"]) menu[0].items!.find(i => i.text === tag)!.action();
    const saved = localStorage.getItem("vault-tags-v1")!;
    useSourceTags.setState({ bySource: {} });
    localStorage.setItem("vault-tags-v1", saved);
    await useSourceTags.persist.rehydrate();
    expect(useSourceTags.getState().bySource[t.id]).toEqual(["Snippet", "Poor quality"]);
    expect(useSourceTags.getState().bySource["yt:other"]).toBeUndefined();
    menu[0].items!.find(i => i.text === "Snippet")!.action();
    expect(useSourceTags.getState().bySource[t.id]).toEqual(["Poor quality"]);
    useSourceTags.setState({ bySource: {} });
    expect(useVault.getState().localReviews).toEqual([]);
    expect(useVault.getState().resolutions[r.recording].choice).toBe(res.choice);
  });

  it("remembers an explicit choice after restart and scopes reports to one recording", async () => {
    const r = (await loadArtistVault("Playboi Carti"))!.records.find(x => x.title === "Faith" && x.hasSnapshot)!;
    const res = (await useVault.getState().resolveRecording(r))!;
    const alt = res.shortlist.find(d => d.source.startsWith("yt:") && d.source !== res.choice!.source)!;
    useVault.getState().pickCandidate(r, alt);
    const restart = () => {
      resetResolverCache();
      useVault.setState({ resolutions: {}, localReviews: JSON.parse(localStorage.getItem("vault-reviews-v1")!) });
    };
    restart();
    expect((await useVault.getState().resolveRecording(r))?.choice?.source).toBe(alt.source);
    const t = toVaultTrack(r, alt, res.mode, null);
    const sibling = { ...t, vault: { ...t.vault!, recording: "other" } };
    const before = useStore.getState(), library = useLibrary.getState();
    try {
      useStore.setState({ queue: [sibling, t, t], original: [t, sibling], index: 0 });
      useLibrary.setState({ liked: [t, sibling] });
      const next = await useVault.getState().replaceRecordingSource(r, t.id, "Wrong artist");
      const id = next?.choice?.source;
      expect(id).toBe(res.choice!.source);
      expect(useStore.getState().queue.map(x => x.id)).toEqual([t.id, id, id]);
      expect(useStore.getState().original?.map(x => x.id)).toEqual([id, t.id]);
      expect(useLibrary.getState().liked.map(x => x.id)).toEqual([id, t.id]);
      restart();
      expect(rejectedTrack(t)).toBe(true);
      expect(rejectedTrack(sibling)).toBe(false);
      expect(useVault.getState().localReviews[0].note).toBe("Wrong artist");
      expect((await useVault.getState().resolveRecording({ ...r, recording: "other" }))?.decisions.find(d => d.source === alt.source)?.outcome).toBe("shortlisted");
      expect((await useVault.getState().resolveRecording(r))?.choice?.source).toBe(id);
    } finally {
      useStore.setState(before);
      useLibrary.setState(library);
    }
  });

  it("removes rejected queue entries when no backup exists and keeps the saved song recoverable", async () => {
    const r = (await loadArtistVault("Drake"))!.records.find(x => x.recording === "pilot:2")!;
    const t = toVaultTrack(r, { source: "yt:unavailable" } as Parameters<typeof toVaultTrack>[1], "snapshot", null);
    const before = useStore.getState(), library = useLibrary.getState();
    try {
      const other = { ...t, id: "local", vault: undefined };
      useStore.setState({ queue: [other, t, t], index: 0 });
      useLibrary.setState({ liked: [t] });
      const result = await useVault.getState().replaceRecordingSource(r, t.id, "Instrumental");
      expect(result?.choice).toBeNull();
      expect(useStore.getState().queue).toEqual([other]);
      expect(rejectedTrack(useLibrary.getState().liked[0])).toBe(true);
    } finally {
      useStore.setState(before);
      useLibrary.setState(library);
    }
  });

  it("recovers a failed source without writing a permanent listener report", async () => {
    const r = (await loadArtistVault("Drake"))!.records.find(x => x.title === "Friends With Money" && x.hasSnapshot)!;
    const res = (await useVault.getState().resolveRecording(r))!;
    const t = toVaultTrack(r, res.choice!, res.mode, res.verification);
    const before = useStore.getState();
    try {
      useStore.setState({ queue: [t], index: 0 });
      expect(await recoverVaultTrack(t)).toBe(true);
      expect(useStore.getState().queue[0].id).not.toBe(t.id);
      expect(useVault.getState().localReviews).toEqual([]);
    } finally {
      useStore.setState(before);
    }
  });

  it("renders UnreleasedSection for Drake and Lil Uzi Vert when enabled and renders nothing when disabled", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    const prevVault = useSettings.getState().vault;
    try {
      // Disabled -> zero DOM output
      useSettings.setState({ vault: false });
      await act(async () => {
        root.render(createElement(UnreleasedSection, { artistName: "Drake", openMenu: () => {} }));
      });
      expect(container.textContent).toBe("");

      // Enabled for Drake -> shows Unreleased, All Unreleased, real eras, and zero automatic provider resolutions on mount
      useSettings.setState({ vault: true });
      await act(async () => {
        root.render(createElement(UnreleasedSection, { artistName: "Drake", openMenu: () => {} }));
      });
      await vi.waitFor(() => expect(container.textContent).toContain("Unreleased"));
      expect(container.textContent).toContain("All Unreleased");
      expect(container.textContent).toContain("Certified Lover Boy [V1]");
      expect(Object.keys(useVault.getState().resolutions)).toHaveLength(0);

      const zodiac = (await loadArtistVault("Drake"))!.records.find(r => r.recording === "pilot:3")!;
      await act(async () => {
        const res = await useVault.getState().resolveRecording(zodiac);
        const t = toVaultTrack(zodiac, res!.choice!, res!.mode, null);
        vaultMenu(t)[0].items!.find(item => item.text === "Snippet")!.action();
      });
      // A snippet can lose the default slot. Its tag belongs to its own upload in the picker.
      const picker = container.querySelector<HTMLButtonElement>(`[aria-label="Choose from 2 versions of ${zodiac.title}"]`)!;
      await act(async () => { picker.click(); });
      expect(container.textContent).toContain("Snippet");
      await act(async () => { useSourceTags.setState({ bySource: {} }); });
      expect(container.textContent).not.toContain("Snippet");

      // Open dev inspector -> displays inspector panel
      await act(async () => {
        useVault.getState().setInspectorOpen(true);
      });
      expect(container.querySelector("[data-vault-inspector]")).toBeTruthy();

      // Switch to Lil Uzi Vert -> renders Uzi eras cleanly
      await act(async () => {
        root.render(createElement(UnreleasedSection, { artistName: "Lil Uzi Vert", openMenu: () => {} }));
      });
      await vi.waitFor(() => expect(container.textContent).toContain("Barter 16"));

      // The large trackers render in batches, but search includes the very last row.
      for (const artistName of ["Juice WRLD", "Travis Scott"]) {
        await act(async () => { root.render(createElement(UnreleasedSection, { artistName, openMenu: () => {} })); });
        await vi.waitFor(() => expect(container.querySelector("[data-vault-section]")?.getAttribute("data-vault-section")).toBe(artistName));
        const list = container.querySelector('[role="listbox"]')!;
        expect(list.children.length).toBe(8);
        const expand = [...container.querySelectorAll("button")].find(b => b.textContent?.startsWith("Show all"))!;
        await act(async () => { expand.click(); });
        expect(list.children.length).toBe(80);
        const last = (await loadArtistVault(artistName))!.records.at(-1)!;
        const input = container.querySelector<HTMLInputElement>('input[type="search"]')!;
        await act(async () => {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, last.title);
          input.dispatchEvent(new Event("input", { bubbles: true }));
        });
        expect(container.textContent).toContain(last.title);
        expect(container.textContent).toContain(last.era);
      }
      const previousLook = useSettings.getState().look;
      try {
        await act(async () => { useSettings.setState({ look: "nonchalant" }); });
        expect(container.querySelector(".vi-cover")?.textContent).toContain("UNRELEASED");
        for (const artistName of ["Playboi Carti", "Juice WRLD", "Travis Scott", "Drake", "Yeat"]) {
          await act(async () => { root.render(createElement(UnreleasedSection, { key: artistName, artistName, openMenu: () => {} })); });
          await vi.waitFor(() => expect(container.querySelectorAll(".vr-inline .vr-song")).toHaveLength(8));
          const cover = container.querySelector<HTMLButtonElement>(".vi-cover")!;
          expect(cover.getAttribute("aria-expanded")).toBe("false");
          expect(container.querySelector(".vi-reveal")?.hasAttribute("inert")).toBe(true);
          await act(async () => { cover.click(); });
          expect(cover.getAttribute("aria-expanded")).toBe("true");
          expect(container.querySelector(".vr-entry")).toBeNull();
          const favorites = new Map([["Playboi Carti", "Cancún"], ["Juice WRLD", "Rental"], ["Drake", "Vital"], ["Travis Scott", "Love It Mane"]]);
          if (favorites.has(artistName)) expect(container.querySelector(".vr-song b")?.textContent).toBe(favorites.get(artistName));
          await act(async () => { container.querySelector<HTMLButtonElement>(".vr-show")!.click(); });
          expect(container.querySelectorAll(".vr-inline .vr-song")).toHaveLength(80);
          await act(async () => { container.querySelector<HTMLButtonElement>(".vi-strip button:has(.vr-sleeve)")!.click(); });
          expect(container.querySelectorAll(".vr-inline .vr-song")).toHaveLength(8);
          expect(container.querySelector(".vi-strip button:has(.vr-sleeve)")?.getAttribute("aria-pressed")).toBe("true");
          const last = (await loadArtistVault(artistName))!.records.at(-1)!;
          const input = container.querySelector<HTMLInputElement>('input[type="search"]')!;
          await act(async () => {
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, last.title);
            input.dispatchEvent(new Event("input", { bubbles: true }));
          });
          expect(container.querySelector(".vi-strip [aria-pressed=true]")).toBeNull();
          expect(container.querySelector("ol")?.textContent).toContain(last.title);
        }
      } finally {
        await act(async () => { useSettings.setState({ look: previousLook }); });
      }
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
      useSettings.setState({ vault: prevVault });
    }
  });
});
