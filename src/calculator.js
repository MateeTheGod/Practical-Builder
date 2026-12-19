// Calculator core: attribute names, game options, the cap formula, the badge table and tier evaluation.
// Inlined into index.html by src/build.py after MODEL and ThresholdPlanner; the Node checks load it the same way.
// Needs the globals MODEL and ThresholdPlanner. Everything here is a top-level declaration the page script uses.

const NAMES={CS:"Close Shot",DL:"Driving Layup",DD:"Driving Dunk",SD:"Standing Dunk",MR:"Mid-Range Shot",TP:"Three-Point Shot",MS:"Moving Shot",FT:"Free Throw",PA:"Pass Accuracy",BH:"Ball Handle",PC:"Post Control",ID:"Interior Defense",PD:"Perimeter Defense",LS:"Lateral Speed",ST:"Steal",BL:"Block",RB:"Rebound",SP:"Speed",AC:"Acceleration",STR:"Strength",VE:"Vertical",STA:"Stamina"};
const GROUPS=[["Finishing","fin",["CS","DL","DD","SD"]],["Shooting","sho",["MR","TP","MS","FT"]],["Playmaking","ply",["PA","BH","PC"]],["Defense","def",["ID","PD","LS","ST","BL","RB"]],["Physicals","phy",["SP","AC","STR","VE","STA"]]];
const POSN={PG:"Point Guard",SG:"Shooting Guard",SF:"Small Forward",PF:"Power Forward",C:"Center"};
const ANOM=[["None","None"],["Fin","Finishing"],["Post","Post-Scoring"],["Def","Defense"],["Play","Playmaking"],["Shoot","Shooting"],["Agility","Agility"]];
const BODY=["Narrow","Slim","Normal","Built","Bulky"];
// Selectable height (inches) and weight (lb) ranges, read live from the game for every position.
// The recordings cover all of them, so no selectable height or weight is outside the recorded data.
const RANGE={PG:{h:[69,78],w:[160,205]},SG:{h:[75,80],w:[180,225]},SF:{h:[77,82],w:[200,260]},PF:{h:[79,84],w:[230,290]},C:{h:[81,87],w:[245,310]}};
// anomalies each position can pick, in the game's order
const ANOM_BY_POS={PG:["None","Post","Def","Fin"],SG:["None","Post","Def","Fin"],SF:["None","Shoot","Play"],PF:["None","Shoot","Play"],C:["None","Shoot","Play","Agility"]};
const ft=i=>`${Math.floor(i/12)}'${i%12}`;
// 45000 -> "45,000". Not toLocaleString: the page is in English, and the first locale call can stall it for 100+ ms.
const num=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,",");
let EDGE=0.15; // how close to .5 counts as a rounding edge

// Per position, the data compute() needs for each attribute, worked out once (the Finder calls compute 45,000 times).
// est* say which effects were never isolated in the recordings for that attribute (P.estimated).
const PREP={};
function prepared(pos){
  if(PREP[pos])return PREP[pos];
  const P=MODEL.positions[pos];
  return PREP[pos]=MODEL.attrs.map(k=>{const e=P.estimated[k]||[];return {k,c:P.coef[k],body:MODEL.bodyOffsets[k],
    estI:e.includes("I"),estH:e.includes("h"),estW:e.includes("w"),estC:e.includes("c"),estA:new Set(e.filter(x=>x.startsWith("anom:")).map(x=>x.slice(5))),
    cap:pos==="PG"&&k==="ID"?{Def:70}:{}};});
}
// ---- December 2026 game update ----
// The recordings behind MODEL predate the update, so its build balancing is applied on top: per position, anomaly and
// attribute, add(b) shifts the unrounded cap and ceil(b) is the most it can reach. Measured in game on 2026-12-18
// (research/update-2026-12-readings.txt, replayed by check-calculator.cjs) or stated in the patch notes; see
// research/update-2026-12.md for which is which. compute(b,false) skips it, for checks against older readings.
const BIG={Built:0,Bulky:1};
// Defensive guards: [ceiling at the reference build, less per inch, less per lb, less for Built, less for Bulky]
const DEF_CEIL={
  PG:{PD:[95.87,.25,.093,1.31,1.98],LS:[95.32,.33,.134,2.5,3.67],SP:[97.15,.26,.049,.84,1.3],AC:[94.72,.49,.117,2.64,4.37],VE:[94.81,.35,.137,1.82,3.69]},
  SG:{PD:[97.07,.39,.029,.89,1.1],LS:[92.99,1.01,.207,2.49,2.08],SP:[94.65,.76,.131,1.54,4.82],AC:[94.64,.76,.131,1.92,5.21],VE:[95.01,.67,.122,1.38,3.94]}};
const defCeil=pos=>Object.fromEntries(Object.entries(DEF_CEIL[pos]).map(([k,[top,h,w,...big]])=>
  [k,{ceil:b=>top-h*(b.H-MODEL.positions[pos].href)-w*(b.W-MODEL.positions[pos].wref)-(big[BIG[b.B]]??0)}]));
const add=n=>({add:()=>n}), ceil=n=>({ceil:()=>n});
const guardStr={ceil:b=>88+(b.W-180)/15}; // 88 at 180 lb to 91 at 225 lb
const UPDATE={
  PG:{None:{STR:{add:b=>b.H>=76?{Slim:3,Normal:3,Built:2,Bulky:1}[b.B]??0:0}},
    Fin:{LS:add(-2),ST:ceil(89)},Post:{ST:ceil(89)},
    Def:{...defCeil("PG"),ST:add(2)}},
  SG:{Fin:{PA:add(2),BH:add(2),STR:guardStr,VE:add(5.3)},Post:{STR:guardStr},Def:{...defCeil("SG"),ID:ceil(80)}},
  SF:{Shoot:{BL:{add:b=>[-6.5,-4.7,-3,-2.2,-.7,0][b.H-77]}},Play:{MR:add(2),TP:add(2),MS:add(2)}},
  PF:{Shoot:{PC:add(-15),STR:add(-6.7)},Play:{BH:{add:()=>1.45,ceil:b=>[94,93,92,91,88,86][b.H-79]},RB:add(2.5)}},
  C:{Play:{BH:{ceil:b=>[92,90,88,86][b.H-81]??86},SP:ceil(85),AC:ceil(85)},
    // Slim was not read: its -1.3 assumes it keeps the same share of its old bonus as Narrow
    Agility:{LS:{add:b=>-4.85-({Narrow:2.65,Slim:1.3}[b.B]??0),ceil:()=>90},SP:ceil(85),AC:ceil(85)}}};
function compute(b,updated=true){
  const P=MODEL.positions[b.pos], v={}, est={}, alt={}, changes=updated?UPDATE[b.pos]?.[b.A]:undefined;
  const dh=b.H-P.href, ds=b.WS-b.H-2, dw=b.W-P.wref, body=b.B!=="Normal", anom=b.A!=="None";
  // estimated for every attribute: a body type or anomaly never recorded for this position
  const unseen=(body&&!P.seenBodies.includes(b.B))||(anom&&!P.seenAnomalies.includes(b.A));
  for(const a of prepared(b.pos)){
    const k=a.k, c=a.c; let x=c.I+c.h*dh+c.w*ds+c.c*dw;
    if(body) x+=a.body[b.B]||0;
    if(anom) x+=c.anom[b.A]||0;
    const u=changes?.[k];if(u){if(u.add)x+=u.add(b);if(u.ceil)x=Math.min(x,u.ceil(b));}
    const cap=a.cap[b.A]||99; // PG Interior Defense with the Defense anomaly stops at 70
    const n=Math.max(25,Math.min(cap,Math.floor(x+0.5)));v[k]=n;
    // rounding edge: the formula lands within 0.15 of .5, so the game may show the neighbouring value
    const fr=x-Math.floor(x);
    if(n<cap&&n>25&&Math.abs(fr-0.5)<EDGE) alt[k]=fr<0.5?n+1:n-1;
    else if(n===cap&&x<cap+EDGE-0.5) alt[k]=cap-1;
    // estimated: this cap leans on an effect the recordings never isolated for this position
    est[k]=!a.estI&&((a.estH&&dh!==0)||(a.estW&&ds!==0)||(a.estC&&dw!==0)||(anom&&a.estA.has(b.A))||unseen);
  }
  return {v,est,alt};
}

// ---- badges (from the linked sheet, corrected where the game's own badge text or in-game tests differ;
// see research/ingame-badge-notes.md) ----
const CAT={fin:["Finishing","fin"],sho:["Shooting","sho"],ply:["Playmaking","ply"],def:["Defense / Rebounding","def"],pst:["Post-Scoring","pst"],phy:["Physical","phy"]};
const RAW=[
["Aerial Assault","fin",["59 Close Shot & 67 Layup","64 Close Shot & 75 Layup","72 Close Shot & 80 Layup","77 Close Shot & 86 Layup","83 Close Shot & 94 Layup"]],
["Alley-Oop Finisher","fin",["64 Driving Dunk & 60 Vertical / 61 Standing Dunk & 60 Vertical","67 Dunk & 67 Vertical","76 Dunk & 75 Vertical","84 Dunk & 82 Vertical","97 Dunk & 88 Vertical"]],
["Gymnast","fin",["75 Layup & 62 Vertical","81 Layup & 68 Vertical","86 Layup & 74 Vertical","91 Layup & 79 Vertical","95 Layup & 85 Vertical"]],
["High Flyer","fin",["65 Driving Dunk & 60 Vertical","74 Driving Dunk & 71 Vertical","83 Driving Dunk & 82 Vertical","89 Driving Dunk & 88 Vertical","95 Driving Dunk & 95 Vertical"]],
["Perfect Lays","fin",["70 Layup / 60 Layup & 70 Close Shot","76 Layup / 66 Layup & 76 Close Shot","81 Layup / 72 Layup & 81 Close Shot","86 Layup / 79 Layup & 87 Close Shot","96 Layup / 85 Layup & 96 Close Shot"]],
["Putback Finisher","fin",["70 Driving Dunk & 70 Vertical / 68 Standing Dunk & 70 Vertical","78 Driving Dunk & 75 Vertical / 73 Standing Dunk & 75 Vertical","84 Driving Dunk & 80 Vertical / 77 Standing Dunk & 80 Vertical","89 Driving Dunk & 88 Vertical / 85 Standing Dunk & 85 Vertical","96 Driving Dunk & 92 Vertical / 96 Standing Dunk & 92 Vertical"]],
["Relentless Finisher","fin",["65 Layup & 74 Stamina","72 Layup & 78 Stamina","79 Layup & 85 Stamina","84 Layup & 91 Stamina","93 Layup & 95 Stamina"]],
["Traffic Finisher","fin",["70 Dunk & 66 Vertical / 70 Dunk & 62 Strength","76 Dunk & 73 Vertical / 76 Dunk & 73 Strength","81 Dunk & 85 Vertical / 81 Dunk & 76 Strength","87 Dunk & 89 Vertical / 87 Dunk & 83 Strength","95 Dunk & 94 Vertical / 95 Dunk & 94 Strength"]],
["Catch & Pop","sho",["63 Three / 68 Mid-Range","71 Three & 65 Mid-Range / 76 Mid-Range","83 Three / 80 Mid-Range","91 Three & 86 Mid-Range","96 Three & 90 Mid-Range"]],
["Corner Spot-Up","sho",["68 Three","75 Three","83 Three","88 Three","93 Three"]],
["Fade Artist","sho",["65 Moving Shot & 75 Mid-Range","70 Moving Shot & 80 Mid-Range","75 Moving Shot & 85 Mid-Range","81 Moving Shot & 91 Mid-Range","86 Moving Shot & 97 Mid-Range"]],
["Formless Shooter","sho",["66 Mid-Range & 63 Stamina","74 Mid-Range & 69 Stamina","85 Mid-Range & 75 Stamina","93 Mid-Range & 87 Stamina","98 Mid-Range & 94 Stamina"]],
["Limitless Shooter","sho",["76 Three","82 Three","88 Three","93 Three","96 Three"]],
["Mid-Range Maestro","sho",["67 Mid-Range","74 Mid-Range","81 Mid-Range","87 Mid-Range","95 Mid-Range"]],
["Relentless Shooter","sho",["64 Three & 65 Stamina","73 Three & 70 Stamina","81 Three & 78 Stamina","90 Three & 86 Stamina","96 Three & 92 Stamina"]],
["Tunnel Vision","sho",["66 Three & 59 Mid-Range","72 Three & 65 Mid-Range","83 Three & 72 Mid-Range","90 Three","97 Three"]],
["Quick Draw","sho",["68 Mid-Range","75 Mid-Range","84 Mid-Range","91 Mid-Range","96 Mid-Range"]],
["Whistle Wizard","sho",["70 Free Throw","80 Free Throw","85 Free Throw","90 Free Throw","97 Free Throw"]],
["Dimer","ply",["63 Pass Accuracy","71 Pass Accuracy","81 Pass Accuracy","88 Pass Accuracy","96 Pass Accuracy"]],
["Dish Out","ply",["68 Pass Accuracy","77 Pass Accuracy","86 Pass Accuracy","91 Pass Accuracy","98 Pass Accuracy"]],
["Glove","ply",["65 Ball Handle / 65 Post Control & 65 Strength","73 Ball Handle / 72 Post Control & 71 Strength","82 Ball Handle / 82 Post Control & 81 Strength","90 Ball Handle / 90 Post Control & 90 Strength","96 Ball Handle"]],
["Quick Handles","ply",["67 Ball Handle & 59 Speed","73 Ball Handle & 65 Speed","81 Ball Handle & 70 Speed","88 Ball Handle & 83 Speed","96 Ball Handle & 88 Speed"]],
["Quick Pass","ply",["63 Pass Accuracy","71 Pass Accuracy","81 Pass Accuracy","88 Pass Accuracy","96 Pass Accuracy"]],
["Soul Snatcher","ply",["67 Ball Handle","74 Ball Handle","81 Ball Handle","89 Ball Handle","96 Ball Handle"]],
["Space Maker","ply",["58 Ball Handle & 66 Speed","64 Ball Handle & 73 Speed","70 Ball Handle & 80 Speed","81 Ball Handle & 87 Speed","88 Ball Handle & 96 Speed"]],
["Tireless Handles","ply",["64 Ball Handle & 59 Stamina","70 Ball Handle & 67 Stamina","79 Ball Handle & 75 Stamina","88 Ball Handle & 82 Stamina","96 Ball Handle & 90 Stamina"]],
["Intimidator","def",["62 Perimeter Defense & 40 Speed","73 Perimeter Defense & 48 Speed","80 Perimeter Defense & 57 Speed","90 Perimeter Defense & 63 Speed","97 Perimeter Defense"]],
["Locks","def",["64 Perimeter Defense & 62 Lateral Quickness","72 Perimeter Defense & 68 Lateral Quickness","81 Perimeter Defense & 74 Lateral Quickness","89 Perimeter Defense & 81 Lateral Quickness","95 Perimeter Defense & 85 Lateral Quickness"]],
["Lurker","def",["65 Block & 60 Vertical & 57 Speed","75 Block & 73 Vertical & 67 Speed","83 Block & 79 Vertical & 73 Speed","89 Block & 85 Vertical & 78 Speed","94 Block & 92 Vertical & 82 Speed"]],
["Navigator","def",["63 Lateral Quickness & 32 Strength","72 Lateral Quickness & 43 Strength","83 Lateral Quickness & 55 Strength","87 Lateral Quickness & 66 Strength","91 Lateral Quickness & 70 Strength"]],
["Rebound Chaser","def",["59 Rebound","71 Rebound","82 Rebound","90 Rebound","97 Rebound"]],
["Relentless Lockdown","def",["61 Perimeter Defense & 54 Stamina","69 Perimeter Defense & 66 Stamina","76 Perimeter Defense & 75 Stamina","87 Perimeter Defense & 80 Stamina","96 Perimeter Defense & 89 Stamina"]],
["Rim Saver","def",["60 Block & 64 Interior Defense","70 Block & 72 Interior Defense","81 Block & 78 Interior Defense","89 Block & 84 Interior Defense","96 Block & 88 Interior Defense"]],
["Thief","def",["61 Steal","72 Steal","84 Steal","90 Steal","97 Steal"]],
["Tough Ankles","def",["64 Perimeter Defense & 62 Stamina","69 Perimeter Defense & 67 Stamina","76 Perimeter Defense & 74 Stamina","81 Perimeter Defense & 78 Stamina","93 Perimeter Defense & 84 Stamina"]],
["Trampoline","def",["58 Block & 61 Vertical","64 Block & 68 Vertical","79 Block & 76 Vertical","85 Block & 81 Vertical","95 Block & 91 Vertical"]],
["Deep Post Bag","pst",["67 Post Control","77 Post Control","83 Post Control","88 Post Control","94 Post Control"]],
["Paint King","pst",["65 Post Control & 70 Strength","75 Post Control & 80 Strength","85 Post Control & 86 Strength","90 Post Control & 91 Strength","95 Post Control & 95 Strength"]],
["Post Footwork","pst",["68 Post Control & 46 Speed","78 Post Control & 50 Speed","83 Post Control & 53 Speed","88 Post Control & 56 Speed","94 Post Control & 65 Speed"]],
["Post Lockdown","def",["62 Strength & 65 Interior Defense","69 Strength & 70 Interior Defense","76 Strength & 75 Interior Defense","88 Strength & 81 Interior Defense","95 Strength & 88 Interior Defense"]],
["Fast Breaker","ply",["65 Speed","77 Speed","84 Speed","91 Speed","95 Speed"]],
["Hustler","def",["65 Speed & 70 Stamina","72 Speed & 75 Stamina","80 Speed & 82 Stamina","88 Speed & 87 Stamina","94 Speed & 92 Stamina"]],
["Iron Screens","def",["63 Strength","71 Strength","80 Strength","88 Strength","95 Strength"]]];
const TOK={"Close Shot":"CS","Layup":"DL","Dunk":"DUNK","Driving Dunk":"DD","Standing Dunk":"SD","Vertical":"VE","Three":"TP","Mid-Range":"MR","Moving Shot":"MS","Stamina":"STA","Free Throw":"FT","Pass Accuracy":"PA","Ball Handle":"BH","Post Control":"PC","Strength":"STR","Speed":"SP","Perimeter Defense":"PD","Lateral Quickness":"LS","Interior Defense":"ID","Block":"BL","Rebound":"RB","Steal":"ST"};
// Parse RAW into [[attr, threshold], ...] alternatives per tier. Any mistake in the table fails here,
// naming the badge, tier and text, instead of surfacing later as undefined attributes.
function parseBadges(raw){
  const seen=new Set();
  return raw.map(([name,cat,tiers])=>{
    const fail=(msg,tier)=>{throw new Error(`Badge table: "${name}"${tier?` tier ${tier}`:""}: ${msg}`);};
    if(seen.has(name))fail("duplicate badge name");seen.add(name);
    if(!CAT[cat])fail(`unknown category "${cat}"`);
    if(!Array.isArray(tiers)||tiers.length!==5)fail(`expected 5 tiers, found ${Array.isArray(tiers)?tiers.length:"none"}`);
    return {name,cat,tiers:tiers.map((s,i)=>String(s).split(" / ").map(alt=>alt.split(" & ").map(t=>{
      const m=t.trim().match(/^(\d+)\s+(.+)$/);
      if(!m)fail(`cannot read "${t.trim()}" in "${s}" (expected a number then an attribute)`,i+1);
      if(!TOK[m[2]])fail(`unknown attribute "${m[2]}" in "${s}"`,i+1);
      const n=+m[1];if(n<25||n>99)fail(`threshold ${n} is outside 25–99 in "${s}"`,i+1);
      return [TOK[m[2]],n];})))};
  });
}
const BADGES=parseBadges(RAW);
// Highest tier some builds may reach whatever their ratings (December 2026 patch notes; not yet seen in game).
// badgeFor(build,badge) is the badge as that build sees it: tiers above its max need a rating of 100, so every tier
// helper and the Optimizer treat them as out of reach. Use it wherever a build's badges are worked out.
const BADGE_MAX={PG:{Def:{"Intimidator":4,"Trampoline":3},None:{"Intimidator":3,"Locks":3}},SG:{Def:{"Navigator":4,"Trampoline":3}},C:{Agility:{"Navigator":4}}};
const CAPPED=Object.fromEntries(Object.entries(BADGE_MAX).map(([pos,anoms])=>[pos,Object.fromEntries(Object.entries(anoms).map(([A,caps])=>
  [A,Object.fromEntries(Object.entries(caps).map(([name,max])=>{const b=BADGES.find(x=>x.name===name);
    return [name,{...b,max,tiers:b.tiers.map((t,i)=>i<max?t:t.map(alt=>alt.map(([k])=>[k,100])))}];}))]))]));
const badgeFor=(build,b)=>CAPPED[build.pos]?.[build.A]?.[b.name]??b;
const badgesFor=build=>BADGES.map(b=>badgeFor(build,b));
// "Dunk" in badge rules (Alley-Oop and Traffic Finisher) counts whichever of Driving/Standing Dunk is higher:
// in game either one met their lower tiers. High Flyer (Driving Dunk only) and Putback Finisher (separate, lower
// Standing Dunk thresholds) name their dunk, measured in game. The page always uses "max"; the Node checks
// still switch it to DD or SD to test the planner's other modes.
let dunkMode="max";
const get=(v,k)=>k==="DUNK"?(dunkMode==="DD"?v.DD:dunkMode==="SD"?v.SD:Math.max(v.DD,v.SD)):v[k];
const altShort=(v,alt)=>alt.reduce((s,[k,n])=>s+Math.max(0,n-get(v,k)),0);
const tierShort=(v,b,t)=>Math.min(...b.tiers[t-1].map(a=>altShort(v,a)));
const tierOf=(v,b)=>ThresholdPlanner.tierOf(v,b,dunkMode);
function nextNeed(v,b,t){
  if(t>=5)return "Maxed out";
  if(t>=b.max)return `${TIER[t]} is the most this position and anomaly can reach`;
  const alts=b.tiers[t];let best=null,bs=1e9;
  for(const a of alts){const s=altShort(v,a);if(s<bs){bs=s;best=a;}}
  const parts=best.filter(([k,n])=>get(v,k)<n).map(([k,n])=>`+${n-get(v,k)} ${lbl(k)}`);
  return `${TIER[t+1]} needs ${parts.join(", ")}`;
}
const lbl=k=>k==="DUNK"?"Driving or Standing Dunk":NAMES[k];
// Tier numbers 1–5 are the game's Bronze to Amethyst; 0 means the badge is not earned.
const TIER=["None","Bronze","Silver","Gold","Diamond","Amethyst"];
// Badge points, the game's "Points Needed to Max" figure: tiers count cumulatively (ThresholdPlanner.TIER_POINTS: Bronze 1,
// Silver 1+2=3, Gold 6, Diamond 10, Amethyst 15), the game shows 0.6 of the sum, rounded down. Inferred from 19 in-game
// readings, all matched (research/ingame-badge-notes.md). The Optimizer's extra tiers aim for the same points.
const gamePoints=tiers=>Math.floor(6*tiers.reduce((s,t)=>s+ThresholdPlanner.TIER_POINTS[t||0],0)/10);

// ---- badge finder ----
// Limits are [attr, op, n]. "min" is a hard limit on the cap (the rating must be able to reach n). "max" is the most
// the rating will be raised to, whatever the cap: every build passes, and badges count the rating as at most n (so a
// Free Throw kept at 50 earns no Free Throw badge). "hi"/"lo" ask for the highest/lowest cap.
const limPass=(lims,v)=>lims.every(([k,o,n])=>o==="min"?v[k]>=n:true);
const limCut=(lims,v)=>{const out={...v};for(const [k,o,n] of lims)if(o==="max")out[k]=Math.min(out[k],n);return out;};
const limScore=(lims,v)=>lims.reduce((s,[k,o])=>s+(o==="hi"?v[k]:o==="lo"?-v[k]:0),0);
const limBord=(lims,v,alt)=>lims.filter(([k,o,n])=>alt[k]!==undefined&&o==="min"&&alt[k]<n).length;
// size limits the heights and wingspans searched: {h:[lo,hi], ws:[lo,hi]} in inches; the default is every build.
const ANY_SIZE={h:[0,999],ws:[0,999]};
const sizeOk=(size,H,WS)=>H>=size.h[0]&&H<=size.h[1]&&WS>=size.ws[0]&&WS<=size.ws[1];
function* allBuilds(pos,size=ANY_SIZE){
  const R=RANGE[pos], anoms=ANOM_BY_POS[pos];
  for(let H=R.h[0];H<=R.h[1];H++)for(let WS=H;WS<=H+5;WS++)if(sizeOk(size,H,WS))for(let W=R.w[0];W<=R.w[1];W+=5)for(const B of BODY)for(const A of anoms)yield {pos,H,WS,W,A,B};
}
function buildCount(pos,size=ANY_SIZE){
  const R=RANGE[pos];let n=0;
  for(let H=R.h[0];H<=R.h[1];H++)for(let WS=H;WS<=H+5;WS++)if(sizeOk(size,H,WS))n++;
  return n*((R.w[1]-R.w[0])/5+1)*BODY.length*ANOM_BY_POS[pos].length;
}
// Score one build against the wanted [badge, tier] pairs and the limits; null if it fails a hard limit.
// short = rating points missing from the wanted tiers, got = tiers held of the wanted badges,
// bord = wanted tiers or hard limits that a ±1 value could lose, ls = limit score. v and va are the caps with every
// "max" limit applied (limCut), cap = the caps alone.
function scoreBuild(b,want,lims){
  const {v:cap,est,alt}=compute(b);
  if(!limPass(lims,cap))return null;
  const v=limCut(lims,cap),va=limCut(lims,{...cap,...alt});
  let short=0,got=0,bord=limBord(lims,v,alt);
  for(const [w,t] of want){const bd=badgeFor(b,w),s=tierShort(v,bd,t);short+=s;got+=tierOf(v,bd);if(s===0&&tierShort(va,bd,t)>0)bord++;}
  return {b,v,va,cap,alt,est,short,got,bord,ls:limScore(lims,cap)};
}
// Ranking: smallest shortfall, best limit score, fewest borderline values, most wanted tiers, then most tiers
// of all badges (extra) and fewest estimated caps (estN). extra and estN are the costly keys, so they are
// worked out only for the builds still tied at the cut; the result is the same as sorting every build by all
// six keys. The page runs the three steps with pauses between slices of tieBreaks; rankBuilds runs them at once.
const rankMain=(a,b)=>a.short-b.short||b.ls-a.ls||a.bord-b.bord||b.got-a.got;
// Sorts `scored` in place by the four cheap keys and returns the builds that can still make the best `count`.
function rankCandidates(scored,count){
  scored.sort(rankMain);
  let end=Math.min(count,scored.length);
  while(end>0&&end<scored.length&&rankMain(scored[end-1],scored[end])===0)end++;
  return scored.slice(0,end);
}
function tieBreaks(r){r.extra=0;for(const bd of badgesFor(r.b))r.extra+=tierOf(r.v,bd);r.estN=Object.values(r.est).filter(Boolean).length;}
const rankFinal=(candidates,count)=>candidates.sort((a,b)=>rankMain(a,b)||b.extra-a.extra||a.estN-b.estN).slice(0,count);
/* exported rankBuilds */ // all three steps at once, for the Node checks
function rankBuilds(scored,count){const top=rankCandidates(scored,count);top.forEach(tieBreaks);return rankFinal(top,count);}

// Escape text for innerHTML and attribute values (badge names contain "&").
const ESC={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"};
const esc=s=>String(s).replace(/[&<>"']/g,c=>ESC[c]);

// ---- NBA player match ----
// PLAYERS (src/players.json, from research/scripts/fetch-players.py) lists each current NBA player's listed size.
// matchPlayer turns one into the nearest legal profile: position from the combine or listed position (and size),
// height and weight clamped to that position's range, wingspan from the combine offset clamped to the game's +0..+5,
// body type from weight for height. Anomaly stays None. notes say what was changed or guessed.
const PLAYER_POS={G:["PG","SG"],F:["SF","PF"],C:["C"],"G-F":["SG","SF"],"F-G":["SF","SG"],"F-C":["PF","C"],"C-F":["C","PF"]};
// Wingspan offset (inches over height) used when a player has no combine measurement: the median of those who do.
let playerStats=null;
function playerFit(){
  if(playerStats)return playerStats;
  const rows=PLAYERS.players,offs=rows.map(r=>r[6]).filter(x=>x!==null).sort((a,b)=>a-b);
  // least-squares weight on height across all players, for the body type guess
  const n=rows.length,mh=rows.reduce((s,r)=>s+r[4],0)/n,mw=rows.reduce((s,r)=>s+r[5],0)/n;
  let sxy=0,sxx=0;for(const r of rows){sxy+=(r[4]-mh)*(r[5]-mw);sxx+=(r[4]-mh)**2;}
  const slope=sxx?sxy/sxx:0;
  return playerStats={wing:offs.length?offs[offs.length>>1]:4,weightFor:h=>mw+slope*(h-mh)};
}
const playerRow=r=>({name:r[0],team:r[1],pos:r[2],combinePos:r[3],H:r[4],W:r[5],wing:r[6],pts:r[7],reb:r[8],ast:r[9]});
// Candidate game positions in order of preference, with the reason.
function playerPositions(p){
  const fromCombine=(p.combinePos||"").split("-").filter(x=>POSN[x]);
  const cands=fromCombine.length?fromCombine:(PLAYER_POS[p.pos]||Object.keys(POSN));
  const dist=(x,[lo,hi])=>x<lo?lo-x:x>hi?x-hi:0;
  // Fit of height and weight to each position's range, measured from the range's middle;
  // assists this season (if any) push a guard toward Point Guard.
  const score=pos=>{const R=RANGE[pos];return 2*dist(p.H,R.h)+Math.abs(p.H-(R.h[0]+R.h[1])/2)+Math.abs(p.W-(R.w[0]+R.w[1])/2)/20
    -(pos==="PG"&&p.ast?0.9*Math.max(-2,Math.min(4,p.ast-3.5)):0);};
  const order=cands.length>1?[...cands].sort((a,b)=>score(a)-score(b)):cands;
  return {order,from:fromCombine.length?"combine":"listed"};
}
function matchPlayer(p,pos){
  const fit=playerFit(),notes=[],{order,from}=playerPositions(p);
  pos=pos&&POSN[pos]?pos:order[0];
  const label=from==="combine"?`combine position ${p.combinePos}`:`listed position ${p.pos||"none"}`;
  notes.push(pos!==order[0]?`${POSN[pos]} chosen instead of ${POSN[order[0]]}`
    :order.length>1?`${POSN[pos]} picked from ${label} by size${order.includes("PG")&&p.ast?" and assists":""}`:`${POSN[pos]} from ${label}`);
  const R=RANGE[pos],H=Math.min(R.h[1],Math.max(R.h[0],p.H));
  if(H!==p.H)notes.push(`height ${ft(p.H)} is ${p.H>H?"above":"below"} the ${POSN[pos]} range, so ${ft(H)}`);
  const rawW=Math.round(p.W/5)*5,W=Math.min(R.w[1],Math.max(R.w[0],rawW));
  if(W!==rawW)notes.push(`weight ${p.W} lb is ${p.W>W?"above":"below"} the ${POSN[pos]} range, so ${W}`);
  const off=p.wing===null?fit.wing:p.wing,d=Math.min(5,Math.max(0,Math.round(off)));
  if(p.wing===null)notes.push(`no combine wingspan, so the typical +${fit.wing}" is assumed`);
  else if(d!==Math.round(off))notes.push(`combine wingspan is ${off>0?"+":""}${off}" over height; the game allows +0 to +5`);
  const r=p.W-fit.weightFor(p.H),B=r<-22?"Narrow":r<-9?"Slim":r<=9?"Normal":r<=22?"Built":"Bulky";
  notes.push(`${B} body type guessed from weight for height`);
  return {build:{pos,H,WS:H+d,W,A:"None",B},notes,positions:order};
}
// Search by name: accents and punctuation ignored, every typed word must start a word of the name.
const plainName=s=>s.normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/[^a-z0-9 ]/g,"");
function findPlayers(q,limit=8){
  const words=plainName(q).split(/\s+/).filter(Boolean);if(!words.length)return [];
  const hits=[];
  for(const r of PLAYERS.players){const parts=plainName(r[0]).split(/\s+/);if(words.every(w=>parts.some(x=>x.startsWith(w))))hits.push(playerRow(r));}
  return hits.sort((a,b)=>b.pts-a.pts).slice(0,limit);
}

// ---- NBA player style ----
// A hand-made guess, not fitted to the game: each attribute is scored from public NBA stats (src/players.json, "style"),
// as the weighted mean of the player's percentiles among players matched to the same game position (league = among all
// styled players, where comparing within a position misleads: a forward's blocks, a center's rebounds, a guard's weight
// or post-ups). Every attribute is scored, but many only through hints.
// proxy = the stats only hint at the attribute (no dunk or athletic testing is public; deflections and contested shots
// stand in for defense and lateral quickness; weight, weight for height, free throws drawn and rim attempts for
// Strength; fast-break points and drives for Speed and Acceleration; rim attempts, offensive rebounds and blocks for
// Vertical). max = the highest minimum the style sets (Stamina: every star plays big minutes, so minutes alone would
// put nearly every star at 99; the movement baseline and badges decide the rest).
const STYLE_MAP={
  CS:{from:[["close36",.5],["closepct",.5]]},
  DL:{from:[["ra36",.5],["rapct",.25],["drive36",.25]]},
  DD:{from:[["ra36",.5],["rapct",.5]],proxy:true},
  SD:{from:[["orebpct",.5],["rapct",.5]],proxy:true,league:true},
  MR:{from:[["mid36",.5],["midpct",.5]]},
  TP:{from:[["fg3a36",.5],["fg3pct",.5]]},
  MS:{from:[["fg3a36",.35],["mid36",.3],["usg",.35]],proxy:true},
  FT:{from:[["ftpct",.8],["fta36",.2]],league:true},
  PA:{from:[["astpct",1]]},
  BH:{from:[["usg",.4],["astpct",.3],["drive36",.3]],proxy:true},
  PC:{from:[["post36",.7],["paintpct",.3]],league:true},
  ID:{from:[["blk36",.35],["con2_36",.35],["drebpct",.3]],proxy:true,league:true},
  PD:{from:[["defl36",.4],["con3_36",.3],["stl36",.3]],proxy:true},
  LS:{from:[["defl36",.5],["con3_36",.5]],proxy:true},
  ST:{from:[["stl36",1]]},
  BL:{from:[["blk36",.7],["con2_36",.3]],league:true},
  RB:{from:[["orebpct",.5],["drebpct",.5]],league:true},
  STR:{from:[["weight",.25],["bulk",.35],["fta36",.2],["ra36",.2]],proxy:true,league:true},
  SP:{from:[["fb36",.5],["drive36",.5]],proxy:true},
  AC:{from:[["drive36",.6],["fb36",.4]],proxy:true},
  VE:{from:[["ra36",.4],["orebpct",.3],["blk36",.3]],proxy:true},
  STA:{from:[["mpg",1]],max:80}};
const STYLE_WORDS={mpg:"minutes per game",fg3a36:"3-point attempts",fg3pct:"3-point %",fta36:"free throw attempts",ftpct:"free throw %",
  astpct:"assist %",usg:"usage %",orebpct:"offensive rebound %",drebpct:"defensive rebound %",stl36:"steals",blk36:"blocks",
  ra36:"restricted-area shots",rapct:"restricted-area %",paint36:"paint shots",paintpct:"paint %",mid36:"mid-range shots",midpct:"mid-range %",
  post36:"post touches",drive36:"drives",defl36:"deflections",con3_36:"contested threes",
  con2_36:"contested twos",weight:"listed weight",bulk:"weight for height",fb36:"fast-break points",close36:"shots near the rim",closepct:"accuracy near the rim"};
// A player's style stats by name: each a percentile within the player's prime season (null where that season has no
// such stat, e.g. hustle stats before 2016-17), plus listed weight and weight for height (BMI), which are today's.
function styleStats(r){
  const s=Object.fromEntries(PLAYERS.styleFields.map((f,i)=>[f,r[10][i]]));s.weight=r[5];s.bulk=Math.round(7030*r[5]/(r[4]*r[4]))/10;
  return s;
}
// Players with style stats, each with its matched game position; per position, every field's values sorted.
let styleGroups=null;
function styleData(){
  if(styleGroups)return styleGroups;
  const by={},all=[];
  for(const r of PLAYERS.players){if(!r[10])continue;const p=playerRow(r),pos=matchPlayer(p).build.pos,s=styleStats(r);
    (by[pos]=by[pos]||[]).push(s);all.push(s);}
  const F=Object.keys(all[0]).filter(f=>f!=="season"),sort=rows=>Object.fromEntries(F.map(f=>[f,rows.map(x=>x[f]).filter(x=>x!==null).sort((a,b)=>a-b)]));
  const sorted=Object.fromEntries(Object.entries(by).map(([pos,rows])=>[pos,sort(rows)]));
  return styleGroups={fields:F,sorted,league:sort(all),count:Object.fromEntries(Object.entries(by).map(([k,v])=>[k,v.length]))};
}
// Share of the position's players below x, counting ties as half.
function percentile(list,x){let lo=0,hi=0;for(const y of list){if(y<x)lo++;else if(y===x)hi++;}return (lo+hi/2)/list.length;}
// {attr: score 0..1, or null when the player's season has no stat for it} for one player, or null without style stats. pos defaults to the player's matched position.
function playerStyle(p,pos){
  const r=PLAYERS.players.find(x=>x[0]===p.name);if(!r||!r[10])return null;
  const D=styleData(),g=D.sorted[pos||matchPlayer(p).build.pos];if(!g)return null;
  const s=styleStats(r),out={};
  // Fields missing in the season drop out and the rest are reweighted; an attribute with none left scores null.
  for(const [k,{from,league}] of Object.entries(STYLE_MAP)){const have=from.filter(([f])=>s[f]!==null),w=have.reduce((t,[,x])=>t+x,0);
    out[k]=w?have.reduce((sum,[f,x])=>sum+x*percentile((league?D.league:g)[f],s[f]),0)/w:null;}
  return out;
}
// Blend several players by strengths, not by averaging, so adding a defender doesn't water down a shooter's shooting:
// each attribute takes its best score over the players. The highest-weighted player's scores count in full. A player
// at a lower weight r (share of the top weight) keeps every strength, pulled toward the cutoff: strong + (s − strong) × r,
// so mixing someone in for their jumper always brings the jumper; their other scores drop by STYLE_FIT.drop × (1 − r).
// mix = [[scores, weight], ...]; weights need not add up to anything; weight 0 drops a player.
function blendStyles(mix){
  mix=mix.filter(([,w])=>w>0);if(!mix.length)return null;
  const top=Math.max(...mix.map(([,w])=>w)),{strong,drop}=STYLE_FIT;
  const lower=(s,r)=>r===1?s:s>=strong?strong+(s-strong)*r:s-drop*(1-r);
  return Object.fromEntries(Object.keys(STYLE_MAP).map(k=>{const v=mix.filter(([sc])=>sc[k]!==null).map(([sc,w])=>lower(sc[k],w/top));return [k,v.length?Math.max(...v):null];}));
}
// Rating minimums for a style on a build, in six skill tiers that match the badges: a score maps to None, Bronze,
// Silver, Gold, Diamond or Amethyst (cutoffs STYLE_FIT.tiers), and the minimum is that tier's badge breakpoint for the
// attribute (BREAKS: the lowest rating any badge asks of it at that tier), so no meter goes on ratings between
// breakpoints that earn nothing. None means no minimum: the rating stays at 25 unless a badge or the movement baseline
// needs it. Speed, Acceleration and Stamina (MOVEMENT.attrs) matter outside badges, so their tiers are shares of the cap
// instead (STYLE_FIT.ladder; Amethyst is the cap). A tier the build can't reach falls to the highest one it can.
// Strengths (score ≥ `strong`, Gold and up) come first, within `share` of the meter budget; when they cost too much,
// the weakest strength drops a tier at a time, so the strongest keep theirs longest. Middling traits (score from `mid`
// to `strong`, Bronze and Silver) come second (middle = true), only in the room the strengths leave under `midShare`,
// so they never cost a strength anything. caps should be the lower of each ±1 pair. floors drops targets under `least`.
const STYLE_FIT={share:0.9,midShare:0.9,least:40,strong:0.75,elite:0.9,mid:0.55,drop:0.3,tiers:[0.55,0.65,0.75,0.83,0.9],ladder:[0.45,0.55,0.65,0.8,1]};
const BREAKS=Object.fromEntries(MODEL.attrs.map(k=>[k,[1,2,3,4,5].map(t=>{let n=null;
  for(const b of BADGES)for(const rule of b.tiers[t-1]??[])for(const [kk,x] of rule)if(kk===k||(kk==="DUNK"&&(k==="DD"||k==="SD")))n=n===null?x:Math.min(n,x);return n;})]));
const styleTier=s=>STYLE_FIT.tiers.filter(x=>s>=x).length;
// base = floors every plan keeps anyway (the movement baseline); the style's cost counts them, so the two fit together.
// fixed = targets that must stay (the main player's, when fitting mixed-in players' strengths around them).
// Returns {floors, targets, tiers ({attr: 1–5}), lowered (attributes dropped a tier or more for the meter), dropped
// (strengths left with no minimum), cost, budget}.
function styleTargets(scores,caps,pos,base={},fixed={},middle=false){
  const P=ThresholdPlanner,meter=P.meterFor(caps,pos),budget=Math.floor((middle?STYLE_FIT.midShare:STYLE_FIT.share)*meter.maxCost);
  const picked=Object.entries(scores).filter(([k,s])=>s!==null&&(middle?s>=STYLE_FIT.mid&&s<STYLE_FIT.strong&&fixed[k]===undefined:s>=STYLE_FIT.strong));
  // A target can't pull a linked rating past its cap (Driving Dunk 20 over Vertical's cap, say), so it stops there.
  const reach=Object.fromEntries(MODEL.attrs.map(k=>[k,Math.min(caps[k],STYLE_MAP[k]?.max??99)]));
  for(let i=0;i<3;i++)for(const [src,tgt,gap] of P.LINKS)reach[src]=Math.min(reach[src],reach[tgt]+gap);
  const value=(k,t)=>MOVEMENT.attrs.includes(k)||!BREAKS[k].some(Boolean)?Math.round(25+(Math.min(caps[k],STYLE_MAP[k]?.max??99)-25)*STYLE_FIT.ladder[t-1]):BREAKS[k][t-1];
  const fits=(k,t)=>{const n=value(k,t);return n!==null&&n<=reach[k];};
  const tiers={};for(const [k,s] of picked){let t=styleTier(s);while(t>0&&!fits(k,t))t--;tiers[k]=t;}
  const make=()=>{const t={...fixed};for(const [k,n] of Object.entries(tiers))if(n)t[k]=Math.max(t[k]??25,Math.min(reach[k],value(k,n)));return t;};
  const cost=t=>{const linked=P.applyLinks({...base,...Object.fromEntries(Object.entries(t).map(([k,n])=>[k,Math.max(n,base[k]??25)]))});
    return P.meterCost(Object.fromEntries(MODEL.attrs.map(k=>[k,Math.min(caps[k],linked[k]??25)])));};
  // Over budget: the weakest strength still holding a tier drops one (to the next tier it can reach), until it fits.
  const lowered=new Set();
  while(cost(make())>budget){const live=picked.filter(([k])=>tiers[k]>0);if(!live.length)break;
    const [k]=live.reduce((a,b)=>b[1]<a[1]?b:a);lowered.add(k);do tiers[k]--;while(tiers[k]>0&&!fits(k,tiers[k]));}
  const t=make();
  // A target at or under the baseline adds nothing: the baseline keeps that attribute anyway.
  const floors=Object.fromEntries(Object.entries(t).filter(([k,n])=>n>=STYLE_FIT.least&&n>(base[k]??0)));
  return {floors,targets:t,tiers:Object.fromEntries(Object.entries(tiers).filter(([,n])=>n)),lowered:[...lowered],
    dropped:picked.filter(([k])=>!tiers[k]&&styleTier(scores[k])).map(([k])=>k),cost:cost(t),budget};
}

// Targets for a mix of players (or one), main player first: the highest-weighted player's strengths are fitted alone,
// then the other players' strengths in the room that is left, so mixing someone in never lowers the main player's
// targets; last, the blend's middling traits in what is still left. mix = [[scores, weight], ...]. Returns the
// strength pass's lowered, dropped and budget, the main player's own (mainLowered, mainDropped), the final targets,
// floors, cost and tiers, plus scores (the blend), main, added (attributes the other players raise) and middling
// (attributes with a middling minimum).
function mixTargets(mix,caps,pos,base={}){
  const scores=blendStyles(mix);if(!scores)return null;
  const live=mix.filter(([,w])=>w>0),main=live.reduce((a,b)=>b[1]>a[1]?b:a)[0];
  const added=Object.keys(scores).filter(k=>scores[k]>main[k]&&scores[k]>=STYLE_FIT.strong);
  const first=styleTargets(main,caps,pos,base);
  const strong=added.length?styleTargets(Object.fromEntries(added.map(k=>[k,scores[k]])),caps,pos,base,first.targets):first;
  const last=styleTargets(scores,caps,pos,base,strong.targets,true);
  const middling=Object.keys(last.floors).filter(k=>strong.targets[k]===undefined);
  return {...strong,targets:last.targets,floors:last.floors,cost:last.cost,tiers:{...first.tiers,...strong.tiers,...last.tiers},
    mainLowered:first.lowered,mainDropped:first.dropped,scores,main,added,middling};
}

// ---- A build for a style ----
// The game trades skills for size: a taller, longer build gets higher inside and defense caps and lower shooting and
// handling caps, and the anomaly shifts caps too. A player's real size can leave their strengths under low caps (a 6'11
// shooter at Power Forward), so this tries the given positions (those whose range takes the build's weight), every
// anomaly, and height and wingspan each within `inches` (FIT_BUILD.inches by default), keeping weight and body type. Each is scored by its
// caps weighted by the style: an attribute scoring above FIT_BUILD.from counts by the square of its place between
// there and a perfect score (0 to 1), so strengths count most and middling traits a little; less FIT_BUILD.move per inch of height or wingspan
// moved and FIT_BUILD.pos for another position.
// Returns {build, gains, losses} (each [[attr, change]], largest first) when the best beats the build's score by
// FIT_BUILD.gain or more (about that many cap points on strengths) and raises a strength, else null. gains list
// strengths only.
const FIT_BUILD={from:0.5,inches:2,move:2,pos:4,gain:8,far:4,farN:4};
function styleBuild(scores,build,positions=[build.pos],inches=FIT_BUILD.inches){
  const w=Object.fromEntries(Object.entries(scores).filter(([,x])=>x!==null&&x>FIT_BUILD.from).map(([k,x])=>[k,((x-FIT_BUILD.from)/(1-FIT_BUILD.from))**2]));
  const total=Object.values(w).reduce((a,b)=>a+b,0);if(!total)return null;
  const fitOf=v=>Object.entries(w).reduce((s,[k,x])=>s+x*v[k],0),now=compute(build).v;
  let best={b:build,v:now,score:fitOf(now)};
  for(const pos of new Set([build.pos,...positions])){const R=RANGE[pos],W=build.W;if(W<R.w[0]||W>R.w[1])continue;
    for(let H=Math.max(R.h[0],build.H-inches);H<=Math.min(R.h[1],build.H+inches);H++)
      for(let WS=Math.max(H,build.WS-inches);WS<=Math.min(H+5,build.WS+inches);WS++)for(const A of ANOM_BY_POS[pos]){
        const b={pos,H,WS,W,A,B:build.B},v=compute(b).v,score=fitOf(v)-FIT_BUILD.move*(Math.abs(H-build.H)+Math.abs(WS-build.WS))-(pos===build.pos?0:FIT_BUILD.pos);
        if(score>best.score+1e-9)best={b,v,score};}}
  if(best.b===build||best.score-fitOf(now)<FIT_BUILD.gain)return null;
  const delta=MODEL.attrs.map(k=>[k,best.v[k]-now[k]]);
  const gains=delta.filter(([k,n])=>n>0&&scores[k]>=STYLE_FIT.strong).sort((a,b)=>b[1]-a[1]);
  return gains.length?{build:best.b,gains,losses:delta.filter(([,n])=>n<0).sort((a,b)=>a[1]-b[1])}:null;
}

// Build options for a style: the home build (the player's match, or the build the user made) and nearby builds to
// compare it with. For every position given (whose weight range takes the build's weight) and every anomaly: the
// home size (height clamped to the position's range) and the size within ±FIT_BUILD.inches that suits the style
// best (styleBuild's score: fit less FIT_BUILD.move per inch moved). Each row is {build, fit, gains, losses, moves,
// dist}: fit = the caps' share of the way from 25 to 99 on the style's strengths and middling traits (0–100, weighted
// as in styleBuild), gains/losses = cap changes from home ([[attr, change]], largest first; gains on strengths only),
// moves = {H, WS, pos, A, B} changes from home (B = body types moved along BODY), dist = inches moved + 1 per body
// type + 2 for another anomaly + FIT_BUILD.pos for another position. Also the home build in each other body type, and
// up to FIT_BUILD.farN further builds (far: true): any of those positions, anomalies and body types, height and
// wingspan within ±FIT_BUILD.far, ranked by fit alone, one per position and anomaly, kept only when their fit beats
// every nearer row's. The home build comes first, then the rest by fit. Null when the style has no trait above
// FIT_BUILD.from.
function buildOptions(scores,home,positions=[home.pos],inches=FIT_BUILD.inches){
  const w=Object.fromEntries(Object.entries(scores).filter(([,x])=>x!==null&&x>FIT_BUILD.from).map(([k,x])=>[k,((x-FIT_BUILD.from)/(1-FIT_BUILD.from))**2]));
  const total=Object.values(w).reduce((a,b)=>a+b,0);if(!total)return null;
  const fitOf=v=>100*Object.entries(w).reduce((s,[k,x])=>s+x*(v[k]-25)/74,0)/total,hv=compute(home).v,seen=new Set(),rows=[];
  const key=b=>`${b.pos}${b.H}/${b.WS}${b.A}${b.B}`;
  const add=(b,far=false)=>{if(seen.has(key(b)))return;seen.add(key(b));
    const v=compute(b).v,delta=MODEL.attrs.map(k=>[k,v[k]-hv[k]]),moves={H:b.H-home.H,WS:b.WS-home.WS,pos:b.pos!==home.pos,A:b.A!==home.A,B:BODY.indexOf(b.B)-BODY.indexOf(home.B)};
    rows.push({build:b,fit:fitOf(v),gains:delta.filter(([k,n])=>n>0&&scores[k]>=STYLE_FIT.strong).sort((x,y)=>y[1]-x[1]),losses:delta.filter(([,n])=>n<0).sort((x,y)=>x[1]-y[1]),
      moves,far,dist:Math.abs(moves.H)+Math.abs(moves.WS)+Math.abs(moves.B)+(moves.A?2:0)+(moves.pos?FIT_BUILD.pos:0)});};
  add(home);
  for(const B of BODY)add({...home,B});
  for(const pos of new Set([home.pos,...positions])){const R=RANGE[pos],W=home.W;if(W<R.w[0]||W>R.w[1])continue;
    const h0=Math.min(R.h[1],Math.max(R.h[0],home.H)),ws0=Math.min(h0+5,Math.max(h0,home.WS));
    for(const A of ANOM_BY_POS[pos]){add({pos,H:h0,WS:ws0,W,A,B:home.B});
      let best=null;
      for(let H=Math.max(R.h[0],home.H-inches);H<=Math.min(R.h[1],home.H+inches);H++)
        for(let WS=Math.max(H,home.WS-inches);WS<=Math.min(H+5,home.WS+inches);WS++){
          const s=fitOf(compute({pos,H,WS,W,A,B:home.B}).v)-FIT_BUILD.move*100/74/total*(Math.abs(H-home.H)+Math.abs(WS-home.WS));
          if(!best||s>best.s+1e-9)best={s,H,WS};}
      if(best)add({pos,H:best.H,WS:best.WS,W,A,B:home.B});}}
  // Further builds: the best fits a few more steps away, for when they suit the style clearly better.
  const near=Math.max(...rows.map(r=>r.fit)),far=new Map();
  for(const pos of new Set([home.pos,...positions])){const R=RANGE[pos],W=home.W;if(W<R.w[0]||W>R.w[1])continue;
    for(const A of ANOM_BY_POS[pos])for(const B of BODY)
      for(let H=Math.max(R.h[0],home.H-FIT_BUILD.far);H<=Math.min(R.h[1],home.H+FIT_BUILD.far);H++)
        for(let WS=Math.max(H,home.WS-FIT_BUILD.far);WS<=Math.min(H+5,home.WS+FIT_BUILD.far);WS++){
          const b={pos,H,WS,W,A,B},f=fitOf(compute(b).v),g=`${pos}${A}`;
          if(f>near+1e-9&&!seen.has(key(b))&&!(far.get(g)?.f>=f))far.set(g,{b,f});}}
  for(const {b} of [...far.values()].sort((x,y)=>y.f-x.f).slice(0,FIT_BUILD.farN))add(b,true);
  return [rows[0],...rows.slice(1).sort((a,b)=>b.fit-a.fit)];
}
// What a style plan reaches on a build, the same plan "Plan with these minimums" gives: the style's minimums
// (mixTargets) and the movement baseline (base = its value, 0 = off) where the style sets none, as floors, no badge
// goals, then ThresholdPlanner.maximize with the style's scores as `prefer`, as the Plan tab does. mix = [[scores, weight], ...]. Returns {badges, tiers} (badges earned, tiers summed) or null.
function styleBadges(build,mix,base=MOVEMENT.value){
  const res=compute(build),caps={...res.v};for(const [k,a] of Object.entries(res.alt))caps[k]=Math.min(caps[k],a);
  const t=mixTargets(mix,caps,build.pos,baseFloors(caps,{},{},base));if(!t)return null;
  // As the Plan tab: the style's minimums, then the baseline only where the style set none (a style's Acceleration 80
  // stays 80, not the baseline's 60).
  const badges=badgesFor(build),plan=ThresholdPlanner.maximize({attrs:MODEL.attrs,caps,badges,targets:{},floors:{...t.floors,...baseFloors(caps,t.floors,{},base)},ceilings:{},dunkMode,
    meter:ThresholdPlanner.meterFor(res.v,build.pos),prefer:blendStyles(mix)});
  if(!plan.ok)return null;
  const got=badges.map(b=>tierOf(plan.ratings,b)).filter(Boolean);
  return {badges:got.length,tiers:got.reduce((a,b)=>a+b,0),points:gamePoints(got)};
}

// A player's match (matchPlayer) with the anomaly picked for their playing style: styleBuild over the anomalies only,
// same position and size, so the player's body is still copied. Players without style stats, or whose style no
// anomaly suits clearly enough, keep None. The pick is added to the notes.
function matchPlayerStyled(p,pos){
  const m=matchPlayer(p,pos),sc=playerStyle(p),fit=sc&&styleBuild(sc,m.build,[m.build.pos],0);
  if(!fit)return {...m,notes:[...m.notes,sc?"anomaly left at None: no anomaly suits the playing style clearly better":"anomaly left at None: no playing style to pick one from"]};
  const name=ANOM.find(([k])=>k===fit.build.A)[1],list=a=>a.slice(0,3).map(([k,n])=>`${NAMES[k]} ${n>0?"+":"−"}${Math.abs(n)}`).join(", ");
  return {...m,build:fit.build,notes:[...m.notes,`${name} anomaly picked for the playing style (${list(fit.gains)}${fit.losses.length?`; ${list(fit.losses)}`:""})`]};
}

// ---- Movement baseline ----
// A player at 25 Speed, Acceleration or Stamina barely moves, so plans keep these at `value` (or the cap, if lower)
// unless the user set their own minimum. A user maximum below the baseline wins. A judgement call, not a game rule.
const MOVEMENT={attrs:["SP","AC","STA"],value:60};
function baseFloors(caps,floors={},ceilings={},value=MOVEMENT.value){
  const out={};if(!value)return out;
  for(const k of MOVEMENT.attrs){if(floors[k]!==undefined)continue;const n=Math.min(caps[k],value,ceilings[k]??99);if(n>25)out[k]=n;}
  return out;
}
