import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {groupSongs} from "./groups.mjs";
import {songKey} from "./ids.mjs";
const read = name => readFileSync("../vault-review/"+name,"utf8");
const grid=read("artistgrid/catalogue/records.ndjson").trim().split("\n").map(JSON.parse);
const all=[...grid,...Object.values(JSON.parse(read("bulk/store.json")).records)];
function counts(rows){
  const groups=groupSongs(rows);
  const multi=groups.filter(g=>g.variants.length>1);
  const restored=groups.flatMap(g=>g.variants);
  assert.equal(restored.length,rows.length);
  assert.equal(new Set(restored).size,rows.length);
  return {rows:rows.length,titlePairs:new Set(rows.map(r=>songKey(r.artist,r.title))).size,
    provisionalGroups:groups.length,multi:multi.length,rowsInGroups:multi.reduce((n,g)=>n+g.variants.length,0),
    extraVariants:rows.length-groups.length};
}
console.log(JSON.stringify({all:counts(all),gridPriority:counts(grid.filter(r=>r.bucket==="candidate"))},null,2));
