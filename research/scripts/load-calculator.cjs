// Load the page's calculator core into a Node vm context, the same way src/build.py assembles it:
// MODEL from src/model.json, PLAYERS from src/players.json, then src/threshold-planner.js, then src/calculator.js.
// Returns { ctx, fixture, setDunk }: fixture holds the named top-level declarations, and
// setDunk(mode) changes the shared "Dunk" setting inside the context.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '../..');
const NAMES = ['MODEL', 'ThresholdPlanner', 'NAMES', 'GROUPS', 'POSN', 'ANOM', 'BODY', 'RANGE', 'ANOM_BY_POS', 'CAT', 'RAW', 'TOK',
  'BADGES', 'BADGE_MAX', 'badgeFor', 'badgesFor', 'UPDATE', 'compute', 'parseBadges', 'get', 'altShort', 'tierShort', 'tierOf', 'nextNeed', 'lbl', 'TIER',
  'limPass', 'limScore', 'limBord', 'buildCount', 'allBuilds', 'scoreBuild', 'rankCandidates', 'tieBreaks', 'rankFinal', 'rankBuilds', 'esc', 'num',
  'PLAYERS', 'matchPlayer', 'findPlayers', 'playerRow', 'playerPositions',
  'STYLE_MAP', 'STYLE_FIT', 'playerStyle', 'blendStyles', 'styleTargets', 'mixTargets', 'styleBuild', 'FIT_BUILD', 'buildOptions', 'styleBadges', 'matchPlayerStyled', 'percentile', 'MOVEMENT', 'baseFloors', 'gamePoints', 'BREAKS', 'styleTier'];

function loadCalculator() {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const ctx = vm.createContext({});
  const source = `const MODEL = ${read('src/model.json').trim()};\nconst PLAYERS = ${read('src/players.json').trim()};\n${read('src/threshold-planner.js')}\n${read('src/calculator.js')}\n` +
    `globalThis.fixture = {${NAMES.join(',')}};`;
  vm.runInContext(source, ctx, { filename: 'calculator', timeout: 5000 });
  const setDunk = mode => vm.runInContext(`dunkMode=${JSON.stringify(mode)}`, ctx);
  return { ctx, fixture: ctx.fixture, setDunk };
}

module.exports = { loadCalculator, root };
