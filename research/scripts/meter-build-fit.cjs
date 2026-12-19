// Fit the per-build Player Upgrade meter line (METER in src/threshold-planner.js) to every recorded reading.
// Model: meter = clamp(round(offset + cost / d), 25, 99), with d = capSlope × Σ caps + capIntercept (+ pgExtra for PG),
// Σ caps from the calculator's predicted caps for the row's profile (before the December 2026 update, as the readings are). A coarse grid then a fine one picks the constants
// that put every reading within 1, then the most exactly. Prints the fit, the planner's rounded constants and a per-build table.
// Usage: node research/scripts/meter-build-fit.cjs
const fs = require('node:fs');
const path = require('node:path');
const { loadCalculator, root } = require('./load-calculator.cjs');
const { compute, ThresholdPlanner: P } = loadCalculator().fixture;

const ATTRS = ['CS', 'DL', 'DD', 'SD', 'MR', 'TP', 'MS', 'FT', 'PA', 'BH', 'PC', 'ID', 'PD', 'LS', 'ST', 'BL', 'RB', 'SP', 'AC', 'STR', 'VE', 'STA'];
const rows = [];
for (const file of ['research/meter-cost-data.csv', 'research/meter-other-builds.csv']) {
  const [header, ...lines] = fs.readFileSync(path.join(root, file), 'utf8').trim().split('\n').map(l => l.split(','));
  const col = Object.fromEntries(header.map((h, i) => [h, i]));
  for (const line of lines) {
    const profile = { pos: line[col.position], H: +line[col.height_in], WS: +line[col.wingspan_in], W: +line[col.weight_lb], A: line[col.anomaly], B: line[col.body] };
    const capSum = Object.values(compute(profile, false).v).reduce((s, n) => s + n, 0);
    const cost = ATTRS.reduce((s, k) => s + P.stepCost(+line[col[k]]), 0);
    rows.push({ key: `${profile.pos} ${profile.H}/${profile.WS}/${profile.W} ${profile.B}${profile.A === 'None' ? '' : ' ' + profile.A}`, pg: profile.pos === 'PG', capSum, cost, meter: +line[col.meter] });
  }
}
const divisor = (r, f) => f.slope * r.capSum + f.intercept + (r.pg ? f.pg : 0);
const predict = (r, f) => Math.min(99, Math.max(25, Math.round(f.offset + r.cost / divisor(r, f))));
function score(f) {
  let exact = 0, worst = 0;
  for (const r of rows) { const e = Math.abs(predict(r, f) - r.meter); if (!e) exact++; worst = Math.max(worst, e); }
  return { exact, worst };
}
const better = (a, b) => !b || a.worst < b.worst || (a.worst === b.worst && a.exact > b.exact);
function search(center, steps) {
  let best = null;
  const range = (c, step, n) => Array.from({ length: 2 * n + 1 }, (_, i) => c + (i - n) * step);
  for (const slope of range(center.slope, steps.slope, 6)) for (const offset of range(center.offset, steps.offset, 6))
    for (const intercept of range(center.intercept, steps.intercept, 6)) for (const pg of range(center.pg, steps.pg, 6)) {
      const f = { slope, intercept, pg, offset }, s = score(f);
      if (better(s, best)) best = { ...s, f };
    }
  return best;
}
const coarse = search({ slope: 0.0074, intercept: -4.0, pg: 1.1, offset: -0.3 }, { slope: 0.0002, intercept: 0.1, pg: 0.1, offset: 0.1 });
const fine = search(coarse.f, { slope: 0.00005, intercept: 0.02, pg: 0.02, offset: 0.05 });
const show = f => `slope ${f.slope.toFixed(5)}, intercept ${f.intercept.toFixed(2)}, PG ${f.pg.toFixed(2)}, offset ${f.offset.toFixed(2)}`;
console.log(`${rows.length} readings`);
console.log(`best fit: ${show(fine.f)}: ${fine.exact} exact, worst ${fine.worst}`);
const M = P.METER, planner = { slope: M.capSlope, intercept: M.capIntercept, pg: M.pgExtra, offset: M.offset }, used = score(planner);
console.log(`planner constants: ${show(planner)}: ${used.exact} exact, worst ${used.worst}`);
const groups = {};
for (const r of rows) (groups[r.key] ||= []).push(r);
for (const [key, rs] of Object.entries(groups)) {
  const d = divisor(rs[0], planner), exact = rs.filter(r => predict(r, planner) === r.meter).length;
  console.log(`${key.padEnd(32)} n ${String(rs.length).padStart(3)}  Σ caps ${rs[0].capSum}  d ${d.toFixed(2)}  limit ${Math.floor(M.limit * d)}  exact ${exact}`);
}
