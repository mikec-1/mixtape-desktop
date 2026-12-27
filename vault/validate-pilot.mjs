import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildPilotMap } from "./ids.mjs";
import { catalogue } from "./catalogue.mjs";

// Separate validation script for private pilot.json (kept outside portable unit tests).
export function validatePilotFile(filePath) {
  const pilot = JSON.parse(readFileSync(filePath, "utf8"));
  const map = buildPilotMap(pilot.rows);
  const result = catalogue(pilot.rows, pilot.reviews, pilot.limit);

  assert.equal(map.byPilotId.size, pilot.rows.length, "Every pilot row should map cleanly");
  assert.equal(result.accepted.length, 35, "Expected 35 accepted pilot rows");
  assert.equal(result.held.length, 5, "Expected 5 held pilot rows");
  assert.equal(result.pending.length, 0, "Expected 0 pending pilot rows");
  assert.equal(result.overflow.length, 0, "Expected 0 overflow pilot rows");
  assert.equal(result.supplemental.length, 0, "Expected 0 supplemental pilot rows");

  // Confirm versioned pilot entries never collide with unversioned lookups.
  assert.equal(map.resolve({ artist: "Drake", title: "Vital", version: "V1" }), null);
  assert.equal(map.resolve({ artist: "Drake", title: "Trance" }), null);
  assert.equal(map.resolve({ artist: "Drake", title: "Trance", version: "Drake verse" })?.pilotId, "pilot:5");

  return {
    rows: pilot.rows.length,
    reviews: pilot.reviews.length,
    accepted: result.accepted.length,
    pending: result.pending.length,
    held: result.held.length,
    overflow: result.overflow.length,
    supplemental: result.supplemental.length,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const target = process.argv[2];
  if (!target) {
    console.error("Usage: node vault/validate-pilot.mjs <path-to-pilot.json>");
    process.exit(1);
  }
  console.log(JSON.stringify(validatePilotFile(target), null, 2));
}
