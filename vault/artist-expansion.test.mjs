import assert from "node:assert/strict";
import test from "node:test";
import { expandTracker } from "./artist-expansion.mjs";

test("keeps alternate recordings and credits, excluding non-song rows and production-only credits", () => {
  const source = { era: "Early", title: "Example [Demo 2]\n[prod. Alice]", status: "Full - HQ", length: "3:42" };
  const rows = expandTracker("Travis Scott", [
    source, source, { ...source, era: "Late" }, { ...source, title: "Other - Example\n[prod. Travis Scott]" },
    { ...source, title: "Other - Example\n(feat. Travis Scott)", status: "Snippet - LQ" },
    { ...source, title: "Untitled" }, { ...source, title: "Example [Music Video]" },
    { ...source, title: "Unavailable", status: "N/A" }, { ...source, title: "Old single", resurfaced: true },
  ]);
  assert.equal(rows.length, 3);
  assert.equal(new Set(rows.map(x => x.recording)).size, 3);
  assert.equal(rows[0].expectedSeconds, 222);
  assert.equal(rows[0].version, "Demo 2");
  assert.deepEqual(rows[0].producers, ["Alice"]);
  assert.equal(rows[2].completeness, "Snippet");
  assert.deepEqual(rows[2].guests, ["Travis Scott"]);
});
