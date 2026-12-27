import { writeFileSync } from "node:fs";
import {rows,artists,rate,flag,matched,full,repeats,delay,review} from "./summary.mjs";
const esc=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const fmt=n=>n==null?"—":Math.floor(Math.round(n)/60)+":"+String(Math.round(n)%60).padStart(2,"0");
const pct=a=>a.length?Math.round(100*a.filter(matched).length/a.length)+"%":"—";
const flags=["No selection","Shared upload","Different version","Version unclear","Duration gap","Plausible","Strict"];
const options=a=>a.map(x=>'<option>'+esc(x)+'</option>').join("");
const cell=(title,sub)=>'<td>'+esc(title)+'<small>'+esc(sub)+'</small></td>';
const line=(label,a)=>'<tr><td>'+esc(label)+'</td><td>'+rate(a)+' · '+pct(a)+'</td><td>'+a.filter(r=>r.tier==="strict").length+'</td><td>'+a.filter(r=>r.tier==="plausible").length+'</td><td>'+rate(a.filter(r=>r.version),r=>r.choice?.version==="exact")+'</td></tr>';
const cards=Object.entries(artists).map(([artist,a])=>{
 const groups=Object.entries(Object.groupBy(a,x=>x.era)).sort((a,b)=>b[1].length-a[1].length);
 const slices=[["All",a],["Random draw",a.filter(r=>r.cohort==="random")],["Full or OG file",a.filter(full)],["Partial or snippet",a.filter(r=>!full(r))],["Lead",a.filter(r=>r.artist===artist)],["Feature",a.filter(r=>r.artist!==artist)],["Version specified",a.filter(r=>r.version)],["No version specified",a.filter(r=>!r.version)]];
 return `<section><h2>${artist}</h2><strong>${pct(a)}</strong> <b>${rate(a)} selected</b>
 <p>${groups.length} eras · ${new Set(a.filter(matched).map(r=>r.choice.source)).size} distinct uploads · ${delay(a,.5).toFixed(1)}s median</p>
 <table><thead><tr><th>Sample</th><th>Selected</th><th>Strict</th><th>Plausible</th><th>Exact version</th></tr></thead><tbody>${slices.map(x=>line(...x)).join("")}</tbody></table>
 <details><summary>Breakdown by era</summary><table><thead><tr><th>Era</th><th>Selected</th><th>Strict</th><th>Plausible</th><th>Exact version</th></tr></thead><tbody>${groups.map(x=>line(...x)).join("")}</tbody></table></details></section>`;
}).join("");
const list=rows.toSorted((a,b)=>flags.indexOf(flag(a))-flags.indexOf(flag(b))||a.title.localeCompare(b.title)).map(r=>{
 const c=r.choice, label=flag(r);
 const why=Object.entries(r.counts).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,n])=>k.replaceAll("_"," ")+" ("+n+")").join(" · ");
 const lines=[review(r),c?.source,c?.confidence,c?.evidence?.join(", "),c?.reasons?.join(", ").replaceAll("_"," "),r.ranking].filter(Boolean);
 const others=r.alternatives?.map(o=>'<p>'+esc(o.listing)+' · '+fmt(o.seconds)+'</p>').join("");
 return `<tr data-review="${review(r)?"check":"other"}" data-artist="${esc(r.trackerArtist)}" data-flag="${label}" data-group="${r.cohort}" data-tier="${r.tier??"none"}" data-shared="${repeats.has(r.recording)}">
 ${cell([r.title,r.version].filter(Boolean).join(" · "),r.trackerArtist+" / "+r.era)}
 ${cell(r.completeness,r.artist===r.trackerArtist?"Lead":"With "+r.artist)}
 <td><b class="${c?"":"miss"}">${label}</b><small>${r.tier??"No automatic pick"} · ${r.cohort}</small></td>
 <td>${esc(c?.listing??"No selection")}<small>${esc(c?lines.join(" · "):why||"No listings")}</small>
 ${others?'<details><summary>Other candidates</summary>'+others+'</details>':""}</td>
 ${cell(fmt(r.expectedSeconds)+" → "+fmt(c?.seconds),c?.delta==null?"":Math.round(c.delta)+"s gap")}
 ${cell(r.listings+" listings",(r.ms/1000).toFixed(1)+"s")}</tr>`;
}).join("");
const html=`<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Vault search field test</title>
<style>
*{box-sizing:border-box}body{background:#141416;color:#f4f3f2;font:14px/1.45 system-ui,sans-serif;margin:0 auto;max-width:1500px;padding:4vw}
h1{font-size:clamp(30px,4vw,62px);line-height:1;letter-spacing:-.05em;margin:18px 0}h2{margin:6px 0 10px;letter-spacing:-.035em;font-size:24px}strong{font-size:40px;color:#ffa675;margin-right:8px}p,small{color:#bcbac2}small{display:block;font-size:12px;margin:4px 0}header{max-width:850px}header b{letter-spacing:.13em;color:#ffa675}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,470px),1fr));gap:18px;margin:26px 0 38px}
section{padding:20px;background:#202024;border-radius:16px;overflow:auto}table{border-collapse:collapse;width:100%;text-align:left;font-variant-numeric:tabular-nums}th,td{padding:10px 8px;border-bottom:1px solid #38383c;vertical-align:top}th{font-size:12px;color:#bcbac2}section td{padding:7px;font-size:13px}summary{cursor:pointer;color:#ffb186;margin:10px 0}input,select{color:inherit;background:#242428;border:1px solid #47474b;padding:10px;border-radius:8px;font:inherit;max-width:100%}nav{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:16px 0}article{overflow:auto}article table{min-width:950px;table-layout:fixed}article td{overflow-wrap:anywhere}article th:nth-child(4){width:34%}article th:first-child{width:19%}article th:last-child{width:9%}.miss{color:#ffab94}output{margin-left:auto}
</style>
<header><b>MIXTAPE / VAULT · FIELD TEST</b><h1>Unreleased search coverage</h1>
<p>Live SoundCloud metadata · YouTube search returned HTTP 403. All 100 searches returned listings. Vault selected 73 uploads (67 distinct). Of 27 misses, 22 had alternatives. Audio, authenticity and stream availability were not checked.</p>
<p>Per artist, 36 seeded random recordings plus 14 stress cases for era coverage and alternate versions. Use the random draw for the less biased comparison. Tiny era samples are diagnostic only. Cold lookups used the desktop resolver with Node HTTP, two recordings at a time, with no personal trust history.</p></header>
<main>${cards}</main>
<h2>Recording review</h2><p>Strict and plausible describe matcher confidence. Exact version counts the matcher's version label among all version requests. Shared uploads appear on multiple rows. A duration gap above 45 seconds is a review cue only. Exclusion counts overlap. “Check upload label” highlights conflicting version numbers, AI, edits, live performances and similar wording. These are prompts for listening checks.</p>
<nav><input id=q type=search placeholder="Search title, era or upload" aria-label="Search"><select id=artist aria-label="Artist"><option value="">Both artists</option>${options(Object.keys(artists))}</select><select id=flag aria-label="Review"><option value="">All review flags</option>${options(flags)}</select><select id=review aria-label="Title cues"><option value="">All titles</option><option value="check">Check upload label</option></select><select id=group aria-label="Sample"><option value="">All samples</option><option>random</option><option>era</option><option>version</option><option>extra</option></select><select id=tier aria-label="Confidence"><option value="">All confidence levels</option><option>strict</option><option>plausible</option><option>none</option></select><output></output></nav>
<article><table><thead><tr><th>Recording</th><th>Tracker</th><th>Review flag</th><th>Selected upload or common exclusion reasons</th><th>Expected → found</th><th>Lookup</th></tr></thead><tbody>${list}</tbody></table></article>
<script>
const filters=[...document.querySelectorAll("select")],search=document.querySelector("input"),items=[...document.querySelectorAll("article tbody tr")];
function render(){let shown=0,picked=0;for(const item of items){item.hidden=filters.some(f=>f.value&&f.value!==item.dataset[f.id])||!item.textContent.toLowerCase().includes(search.value.trim().toLowerCase());if(!item.hidden){shown++;if(item.dataset.tier!=="none")picked++}}document.querySelector("output").textContent=picked+" / "+shown+" selected"}
document.querySelector("nav").addEventListener("input",render);render();
</script></html>`;
writeFileSync(new URL('coverage.html',import.meta.url),html);
