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
let EDGE=0.15; // how close to .5 counts as a rounding edge

function compute(b){
  const P=MODEL.positions[b.pos], v={}, est={}, alt={};
  for(const k of MODEL.attrs){
    const c=P.coef[k]; let x=c.I+c.h*(b.H-P.href)+c.w*(b.WS-b.H-2)+c.c*(b.W-P.wref);
    if(b.B!=="Normal") x+=MODEL.bodyOffsets[k][b.B]||0;
    if(b.A!=="None") x+=c.anom[b.A]||0;
    const cap=(b.pos==="PG"&&k==="ID"&&b.A==="Def")?70:99;
    v[k]=Math.max(25,Math.min(cap,Math.floor(x+0.5)));
    // rounding edge: the formula lands within 0.15 of .5, so the game may show the neighbouring value
    const fr=x-Math.floor(x);
    if(v[k]<cap&&v[k]>25&&Math.abs(fr-0.5)<EDGE) alt[k]=fr<0.5?v[k]+1:v[k]-1;
    else if(v[k]===cap&&x<cap+EDGE-0.5) alt[k]=cap-1;
    // estimated: this cap leans on an effect the recordings never isolated for this position
    const e=P.estimated[k]||[];
    est[k]=!e.includes("I")&&((e.includes("h")&&b.H!==P.href)||(e.includes("w")&&b.WS-b.H!==2)||(e.includes("c")&&b.W!==P.wref)
      ||(b.A!=="None"&&e.includes("anom:"+b.A))||(b.B!=="Normal"&&!P.seenBodies.includes(b.B))||(b.A!=="None"&&!P.seenAnomalies.includes(b.A)));
  }
  return {v,est,alt};
}

// ---- badges (from the linked sheet) ----
const CAT={fin:["Finishing","fin"],sho:["Shooting","sho"],ply:["Playmaking","ply"],def:["Defense / Rebounding","def"],pst:["Post-Scoring","pst"],phy:["Physical","phy"]};
const RAW=[
["Aerial Assault","fin",["59 Close Shot & 67 Layup","64 Close Shot & 75 Layup","72 Close Shot & 80 Layup","77 Close Shot & 86 Layup","83 Close Shot & 94 Layup"]],
["Alley-Oop Finisher","fin",["64 Dunk & 60 Vertical","71 Dunk & 67 Vertical","76 Dunk & 75 Vertical","84 Dunk & 82 Vertical","97 Dunk & 88 Vertical"]],
["Gymnast","fin",["75 Layup & 62 Vertical","81 Layup & 68 Vertical","86 Layup & 74 Vertical","91 Layup & 79 Vertical","95 Layup & 85 Vertical"]],
["High Flyer","fin",["65 Dunk & 60 Vertical","74 Dunk & 71 Vertical","83 Dunk & 82 Vertical","89 Dunk & 88 Vertical","95 Dunk & 95 Vertical"]],
["Perfect Lays","fin",["70 Layup / 60 Layup & 70 Close Shot","76 Layup / 66 Layup & 76 Close Shot","81 Layup / 72 Layup & 81 Close Shot","86 Layup / 79 Layup & 87 Close Shot","96 Layup / 85 Layup & 96 Close Shot"]],
["Putback Finisher","fin",["70 Dunk & 70 Vertical","78 Dunk & 75 Vertical","84 Dunk & 80 Vertical","89 Dunk & 88 Vertical","96 Dunk & 92 Vertical"]],
["Relentless Finisher","fin",["60 Layup & 74 Stamina","67 Layup & 78 Stamina","75 Layup & 85 Stamina","84 Layup & 91 Stamina","93 Layup & 95 Stamina"]],
["Traffic Finisher","fin",["67 Dunk & 66 Vertical / 67 Dunk & 62 Strength","76 Dunk & 73 Vertical / 76 Dunk & 73 Strength","81 Dunk & 85 Vertical / 81 Dunk & 76 Strength","87 Dunk & 89 Vertical / 87 Dunk & 83 Strength","95 Dunk & 94 Vertical / 95 Dunk & 94 Strength"]],
["Catch & Pop","sho",["63 Three / 68 Mid-Range","71 Three / 76 Mid-Range","83 Three / 80 Mid-Range","91 Three & 86 Mid-Range","96 Three & 90 Mid-Range"]],
["Corner Spot-Up","sho",["68 Three","75 Three","83 Three","88 Three","93 Three"]],
["Fade Artist","sho",["65 Moving Shot & 75 Mid-Range","70 Moving Shot & 80 Mid-Range","75 Moving Shot & 85 Mid-Range","81 Moving Shot & 91 Mid-Range","86 Moving Shot & 97 Mid-Range"]],
["Formless Shooter","sho",["66 Mid-Range & 63 Stamina","74 Mid-Range & 69 Stamina","85 Mid-Range & 75 Stamina","93 Mid-Range & 87 Stamina","98 Mid-Range & 94 Stamina"]],
["Limitless Shooter","sho",["76 Three","82 Three","88 Three","93 Three","96 Three"]],
["Mid-Range Maestro","sho",["67 Mid-Range","74 Mid-Range","81 Mid-Range","87 Mid-Range","95 Mid-Range"]],
["Relentless Shooter","sho",["64 Three & 65 Stamina","73 Three & 70 Stamina","81 Three & 78 Stamina","90 Three & 86 Stamina","96 Three & 92 Stamina"]],
["Tunnel Vision","sho",["66 Three","75 Three","83 Three","90 Three","97 Three"]],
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
["Intimidator","def",["64 Perimeter Defense","73 Perimeter Defense","80 Perimeter Defense","90 Perimeter Defense","97 Perimeter Defense"]],
["Locks","def",["64 Perimeter Defense & 62 Lateral Quickness","72 Perimeter Defense & 68 Lateral Quickness","81 Perimeter Defense & 74 Lateral Quickness","89 Perimeter Defense & 81 Lateral Quickness","95 Perimeter Defense & 85 Lateral Quickness"]],
["Lurker","def",["65 Block & 60 Vertical & 57 Speed","75 Block & 73 Vertical & 67 Speed","83 Block & 79 Vertical & 73 Speed","89 Block & 85 Vertical & 78 Speed","94 Block & 92 Vertical & 82 Speed"]],
["Navigator","def",["63 Lateral Quickness & 32 Strength","72 Lateral Quickness & 43 Strength","83 Lateral Quickness & 55 Strength","87 Lateral Quickness & 66 Strength","91 Lateral Quickness & 70 Strength"]],
["Rebound Chaser","def",["59 Rebound","71 Rebound","82 Rebound","90 Rebound","97 Rebound"]],
["Relentless Lockdown","def",["61 Perimeter Defense & 54 Stamina","69 Perimeter Defense & 66 Stamina","76 Perimeter Defense & 75 Stamina","87 Perimeter Defense & 80 Stamina","96 Perimeter Defense & 89 Stamina"]],
["Rim Saver","def",["60 Block & 64 Interior Defense","70 Block & 72 Interior Defense","81 Block & 78 Interior Defense","89 Block & 84 Interior Defense","96 Block & 88 Interior Defense"]],
["Thief","def",["61 Steal","72 Steal","84 Steal","90 Steal","97 Steal"]],
["Tough Ankles","def",["64 Perimeter Defense & 62 Stamina","69 Perimeter Defense & 67 Stamina","76 Perimeter Defense & 74 Stamina","81 Perimeter Defense & 78 Stamina","93 Perimeter Defense & 84 Stamina"]],
["Trampoline","def",["58 Block & 61 Vertical","64 Block & 68 Vertical","74 Block & 76 Vertical","85 Block & 81 Vertical","95 Block & 91 Vertical"]],
["Deep Post Bag","pst",["67 Post Control","77 Post Control","83 Post Control","88 Post Control","94 Post Control"]],
["Paint King","pst",["65 Post Control & 70 Strength","75 Post Control & 80 Strength","85 Post Control & 86 Strength","90 Post Control & 91 Strength","95 Post Control & 95 Strength"]],
["Post Footwork","pst",["68 Post Control & 46 Speed","78 Post Control & 50 Speed","83 Post Control & 53 Speed","88 Post Control & 56 Speed","94 Post Control & 65 Speed"]],
["Post Lockdown","def",["62 Strength & 65 Interior Defense","69 Strength & 70 Interior Defense","76 Strength & 75 Interior Defense","88 Strength & 81 Interior Defense","95 Strength & 88 Interior Defense"]],
["Fast Breaker","ply",["65 Speed","77 Speed","84 Speed","91 Speed","95 Speed"]],
["Hustler","def",["65 Speed & 70 Stamina","72 Speed & 75 Stamina","80 Speed & 82 Stamina","88 Speed & 87 Stamina","94 Speed & 92 Stamina"]],
["Iron Screens","def",["63 Strength","71 Strength","80 Strength","88 Strength","95 Strength"]]];
const TOK={"Close Shot":"CS","Layup":"DL","Dunk":"DUNK","Vertical":"VE","Three":"TP","Mid-Range":"MR","Moving Shot":"MS","Stamina":"STA","Free Throw":"FT","Pass Accuracy":"PA","Ball Handle":"BH","Post Control":"PC","Strength":"STR","Speed":"SP","Perimeter Defense":"PD","Lateral Quickness":"LS","Interior Defense":"ID","Block":"BL","Rebound":"RB","Steal":"ST"};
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
// "Dunk" in badge rules: max = whichever of Driving/Standing Dunk is higher (the default), DD or SD = that one only.
// One setting shared by every tool. Only Traffic Finisher has been checked in game (Standing Dunk met it).
let dunkMode="max";
const get=(v,k)=>k==="DUNK"?(dunkMode==="DD"?v.DD:dunkMode==="SD"?v.SD:Math.max(v.DD,v.SD)):v[k];
const altShort=(v,alt)=>alt.reduce((s,[k,n])=>s+Math.max(0,n-get(v,k)),0);
const tierShort=(v,b,t)=>Math.min(...b.tiers[t-1].map(a=>altShort(v,a)));
const tierOf=(v,b)=>ThresholdPlanner.tierOf(v,b,dunkMode);
function nextNeed(v,b,t){
  if(t>=5)return "Maxed out";
  const alts=b.tiers[t];let best=null,bs=1e9;
  for(const a of alts){const s=altShort(v,a);if(s<bs){bs=s;best=a;}}
  const parts=best.filter(([k,n])=>get(v,k)<n).map(([k,n])=>`+${n-get(v,k)} ${k==="DUNK"?"Dunk":NAMES[k]}`);
  return `Tier ${t+1} needs ${parts.join(", ")}`;
}
const lbl=k=>k==="DUNK"?"Dunk":NAMES[k];
// Escape text for innerHTML and attribute values (badge names contain "&").
const ESC={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"};
const esc=s=>String(s).replace(/[&<>"']/g,c=>ESC[c]);
