import test from "node:test";
import assert from "node:assert/strict";
import { catalogue } from "./catalogue.mjs";

const row = { artist: "Artist", recording: "artist:1", title: "First", source: "clip:1", kind: "Full" };
test("keeps original files and loose duration matches, holds snippets and misleading uploads", () => {
  const rows = [row, {kind:"OG File",seconds:120,expectedSeconds:195}, {kind:"Snippet"}, {description:"Music was muted"}, {listing:"Official Instrumental"}, {released:true}]
    .map((data,i) => ({...row,...data,recording:"artist:"+i}));
  const {pending,held} = catalogue(rows);
  assert.equal(pending.length,2);
  assert.equal(held.length,4);
});
test("a replacement needs review and rejected uploads stay out", () => {
  const other = {...row,source:"clip:2"};
  const reviews = [{...row,verdict:"accepted"}];
  assert.deepEqual(catalogue([other],reviews).pending,[other]);
  assert.deepEqual(catalogue([row,other],reviews).accepted,[row]);
  assert.deepEqual(catalogue([row,other],[...reviews,{...row,verdict:"rejected"}]).pending,[other]);
});
test("deduplicates sources, preserves distinct versions and caps each artist independently", () => {
  const second = {...row,recording:"artist:2",creditMatch:true};
  const third = {...row,artist:"Another",recording:"another:1"};
  const rows = [row,row,second,third];
  const result = catalogue(rows,[],1);
  assert.deepEqual(result.pending,[third,second]);
  assert.deepEqual(result.overflow,[row]);
  assert.deepEqual(result,catalogue(rows.reverse(),[],1));
  assert.equal(catalogue(rows,rows.map(r=>({...r,verdict:"accepted"})),1).accepted.length,3);
});
test("rejects incomplete identities", () => {
  assert.throws(()=>catalogue([{...row,source:""}]),/source/);
  assert.throws(()=>catalogue([],[],0),/limit/);
});
