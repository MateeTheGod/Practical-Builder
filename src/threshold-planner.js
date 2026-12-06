// Exact minimum planning plus a bounded badge improvement search under the fitted meter model and the game's rating links.
const ThresholdPlanner = (() => {
  // Player Upgrade meter, fitted to in-game readings (research/meter-cost-plan.md, research/scripts/meter-cost-fit.py):
  // each point costs 1 from 25 to 89 and 3 from 90 up, the same for all 22 attributes, and the meter shows
  // round(offset + cost / divisor) between 25 and 99. Each build fits its own offset and divisor closely (divisor 10.22
  // PF, 10.13 C, 10.01 PG, 9.99 SF); these shared values keep all four within ±1. The game blocks upgrades once the meter
  // shows 99: at a total of 1009 (PF 6'7/7'0/230/Bulky), 1006 (C 6'9/7'2/245/Bulky), 996 (SF 6'7/6'9/230/Normal) and 994
  // (PG 5'9/5'11/160/Normal). The budget is 994, which all four allowed. Two other builds do not follow this line
  // (research/meter-other-builds.csv): an SG 6'5/6'7/200/Normal reads up to 9 higher and stops at 914 (showing 98), and
  // a PG 6'6/6'11/205/Bulky reads 4 to 5 lower and stops at 1055.
  const METER = Object.freeze({ tripleFrom: 90, offset: -0.9, divisor: 10.1, floor: 25, ceiling: 99, maxCost: 994,
    status: 'fitted to 155 readings on four profiles (PF, C, PG, SF), all within ±1; two other builds differ by 4 to 9' });
  const stepCost = n => Math.min(n, METER.tripleFrom - 1) - 25 + 3 * Math.max(0, n - METER.tripleFrom + 1);
  const meterCost = ratings => Object.values(ratings).reduce((sum, n) => sum + stepCost(n), 0);
  const meterReading = ratings => Math.min(METER.ceiling, Math.max(METER.floor, Math.round(METER.offset + meterCost(ratings) / METER.divisor)));
  // Rating links measured in the game (research/rating-links.md), one profile: [source, target, gap] means the
  // target can't be below source − gap. Raising the source pulls the target up, and the game won't lower it further.
  const LINKS = Object.freeze([['MR', 'TP', 30], ['MR', 'MS', 30], ['MR', 'FT', 45], ['TP', 'MR', 30], ['MS', 'MR', 30],
    ['DD', 'VE', 20], ['BH', 'STA', 23], ['SP', 'AC', 30], ['SP', 'LS', 30], ['AC', 'SP', 30], ['LS', 'SP', 30]].map(Object.freeze));
  // The lowest ratings at or above v that satisfy every link. Keys missing from v count as 25.
  function applyLinks(v, links = LINKS) {
    const out = { ...v };
    for (let changed = true; changed;) {
      changed = false;
      for (const [source, target, gap] of links) {
        if (out[source] !== undefined && (out[target] ?? 25) < out[source] - gap) { out[target] = out[source] - gap; changed = true; }
      }
    }
    return out;
  }
  function alternatives(rule, mode) {
    let out = [{}];
    for (const [key, value] of rule) {
      const keys = key !== 'DUNK' ? [key] : mode === 'max' ? ['DD', 'SD'] : [mode];
      out = out.flatMap(v => keys.map(k => ({ ...v, [k]: Math.max(v[k] || 25, value) })));
    }
    return out;
  }

  // The one tier evaluator, used by the page and the planner: the highest tier whose every earlier tier
  // is also met, where a tier is met when any of its alternatives has every threshold reached.
  // "DUNK" reads Driving Dunk, Standing Dunk or the higher of the two ('max'), per dunkMode.
  function tierOf(v, badge, dunkMode = 'max') {
    const value = k => k !== 'DUNK' ? v[k] : dunkMode === 'max' ? Math.max(v.DD, v.SD) : v[dunkMode];
    let t = 0;
    for (const rules of badge.tiers) {
      if (!rules.some(rule => rule.every(([k, n]) => value(k) >= n))) break;
      t++;
    }
    return t;
  }

  function solve({ attrs, caps, badges, targets = {}, floors = {}, ceilings = {}, dunkMode = 'max', budget = null, links = LINKS }) {
    if (budget !== null && (!Number.isFinite(budget) || budget < 0)) throw new Error('Invalid meter budget');
    if (!['DD', 'SD', 'max'].includes(dunkMode)) throw new Error('Invalid dunk interpretation');
    const base = Object.fromEntries(attrs.map(k => [k, floors[k] === undefined ? 25 : floors[k]]));
    const activeLinks = links.filter(([s, t]) => attrs.includes(s) && attrs.includes(t));
    const link = v => applyLinks(v, activeLinks);
    const errors = [];
    const limits = {};
    for (const k of attrs) {
      if (!Number.isInteger(caps[k]) || caps[k] < 25 || caps[k] > 99) throw new Error('Invalid cap: ' + k);
      if (!Number.isInteger(base[k]) || base[k] < 25 || base[k] > 99) throw new Error('Invalid minimum: ' + k);
      const maximum = ceilings[k] === undefined ? 99 : ceilings[k];
      if (!Number.isInteger(maximum) || maximum < 25 || maximum > 99) throw new Error('Invalid maximum: ' + k);
      limits[k] = Math.min(caps[k], maximum);
      if (base[k] > caps[k]) errors.push({ type: 'floor', attr: k, needed: base[k], cap: caps[k] });
      else if (base[k] > limits[k]) errors.push({ type: 'ceiling', attr: k, needed: base[k], maximum });
    }
    if (!errors.length) {
      const linked = link(base);
      for (const k of attrs) {
        if (linked[k] <= base[k]) continue;
        const [source] = activeLinks.find(([s, t, gap]) => t === k && linked[s] - gap === linked[k]);
        if (linked[k] > limits[k]) errors.push({ type: 'link', attr: k, needed: linked[k], limit: limits[k], source });
      }
    }
    const fits = v => Object.entries(link(v)).every(([k, n]) => attrs.includes(k) && n <= limits[k]);
    const constraints = [];
    // Include earlier tiers too, matching the calculator's tierOf() prefix semantics.
    for (const [name, tier] of Object.entries(targets)) {
      if (!tier) continue;
      const badge = badges.find(b => b.name === name);
      if (!badge || !Number.isInteger(tier) || tier < 1 || tier > badge.tiers.length) throw new Error('Invalid badge target: ' + name);
      for (let i = 0; i < tier; i++) {
        const paths = badge.tiers[i].flatMap(rule => alternatives(rule, dunkMode));
        const options = paths.filter(fits);
        if (!options.length) {
          errors.push({ type: 'badge', name, tier: i + 1, paths: paths.map(link) });
          break;
        }
        constraints.push({ name, options });
      }
    }
    if (errors.length) return { ok: false, errors };

    const increases = v => attrs.reduce((sum, k) => sum + v[k] - 25, 0);
    const cost = v => attrs.reduce((sum, k) => sum + stepCost(v[k]), 0);
    const dominates = (a, b) => attrs.every(k => a[k] <= b[k]);
    let frontier = [link(base)];
    // Combining alternatives jointly avoids the greedy error of paying twice for shared stats.
    for (const { options } of constraints.sort((a, b) => a.options.length - b.options.length)) {
      const seen = new Map();
      for (const v of frontier) for (const option of options) {
        const merged = { ...v };
        for (const [k, n] of Object.entries(option)) merged[k] = Math.max(merged[k], n);
        const linked = link(merged);
        seen.set(attrs.map(k => linked[k]).join(','), linked);
      }
      const next = [];
      for (const v of [...seen.values()].sort((a, b) => cost(a) - cost(b))) {
        if (!next.some(other => dominates(other, v))) next.push(v);
      }
      frontier = next;
    }
    if (budget !== null) {
      const minimum = Math.min(...frontier.map(cost));
      frontier = frontier.filter(v => cost(v) <= budget);
      if (!frontier.length) return { ok: false, errors: [{ type: 'budget', needed: minimum, ceiling: budget }] };
    }
    const compare = (a, b) => cost(a) - cost(b) || increases(a) - increases(b);
    const ratings = frontier.reduce((best, v) => compare(v, best) < 0 ? v : best);
    const support = Object.fromEntries(attrs.map(k => [k, []]));
    for (const { name, options } of constraints) {
      const path = options.find(option => Object.entries(option).every(([k, n]) => ratings[k] >= n));
      for (const [k, n] of Object.entries(path)) {
        if (n === ratings[k] && !support[k].includes(name)) support[k].push(name);
      }
    }
    // Ratings held up only by a link: name the source whose floor they sit on.
    const linkedFrom = {};
    for (const [source, target, gap] of activeLinks) {
      if (ratings[target] > 25 && ratings[target] === ratings[source] - gap && ratings[target] > base[target]) linkedFrom[target] = source;
    }
    return { ok: true, ratings, support, linkedFrom, ratingIncreases: increases(ratings), meterCost: cost(ratings), meter: meterReading(ratings) };
  }

  function maximize(input) {
    const budget = input.budget ?? METER.maxCost;
    const required = solve({ ...input, budget });
    if (!required.ok) return required;
    const { attrs, badges, dunkMode = 'max', links = LINKS } = input;
    const activeLinks = links.filter(([s, t]) => attrs.includes(s) && attrs.includes(t));
    const caps = Object.fromEntries(attrs.map(k => [k, Math.min(input.caps[k], input.ceilings?.[k] ?? 99)]));
    const tier = (v, badge) => tierOf(v, badge, dunkMode);
    const score = v => badges.reduce((sum, b) => sum + tier(v, b), 0);
    const cost = v => attrs.reduce((sum, k) => sum + stepCost(v[k]), 0);
    const seed = required.ratings;
    const rank = (a, b) => b.score - a.score || a.cost - b.cost;
    const state = v => ({ v, score: score(v), cost: cost(v) });
    let best = state(seed), beam = [best];
    const visited = new Set([attrs.map(k => seed[k]).join(',')]);
    // Keep several paths per band of 30 cost (about 3 meter points) so a cheap shared upgrade can beat a
    // greedy choice. Each round raises one badge by one tier. Bounded heuristic, not a global-optimum claim.
    for (let round = 0; round < 120 && beam.length; round++) {
      const next = new Map();
      for (const current of beam) for (const badge of badges) {
        const t = tier(current.v, badge);
        if (t === badge.tiers.length) continue;
        for (const rule of badge.tiers[t]) for (const option of alternatives(rule, dunkMode)) {
          const v = { ...current.v };
          for (const [k, n] of Object.entries(option)) v[k] = Math.max(v[k], n);
          Object.assign(v, applyLinks(v, activeLinks));
          if (attrs.some(k => v[k] > caps[k]) || cost(v) > budget) continue;
          const key = attrs.map(k => v[k]).join(',');
          if (visited.has(key)) continue;
          visited.add(key);
          const candidate = state(v);
          if (rank(candidate, best) < 0) best = candidate;
          const band = Math.floor(candidate.cost / 30);
          const bucket = next.get(band) || [];
          bucket.push(candidate); bucket.sort(rank);
          next.set(band, bucket.slice(0, 3));
        }
      }
      beam = [...next.values()].flat();
    }
    const achieved = Object.fromEntries(badges.map(b => [b.name, tier(best.v, b)]).filter(([, t]) => t));
    // Trim all unneeded ratings after the search, preserving every achieved badge and user floor.
    const plan = solve({ ...input, targets: achieved, budget });
    if (!plan.ok) throw new Error('Could not retain achieved badge tiers');
    return { ...plan, minimumRatings: required.ratings, minimumMeterCost: required.meterCost,
      addedTiers: score(plan.ratings) - score(required.ratings), method: 'bounded heuristic', meterModel: METER };
  }
  return { solve, maximize, stepCost, meterCost, meterReading, applyLinks, tierOf, METER, LINKS };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = ThresholdPlanner;
