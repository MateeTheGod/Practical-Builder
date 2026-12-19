// Run from any directory: node research/scripts/check-threshold-planner.cjs
// Pure solver checks; this does not substitute for browser or live-game verification.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { solve, maximize, suggestCuts, stepCost, meterCost, meterFor, meterReading, applyLinks, LINKS } = require('../../src/threshold-planner.js');
const { loadCalculator } = require('./load-calculator.cjs');
const root = path.resolve(__dirname, '../..');
const badge = (name, tiers) => ({ name, tiers });
const small = (badges, targets, extra={}) => solve({attrs:['A','B'],caps:{A:99,B:99},badges,targets,...extra});
const and = badge('Both', [[[['A',30],['B',35]]]]);
assert.deepEqual(small([and],{Both:1}).ratings,{A:30,B:35});
// Greedy would pick A30 for Either, then also raise B. The global optimum shares B31.
const either = badge('Either', [[[['A',30]],[['B',31]]]]);
const second = badge('Second', [[[['B',31]]]]);
assert.deepEqual(small([either,second],{Either:1,Second:1}).ratings,{A:25,B:31});
assert.deepEqual(small([either],{Either:1},{floors:{B:40}}).ratings,{A:25,B:40});
assert.equal(small([and],{Both:1},{caps:{A:29,B:99}}).ok,false);
assert.equal(small([],{},{floors:{A:80},caps:{A:79,B:99}}).errors[0].type,'floor');
assert.throws(()=>small([],{},{floors:{A:null}}),/Invalid minimum/);
assert.deepEqual(small([],{}).ratings,{A:25,B:25});
assert.equal(small([and],{Both:1},{ceilings:{A:29}}).ok,false);
assert.deepEqual(small([either],{Either:1},{ceilings:{A:29}}).ratings,{A:25,B:31});
assert.equal(small([],{},{floors:{A:70},ceilings:{A:69}}).errors[0].type,'ceiling');
assert.throws(()=>small([],{},{ceilings:{A:null}}),/Invalid maximum/);
assert.throws(()=>small([],{},{ceilings:{A:100}}),/Invalid maximum/);
assert.throws(()=>small([],{},{ceilings:{A:70.5}}),/Invalid maximum/);
assert.deepEqual(small([],{},{floors:{A:70},ceilings:{A:70}}).ratings,{A:70,B:25});
// The existing tier evaluator requires every preceding tier, even for non-nested input.
const prefix=badge('Prefix',[[[['A',30]]],[[['B',35]]]]);
assert.deepEqual(small([prefix],{Prefix:2}).ratings,{A:30,B:35});
const dunk=badge('Dunk',[[[['DUNK',80]]]]);
for(const mode of ['DD','SD','max']){
  const result=solve({attrs:['DD','SD'],caps:{DD:75,SD:85},badges:[dunk],targets:{Dunk:1},dunkMode:mode});
  assert.equal(result.ok,mode!=='DD');
  if(result.ok)assert.deepEqual(result.ratings,{DD:25,SD:80});
}
console.log('AND/OR choices, shared ratings, floors, blocked caps, prefix tiers and dunk modes: PASS');
// Over the meter: each single change is tried, and the ones that fit come first, smallest change first.
{
  const x=badge('X',[[[['A',60]]],[[['A',70]]],[[['A',80]]]]), y=badge('Y',[[[['B',50]]]]);
  const input={attrs:['A','B'],caps:{A:99,B:99},badges:[x,y],targets:{X:3,Y:1},floors:{B:40},budget:70};
  assert.equal(solve(input).errors[0].type,'budget');
  const {needed,cuts}=suggestCuts(input);
  assert.equal(needed,80);
  assert.deepEqual(cuts.map(c=>[c.type,c.name||c.attr,c.to,c.cost,c.fits]),
    [['badge','X',2,70,true],['badge','Y',0,70,true],['floor','B',null,80,false]]);
  // A minimum is lowered to the highest value that still fits.
  const floorCut=suggestCuts({...input,targets:{},floors:{A:99}}).cuts[0];
  // A 91 costs 70 (64 to 89, then 3 a point), A 92 costs 73.
  assert.deepEqual([floorCut.to,floorCut.cost,floorCut.fits],[91,70,true]);
}
console.log('Over-meter suggestions: single changes that fit, smallest first: PASS');

// Independent exhaustive enumeration of small problems verifies the optimal objective.
let seed=42;
const rand=n=>{seed=(seed*1664525+1013904223)>>>0;return seed%n};
for(let test=0;test<80;test++){
  const attrs=['A','B','C'],caps=Object.fromEntries(attrs.map(k=>[k,30]));
  const badges=Array.from({length:3},(_,i)=>badge('Badge '+i,[[...Array.from({length:1+rand(2)},()=>Array.from({length:1+rand(2)},()=>[attrs[rand(3)],26+rand(5)]))]]));
  const targets=Object.fromEntries(badges.map(b=>[b.name,1]));
  const result=solve({attrs,caps,badges,targets});
  let best=Infinity;
  for(let A=25;A<=30;A++)for(let B=25;B<=30;B++)for(let C=25;C<=30;C++){
    const v={A,B,C};
    if(badges.every(b=>b.tiers[0].some(rule=>rule.every(([k,n])=>v[k]>=n))))best=Math.min(best,A+B+C-75);
  }
  assert.equal(result.ratingIncreases,best,'Exhaustive comparison '+test);
}
console.log('80 independent exhaustive comparisons: PASS');

assert.equal(stepCost(25),0);
assert.equal(stepCost(89),64);
assert.equal(stepCost(90),67);
assert.equal(stepCost(91),70);
assert.equal(stepCost(99),94);
assert.equal(meterCost({A:99,B:90}),161);
// Every recorded meter reading (research/meter-cost-data.csv and meter-other-builds.csv) must stay within ±1 of
// the model, each row priced on its own build's line from the calculator's predicted caps.
const ATTRS=['CS','DL','DD','SD','MR','TP','MS','FT','PA','BH','PC','ID','PD','LS','ST','BL','RB','SP','AC','STR','VE','STA'];
const {compute:capsOf}=loadCalculator().fixture;
let exact=0,readings=0;
const builds=new Set();
for(const file of ['research/meter-cost-data.csv','research/meter-other-builds.csv']){
  const [header,...lines]=fs.readFileSync(path.join(root,file),'utf8').trim().split('\n').map(l=>l.split(','));
  const col=Object.fromEntries(header.map((h,i)=>[h,i]));
  for(const line of lines){
    const profile={pos:line[col.position],H:+line[col.height_in],WS:+line[col.wingspan_in],W:+line[col.weight_lb],A:line[col.anomaly],B:line[col.body]};
    const meter=meterFor(capsOf(profile,false).v,profile.pos);
    const v=Object.fromEntries(ATTRS.map(k=>[k,+line[col[k]]])),read=+line[col.meter],model=meterReading(v,meter);
    assert.ok(Math.abs(model-read)<=1,`meter reading ${read} vs model ${model} (${line[col.stage]}, ${file})`);
    if(model===read)exact++;
    readings++;builds.add(JSON.stringify(profile));
  }
}
assert.ok(exact>=295,`only ${exact} exact meter readings`);
const pfLine=meterFor(capsOf({pos:'PF',H:79,WS:84,W:230,A:'None',B:'Bulky'}).v,'PF');
assert.equal(meterReading(Object.fromEntries(ATTRS.map(k=>[k,25])),pfLine),25);
// Limits stay at or under every total the game allowed: SG 914, PG 5'9 994, SF 996, C 1006, PF 1009, PG 6'6 Bulky 1055,
// and five builds left out of the fit: C 7'3 Normal 929, SF 6'10 Normal 1009, SG 6'8 Bulky 962, PF 6'7 Narrow 984,
// PF 6'7 Bulky with the Shooting anomaly 969.
for(const [profile,allowed] of [[{pos:'SG',H:77,WS:79,W:200,A:'None',B:'Normal'},914],[{pos:'PG',H:69,WS:71,W:160,A:'None',B:'Normal'},994],
  [{pos:'SF',H:79,WS:81,W:230,A:'None',B:'Normal'},996],[{pos:'C',H:81,WS:86,W:245,A:'None',B:'Bulky'},1006],
  [{pos:'PF',H:79,WS:84,W:230,A:'None',B:'Bulky'},1009],[{pos:'PG',H:78,WS:83,W:205,A:'None',B:'Bulky'},1055],
  [{pos:'C',H:87,WS:92,W:310,A:'None',B:'Normal'},929],[{pos:'SF',H:82,WS:87,W:260,A:'None',B:'Normal'},1009],
  [{pos:'SG',H:80,WS:85,W:225,A:'None',B:'Bulky'},962],[{pos:'PF',H:79,WS:79,W:230,A:'None',B:'Narrow'},984],
  [{pos:'PF',H:79,WS:84,W:230,A:'Shoot',B:'Bulky'},969]]){
  const limit=meterFor(capsOf(profile,false).v,profile.pos).maxCost;
  assert.ok(limit<=allowed&&limit>=allowed-12,`${profile.pos} ${profile.H} limit ${limit} vs game ${allowed}`);
}
assert.equal(meterFor({A:99},'PG'),null);
console.log(`Meter model: ${exact}/${readings} recorded readings exact on ${builds.size} profiles, all within ±1; limits under every tested ceiling: PASS`);

const expensiveAttrs=['A','B','C','D'];
const expensiveBadges=expensiveAttrs.map(k=>badge(k,[90,93,96,99].map(n=>[[[k,n]]])));
const costInput={attrs:expensiveAttrs,caps:{A:99,B:99,C:99,D:99},badges:expensiveBadges,targets:{A:4},budget:300};
const improved=maximize(costInput);
assert.equal(improved.ok,true);assert.equal(improved.ratings.A,99);assert.ok(improved.meterCost<=300);
// Extra tiers aim for badge points (tiers count cumulatively: 1, 3, 6, 10), checked against every combination.
const scoreHigh=v=>expensiveAttrs.reduce((sum,k)=>sum+[0,1,3,6,10][[90,93,96,99].filter(n=>v[k]>=n).length],0);
let bestScore=0;
for(const A of [99])for(const B of [25,90,93,96,99])for(const C of [25,90,93,96,99])for(const D of [25,90,93,96,99]){
  const v={A,B,C,D};if(meterCost(v)<=300)bestScore=Math.max(bestScore,scoreHigh(v));
}
assert.equal(scoreHigh(improved.ratings),bestScore);
assert.equal(maximize({...costInput,targets:{A:4,B:4,C:4,D:4}}).errors[0].type,'budget');
const limited=maximize({...costInput,ceilings:{B:89,C:93,D:25}});
assert.equal(limited.ok,true);assert.equal(limited.ratings.A,99);
assert.ok(limited.ratings.B<=89);assert.ok(limited.ratings.C<=93);assert.equal(limited.ratings.D,25);
const maximumOnly=maximize({...costInput,targets:{},ceilings:{A:25,B:25,C:25,D:25}});
assert.equal(maximumOnly.ok,true);assert.deepEqual(maximumOnly.ratings,{A:25,B:25,C:25,D:25});
console.log('Maximums, fixed ratings, invalid bounds, alternate badge routes and improvement limits: PASS');
// Below-90 points cost too: one rating at 90 (67) beats two at 80 (110).
const routes=badge('Routes',[[[['A',90]],[['B',80],['C',80]]]]);
const cheapest=solve({attrs:['A','B','C'],caps:{A:99,B:99,C:99},badges:[routes],targets:{Routes:1},budget:1009});
assert.equal(cheapest.meterCost,67);assert.equal(cheapest.ratings.A,90);assert.equal(cheapest.ratings.B,25);
const capped=solve({attrs:['A','B','C'],caps:{A:89,B:99,C:99},badges:[routes],targets:{Routes:1},budget:1009});
assert.equal(capped.meterCost,110);assert.equal(capped.ratings.B,80);
console.log('Inclusive 90 boundary, locked minimums, meter budget, alternative routes and improvement score: PASS');

// Rating links: every in-game reading in research/rating-links.md, raised from all 25s.
const all25=k=>Object.fromEntries(['CS','DL','DD','SD','MR','TP','MS','FT','PA','BH','PC','ID','PD','LS','ST','BL','RB','SP','AC','STR','VE','STA'].map(a=>[a,25]));
const raised=(k,n)=>applyLinks({...all25(),[k]:n});
const pulled=(k,n)=>Object.fromEntries(Object.entries(raised(k,n)).filter(([a,v])=>a!==k&&v!==25));
for(const [k,n,want] of [['MR',83,{TP:53,MS:53,FT:38}],['MR',75,{TP:45,MS:45,FT:30}],['MR',70,{TP:40,MS:40}],['TP',81,{MR:51}],['MS',76,{MR:46}],
  ['DD',99,{VE:79}],['DD',60,{VE:40}],['BH',72,{STA:49}],['BH',60,{STA:37}],['SP',81,{AC:51,LS:51}],['SP',60,{AC:30,LS:30}],['AC',78,{SP:48}],['LS',84,{SP:54}],
  // Guard build: links chain (Acceleration → Speed → Lateral Speed, Three-Point → Mid-Range → Moving Shot).
  ['AC',99,{SP:69,LS:39}],['TP',93,{MR:63,MS:33}],['BH',99,{STA:76}],['DD',65,{VE:45}],['SP',99,{AC:69,LS:69}],['MR',93,{TP:63,MS:63,FT:48}],
  // Driving Layup → Close Shot, seen 2026-12-06 on SG 6'8 Bulky and PF 6'7 Bulky.
  ['DL',96,{CS:66}],['DL',97,{CS:67}],
  ...['CS','SD','FT','PA','PC','ID','PD','ST','BL','RB','STR','VE','STA'].map(k=>[k,99,{}])])assert.deepEqual(pulled(k,n),want,`${k} ${n}`);
const linkAttrs=['CS','MR','TP','MS','FT','DD','VE'],linkCaps=Object.fromEntries(linkAttrs.map(k=>[k,99]));
const mid={name:'Mid',tiers:[[[['MR',83]]]]};
const midPlan=solve({attrs:linkAttrs,caps:linkCaps,badges:[mid],targets:{Mid:1}});
assert.deepEqual(midPlan.ratings,{CS:25,MR:83,TP:53,MS:53,FT:38,DD:25,VE:25});
assert.deepEqual(midPlan.linkedFrom,{TP:'MR',MS:'MR',FT:'MR'});
assert.equal(midPlan.meterCost,58+28+28+13);
// Link costs change the cheapest route: MR 80 also pulls three shooting ratings, so CS 80 wins.
const mrOrCs={name:'Either',tiers:[[[['MR',80]],[['CS',80]]]]};
assert.deepEqual(solve({attrs:linkAttrs,caps:linkCaps,badges:[mrOrCs],targets:{Either:1}}).ratings,{CS:80,MR:25,TP:25,MS:25,FT:25,DD:25,VE:25});
// A pulled rating over a user maximum blocks the route, and a pulled minimum over a maximum is reported.
const blockedMid=solve({attrs:linkAttrs,caps:linkCaps,badges:[mid],targets:{Mid:1},ceilings:{FT:30}});
assert.equal(blockedMid.ok,false);assert.equal(blockedMid.errors[0].paths[0].FT,38);
assert.deepEqual(solve({attrs:linkAttrs,caps:linkCaps,badges:[],floors:{DD:99},ceilings:{VE:70}}).errors,[{type:'link',attr:'VE',needed:79,limit:70,source:'DD'}]);
// A user minimum on a pulled rating is kept as the minimum, not credited to the link.
assert.deepEqual(solve({attrs:linkAttrs,caps:linkCaps,badges:[mid],targets:{Mid:1},floors:{FT:38}}).linkedFrom,{TP:'MR',MS:'MR'});
// Links between ratings outside attrs are ignored, so small synthetic cases stay link-free.
assert.deepEqual(solve({attrs:['MR'],caps:{MR:99},badges:[mid],targets:{Mid:1}}).ratings,{MR:83});
const linksHold=v=>LINKS.every(([s,t,gap])=>v[t]>=v[s]-gap);
console.log('Rating links: every in-game reading, pulled costs, route choice, link limits and attribution: PASS');

const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const source=html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(source);
const {MODEL,BADGES,compute,tierOf}=loadCalculator().fixture;
const profiles=Object.keys(MODEL.positions).map(pos=>{const p=MODEL.positions[pos];return {pos,H:p.href,WS:p.href+2,W:p.wref,A:'None',B:'Normal'}});
profiles.push({pos:'SF',H:82,WS:87,W:205,A:'Shoot',B:'Narrow'});
for(const profile of profiles){
  const {v:caps}=compute(profile),targets=Object.fromEntries(BADGES.map(b=>[b.name,tierOf(caps,b)]).filter(([,t])=>t));
  const start=performance.now();
  const result=solve({attrs:Array.from(MODEL.attrs),caps,badges:BADGES,targets});
  assert.equal(result.ok,true);
  for(const [name,t] of Object.entries(targets))assert.ok(tierOf(result.ratings,BADGES.find(b=>b.name===name))>=t);
  for(const k of MODEL.attrs)assert.ok(result.ratings[k]>=25&&result.ratings[k]<=caps[k]);
  console.log(`${profile.pos} ${profile.H}: all available targets jointly met within caps (${Math.round(performance.now()-start)} ms)`);
}
const screenshotProfile=profiles[profiles.length-1];
const screenshotTargets={'Perfect Lays':3,'Relentless Finisher':2,'Traffic Finisher':2,'Limitless Shooter':2,'Relentless Shooter':3,'Tunnel Vision':3,'Quick Draw':3,'Dimer':2,'Glove':1,'Quick Pass':2,'Intimidator':5,'Locks':5,'Thief':2,'Hustler':4};
const beforeMax=performance.now();
const fullPlan=maximize({attrs:Array.from(MODEL.attrs),caps:compute(screenshotProfile).v,badges:BADGES,targets:screenshotTargets,floors:{FT:70}});
assert.equal(fullPlan.ok,true);assert.ok(fullPlan.meterCost<=fullPlan.meterLimit);assert.ok(fullPlan.meter<=99);assert.ok(fullPlan.addedTiers>0);assert.ok(fullPlan.ratings.FT>=70);
for(const [name,t] of Object.entries(screenshotTargets))assert.ok(tierOf(fullPlan.ratings,BADGES.find(b=>b.name===name))>=t);
console.log(`Screenshot targets: minimum cost ${fullPlan.minimumMeterCost}, final cost ${fullPlan.meterCost}/${fullPlan.meterLimit} (meter ${fullPlan.meter}), +${fullPlan.addedTiers} badge tiers (${Math.round(performance.now()-beforeMax)} ms)`);
// prefer: with no goals, extra tiers lean toward badges on the preferred ratings (here rebounding over shooting).
{
  const input={attrs:Array.from(MODEL.attrs),caps:compute(screenshotProfile).v,badges:BADGES,targets:{}};
  const sum=(plan,keys)=>BADGES.filter(b=>b.tiers.flat().some(r=>keys.some(k=>JSON.stringify(r).includes(k)))).reduce((n,b)=>n+tierOf(plan.ratings,b),0);
  const plain=maximize(input),rebound=maximize({...input,prefer:{RB:1,TP:0,MR:0,MS:0}});
  assert.ok(rebound.ok&&rebound.meterCost<=rebound.meterLimit);
  assert.ok(rebound.ratings.RB>=plain.ratings.RB,`preferring Rebound keeps it at least as high: ${rebound.ratings.RB} vs ${plain.ratings.RB}`);
  assert.ok(sum(rebound,['"RB"'])>=sum(plain,['"RB"']));
}
const freeThrowLimited=maximize({attrs:Array.from(MODEL.attrs),caps:compute(screenshotProfile).v,badges:BADGES,targets:screenshotTargets,floors:{FT:70},ceilings:{FT:70,DD:80}});
assert.equal(freeThrowLimited.ok,true);assert.equal(freeThrowLimited.ratings.FT,70);assert.ok(freeThrowLimited.ratings.DD<=80);
for(const [name,t] of Object.entries(screenshotTargets))assert.ok(tierOf(freeThrowLimited.ratings,BADGES.find(b=>b.name===name))>=t);
// C 6'9/7'2/245/Bulky: Vertical caps at 73, and the game stopped Driving Dunk at 73 + 20 = 93.
const centerCaps=compute({pos:'C',H:81,WS:86,W:245,A:'None',B:'Bulky'}).v;
assert.equal(centerCaps.VE,73);assert.equal(centerCaps.DD,99);
const dunkBadge=d=>({name:'Dunk '+d,tiers:[[[['DD',d]]]]});
assert.equal(solve({attrs:Array.from(MODEL.attrs),caps:centerCaps,badges:[dunkBadge(93)],targets:{'Dunk 93':1}}).ratings.VE,73);
assert.equal(solve({attrs:Array.from(MODEL.attrs),caps:centerCaps,badges:[dunkBadge(94)],targets:{'Dunk 94':1}}).ok,false);
assert.ok(linksHold(maximize({attrs:Array.from(MODEL.attrs),caps:centerCaps,badges:BADGES,targets:{}}).ratings));
console.log('Center build: Driving Dunk limited to Vertical cap + 20, as in the game: PASS');
const blockedWhistle=solve({attrs:Array.from(MODEL.attrs),caps:compute(screenshotProfile).v,badges:BADGES,targets:{'Whistle Wizard':2},ceilings:{FT:70}});
assert.equal(blockedWhistle.ok,false);assert.equal(blockedWhistle.errors[0].name,'Whistle Wizard');
assert.ok(linksHold(fullPlan.ratings)&&linksHold(fullPlan.minimumRatings)&&linksHold(freeThrowLimited.ratings),'plans must satisfy every rating link');
console.log('Screenshot targets preserved with Free Throw locked at 70 and Driving Dunk capped at 80, all rating links held: PASS');
const template=fs.readFileSync(path.join(root,'src/template.html'),'utf8');
const model=fs.readFileSync(path.join(root,'src/model.json'),'utf8').trim();
const planner=fs.readFileSync(path.join(root,'src/threshold-planner.js'),'utf8');
const calculator=fs.readFileSync(path.join(root,'src/calculator.js'),'utf8');
const players=fs.readFileSync(path.join(root,'src/players.json'),'utf8').trim();
assert.equal(html,template.replace('/*MODEL*/',model).replace('/*PLAYERS*/',()=>players).replace('/*PLANNER*/',planner).replace('/*CALCULATOR*/',calculator),'index.html is out of date: run python src/build.py');
console.log('Real badge dataset, screenshot profile, built-script syntax and generated file parity: PASS');
