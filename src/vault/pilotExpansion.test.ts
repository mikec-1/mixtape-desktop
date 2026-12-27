import { expect, it } from "vitest";
import "../import";
import { planQueries } from "../../vault/match.mjs";
import pilot from "./devCatalogue.json";
import additions from "./curation-additions.json";
import { findCatalogueRecord, loadArtistVault } from "./engine";
import { groupVersions } from "./versions";

it("keeps the original Vault IDs and produces searches across the full pilot trackers", async () => {
  const old = [...pilot.records, ...additions];
  const ids = new Set<string>();
  const minimums = { Drake: [569, 54], "Playboi Carti": [1116, 26], "Kanye West": [4136, 48] };
  for (const [artist, [minimum, eras]] of Object.entries(minimums)) {
    const data = (await loadArtistVault(artist))!;
    expect(data.records.length).toBeGreaterThanOrEqual(minimum);
    expect(data.eras.length).toBeGreaterThanOrEqual(eras);
    expect(data.eras.reduce((sum,e)=>sum+e.count,0)).toBe(data.records.length);
    expect(JSON.stringify(data.records)).not.toMatch(/https?:|\.mp3\b|\.wav\b|ogFilename|trackerLinks|rowHash|production style at all/i);
    for (const r of data.records) {
      if (ids.has(r.recording) || r.trackerArtist !== artist || findCatalogueRecord(r.recording) !== r)
        throw Error("Conflicting identity " + r.recording);
      if (!r.era || !r.title || !r.artist || /\[|\]|\n|\b(?:prod|feat)\./i.test(r.title))
        throw Error("Invalid metadata " + r.recording);
      if (r.artist !== artist && !r.guests?.includes(artist) && !r.deepCut)
        throw Error("Unconfirmed credit " + r.recording);
      if (!planQueries(r).queries[0]?.query.trim()) throw Error("Missing search " + r.recording);
      ids.add(r.recording);
    }
    const sections = data.curation!;
    expect(sections.popular.every(g=>!g.selected.deepCut)).toBe(true);
    expect(sections.deepCuts.length).toBeGreaterThan(0);
    expect(groupVersions(data.records).size).toBeLessThan(data.records.length);
  }
  // Opening a different catalogue must never replace a saved recording or its reviews.
  await loadArtistVault("Lil Uzi Vert");
  for (const r of old) expect(findCatalogueRecord(r.recording)?.trackerArtist).toBe(r.trackerArtist);
  const carti = (await loadArtistVault("Playboi Carti"))!.records;
  expect(carti.filter(r=>r.title==="Fuck It Up")).toHaveLength(2);
  expect(carti.find(r=>r.aliases?.includes("Did It Again"))?.era).toBe("Whole Lotta Red [V1]");
  expect(carti.find(r=>r.title==="Skeleton")?.producers).toEqual(["Roark Bailey"]);
  expect(carti.find(r=>r.aliases?.includes("Kid Cudi"))?.title).toBe("Pissy Pamper");
  expect((await loadArtistVault("Ye"))!.records.filter(r=>r.title==="Hurricane").length).toBeGreaterThan(10);
}, 30000);
