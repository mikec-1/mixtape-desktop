import test from "node:test";
import assert from "node:assert/strict";
import { directory, chooseTab, extract } from "./artistgrid.mjs";
import { normalizeGrid, discoveryBucket } from "./grid-catalogue.mjs";

const id = "1" + "a".repeat(43);
test("only eligible active primary artist sheets enter discovery", () => {
  const rows = directory("name,url,credit,links_work,updated,best\n" +
    ["Artist," + id + ",Team,1", "Closed," + id + ",,0", "Other," + id + ",,1",
      "External,example.com,,1", "Act [Alt]," + id + ",,1"].join("\n"));
  assert.deepEqual(rows.map(x => x.unsupported), [null, "duplicate", "external_or_published", "secondary_or_nonmusic"]);
  const html = 'items.push({name:"Released",gid:"1"});items.push({name:"🎵 Unreleased Tracker",gid:"2"})';
  assert.equal(chooseTab(html).gid, "2");
  assert.equal(chooseTab('items.push({name:"Recent",gid:"1"})'), undefined);
});

test("combined availability columns retain original files, separate snippets and ignore notes and hosts", () => {
  const csv = "Welcome\nEra,Name,Currently Available,Notes,Link\nFirst,Example [V1],Full HQ,ignore,https://example.org/x\n" +
    "First,Example [V2],OG File,ignore,\nFirst,Third,LQ Snippet,ignore,\nFirst,Fourth,N/A (Confirmed),ignore,";
  const fields = extract(csv);
  assert.doesNotMatch(JSON.stringify(fields), /ignore|example\.org/);
  const rows = normalizeGrid({ id, artist: "Singer" }, { at: 0, tab: { name: "Unreleased" }, ...fields });
  assert.deepEqual(rows.map(x => x.completeness), ["Full", "OG File", "Snippet", "Unleaked"]);
  assert.equal(rows[0].quality, "hq");
  assert.equal(rows[2].quality, "lq");
  assert.notEqual(rows[0].recording, rows[1].recording);
  assert.throws(() => extract(csv + "\nDo not scrape"), /restricted/);
});

test("infers status from consistent values but never treats quality or runtime alone as full", () => {
  const fields = extract("Name,Custom Field,Quality\n" + ["Full","OG File","Partial","Snippet","Confirmed"].map((s,i) => "Song " + i + "," + s + ",HQ").join("\n"));
  assert.equal(fields.data[1].availableLength, "OG File");
  const unknown = extract("Title,Quality,Duration\nSong,HQ,3:10");
  const [r] = normalizeGrid({ id, artist: "Singer" }, { at: 0, tab: { name: "Unreleased" }, ...unknown });
  assert.equal(r.completeness, "Unknown");
});

test("prefers studio and main releases of the unreleased tab while avoiding mixed and draft sheets", () => {
  const tabs = names => names.map((name, i) => 'items.push({name:"' + name + '",gid:"' + i + '"})').join(";");
  assert.equal(chooseTab(tabs(["WIP Logic Unreleased Tracker", "Logic Unreleased Tracker"])).gid, "1");
  assert.equal(chooseTab(tabs(["Unreleased (Production Projects)", "Unreleased (Main Projects/Collaborations)"])).gid, "1");
  assert.equal(chooseTab(tabs(["Unreleased/Not On Streaming", "Released", "Best Of"])), undefined);
});

test("full labels do not elevate instrumentals, ambiguous versions or missing guest evidence", () => {
  const fields = extract("Name,Available Type,Quality\nSong [Instrumental],Full,HQ\nSong [V?],OG File,HQ\nOther - Third,Full,HQ\nFourth,Full,LQ\nFifth,Full,HQ");
  const rows = normalizeGrid({ id, artist: "Singer" }, { at: 0, tab: { name: "Unreleased" }, ...fields });
  assert.deepEqual(rows.map(discoveryBucket), ["performance_review", "version_review", "unconfirmed_credit", "low_quality", "candidate"]);
});
