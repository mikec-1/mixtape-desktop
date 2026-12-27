import { it, vi } from "vitest";
import "../../src/import";
import { loadArtistVault, useVault } from "../../src/vault/engine";

import { writeFileSync, appendFileSync } from "node:fs";
import { batches } from "../expansion-batches.mjs";
import { sample, expansionSample } from "./sample.mjs";
const http=[];
const refused=new Set();
let limited=false;
vi.mock("../../src/http",async original => ({...await original(),inApp:true,fetch:async(input,init)=>{
  const u=new URL(input.url ?? input);
  const ok=u.protocol==="https:" && (
    u.hostname==="www.youtube.com" && ["/","/sw.js_data","/youtubei/v1/search","/youtubei/v1/visitor_id"].includes(u.pathname) ||
    u.hostname==="api-v2.soundcloud.com" && u.pathname==="/search/tracks" ||
    u.hostname==="soundcloud.com" && u.pathname==="/" ||
    u.hostname==="a-v2.sndcdn.com" && u.pathname.endsWith(".js"));
  if(!ok) throw Error("Not a metadata request: "+u.hostname+u.pathname);
  const h={host:u.hostname,status:0};

  if(refused.has(u.hostname)||limited)throw Error("provider unavailable");
  http.push(h);
  try {
    const res=await globalThis.fetch(input,{...init,redirect:"error",signal:AbortSignal.any([AbortSignal.timeout(15000),...(init?.signal?[init.signal]:[])])});
    h.status=res.status;
    if(res.status===403)refused.add(u.hostname);
    if(res.status===429)limited=true;
    if(/audio|video\//.test(res.headers.get("content-type")??"")) throw Error("Unexpected media");
    return res;
  } catch(e){ h.error=e.cause?.code??e.name; throw e; }
}}));
it("samples the live Vault metadata resolver",async()=>{
  if(process.env.VAULT_FIELD!=="1")throw Error("Set VAULT_FIELD=1 to run live metadata searches");
  const batch=process.env.VAULT_BATCH;
  if(batch && !Object.hasOwn(batches,batch))throw Error("Unknown batch");
  const artists=batch?batches[batch]:["Juice WRLD","Travis Scott"];
  const groups=await Promise.all(artists.map(async artist=>(batch?expansionSample:sample)((await loadArtistVault(artist)).records)));
  let plan=Array.from({length:Math.max(...groups.map(g=>g.length))},(_,i)=>groups.map(g=>g[i]).filter(Boolean)).flat();
  const focus=process.env.VAULT_RECORDING;
  if(focus){
    const ids=new Set(focus.split(","));
    plan=plan.filter(({r})=>ids.has(r.recording));
    if(plan.length!==ids.size)throw Error("Recording missing from the field sample");
  }
  const prefix=focus?`vault/stress/${batch ?? "pilot"}-recheck-`:batch?`vault/stress/${batch}-`:"vault/stress/";
  const path=prefix+"results.ndjson";
  writeFileSync(path,"",{flag:"wx"});
  const start=Date.now();
  let done=0;
  async function run({r,cohort}){

    const began=Date.now();
    const result=await useVault.getState().resolveRecording(r,{force:true});
    const {recording,trackerArtist,artist,title,version,era,completeness,expectedSeconds}=r;
    const pick=result?.choice;
    const counts={};
    for(const d of result?.decisions??[])for(const reason of d.reasons??[])counts[reason]=(counts[reason]??0)+1;
    const trim=d=>d&&({source:d.source,listing:d.listingTitle,seconds:d.seconds,reasons:d.reasons,confidence:d.confidence,version:d.versionIdentity,evidence:d.evidence,delta:d.signals?.durationDelta});
    const entry={cohort,recording,trackerArtist,artist,title,version,era,completeness,expectedSeconds,ms:Date.now()-began,
      status:result?.status??"error",tier:result?.matchTier,choice:trim(pick),baseline:trim(result?.baseline),ranking:result?.rankingReason,
      alternatives:result?.shortlist.filter(d=>d.source!==pick?.source).slice(0,3).map(trim),listings:result?.decisions.length,counts};
    appendFileSync(path,JSON.stringify(entry)+"\n");
    if(++done%10===0)console.log(done,"finished",Math.round((Date.now()-start)/1000),"s");
  }
  while(plan.length&&!limited){
    await Promise.all(plan.splice(0,2).map(run));
    await new Promise(resolve=>setTimeout(resolve,350));
  }
  const totals={};
  for(const h of http){const k=h.host+" / "+(h.status||"pending");totals[k]=(totals[k]??0)+1}
  writeFileSync(prefix+"transport.json",JSON.stringify(totals,null,2)+"\n");
  console.log({done,limited,refused:[...refused]});
});
