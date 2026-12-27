import {readFileSync} from 'node:fs';
export const rows=readFileSync(new URL('results.ndjson',import.meta.url),'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
export const matched=r=>!!r.choice;
export const full=r=>['OG File','Full'].includes(r.completeness);
export const key=r=>[r.trackerArtist,r.artist,r.title.toLowerCase(),r.era].join('|');
export const artists=Object.groupBy(rows,r=>r.trackerArtist);
export const count=(a,f)=>Object.fromEntries(Object.entries(Object.groupBy(a,f)).map(([k,v])=>[k,v.length]));
export const rate=(a,test=matched)=>[a.filter(test).length,a.length].join('/');
export const delay=(a,p)=>a.map(r=>r.ms).sort((a,b)=>a-b)[Math.ceil(a.length*p)-1]/1000;
export const dupes=Object.values(Object.groupBy(rows.filter(matched),r=>r.choice.source)).filter(g=>g.length>1);
export const repeats=new Set(dupes.flat().map(r=>r.recording));
export const flag=r=> !matched(r)?'No selection':repeats.has(r.recording)?'Shared upload':
  r.version&&r.choice.version==='alternative'?'Different version':
  r.version&&r.choice.version!=='exact'?'Version unclear':
  r.choice.delta>45?'Duration gap':r.tier==='plausible'?'Plausible':'Strict';
export function overview() {
  console.log('HTTP',readFileSync(new URL('transport.json',import.meta.url),'utf8'));
  for (const [name,a] of Object.entries(artists)){
    const m=a.filter(matched), v=a.filter(r=>r.version), timed=m.filter(r=>r.choice.delta!=null);
    const pairs=Object.values(Object.groupBy(v,key)).filter(g=>g.length>1);
    console.log(name,{coverage:rate(a),random:rate(a.filter(r=>r.cohort==='random')),full:rate(a.filter(full)),partial:rate(a.filter(r=>!full(r))),lead:rate(a.filter(r=>r.artist===name)),feature:rate(a.filter(r=>r.artist!==name)),versioned:rate(v),unversioned:rate(a.filter(r=>!r.version)),versions:count(v,x=>x.choice?.version),tiers:count(a,x=>x.tier),strictVersions:count(v.filter(r=>r.tier==='strict'),r=>r.choice.version),uniqueUploads:new Set(m.map(r=>r.choice.source)).size,over45:rate(timed,r=>r.choice.delta>45),under5:rate(timed,r=>r.choice.delta<=5),median:delay(a,.5),p90:delay(a,.9),changes:count(a,r=>r.ranking),noListings:a.filter(r=>!r.listings).length,groups:pairs.length,shared:pairs.filter(g=>g.some(r=>repeats.has(r.recording))).length});
    console.table(Object.entries(Object.groupBy(a,r=>r.era)).map(([era,g])=>({era,pick:rate(g),strict:g.filter(r=>r.tier==='strict').length})));
    for(const x of a.filter(r=>!r.choice))console.log(x.title,x.version,x.listings,Object.entries(x.counts).sort((a,b)=>b[1]-a[1]).slice(0,3),x.alternatives?.length)
  }
  console.log('Collisions',dupes.map(g=>g.map(r=>[r.title,r.version])));
}
if(process.argv[1]?.endsWith('summary.mjs'))overview();

// Review cues use only the displayed title, independent of the resolver's confidence.
// The label is a reason to check the recording, not a listening verdict.
export function review(r) {
  const t=r.choice?.listing;
  if(!t)return "";
  const num=r.version?.match(/^V(\d+)\b/i)?.[1], advertised=t.match(/\bv(?:ersion)?\s*(\d+)\b/i)?.[1];
  if(num&&advertised&&num!==advertised)return "Conflicting version number";
  if(/\bAI\s*V\d+\b/i.test(t))return "AI label";
  if(/\b(bootleg|mashup|rmx|cumbia|live performance|freestyle by|demo evolution|flip|shoulda went|if it was lofi)\b/i.test(t))return "Other performance or edit";
  if(/verse only/i.test(t))return "Verse only";
  if(/\bfast$/i.test(t))return "Possible speed edit";
  return "";
}
