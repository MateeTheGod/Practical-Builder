// Run from any directory: node research/scripts/check-calculator.cjs
// Checks the calculator's cap formula, rounding-edge flags, the badge table parser and tier evaluation.
// Loads src/calculator.js (with src/model.json and src/threshold-planner.js) the way src/build.py inlines them.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadCalculator, root } = require('./load-calculator.cjs');

const { fixture, setDunk } = loadCalculator();
const { MODEL, BADGES, RAW, TOK, RANGE, BODY, ANOM_BY_POS, compute, tierOf, nextNeed, parseBadges,
  allBuilds, buildCount, scoreBuild, rankBuilds, esc, BADGE_MAX, badgeFor, badgesFor, UPDATE } = fixture;
const values = r => [...MODEL.attrs].map(k => r.v[k]); // local-realm array for deepEqual

// Every selectable height and weight was recorded, so the page shows no "outside the recorded data" warning.
// If the game's ranges or the recordings change, this fails and the warning needs to come back.
const span = ([lo, hi], step) => Array.from({ length: (hi - lo) / step + 1 }, (_, i) => lo + i * step);
for (const [pos, P] of Object.entries(MODEL.positions)) {
  assert.deepEqual(span(RANGE[pos].h, 1), [...P.heights], `${pos} selectable heights differ from the recorded ones`);
  assert.deepEqual(span(RANGE[pos].w, 5), [...P.weights], `${pos} selectable weights differ from the recorded ones`);
}

// ---- cap formula ----
// Every position's reference build reproduces its in-game default row exactly.
for (const [pos, P] of Object.entries(MODEL.positions)) {
  const r = compute({ pos, H: P.href, WS: P.href + 2, W: P.wref, A: 'None', B: 'Normal' });
  assert.deepEqual(values(r), [...P.base], `${pos} reference build should equal its base row`);
}

// Independent implementation of the README formula, compared on every legal build before the December 2026 update
// (compute(b, false)); the update itself is checked against its in-game readings below.
function formula(b) {
  const P = MODEL.positions[b.pos], out = {}, edge = {};
  for (const k of MODEL.attrs) {
    const c = P.coef[k];
    const raw = c.I + c.h * (b.H - P.href) + c.w * (b.WS - b.H - 2) + c.c * (b.W - P.wref)
      + (b.B === 'Normal' ? 0 : MODEL.bodyOffsets[k][b.B] || 0) + (b.A === 'None' ? 0 : c.anom[b.A] || 0);
    const cap = b.pos === 'PG' && k === 'ID' && b.A === 'Def' ? 70 : 99;
    out[k] = Math.max(25, Math.min(cap, Math.round(raw)));
    edge[k] = { raw, cap };
  }
  return { out, edge };
}
let builds = 0, cappedAt70 = 0;
for (const pos of Object.keys(RANGE)) {
  const R = RANGE[pos];
  for (let H = R.h[0]; H <= R.h[1]; H++) for (let WS = H; WS <= H + 5; WS++)
    for (let W = R.w[0]; W <= R.w[1]; W += 5) for (const B of BODY) for (const A of ANOM_BY_POS[pos]) {
      const b = { pos, H, WS, W, A, B }, r = compute(b, false), { out, edge } = formula(b);
      builds++;
      for (const k of MODEL.attrs) {
        const v = r.v[k], { raw, cap } = edge[k];
        assert.equal(v, out[k], `${JSON.stringify(b)} ${k}`);
        assert.ok(Number.isInteger(v) && v >= 25 && v <= cap, `${k} out of range`);
        assert.equal(typeof r.est[k], 'boolean');
        if (r.alt[k] !== undefined) {
          // A flag always names a neighbouring value inside the legal range.
          assert.equal(Math.abs(r.alt[k] - v), 1, `${k} alternative must be 1 away`);
          assert.ok(r.alt[k] >= 25 && r.alt[k] <= cap);
        } else if (v > 25 && v < cap) {
          // Unflagged values below the cap are not within 0.15 of a .5 rounding edge.
          const frac = raw - Math.floor(raw);
          assert.ok(Math.abs(frac - 0.5) >= 0.15, `${JSON.stringify(b)} ${k} should be flagged`);
        }
        if (pos === 'PG' && k === 'ID' && A === 'Def' && raw >= 70.5) { assert.equal(v, 70); cappedAt70++; }
      }
    }
}
assert.equal(builds, 45000, 'Legal build count changed');
assert.ok(cappedAt70 > 0, 'Expected PG Defense builds whose Interior Defense hits the 70 cap');
console.log(`Reference rows, formula on all ${builds.toLocaleString('en-US')} builds, range, rounding-edge flags and PG Defense ID cap (${cappedAt70} builds): PASS`);

// ---- December 2026 update ----
// Every reading taken in game after the update: each cap within 1, except one the update does not change
// (Rebound on a Shooting PF) that is 2 off.
{
  const rows = fs.readFileSync(path.join(root, 'research/update-2026-12-readings.txt'), 'utf8').split('\n').filter(l => l && l[0] !== '#');
  const seen = new Set();
  let exact = 0, changed = 0, changedExact = 0, twoOff = 0;
  for (const line of rows) {
    const p = line.trim().split(/\s+/), [pos, H, WS, W, A, B] = p, b = { pos, H: +H, WS: +WS, W: +W, A, B }, v = compute(b).v;
    assert.equal(p.length, 28, line);
    assert.ok(!seen.has(p.slice(0, 6).join()), `Duplicate reading ${line}`);
    seen.add(p.slice(0, 6).join());
    MODEL.attrs.forEach((k, i) => {
      const err = Math.abs(v[k] - +p[6 + i]), updated = !!UPDATE[pos]?.[A]?.[k];
      assert.ok(err <= (updated ? 1 : 2), `${p.slice(0, 6).join(' ')} ${k}: predicted ${v[k]}, read ${p[6 + i]}`);
      if (err === 2) twoOff++;
      if (!err) exact++;
      if (updated) { changed++; if (!err) changedExact++; }
    });
  }
  assert.equal(rows.length, 90);
  assert.ok(twoOff <= 1, `${twoOff} caps are 2 off`);
  assert.ok(exact >= 1748, `only ${exact} exact`);
  assert.ok(changedExact >= 287, `only ${changedExact} of ${changed} updated caps exact`);
  // Builds the update does not name are unchanged, and every updated cap stays a legal rating.
  for (const pos of Object.keys(RANGE)) for (const b of allBuilds(pos)) {
    const now = compute(b), before = compute(b, false), rule = UPDATE[pos]?.[b.A] ?? {};
    for (const k of MODEL.attrs) {
      assert.ok(Number.isInteger(now.v[k]) && now.v[k] >= 25 && now.v[k] <= 99, `${JSON.stringify(b)} ${k}`);
      if (!rule[k]) assert.equal(now.v[k], before.v[k], `${JSON.stringify(b)} ${k} should not change`);
    }
  }
  // The patch notes' stated limits hold on every build.
  const most = (pos, A, k) => Math.max(...[...allBuilds(pos)].filter(b => b.A === A).map(b => compute(b).v[k]));
  assert.deepEqual([most('PG', 'Fin', 'ST'), most('PG', 'Post', 'ST'), most('C', 'Agility', 'LS'), most('SG', 'Fin', 'STR'), most('PF', 'Play', 'BH'), most('C', 'Play', 'BH')],
    [89, 89, 90, 91, 94, 92]);
  // Badge limits: no build passes its position and anomaly's highest tier, even with every rating at 99.
  const top = Object.fromEntries(MODEL.attrs.map(k => [k, 99]));
  for (const [pos, anoms] of Object.entries(BADGE_MAX)) for (const [A, caps] of Object.entries(anoms)) for (const [name, max] of Object.entries(caps)) {
    const plain = BADGES.find(b => b.name === name), own = badgeFor({ pos, A }, plain);
    assert.equal(tierOf(top, own), max, `${pos} ${A} ${name}`);
    assert.equal(tierOf(top, plain), 5);
    assert.match(nextNeed(top, own, max), /most this position and anomaly/);
  }
  assert.equal(badgesFor({ pos: 'SF', A: 'None' }).every((b, i) => b === BADGES[i]), true);
  console.log(`December 2026 update: ${rows.length} builds read in game, ${exact}/${rows.length * 22} caps exact (${changedExact}/${changed} of the changed ones), stated limits and badge limits hold: PASS`);
}

// Fixed regression samples. If a refit changes these on purpose, update them in the same commit.
const samples = [
  [{ pos: 'SF', H: 82, WS: 87, W: 205, A: 'Shoot', B: 'Narrow' },
    [94,98,96,79,89,85,84,99,80,67,71,84,98,88,77,91,88,88,86,71,94,99], { DL: 99, BL: 92 }],
  [{ pos: 'C', H: 84, WS: 89, W: 285, A: 'None', B: 'Normal' },
    [99,99,90,99,79,77,69,99,91,55,99,98,84,68,74,99,99,67,67,98,70,98], { TP: 78, MS: 68, LS: 69, VE: 71, STA: 99 }],
  [{ pos: 'SG', H: 75, WS: 75, W: 225, A: 'Fin', B: 'Bulky' },
    [94,94,87,65,79,80,79,99,71,82,70,61,79,77,80,54,61,91,90,91,99,99],
    { CS: 95, DD: 88, SD: 66, TP: 79, ID: 62, LS: 76, BL: 53, AC: 89, STA: 98 }],
];
for (const [build, expected, alt] of samples) {
  const r = compute(build);
  assert.deepEqual(values(r), expected, JSON.stringify(build));
  assert.deepEqual({ ...r.alt }, alt, JSON.stringify(build) + ' flags');
}
console.log('Fixed regression samples: PASS');

// ---- badge table ----
assert.equal(BADGES.length, RAW.length);
assert.equal(new Set(BADGES.map(b => b.name)).size, BADGES.length, 'Duplicate badge name');
const knownKeys = new Set([...MODEL.attrs, 'DUNK']);
for (const b of BADGES) {
  assert.ok(['fin', 'sho', 'ply', 'def', 'pst', 'phy'].includes(b.cat), b.name + ' category');
  assert.equal(b.tiers.length, 5, b.name + ' must have 5 tiers');
  for (const tier of b.tiers) for (const alternative of tier) {
    assert.ok(alternative.length > 0, b.name + ' empty alternative');
    for (const [k, n] of alternative) {
      assert.ok(knownKeys.has(k), `${b.name}: unknown attribute ${k}`);
      assert.ok(Number.isInteger(n) && n >= 25 && n <= 99, `${b.name}: threshold ${n}`);
    }
  }
}
assert.ok(Object.values(TOK).every(k => knownKeys.has(k)), 'TOK maps to an unknown attribute');
const find = name => BADGES.find(b => b.name === name);
// "/" separates alternatives, "&" joins requirements.
assert.deepEqual(JSON.parse(JSON.stringify(find('Perfect Lays').tiers[0])), [[['DL', 70]], [['DL', 60], ['CS', 70]]]);
assert.deepEqual(JSON.parse(JSON.stringify(find('Lurker').tiers[0])), [[['BL', 65], ['VE', 60], ['SP', 57]]]);
assert.deepEqual(JSON.parse(JSON.stringify(find('Glove').tiers[4])), [[['BH', 96]]]);
assert.deepEqual(JSON.parse(JSON.stringify(find('Traffic Finisher').tiers[0])), [[['DUNK', 70], ['VE', 66]], [['DUNK', 70], ['STR', 62]]]);
console.log(`Badge table: ${BADGES.length} badges parsed, attributes and thresholds valid: PASS`);
// Mistakes in the table fail at parse time with the badge, tier and text named.
const good = ['63 Strength', '71 Strength', '80 Strength', '88 Strength', '95 Strength'];
const bad = (tiers, extra = {}) => () => parseBadges([[extra.name || 'Test Badge', extra.cat || 'phy', tiers]]);
assert.doesNotThrow(bad(good));
assert.throws(bad(['63 Strength', '71 Strenght', ...good.slice(2)]), /"Test Badge" tier 2: unknown attribute "Strenght" in "71 Strenght"/);
assert.throws(bad(['63 Strength', 'Strength 71', ...good.slice(2)]), /"Test Badge" tier 2: cannot read "Strength 71"/);
assert.throws(bad(['63 Strength & ', ...good.slice(1)]), /"Test Badge" tier 1: cannot read ""/);
assert.throws(bad(['63 Strength', '120 Strength', ...good.slice(2)]), /tier 2: threshold 120 is outside 25–99/);
assert.throws(bad(good.slice(1)), /"Test Badge": expected 5 tiers, found 4/);
assert.throws(bad(good, { cat: 'xyz' }), /unknown category "xyz"/);
assert.throws(() => parseBadges([['Twice', 'phy', good], ['Twice', 'phy', good]]), /"Twice": duplicate badge name/);
console.log('Badge table errors name the badge, tier and text: PASS');

// ---- tier evaluation ----
const base = Object.fromEntries(MODEL.attrs.map(k => [k, 25]));
const at = over => ({ ...base, ...over });
const fake = tiers => ({ name: 'Fake', cat: 'fin', tiers });
const step = n => [[['CS', n]]];
const ladder = fake([step(60), step(70), step(80), step(90), step(95)]);
assert.equal(tierOf(at({ CS: 59 }), ladder), 0);
assert.equal(tierOf(at({ CS: 60 }), ladder), 1, 'Thresholds are inclusive');
assert.equal(tierOf(at({ CS: 85 }), ladder), 3);
assert.equal(tierOf(at({ CS: 99 }), ladder), 5);
// Tiers count as a prefix: meeting tier 2 without tier 1 earns nothing.
const gap = fake([[[['CS', 90]]], [[['DL', 60]]], step(99), step(99), step(99)]);
assert.equal(tierOf(at({ DL: 60 }), gap), 0);
assert.match(nextNeed(at({ CS: 85 }), ladder, 3), /Diamond needs \+5 Close Shot/);
assert.equal(nextNeed(at({ CS: 99 }), ladder, 5), 'Maxed out');
// "Dunk" follows the selected interpretation.
const dunk = fake([[[['DUNK', 80]]], step(99), step(99), step(99), step(99)]);
const dd = at({ DD: 85, SD: 70 }), sd = at({ DD: 70, SD: 85 });
setDunk('DD'); assert.equal(tierOf(dd, dunk), 1); assert.equal(tierOf(sd, dunk), 0);
setDunk('SD'); assert.equal(tierOf(dd, dunk), 0); assert.equal(tierOf(sd, dunk), 1);
setDunk('max'); assert.equal(tierOf(dd, dunk), 1); assert.equal(tierOf(sd, dunk), 1);
setDunk('DD');
// A real badge on a real build.
const sf = compute(samples[0][0]).v;
assert.equal(tierOf(sf, find('Intimidator')), 5);
assert.equal(tierOf(sf, find('Limitless Shooter')), 2);
console.log('Tier evaluation: inclusive thresholds, prefix tiers, next-tier hints and dunk modes: PASS');

// Badge Finder ranking: rankBuilds works out the costly tie-breakers only at the cut, so check that it
// returns exactly what sorting every build by all six keys returns.
setDunk('max');
const positions = Object.keys(RANGE);
const everyBuild = positions.flatMap(pos => [...allBuilds(pos)]);
assert.equal(everyBuild.length, positions.reduce((sum, pos) => sum + buildCount(pos), 0));
// A height and wingspan range searches only builds inside it, and counts them the same way.
const size = { h: [81, 82], ws: [84, 86] };
const sized = positions.flatMap(pos => [...allBuilds(pos, size)]);
assert.ok(sized.length > 0 && sized.every(b => b.H >= 81 && b.H <= 82 && b.WS >= 84 && b.WS <= 86));
assert.equal(sized.length, positions.reduce((sum, pos) => sum + buildCount(pos, size), 0));
const fullSort = scored => scored.map(r => ({ ...r,
  extra: BADGES.reduce((sum, bd) => sum + tierOf(r.v, bd), 0), estN: Object.values(r.est).filter(Boolean).length }))
  .sort((a, b) => a.short - b.short || b.ls - a.ls || a.bord - b.bord || b.got - a.got || b.extra - a.extra || a.estN - b.estN);
const scenarios = [
  [{ 'Limitless Shooter': 3, 'Quick Handles': 2 }, []],
  [{}, [['SP', 'hi', 0]]],
  [{ 'Intimidator': 5, 'Rim Saver': 5, 'Dimer': 5 }, []],
  [{ 'Glove': 2 }, [['STR', 'min', 80], ['VE', 'lo', 0]]],
  [{}, [['TP', 'min', 90], ['PA', 'max', 70]]],
];
for (const [picks, lims] of scenarios) {
  const want = Object.entries(picks).map(([name, t]) => [find(name), t]);
  const scored = everyBuild.map(b => scoreBuild(b, want, lims)).filter(Boolean);
  const key = r => JSON.stringify(r.b);
  assert.deepEqual(rankBuilds([...scored], 15).map(key), fullSort(scored).slice(0, 15).map(key), JSON.stringify([picks, lims]));
}
assert.deepEqual(rankBuilds([], 15), []);
// "At most" caps the rating, never the build: every build passes, badges count the rating at the limit, and the cap
// stays visible. "At least" still rules out builds whose cap is lower.
{
  const ww = [[find('Whistle Wizard'), 1]];
  for (const b of everyBuild.slice(0, 2000)) {
    const r = scoreBuild(b, ww, [['FT', 'max', 50]]);
    assert.ok(r && r.v.FT <= 50 && r.va.FT <= 50 && r.cap.FT === compute(b).v.FT && r.got === 0, JSON.stringify(b));
  }
  assert.equal(everyBuild.slice(0, 2000).filter(b => scoreBuild(b, ww, [['ID', 'min', 90]]) === null).length > 0, true);
}
console.log(`Badge Finder ranking matches a full sort over all ${everyBuild.length.toLocaleString()} builds (${scenarios.length} searches): PASS`);
assert.equal(esc(`Catch & Pop <b>"x"</b> 'y'`), 'Catch &amp; Pop &lt;b&gt;&quot;x&quot;&lt;/b&gt; &#39;y&#39;');
const { num } = fixture;
assert.deepEqual([0, 15, 999, 1000, 45000, 1234567].map(num), ['0', '15', '999', '1,000', '45,000', '1,234,567']);

// ---- NBA player match ----
// Every bundled player maps to a legal profile, and notes explain each clamp.
const { PLAYERS, matchPlayer, findPlayers, playerRow, POSN } = fixture;
assert.ok(PLAYERS.players.length > 300, 'src/players.json should list the current NBA players');
const legal = b => POSN[b.pos] && b.H >= RANGE[b.pos].h[0] && b.H <= RANGE[b.pos].h[1] && b.WS >= b.H && b.WS <= b.H + 5 &&
  b.W >= RANGE[b.pos].w[0] && b.W <= RANGE[b.pos].w[1] && b.W % 5 === 0 && ANOM_BY_POS[b.pos].includes(b.A) && BODY.includes(b.B);
for (const r of PLAYERS.players) {
  const p = playerRow(r), m = matchPlayer(p);
  assert.ok(legal(m.build), `${p.name} -> ${JSON.stringify(m.build)}`);
  assert.equal(m.build.pos, m.positions[0]);
  if (m.build.H !== p.H) assert.ok(m.notes.some(n => n.startsWith('height')), `${p.name}: height clamp needs a note`);
  for (const pos of m.positions) assert.ok(legal(matchPlayer(p, pos).build), `${p.name} as ${pos}`);
}
// Fixed cases, independent of the fetched data.
const nba = (o) => ({ name: 'Test', team: 'TST', pos: 'G', combinePos: '', H: 75, W: 190, wing: 4, pts: 10, reb: 4, ast: 2, ...o });
assert.equal(matchPlayer(nba({ H: 73, ast: 8 })).build.pos, 'PG');
assert.equal(matchPlayer(nba({ H: 78, W: 210, ast: 2 })).build.pos, 'SG');
assert.equal(matchPlayer(nba({ combinePos: 'SG', H: 74 })).build.pos, 'SG');
const tall = matchPlayer(nba({ pos: 'C', H: 89, W: 235, wing: 8 }));
assert.deepEqual([tall.build.pos, tall.build.H, tall.build.WS, tall.build.W, tall.build.A], ['C', 87, 92, 245, 'None']);
assert.ok(tall.notes.some(n => n.includes('above')) && tall.notes.some(n => n.includes('+0 to +5')));
assert.equal(matchPlayer(nba({ wing: -1.5 })).build.WS, 75);
assert.ok(matchPlayer(nba({ wing: null })).notes.some(n => n.includes('no combine wingspan')));
assert.equal(matchPlayer(nba({ pos: 'F-C' }), 'C').build.pos, 'C');
assert.equal(findPlayers('').length, 0);
const anyone = playerRow(PLAYERS.players[0]);
assert.ok(findPlayers(anyone.name.toUpperCase()).some(p => p.name === anyone.name));
console.log(`NBA player match: all ${PLAYERS.players.length} players give legal profiles: PASS`);

// ---- NBA player style ----
const { STYLE_MAP, STYLE_FIT, playerStyle, blendStyles, styleTargets, mixTargets, styleBuild, FIT_BUILD, percentile, ThresholdPlanner: TP, MOVEMENT, baseFloors } = fixture;
// Movement baseline: Speed, Acceleration and Stamina keep MOVEMENT.value or the cap, unless the user set a minimum or a lower maximum.
assert.deepEqual({ ...baseFloors({ SP: 64, AC: 55, STA: 97 }) }, { SP: 60, AC: 55, STA: 60 });
assert.deepEqual({ ...baseFloors({ SP: 80, AC: 80, STA: 80 }, { SP: 40 }, { AC: 50 }) }, { AC: 50, STA: 60 });
assert.deepEqual({ ...baseFloors({ SP: 80, AC: 80, STA: 80 }, {}, {}, 0) }, {});
assert.deepEqual([...MOVEMENT.attrs], ['SP', 'AC', 'STA']);
assert.equal(percentile([1, 2, 3, 4], 3), 0.625);
assert.equal(percentile([5, 5], 5), 0.5);
const styleKeys = Object.keys(STYLE_MAP).sort();
let styled = 0;
for (const r of PLAYERS.players) {
  const p = playerRow(r), sc = playerStyle(p);
  assert.equal(sc === null, r[10] === null, `${p.name}: style exists exactly when stats do`);
  if (!sc) continue;
  styled++;
  assert.deepEqual(Object.keys(sc).sort(), styleKeys);
  // Scores are 0..1; null only where the prime season predates hustle stats and the attribute has no other stat.
  assert.ok(Object.values(sc).every(s => s === null || (s >= 0 && s <= 1)), p.name);
  for (const [k, s] of Object.entries(sc)) if (s === null) assert.ok(r[10][0] < '2016' && STYLE_MAP[k].from.every(([f]) => /^(defl|con)/.test(f)), `${p.name} ${k}: null score`);
  const m = matchPlayer(p), res = compute(m.build), caps = { ...res.v };
  for (const [k, a] of Object.entries(res.alt)) caps[k] = Math.min(caps[k], a);
  const base = baseFloors(caps), t = styleTargets(sc, caps, m.build.pos, base);
  assert.ok(t.cost <= t.budget && t.budget <= TP.meterFor(caps, m.build.pos).maxCost, `${p.name}: style must fit the meter`);
  for (const [k, n] of Object.entries(t.floors)) assert.ok(n >= STYLE_FIT.least && n <= caps[k] && n > (base[k] ?? 0), `${p.name} ${k} ${n}`);
  // Only strengths get a minimum, at a tier no higher than the score's; a badge attribute's minimum is that tier's
  // breakpoint, so no meter goes between breakpoints. Unless the meter lowered it, a strength keeps the highest tier it
  // can reach, and an Amethyst movement trait sits at the cap.
  for (const [k, n] of Object.entries(t.targets)) {
    const tier = t.tiers[k], top = fixture.styleTier(sc[k]);
    assert.ok(sc[k] >= STYLE_FIT.strong && tier >= 1 && tier <= top, `${p.name} ${k}: tier ${tier} for score ${sc[k]}`);
    if (!MOVEMENT.attrs.includes(k)) assert.equal(n, Math.min(fixture.BREAKS[k][tier - 1], caps[k]), `${p.name} ${k}: ${n} is not the ${tier} breakpoint`);
    else if (tier === 5) assert.equal(n, Math.min(caps[k], STYLE_MAP[k].max ?? 99), `${p.name} ${k}: Amethyst movement at the cap`);
    if (!t.lowered.includes(k) && tier < top && !MOVEMENT.attrs.includes(k)) assert.ok(fixture.BREAKS[k][tier] > caps[k] || fixture.BREAKS[k][tier] === null, `${p.name} ${k}: tier ${tier} below ${top} without the meter`);
  }
  // Middling traits come after the strengths and never lower them; the full set still fits and solves.
  const full = mixTargets([[sc, 100]], caps, m.build.pos, base);
  for (const [k, n] of Object.entries(t.targets)) assert.equal(full.targets[k], n, `${p.name} ${k}: middling pass changed a strength`);
  for (const k of full.middling) assert.ok(sc[k] >= STYLE_FIT.mid && sc[k] < STYLE_FIT.strong, `${p.name} ${k}: middling`);
  assert.ok(full.cost <= full.budget, `${p.name}: style with middling traits must fit the meter`);
  const meter = TP.meterFor(res.v, m.build.pos);
  const plan = TP.solve({ attrs: Array.from(MODEL.attrs), caps, badges: BADGES, floors: { ...base, ...full.floors }, meter, budget: meter.maxCost, position: m.build.pos });
  assert.ok(plan.ok, `${p.name}: the Optimizer should accept the style minimums: ${JSON.stringify(plan.errors)}`);
  // Stamina's minimum stops at its style maximum: every star plays big minutes.
  assert.ok((full.targets.STA ?? 25) <= STYLE_MAP.STA.max, `${p.name}: Stamina minimum ${full.targets.STA}`);
  // A suggested build for the style is legal, near the match and keeps weight and body type.
  const better = styleBuild(sc, m.build, m.positions);
  if (better) {
    const b = better.build;
    assert.ok(legal(b) && b.W === m.build.W && b.B === m.build.B && m.positions.includes(b.pos), `${p.name}: suggested ${JSON.stringify(b)}`);
    assert.ok(Math.abs(b.H - m.build.H) <= FIT_BUILD.inches && Math.abs(b.WS - m.build.WS) <= FIT_BUILD.inches && better.gains.length, `${p.name}: suggestion`);
    assert.equal(styleBuild(sc, b, m.positions)?.build.A ?? b.A, b.A, `${p.name}: the suggestion is stable`);
  }
  // Build options: the match first, then distinct legal builds, same weight, the player's positions; nearby ones keep
  // the body or the size, further ones stay within FIT_BUILD.far inches and suit the style better than every nearby one.
  const opts = fixture.buildOptions(sc, m.build, m.positions) ?? [{ build: m.build, fit: 0, dist: 0 }], keys = new Set();
  assert.deepEqual({ ...opts[0].build }, { ...m.build }, `${p.name}: options start at the match`);
  assert.equal(opts[0].dist, 0);
  const nearFit = Math.max(...opts.filter(o => !o.far).map(o => o.fit)), far = fixture.FIT_BUILD.far;
  assert.ok(opts.filter(o => o.far).length <= fixture.FIT_BUILD.farN);
  for (const o of opts) {
    const b = o.build, key = JSON.stringify(b);
    assert.ok(!keys.has(key), `${p.name}: option ${key} twice`); keys.add(key);
    assert.ok(legal(b) && b.W === m.build.W && (b.pos === m.build.pos || m.positions.includes(b.pos)), `${p.name}: option ${key}`);
    assert.ok(o.fit >= 0 && o.fit <= 100 && o.dist >= 0, `${p.name}: option scores ${o.fit} ${o.dist}`);
    if (o.far) assert.ok(o.fit > nearFit && Math.abs(b.H - m.build.H) <= far && Math.abs(b.WS - m.build.WS) <= far, `${p.name}: further option ${key}`);
    else assert.ok(b.B === m.build.B || (b.H === m.build.H && b.WS === m.build.WS && b.A === m.build.A && b.pos === m.build.pos), `${p.name}: nearby option ${key}`);
  }
}
assert.ok(styled > 300, 'most players should have style stats');
// Player picks keep the matched size and position and take the anomaly the style suits, or None.
for (const r of PLAYERS.players) {
  const p = playerRow(r), m = matchPlayer(p), s = fixture.matchPlayerStyled(p);
  for (const k of ['pos', 'H', 'WS', 'W', 'B']) assert.equal(s.build[k], m.build[k], `${p.name} ${k}`);
  assert.ok(legal(s.build) && s.notes.some(n => /anomaly/i.test(n)), p.name);
  if (!r[10]) assert.equal(s.build.A, 'None', p.name);
}
assert.equal(fixture.matchPlayerStyled(playerRow(PLAYERS.players.find(r => r[0] === 'Kevin Durant'))).build.A, 'Shoot');
// A 6'11 shooter at Power Forward is pointed to the Shooting anomaly, with higher shooting caps.
const kd = playerRow(PLAYERS.players.find(r => r[0] === 'Kevin Durant')), kdm = matchPlayer(kd), kdFit = styleBuild(playerStyle(kd), kdm.build, kdm.positions);
assert.equal(kdFit.build.A, 'Shoot');
assert.ok(kdFit.gains.some(([k, n]) => k === 'TP' && n >= 8), JSON.stringify(kdFit.gains));
// A style plan's badge count for a build option: Wade's style reaches badges on his match and on every option.
{
  const wade = playerRow(PLAYERS.players.find(r => r[0] === 'Dwyane Wade')), sc = playerStyle(wade), m = fixture.matchPlayerStyled(wade);
  for (const o of fixture.buildOptions(sc, m.build, m.positions)) {
    const got = fixture.styleBadges(o.build, [[sc, 100]]);
    assert.ok(got && got.badges > 10 && got.tiers >= got.badges, `Wade option ${JSON.stringify(o.build)}: ${JSON.stringify(got)}`);
  }
}
// The game's "Points Needed to Max" readings on Kevin Durant's match (research/ingame-badge-notes.md): the badges at
// each rating set, scored by gamePoints, give the figure the game showed.
{
  const all = Object.fromEntries(fixture.MODEL.attrs.map(k => [k, 25]));
  const full = { CS: 73, DL: 81, DD: 55, SD: 45, MR: 89, TP: 88, MS: 83, FT: 99, PA: 88, BH: 64, PC: 78, ID: 46, PD: 87, LS: 68, ST: 45, BL: 44, RB: 25, SP: 80, AC: 77, STR: 71, VE: 35, STA: 85 };
  const readings = [[all, 0], [{ ...all, FT: 79 }, 0], [{ ...all, FT: 84 }, 1], [{ ...all, FT: 89 }, 3], [{ ...all, FT: 96 }, 6], [{ ...all, FT: 99 }, 9],
    [{ ...all, FT: 79, RB: 99 }, 9], [{ ...all, FT: 99, RB: 99 }, 18], [{ ...all, FT: 99, RB: 99, PA: 88 }, 33], [full, 106],
    [{ ...full, CS: 77, DL: 86, PC: 83, AC: 80, STA: 91, STR: 43 }, 112]];
  let cur = { ...full, FT: 44, PA: 25, MR: 58, TP: 28 };
  readings.push([cur, 44]);
  for (const [k, n, want] of [['CS', 31, 40], ['DL', 25, 33], ['BH', 25, 31], ['PC', 25, 25], ['PD', 25, 7], ['LS', 25, 7], ['STR', 79, 7], ['STR', 25, 5], ['SP', 47, 0]]) {
    cur = { ...cur, [k]: n };
    readings.push([cur, want]);
  }
  for (const [v, want] of readings) {
    const got = fixture.gamePoints(BADGES.map(b => tierOf(v, b)));
    assert.equal(got, want, `Points Needed to Max for ${JSON.stringify(v)}`);
  }
}
// With a style, extra tiers are not chased for badges that need a rating the style is weak at; goals still are.
{
  const wade = playerRow(PLAYERS.players.find(r => r[0] === 'Dwyane Wade')), m = matchPlayer(wade), sc = playerStyle(wade), res = compute(m.build);
  const caps = { ...res.v }, meter = TP.meterFor(res.v, m.build.pos), attrs = Array.from(MODEL.attrs);
  const floors = { ...baseFloors(caps), ...mixTargets([[sc, 100]], caps, m.build.pos, baseFloors(caps)).floors };
  assert.ok(sc.TP < 0.4, 'Wade 2013-14 is a weak three-point shooter');
  const styled = TP.maximize({ attrs, caps, badges: BADGES, targets: {}, floors, meter, prefer: sc });
  const plain = TP.maximize({ attrs, caps, badges: BADGES, targets: {}, floors, meter });
  assert.ok(styled.ok && plain.ok && styled.ratings.TP < plain.ratings.TP, `TP ${styled.ratings.TP} vs ${plain.ratings.TP}`);
  const goal = TP.maximize({ attrs, caps, badges: BADGES, targets: { 'Corner Spot-Up': 3 }, floors, meter, prefer: sc });
  assert.ok(goal.ok && tierOf(goal.ratings, BADGES.find(b => b.name === 'Corner Spot-Up')) >= 3, 'a goal on a weak rating is still met');
}
// Blending by strengths: a zero weight drops a player, equal weights take the better score, the top player's scores
// never get diluted, and a lower-weighted player keeps every strength (pulled toward the cutoff); other scores drop.
const two = PLAYERS.players.filter(r => r[10] && r[10][0] >= '2016').slice(0, 2).map(r => playerStyle(playerRow(r)));
// A null score (no stat in that season) takes the other player's score in a blend.
const old = PLAYERS.players.find(r => r[10] && r[10][0] < '2016');
if (old) { const o = playerStyle(playerRow(old)); for (const k of styleKeys) if (o[k] === null) assert.equal(blendStyles([[o, 100], [two[0], 100]])[k], two[0][k]); }
assert.deepEqual(blendStyles([[two[0], 70], [two[1], 0]]), two[0]);
for (const k of styleKeys) assert.equal(blendStyles([[two[0], 1], [two[1], 1]])[k], Math.max(two[0][k], two[1][k]));
const { strong, drop } = STYLE_FIT;
for (const w of [5, 50, 95]) for (const k of styleKeys) {
  const s = two[1][k], low = s >= strong ? strong + (s - strong) * w / 100 : s - drop * (1 - w / 100);
  assert.ok(Math.abs(blendStyles([[two[0], 100], [two[1], w]])[k] - Math.max(two[0][k], low)) < 1e-12);
  if (s >= strong) assert.ok(blendStyles([[two[0], 100], [two[1], w]])[k] >= strong, `a mixed-in strength stays a strength at weight ${w}`);
}
assert.equal(blendStyles([[two[0], 0]]), null);
// Mixing someone in never lowers the main player's strength targets (middling ones may give way), and the mix still
// fits the meter.
const styledRows = PLAYERS.players.filter(r => r[10]);
for (let i = 0; i < styledRows.length; i += 37) {
  const a = playerRow(styledRows[i]), b = playerRow(styledRows[(i * 7 + 11) % styledRows.length]);
  const m = matchPlayer(a), res = compute(m.build), caps = { ...res.v };
  for (const [k, x] of Object.entries(res.alt)) caps[k] = Math.min(caps[k], x);
  const base = baseFloors(caps), alone = styleTargets(playerStyle(a), caps, m.build.pos, base);
  for (const w of [30, 100]) {
    const both = mixTargets([[playerStyle(a), 100], [playerStyle(b), w]], caps, m.build.pos, base);
    assert.ok(both.cost <= both.budget, `${a.name} + ${b.name}: fits the meter`);
    for (const [k, n] of Object.entries(alone.targets)) assert.ok(both.targets[k] >= n, `${a.name} + ${b.name} ${w}: ${k} ${both.targets[k]} < ${n}`);
  }
}
// A style scoring 1 everywhere is squeezed: strengths drop tiers until it fits, still within budget.
const full = Object.fromEntries(styleKeys.map(k => [k, 1])), caps99 = Object.fromEntries(MODEL.attrs.map(k => [k, 99]));
const squeezed = styleTargets(full, caps99, 'C');
assert.ok(squeezed.lowered.length > 0 && squeezed.cost <= squeezed.budget);
// Scores map to tiers at the cutoffs, and a score under Bronze gets no minimum (a weak Standing Dunk stays at 25).
assert.deepEqual([0.5, 0.55, 0.65, 0.75, 0.83, 0.9, 1].map(fixture.styleTier), [0, 1, 2, 3, 4, 5, 5]);
{
  const t = styleTargets({ ...Object.fromEntries(styleKeys.map(k => [k, 0.2])), MR: 0.95, SD: 0.5 }, caps99, 'SF');
  assert.equal(t.targets.MR, fixture.BREAKS.MR[4]); assert.equal(t.targets.SD, undefined);
}
console.log(`NBA player style: ${styled} players scored, every style plan fits its build's meter and caps and solves with the movement baseline: PASS`);
