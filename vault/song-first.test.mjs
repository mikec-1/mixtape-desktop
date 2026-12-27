import test from "node:test";
import assert from "node:assert/strict";
import {matchRecording,screenListing} from "./match.mjs";
import {groupSongs} from "./groups.mjs";
import {createResolver} from "./resolver.mjs";

const row={recording:"original",artist:"North Shore",title:"Closing Hours",guests:["River Grey"],
  producers:["South Side"],version:"V2",expectedSeconds:180,era:"Spring",origins:[{tracker:"1",sheet:"demos"}]};
const track={source:"yt:abcdefghijk",title:"North Shore - Closing Hours feat. River Grey"};
const pick=(extra={},r=row)=>matchRecording(r,[{...track,...extra}]).autoChoice;

test("a missing revision, runtime, description or producer does not contradict song evidence",()=>{
  for(const seconds of [undefined,115,280]){
    const d=pick({seconds},{...row,producers:[]});
    assert.equal(d.songIdentity,"high");
    assert.equal(d.versionIdentity,"unconfirmed");
  }
  assert.equal(pick({title:track.title+" V2"}).versionIdentity,"exact");
  assert.equal(pick({title:track.title+" V3"}).versionIdentity,"alternative");
  assert.equal(pick({title:track.title+" (Demo) (Prod. New Team)"}).versionIdentity,"alternative");
  assert.equal(pick({title:"Closing Hours feat. River Grey",publisherArtist:"North Shore"}).songIdentity,"high");
});

test("song evidence cannot clear a released counterpart or a missing requested verse",()=>{
  for(const extra of [{released:true},{title:track.title+" Official Audio V2"},{verifiedArtist:true,uploader:row.artist}]){
    const d=screenListing(row,{...track,...extra});
    assert.equal(d.songIdentity,"high");
    assert.equal(d.confidence,"rejected");
  }
  assert.equal(pick({}, {...row,releaseStatus:"alternate_version"}),null);
  assert.equal(pick({}, {...row,version:"Extra verse"}),null);
});

test("persuasive titles do not rescue misleading performances",()=>{
  for(const label of ["voice imitation","type beat","acoustic cover","fake feature","unrelated audio",
    "instrumental","full mixtape","compilation","soundalike","different song","reaction"]){
    assert.equal(pick({description:label}),null,label);
  }
  assert.equal(pick({title:"Closing Hours feat. River Grey",uploader:row.artist}),null);
  assert.equal(pick({title:"North Shore - Closing Hours feat. Someone Else"}),null);
  assert.equal(pick({publisherArtist:"Another Name"}),null);
  assert.equal(pick({}, {...row,otherVersionAliases:["Closing Hours"]}),null);
  assert.equal(pick({title:"North Shore - Time"},{...row,title:"Time"}),null);
});

test("an alternate listing cannot borrow exact-version verification",async()=>{
  const reviews=[{source:track.source,recording:row.recording,verdict:"accepted",reviewerKind:"team"}];
  const resolver=createResolver({reviews,providers:{yt:async()=>[{...track,title:track.title+" V3"}]}});
  const result=await resolver.resolve(row);
  assert.equal(result.choice.versionIdentity,"alternative");
  assert.equal(result.verification,null);
});

test("grouping requires more than shared titles and never rewrites records",()=>{
  const second={...row,recording:"second",version:"V3"};
  const records=[row,second];
  assert.deepEqual(groupSongs(records)[0].variants,records);
  for(const patch of [{era:"Other"},{guests:["Other"]},{version:"V2"},{notes:"Unrelated song"},{aliases:["Another title"]}]){
    assert.equal(groupSongs([row,{...second,...patch}]).length,2);
  }
  assert.equal(groupSongs(records.map(r=>({...r,guests:[],producers:[]}))).length,2);
});
