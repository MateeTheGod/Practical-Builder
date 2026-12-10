// Browser smoke test for index.html. No packages: drives an installed Chrome, Chromium or Edge
// over the DevTools protocol pipe (--remote-debugging-pipe).
// Run from any directory: node research/scripts/smoke-browser.cjs
// Set BROWSER_PATH to choose the browser binary. Fails on any page exception or console error.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '../..');
const page = pathToFileURL(path.join(root, 'index.html')).href;

function findBrowser() {
  if (process.env.BROWSER_PATH) return process.env.BROWSER_PATH;
  const candidates = {
    win32: [
      path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe'),
      path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Google/Chrome/Application/chrome.exe'),
      path.join(process.env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe'),
      path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe'),
      path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Microsoft/Edge/Application/msedge.exe'),
    ],
    darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
  }[process.platform] || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'];
  const found = candidates.find(p => fs.existsSync(p));
  if (!found) throw new Error('No Chrome, Chromium or Edge found. Set BROWSER_PATH.');
  return found;
}

// ---- minimal DevTools protocol client over the pipe (messages are NUL-terminated JSON) ----
function connect(child) {
  const out = child.stdio[3], inp = child.stdio[4];
  let nextId = 1, buffer = '';
  const pending = new Map(), listeners = [];
  inp.setEncoding('utf8');
  inp.on('data', chunk => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf('\0')) >= 0) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      if (message.id && pending.has(message.id)) {
        const { resolve, reject, method } = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) reject(new Error(`${method}: ${message.error.message}`));
        else resolve(message.result);
      } else listeners.forEach(fn => fn(message));
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject, method });
    out.write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + '\0');
  });
  return { send, on: fn => listeners.push(fn) };
}

const withTimeout = (promise, ms, what) => Promise.race([promise,
  new Promise((_, reject) => setTimeout(() => reject(new Error('Timed out: ' + what)), ms).unref())]);

async function main() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'pblab-smoke-'));
  const args = ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-gpu', '--window-size=1280,900', `--user-data-dir=${profile}`];
  if (process.platform === 'linux') args.push('--no-sandbox');
  const browser = spawn(findBrowser(), [...args, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
  let stderr = '';
  browser.stderr.on('data', d => { stderr += d; });
  const problems = [];
  try {
    const cdp = connect(browser);
    const { targetId } = await withTimeout(cdp.send('Target.createTarget', { url: 'about:blank' }), 30000, 'browser start');
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params) => withTimeout(cdp.send(method, params, sessionId), 30000, method);
    // Google Fonts may be unreachable (offline, sandboxed CI); the page falls back to system fonts.
    // A Content Security Policy refusal is never ignored, so a policy that blocks the fonts fails the test.
    const fonts = text => /fonts\.(googleapis|gstatic)\.com/.test(text || '');
    const ignorable = ({ url, text }) => !/Content Security Policy/i.test(text || '') && (fonts(url) || fonts(text));
    cdp.on(m => {
      if (m.sessionId !== sessionId) return;
      if (m.method === 'Runtime.exceptionThrown') {
        const d = m.params.exceptionDetails;
        problems.push('Exception: ' + (d.exception?.description || d.text));
      } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        problems.push('console.error: ' + m.params.args.map(a => a.value ?? a.description).join(' '));
      } else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !ignorable(m.params.entry)) {
        problems.push('Log: ' + m.params.entry.text);
      }
    });
    await call('Runtime.enable');
    await call('Log.enable');
    await call('Page.enable');
    const loaded = new Promise(resolve => cdp.on(m => { if (m.sessionId === sessionId && m.method === 'Page.loadEventFired') resolve(); }));
    await call('Page.navigate', { url: page });
    await withTimeout(loaded, 60000, 'page load');

    const evaluate = async expression => {
      const r = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error('Smoke step threw: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      return r.result.value;
    };
    const step = async (name, expression, check) => {
      const value = await evaluate(`(async () => { const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
        const click = s => { const e = typeof s === 'string' ? $(s) : s; if (!e) throw new Error('Missing ' + s); e.click(); };
        const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
        const searching = () => $('#resultCard').getAttribute('aria-busy') === 'true';
        const searchDone = async () => { const start = Date.now();
          while (searching()) { if (Date.now() - start > 60000) throw new Error('Search did not finish'); await sleep(20); } };
        ${expression} })()`);
      try { check(value); } catch (error) { throw new Error(`${name}: ${error.message}\nPage values: ${JSON.stringify(value)}`); }
      console.log('ok -', name);
    };

    await step('page loads in standards mode with all caps and no finder search yet', `
      return { mode: document.compatMode, caps: $$('#board .attr').length, badges: $$('#badgeList .brow').length,
        results: $$('#results .res').length, busy: searching(), selected: $('[aria-selected="true"]').id };`,
    v => { assert.equal(v.mode, 'CSS1Compat'); assert.equal(v.caps, 22); assert.ok(v.badges > 0); assert.equal(v.results, 0);
      assert.equal(v.busy, false); assert.equal(v.selected, 'tab-calc'); });

    await step('first finder visit searches in slices without blocking the page', `
      const longTasks = [];
      const observer = new PerformanceObserver(list => longTasks.push(...list.getEntries().map(e => Math.round(e.duration))));
      try { observer.observe({ type: 'longtask' }); } catch {}
      click('#tab-find');
      const started = { busy: searching(), title: $('#resTitle').textContent };
      // Timers keep firing during the search: the page stays responsive.
      let ticks = 0; const timer = setInterval(() => ticks++, 10);
      await searchDone(); clearInterval(timer); observer.disconnect();
      return { started, ticks, longest: Math.max(0, ...longTasks), results: $$('#results .res').length,
        title: $('#resTitle').textContent, open: $('#results button')?.disabled };`,
    v => { assert.equal(v.started.busy, true); assert.match(v.started.title, /Searching 45,000 builds/);
      assert.ok(v.ticks >= 1, 'timers should run during the search'); assert.ok(v.longest < 250, 'no long main-thread block');
      assert.equal(v.results, 15); assert.match(v.title, /of 45,000 builds reach every pick/); assert.equal(v.open, false); });

    await step('changing requirements during a search cancels it', `
      click('#run'); const busy = searching();
      $('#fPos').value = 'C'; $('#fPos').dispatchEvent(new Event('change'));
      const cancelled = { busy: searching(), title: $('#resTitle').textContent, state: $('#searchState').textContent };
      await sleep(100); const stillQuiet = !searching() && $$('#results .res').length === 0;
      click('#run'); await searchDone();
      const after = { title: $('#resTitle').textContent, results: $$('#results .res').length, state: $('#searchState').textContent };
      $('#fPos').value = 'ALL'; $('#fPos').dispatchEvent(new Event('change')); click('#run'); await searchDone();
      click('#tab-calc');
      return { busy, cancelled, stillQuiet, after };`,
    v => { assert.equal(v.busy, true); assert.equal(v.cancelled.busy, false); assert.match(v.cancelled.title, /changed during the search/);
      assert.equal(v.cancelled.state, 'Requirements changed—search again.'); assert.ok(v.stillQuiet, 'cancelled search must not render later');
      assert.ok(v.after.results > 0); assert.match(v.after.title, /11,760/, 'Center-only search covers 11,760 builds'); assert.equal(v.after.state, ''); });

    await step('steppers change the build and keep wingspan within height + 5', `
      const before = $('#s1v').textContent; click('#s1r'); const height = $('#s1v').textContent;
      for (let i = 0; i < 8; i++) click('#s2r');
      const wingspan = { disabled: $('#s2r').disabled, saved: JSON.parse(localStorage.getItem('ppc-build')) };
      click('#s0r');
      const result = { before, height, wingspan, position: $('#s0v').textContent, caps: $$('#board .attr').length,
        saved: JSON.parse(localStorage.getItem('ppc-build')), offsets: [] };
      // Cycle through every position (heights clamp at range ends) and back to Shooting Guard.
      for (let i = 0; i < 5; i++) { click('#s0r'); const b = JSON.parse(localStorage.getItem('ppc-build')); result.offsets.push([b.pos, b.H, b.WS - b.H]); }
      return result;`,
    v => { assert.notEqual(v.before, v.height); assert.equal(v.wingspan.disabled, true); assert.equal(v.wingspan.saved.WS - v.wingspan.saved.H, 5);
      assert.equal(v.position, 'Shooting Guard'); assert.equal(v.caps, 22); assert.equal(v.saved.pos, 'SG');
      // Changing position keeps the wingspan's offset from height (PLAN.md E5).
      assert.equal(v.saved.WS - v.saved.H, 5);
      assert.deepEqual(v.offsets.map(([pos, , offset]) => [pos, offset]), [['SF', 5], ['PF', 5], ['C', 5], ['PG', 5], ['SG', 5]]); });

    await step('tabs switch by click and by arrow keys', `
      click('#tab-plan'); const plan = !$('#view-plan').hidden && $('#view-calc').hidden;
      $('#tab-plan').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      const find = $('#tab-find').getAttribute('aria-selected') === 'true' && !$('#view-find').hidden;
      // Steps run Goals (find), Build (calc), Plan; ArrowRight from Plan wraps to Goals.
      $('#tab-find').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      const next = document.activeElement.id;
      $('#tab-calc').dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
      const end = document.activeElement.id;
      $('#tab-plan').dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
      const home = document.activeElement.id;
      click('#tab-calc');
      return { plan, find, next, end, home, order: $$('[role="tab"]').map(t => t.id) };`,
    v => { assert.ok(v.plan); assert.ok(v.find); assert.equal(v.next, 'tab-calc'); assert.equal(v.end, 'tab-plan'); assert.equal(v.home, 'tab-find');
      assert.deepEqual(v.order, ['tab-find', 'tab-calc', 'tab-plan']); });

    await step('optimizer plans only while visible and picks up calculator changes when opened', `
      const hiddenBefore = $('#planProfile').textContent;
      click('#tab-calc'); click('#s1l');
      const hiddenAfter = $('#planProfile').textContent, build = JSON.parse(localStorage.getItem('ppc-build'));
      click('#tab-plan');
      return { hiddenBefore, hiddenAfter, shown: $('#planProfile').textContent, height: build.H };`,
    v => { assert.equal(v.hiddenAfter, v.hiddenBefore, 'hidden optimizer should not re-plan');
      assert.notEqual(v.shown, v.hiddenBefore); assert.ok(v.shown.includes(`${Math.floor(v.height / 12)}'${v.height % 12}`), v.shown); });

    await step('Goals tab names a goal an at-most limit rules out and fixes it', `
      const saved = { picks: { ...picks }, lims: lims.map(l => [...l]) };
      click('#tab-find'); setPicks({ 'Whistle Wizard': 3 }); lims = [['FT', 'max', 75]]; saveLims(); renderLims();
      const shown = { hidden: $('#limClash').hidden, text: $('#limClash').textContent };
      click('#clashFix'); const fixed = { ...picks }, hiddenAfter = $('#limClash').hidden;
      lims = saved.lims; saveLims(); renderLims(); setPicks(saved.picks);
      return { shown, fixed, hiddenAfter };`,
    v => { assert.equal(v.shown.hidden, false); assert.match(v.shown.text, /Whistle Wizard Gold with Free Throw at most 75/);
      assert.match(v.shown.text, /Lower Whistle Wizard to Bronze/); assert.deepEqual(v.fixed, { 'Whistle Wizard': 1 }); assert.equal(v.hiddenAfter, true); });

    await step('Best tiers that fit sets goals the plan meets within the meter', `
      click('#openPlan'); click('#planMax');
      return { goals: Object.keys(picks).length, status: $('#planStatus').textContent, errors: $$('.plan-error').length };`,
    v => { assert.ok(v.goals > 5, String(v.goals)); assert.equal(v.errors, 0); assert.ok(v.status.startsWith(`${v.goals} badge goals met. `), v.status); assert.match(v.status, /badges · [0-9]+ badge points/); });

    await step('optimizer reports the meter cost when the highest tiers do not fit', `
      setPicks(Object.fromEntries(BADGES.map(b => [b.name, tierOf(currentPlanCaps().limits, b)]).filter(([, t]) => t)));
      return { visible: !$('#planOutput').hidden, rows: $$('#planOutput tbody tr').length, status: $('#planStatus').textContent,
        errors: $$('.plan-error').map(e => e.textContent), cuts: $$('#planOutput h3').map(h => h.textContent), items: $$('#planOutput li').length };`,
    v => { assert.ok(v.visible); assert.equal(v.rows, 0); assert.match(v.status, /99 meter/);
      assert.ok(v.cuts.some(t => /fits the meter|save the most/.test(t)), v.cuts.join(' | ')); assert.ok(v.items > 0);
      assert.equal(v.errors.length, 1); assert.match(v.errors[0], /meter cost of at least \d+; the meter fills at about \d+\./); });

    await step('optimizer builds a plan within the meter for a few badge picks', `
      click('#planClear');
      // Each pick redraws the list, so look each badge up again by name.
      for (const name of $$('#planTargets [data-badge]').slice(0, 3).map(row => row.dataset.badge))
        click($$('#planTargets [data-badge]').find(row => row.dataset.badge === name).querySelector('button[data-tier="1"]'));
      const report = { rows: $$('#planOutput tbody tr').length, status: $('#planStatus').textContent, errors: $$('.plan-error').length,
        meter: $('#planOutput').textContent.match(/Predicted meter: (\\d+) \\/ 99 · cost (\\d+) of about (\\d+) for this build/) };
      click('#planClear');
      return report;`,
    v => { assert.equal(v.rows, 22); assert.match(v.status, /3 badge goals met/); assert.equal(v.errors, 0);
      assert.ok(v.meter, 'meter line missing'); assert.ok(Number(v.meter[1]) <= 99); assert.ok(Number(v.meter[2]) <= Number(v.meter[3])); });

    await step('optimizer reports an impossible minimum instead of failing', `
      $('#planFloorAttr').value = 'FT'; click('#planAddFloor');
      const input = $('#plan-floor-FT'); input.value = '99'; input.dispatchEvent(new Event('input', { bubbles: true }));
      $('#planFloorAttr').value = 'FT'; click('#planAddCeiling');
      const max = $('#plan-ceiling-FT'); max.value = '80'; max.dispatchEvent(new Event('input', { bubbles: true }));
      const report = { errors: $$('.plan-error').map(e => e.textContent), status: $('#planStatus').textContent };
      click('[data-remove-floor="FT"]'); click('[data-remove-ceiling="FT"]'); click('#planClear');
      return { ...report, after: $('#planStatus').textContent };`,
    v => { assert.ok(v.errors.some(t => /Free Throw minimum 99 exceeds your maximum 80/.test(t))); assert.match(v.status, /conflict/);
      assert.match(v.after, /Pick badge tiers/); });

    await step('optimizer counts and explains linked ratings', `
      const improve = $('#planImprove'); if (improve.checked) click('#planImprove');
      $('#planFloorAttr').value = 'DD'; click('#planAddFloor');
      const input = $('#plan-floor-DD'); input.value = '60'; input.dispatchEvent(new Event('input', { bubbles: true }));
      const row = [...$$('#planOutput tbody tr')].find(tr => tr.querySelector('th').textContent === 'Vertical');
      const pulled = row && [...row.cells].map(c => c.textContent);
      $('#planFloorAttr').value = 'VE'; click('#planAddCeiling');
      const max = $('#plan-ceiling-VE'); max.value = '30'; max.dispatchEvent(new Event('input', { bubbles: true }));
      const errors = $$('.plan-error').map(e => e.textContent);
      click('[data-remove-floor="DD"]'); click('[data-remove-ceiling="VE"]'); click('#planClear');
      if (!improve.checked) click('#planImprove');
      return { pulled, errors, improve: improve.checked };`,
    v => { assert.ok(v.pulled, 'Vertical row missing'); assert.equal(v.pulled[1], '40'); assert.match(v.pulled.at(-1), /Pulled up by Driving Dunk/);
      assert.ok(v.errors.some(t => /pulls Vertical up to 40; its allowed maximum is 30/.test(t)), v.errors.join(' | '));
      assert.equal(v.improve, true); });

    await step('optimizer ignores an empty limit field and names an invalid one', `
      $('#planFloorAttr').value = 'FT'; click('#planAddFloor');
      const input = $('#plan-floor-FT');
      const type = value => { input.value = value; input.dispatchEvent(new Event('input', { bubbles: true }));
        return { status: $('#planStatus').textContent, errors: $$('.plan-error').map(e => e.textContent),
          rows: $$('#planOutput tbody tr').length, invalid: $('#plan-floor-FT').getAttribute('aria-invalid') }; };
      const result = { empty: type(''), tooHigh: type('100'), fraction: type('70.5'), fixed: type('75') };
      click('[data-remove-floor="FT"]'); click('#planClear');
      return result;`,
    v => { assert.match(v.empty.status, /Free Throw minimum is empty and ignored/); assert.equal(v.empty.rows, 22); assert.equal(v.empty.invalid, 'false');
      for (const bad of [v.tooHigh, v.fraction]) {
        assert.match(bad.status, /Fix the highlighted attribute limits/); assert.equal(bad.invalid, 'true');
        assert.deepEqual(bad.errors, ['Free Throw minimum must be a whole number from 25 to 99.']); }
      assert.equal(v.fixed.invalid, 'false'); assert.equal(v.fixed.rows, 22); assert.match(v.fixed.status, /met/); });

    await step('badge finder searches one position and marks results stale on change', `
      click('#tab-find'); click('#clear');
      $('#fPos').value = 'PG'; $('#fPos').dispatchEvent(new Event('change'));
      click($$('#picker button[aria-label="Corner Spot-Up Gold"]')[0]);
      click('#run'); await searchDone();
      const fresh = { results: $$('#results .res').length, title: $('#resTitle').textContent, open: $('#results button')?.disabled };
      click('#addLim');
      const stale = { message: $('#searchState').textContent, open: $('#results button')?.disabled };
      click('#lims .x');
      return { fresh, stale, restored: $('#results button')?.disabled };`,
    v => { assert.ok(v.fresh.results > 0); assert.match(v.fresh.title, /reach every pick/); assert.equal(v.fresh.open, false);
      assert.match(v.stale.message, /search again/); assert.equal(v.stale.open, true); assert.equal(v.restored, false); });

    await step('badge goals are one list shared by the finder and the optimizer', `
      click('#tab-find'); click('#clear');
      click($$('#picker button[aria-label="Dimer Silver"]')[0]);
      click('#tab-plan');
      const inPlan = $$('#planTargets button[aria-label="Dimer Silver"]')[0].getAttribute('aria-pressed');
      click($$('#planTargets button[aria-label="Glove Bronze"]')[0]);
      click('#tab-find');
      const result = { inPlan, inFinder: $$('#picker button[aria-label="Glove Bronze"]')[0].getAttribute('aria-pressed'),
        summary: $('#pickSummary').textContent, stale: $('#searchState').textContent, saved: JSON.parse(localStorage.getItem('ppc-picks')),
        oldKey: localStorage.getItem('ppc-plan-picks'), importButton: $$('#planImport').length };
      $('#findFilter').value = 'glo'; $('#findFilter').dispatchEvent(new Event('input'));
      result.filtered = $$('#picker .brow').filter(r => !r.hidden).map(r => r.dataset.badge);
      $('#findFilter').value = ''; $('#findFilter').dispatchEvent(new Event('input'));
      click('#clear'); click($$('#picker button[aria-label="Corner Spot-Up Gold"]')[0]); click('#run'); await searchDone();
      return result;`,
    v => { assert.equal(v.inPlan, 'true'); assert.equal(v.inFinder, 'true'); assert.match(v.summary, /2 badges picked/);
      assert.match(v.stale, /search again/); assert.deepEqual(v.saved, { Dimer: 2, Glove: 1 });
      assert.equal(v.oldKey, null); assert.equal(v.importButton, 0); assert.deepEqual(v.filtered, ['Glove']); });

    await step('a result opens straight in the plan, or in the build step with goal progress', `
      const label = $('#results .res .b').textContent; click('#results button[data-open="plan"]');
      const plan = { tab: $('[aria-selected="true"]').id, profile: $('#planProfile').textContent, rows: $$('#planOutput tbody tr').length };
      click('#tab-find'); click('#results button[data-open="calc"]');
      return { label, plan, tab: $('[aria-selected="true"]').id, position: $('#s0v').textContent,
        goals: $('#goalCheck .label').textContent, chips: $$('#goalCheck .chip').map(c => c.textContent) };`,
    v => { assert.equal(v.plan.tab, 'tab-plan'); assert.equal(v.plan.profile, v.label); assert.equal(v.plan.rows, 22);
      assert.equal(v.tab, 'tab-calc'); assert.ok(v.label.startsWith(v.position));
      assert.equal(v.goals, 'Goals: 1 of 1 within these caps'); assert.equal(v.chips.length, 1); assert.match(v.chips[0], /^Corner Spot-Up (Gold|Diamond|Amethyst)/); });

    await step('a share link restores the build and goals, can be undone, and ignores what it cannot read', `
      const wait = () => new Promise(resolve => setTimeout(resolve, 200));
      click('#share'); const url = $('#shareBox input').value, hash = url.split('#')[1], savedBuild = localStorage.getItem('ppc-build');
      click('#clear'); click($('#s3l').disabled ? '#s3r' : '#s3l');
      location.hash = hash; await wait();
      const loaded = { picks: JSON.parse(localStorage.getItem('ppc-picks')), same: localStorage.getItem('ppc-build') === savedBuild,
        note: $('#shareNote span').textContent, shown: !$('#shareNote').hidden, hash: location.hash, tab: $('[aria-selected="true"]').id };
      click('#shareUndo');
      const undone = { picks: JSON.parse(localStorage.getItem('ppc-picks')), same: localStorage.getItem('ppc-build') === savedBuild, shown: !$('#shareNote').hidden };
      const beforeBad = localStorage.getItem('ppc-build');
      location.hash = 'b=XX.1.2.3.None.Normal&g=Retired%20Badge:3,Dimer:2,Glove:9'; await wait();
      const bad = { picks: JSON.parse(localStorage.getItem('ppc-picks')), same: localStorage.getItem('ppc-build') === beforeBad, note: $('#shareNote span').textContent };
      location.hash = hash; await wait(); click('#shareNote [data-close]');
      return { hash, loaded, undone, bad, restored: JSON.parse(localStorage.getItem('ppc-picks')) };`,
    v => { assert.match(v.hash, /^b=[A-Z]+\.\d+\.\d+\.\d+\.\w+\.\w+&g=Corner\+Spot-Up%3A3&min=&max=&tab=calc$/, v.hash);
      assert.deepEqual(v.loaded.picks, { 'Corner Spot-Up': 3 }); assert.ok(v.loaded.same); assert.ok(v.loaded.shown);
      // goals were cleared before opening and there were no limits, so only the build counts as replaced
      assert.match(v.loaded.note, /replaced your build\./); assert.equal(v.loaded.hash, ''); assert.equal(v.loaded.tab, 'tab-calc');
      assert.deepEqual(v.undone.picks, {}); assert.ok(!v.undone.same, 'undo should bring back the edited build'); assert.ok(!v.undone.shown);
      assert.deepEqual(v.bad.picks, { Dimer: 2 }); assert.ok(v.bad.same); assert.doesNotMatch(v.bad.note, /replaced/); // the goals were empty after Undo, so nothing was replaced
      assert.deepEqual(v.restored, { 'Corner Spot-Up': 3 }); });

    await step('badge tiers show by name, and a height and wingspan range narrows the finder', `
      click('#tab-calc');
      const tags = $$('#badgeList .tn').map(t => t.textContent), hint = $('#badgeList .nx')?.textContent;
      click('#tab-find');
      const pick = (id, value) => { $(id).value = value; $(id).dispatchEvent(new Event('change')); };
      pick('#fPos', 'ALL'); pick('#fHlo', '84'); pick('#fHhi', '84'); pick('#fWlo', '86');
      click('#run'); await searchDone();
      const sized = { title: $('#resTitle').textContent, summary: $('#searchSummary').textContent, chips: $$('#results .chip .tn').length,
        labels: $$('#results .res .b').map(b => b.textContent), saved: JSON.parse(localStorage.getItem('ppc-size')) };
      pick('#fHhi', '78'); click('#run'); await searchDone();
      const empty = $('#resTitle').textContent;
      for (const id of ['#fHlo', '#fHhi', '#fWlo']) pick(id, '');
      click('#run'); await searchDone();
      return { tags, hint, sized, empty, dunkControls: $$('#dunkMode, #planDunk, #dunkSummary').length, oldKey: localStorage.getItem('ppc-dunk') };`,
    v => { assert.ok(v.tags.length > 0 && v.tags.every(t => ['Bronze', 'Silver', 'Gold', 'Diamond', 'Amethyst'].includes(t)), v.tags.join());
      assert.match(v.hint, /^(Bronze|Silver|Gold|Diamond|Amethyst) needs|Maxed out/);
      assert.match(v.sized.summary, /Height 7'0–7'0 · Wingspan 7'2 or more/); assert.ok(v.sized.chips > 0);
      assert.ok(v.sized.labels.length > 0 && v.sized.labels.every(l => l.includes("· 7'0 · WS 7'")), v.sized.labels.join(' | '));
      assert.deepEqual(v.sized.saved, { h: [84, 84], ws: [86, null] });
      assert.match(v.empty, /fits that height and wingspan range/);
      assert.equal(v.dunkControls, 0); assert.equal(v.oldKey, null); });

    // Saved settings from an older page version, or hand-edited, must not break the page.
    await evaluate(`(() => { const set = (k, v) => localStorage.setItem('ppc-' + k, typeof v === 'string' ? v : JSON.stringify(v));
      set('build', { pos: 'XX', H: 74, WS: 76, W: 180, A: 'None', B: 'Normal' });
      set('picks', { 'Retired Badge': 3, Glove: 9, Dimer: 2 });
      set('dunk', '"SD"'); set('size', { h: [99, 'x'], ws: [] }); set('plan-safe', 'yes');
      set('lims', [['ZZ', 'min', 80], ['SP', 'min', 80], 'bad', ['SP', 'sideways', 80]]);
      set('plan-floors', { FT: 'abc', XX: 50, PA: null }); set('plan-ceilings', []);
      set('plan-picks', '{not json'); })()`);
    const reloaded = new Promise(resolve => cdp.on(m => { if (m.sessionId === sessionId && m.method === 'Page.loadEventFired') resolve(); }));
    await call('Page.reload');
    await withTimeout(reloaded, 60000, 'page reload');
    await step('corrupted saved settings fall back to defaults instead of breaking the page', `
      click('#tab-plan');
      return { position: $('#s0v').textContent, caps: $$('#board .attr').length, picks: $('#pickSummary').textContent,
        lims: $$('#lims .lim').length, size: ['#fHlo', '#fHhi', '#fWlo', '#fWhi'].map(id => $(id).value), dunk: localStorage.getItem('ppc-dunk'), safe: $('#planSafe').checked,
        floors: $$('#planFloors input').map(i => i.id), ceilings: $$('#planCeilings input').length, status: $('#planStatus').textContent };`,
    v => { assert.equal(v.position, 'Point Guard'); assert.equal(v.caps, 22); assert.equal(v.picks, '1 badge picked: Dimer Silver+');
      assert.equal(v.lims, 1); assert.deepEqual(v.size, ['', '', '', '']); assert.equal(v.dunk, null); assert.equal(v.safe, true);
      assert.deepEqual(v.floors, ['plan-floor-PA']); assert.equal(v.ceilings, 0); assert.match(v.status, /Pass Accuracy minimum is empty/); });

    // The Optimizer's old separate targets join the shared goal list once, at the higher tier.
    await evaluate(`(() => { localStorage.setItem('ppc-picks', JSON.stringify({ Dimer: 2, Glove: 1 }));
      localStorage.setItem('ppc-plan-picks', JSON.stringify({ Glove: 3, 'Aerial Assault': 1 })); })()`);
    const reloadedAgain = new Promise(resolve => cdp.on(m => { if (m.sessionId === sessionId && m.method === 'Page.loadEventFired') resolve(); }));
    await call('Page.reload');
    await withTimeout(reloadedAgain, 60000, 'page reload');
    await step('old optimizer targets merge into the badge goals', `
      return { saved: JSON.parse(localStorage.getItem('ppc-picks')), old: localStorage.getItem('ppc-plan-picks') };`,
    v => { assert.deepEqual(v.saved, { Dimer: 2, Glove: 3, 'Aerial Assault': 1 }); assert.equal(v.old, null); });

    await step('an NBA player search fills in a legal build and explains it until the build is edited', `
      click('#tab-calc'); const input = $('#playerSearch');
      const name = PLAYERS.players.find(r => r[3] === 'C' && r[4] >= 84)[0];
      input.value = name.split(' ').at(-1).toLowerCase(); input.dispatchEvent(new Event('input'));
      const hits = $$('#playerHits .phit').map(b => b.textContent);
      click($$('#playerHits .phit').find(b => b.textContent.startsWith(name)));
      const matched = { text: $('#playerMatch').textContent, notes: $$('#playerAboutNow li').length, cardNotes: $$('#playerMatch li').length, position: $('#s0v').textContent,
        saved: JSON.parse(localStorage.getItem('ppc-build')), hitsLeft: $$('#playerHits .phit').length };
      click('#s3r'); const edited = $('#playerMatch').textContent, editedNotes = $$('#playerAboutNow li').length;
      input.value = 'zzzz nobody'; input.dispatchEvent(new Event('input'));
      return { name, hits, matched, edited, editedNotes, none: $('#playerHits').textContent, source: $('#playerSource').textContent, about: $('#styleAbout').textContent };`,
    v => { assert.ok(v.hits.some(h => h.startsWith(v.name)), v.hits.join(' | ')); assert.ok(v.matched.text.includes(v.name));
      assert.ok(v.matched.notes >= 2); assert.equal(v.matched.cardNotes, 0); assert.equal(v.editedNotes, 0); assert.equal(v.matched.position, 'Center'); assert.equal(v.matched.saved.pos, 'C');
      assert.equal(v.matched.hitsLeft, 0); assert.match(v.edited, /then edited/); assert.match(v.none, /No NBA player matches/);
      assert.match(v.source, /players, 20\d\d-\d\d season/); assert.match(v.about, /A guess from NBA stats/); });

    await step('an empty player search suggests top current players and past stars, and closes on Escape', `
      click('#tab-calc'); const input = $('#playerSearch'); input.value = ''; input.dispatchEvent(new Event('focus'));
      const heads = $$('#playerHits .phead').map(h => h.textContent), names = $$('#playerHits .phit span').map(s => s.textContent),
        scrolls = getComputedStyle($('#playerHits')).overflowY, past = $$('#playerHits .phit').find(b => b.textContent.includes('Retired'));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); const closed = $$('#playerHits .phit').length;
      input.focus(); input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' })); const first = document.activeElement.textContent;
      $('#playerHits').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' })); const second = document.activeElement.textContent;
      $('#playerHits').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' })); $('#playerHits').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
      const back = document.activeElement === input;
      input.dispatchEvent(new Event('focus')); click($$('#playerHits .phit').find(b => b.textContent.includes('Retired')));
      const picked = $('#playerMatch').textContent, left = $$('#playerHits .phit').length;
      input.value = 'kobe bryant'; input.dispatchEvent(new Event('input')); const none = $('#playerHits').textContent;
      return { heads, names, count: names.length, scrolls, closed, first, second, back, none, picked, left };`,
    v => { assert.equal(v.heads[0], 'Top players now'); assert.match(v.heads[1], /^Past stars, 20\d\d-\d\d on$/); assert.ok(v.count > 50, String(v.count)); assert.equal(v.scrolls, 'auto');
      assert.equal(v.closed, 0); assert.ok(v.first.startsWith(v.names[0]) && v.second.startsWith(v.names[1]), v.first + ' / ' + v.second); assert.ok(v.back);
      assert.match(v.none, /first season with tracking stats/); assert.match(v.picked, /Retired/); assert.equal(v.left, 0); });

    await step('a player pick takes the anomaly the style suits, and build options compare nearby builds', `
      click('#tab-calc'); usePlayer(findPlayers('Kevin Durant', 1)[0]);
      const kd = { A: build.A, card: $('#playerMatch').textContent, notes: $('#playerAboutNow').textContent };
      usePlayer(findPlayers('Dwyane Wade', 1)[0]);
      const rows = () => $$('#buildOpts .bopt').map(x => ({ text: x.textContent, cur: x.classList.contains('cur') }));
      const counted = async () => { for (let i = 0; i < 200 && /counting badges/i.test($('#buildOpts').textContent); i++) await new Promise(r => setTimeout(r, 50)); };
      await counted(); const first = rows(), home = { ...build };
      click('#buildOpts [data-osort=close]'); const close = rows();
      click('#buildOpts [data-oall]'); const all = rows();
      click('#buildOpts [data-ouse]'); const used = { ...build }; await counted(); const after = rows(), card = $('#playerMatch').textContent, notes = $('#playerAboutNow').textContent;
      // Closed, the list keeps its count in the summary, stays closed across picks and after a reload.
      const box = $('#buildOptsBox'); click('#buildOptsBox summary'); await new Promise(r => setTimeout(r, 50));
      const closed = { open: box.open, saved: localStorage.getItem('ppc-opt-open'), summary: box.querySelector('summary').textContent };
      usePlayer(findPlayers('Kevin Durant', 1)[0]); closed.after = box.open;
      click('#buildOptsBox summary'); await new Promise(r => setTimeout(r, 50)); await counted(); closed.reopened = rows().length;
      return { kd, first, close, all, home, used, after, closed, saved: localStorage.getItem('ppc-opt-sort'), card, notes };`,
    v => { assert.equal(v.kd.A, 'Shoot'); assert.match(v.kd.card, /Shooting anomaly picked for the playing style/); assert.match(v.kd.notes, /Shooting anomaly picked/);
      assert.ok(v.first.length >= 2 && v.first.length <= 4, String(v.first.length)); assert.ok(v.first.every(r => /\d+ badges · \d+ badge points/.test(r.text)), 'every row counts badges');
      assert.equal(v.first.filter(r => r.cur).length, 1); assert.ok(v.first.some(r => /Dwyane Wade's build/.test(r.text) && r.cur));
      assert.match(v.close[0].text, /Dwyane Wade's build/); assert.equal(v.saved, '"close"'); assert.ok(v.all.length > v.first.length);
      assert.notDeepEqual(v.used, v.home); assert.equal(v.after.length, v.all.length, 'the list holds still after Use');
      assert.ok(v.after.find(r => r.cur && !/Dwyane Wade's build/.test(r.text)), 'the used row is current');
      assert.doesNotMatch(v.card, /then edited/); assert.match(v.notes, /picked from the build options/);
      assert.equal(v.closed.open, false); assert.equal(v.closed.saved, 'false'); assert.match(v.closed.summary, /Build options · \d+ others?$/);
      assert.equal(v.closed.after, false); assert.ok(v.closed.reopened >= 2); });

    await step('a build option counts the badges and badge points the Plan tab gives after Plan with these minimums', `
      const out = [];
      for (const name of ['Kevin Durant', 'Dwyane Wade', 'Nikola Jokic', 'Stephen Curry']) {
        click('#tab-calc'); usePlayer(findPlayers(name, 1)[0]);
        if (!$('#buildOptsBox').open) click('#buildOptsBox summary');
        for (let i = 0; i < 200 && /counting badges/i.test($('#buildOpts').textContent); i++) await new Promise(r => setTimeout(r, 50));
        const row = $('#buildOpts .bopt.cur').textContent.match(/(\\d+) badges · (\\d+) badge points/);
        setPicks({}); click('#stylePlan');
        const tiers = $$('#planTargets button.planned[data-tier]').map(b => +b.dataset.tier).filter(Boolean);
        const shown = $('#planOutput').textContent.match(/(\\d+) badges? · (\\d+) badge points \\(the game's “Points Needed to Max”\\)/);
        out.push({ name, row: row && [+row[1], +row[2]], plan: [tiers.length, gamePoints(tiers)], shown: shown && [+shown[1], +shown[2]] });
      }
      click('#planStyleClear'); click('#tab-calc');
      return out;`,
    v => { for (const r of v) { assert.deepEqual(r.row, r.plan, r.name); assert.deepEqual(r.shown, r.plan, `${r.name} plan output`); } });

    await step('a player outside the game size range gets a one-line note with a Why link', `
      click('#tab-calc'); const tall = PLAYERS.players.reduce((a, r) => r[4] > a[4] ? r : a)[0];
      usePlayer(findPlayers(tall, 1)[0]); const line = $('#playerMatch .padj')?.textContent || '';
      click('#playerWhy'); return { line, open: $('#playerAbout').open };`,
    v => { assert.match(v.line, /Changed to fit the game: height/); assert.ok(v.open); });

    await step('picking a player fits badge goals to the new caps, with an undo', `
      click('#tab-calc');
      // Goals never saved are the page's examples: a player pick clears them without a note.
      picks = { 'Limitless Shooter': 3, 'Quick Handles': 2 }; localStorage.removeItem('ppc-picks');
      usePlayer(findPlayers(PLAYERS.players[0][0], 1)[0]);
      const defaults = { picks: JSON.parse(localStorage.getItem('ppc-picks')), notes: $$('#playerMatch .goalfit').length };
      setPicks({ 'Limitless Shooter': 3, 'Quick Handles': 2 });
      const big = PLAYERS.players.find(r => r[2] === 'C' && r[4] >= 84 && r[5] >= 270)[0], input = $('#playerSearch');
      input.value = big; input.dispatchEvent(new Event('input'));
      click($$('#playerHits .phit').find(b => b.textContent.startsWith(big)));
      const fitted = { note: $('#playerMatch .goalfit')?.textContent || '', picks: JSON.parse(localStorage.getItem('ppc-picks')) };
      click('#goalUndo');
      return { defaults, fitted, undone: JSON.parse(localStorage.getItem('ppc-picks')), noteAfter: $$('#playerMatch .goalfit').length };`,
    v => { assert.deepEqual(v.defaults, { picks: {}, notes: 0 }); assert.match(v.fitted.note, /out of this build's reach/); assert.notDeepEqual(v.fitted.picks, { 'Limitless Shooter': 3, 'Quick Handles': 2 });
      assert.deepEqual(v.undone, { 'Limitless Shooter': 3, 'Quick Handles': 2 }); assert.equal(v.noteAfter, 0); });

    await step('a player playing style can be mixed with another and turned into plan minimums', `
      click('#tab-calc'); const input = $('#playerSearch');
      const styled = PLAYERS.players.filter(r => r[10]), first = styled[0][0], second = styled[1][0];
      input.value = first; input.dispatchEvent(new Event('input'));
      click($$('#playerHits .phit').find(b => b.textContent.startsWith(first)));
      const one = { shown: !$('#styleBox').hidden, rows: $$('#styleMix .srow').length, traits: $$('#styleTraits .attr').length,
        openPlan: $('#openPlan').textContent, all: (click('#styleMore'), $$('#styleTraits .attr').length),
        // each shown minimum is a rating at or under this build's cap, not a percentile
        overCap: $$('#styleTraits .attr:not(.off)').filter(r => +r.querySelector('.v').textContent > +r.querySelector('.d').textContent.replace('/', '')).length };
      const s = $('#styleSearch'); s.value = second; s.dispatchEvent(new Event('input'));
      click($$('#styleHits .phit').find(b => b.textContent.startsWith(second)));
      const shares = $$('#styleMix [data-share]').map(x => x.textContent);
      click('#stylePlan');
      return { one, shares, saved: JSON.parse(localStorage.getItem('ppc-style')), tab: $('[aria-selected="true"]').id,
        floors: $$('#planFloors input').length, styleRows: $$('#planFloors small').filter(x => /style/.test(x.textContent)).length,
        banner: !$('#planStyle').hidden && $('#planStyle span').textContent, openAfter: $('#openPlan').textContent,
        kept: $$('#planOutput .plan-table td.status').map(td => td.textContent).filter(t => /minimum/.test(t)),
        // changing the mix after planning: the banner and the Build tab's button say the plan has the earlier minimums
        changed: (() => { const r = $('#styleMix [data-sw="1"]'); r.value = '100'; r.dispatchEvent(new Event('input', { bubbles: true }));
          const out = { banner: $('#planStyle span').textContent, openPlan: $('#openPlan').textContent };
          r.value = '50'; r.dispatchEvent(new Event('input', { bubbles: true })); return { ...out, back: $('#openPlan').textContent }; })(),
        cleared: (click('#planStyleClear'), { hidden: $('#planStyle').hidden, floors: $$('#planFloors input').length, saved: localStorage.getItem('ppc-plan-style') }) };`,
    v => { assert.ok(v.one.shown); assert.equal(v.one.rows, 1); assert.equal(v.one.traits, 6); assert.equal(v.one.all, 22);
      assert.equal(v.one.openPlan, 'Plan without style minimums'); assert.equal(v.openAfter, 'Next: plan this build');
      assert.deepEqual(v.shares, ['100%', '50%']);
      assert.match(v.changed.banner, /style has changed since/); assert.equal(v.changed.openPlan, 'Plan with earlier style minimums'); assert.equal(v.changed.back, 'Next: plan this build'); assert.equal(v.saved.length, 2); assert.equal(v.tab, 'tab-plan');
      assert.equal(v.one.overCap, 0); assert.ok(v.floors > 0); assert.equal(v.styleRows, v.floors);
      assert.ok(v.kept.length && v.kept.every(t => !/Your minimum/.test(t)), v.kept.join(' | '));
      assert.match(v.banner, /\d+ rating minimums? below come from the playing style of/); assert.ok(v.banner.includes(v.saved[0][0]));
      assert.ok(v.cleared.hidden); assert.equal(v.cleared.floors, 0); assert.equal(v.cleared.saved, 'null'); });

    await step('a share link carries the player and playing style to a first-time visitor', `
      const wait = () => new Promise(resolve => setTimeout(resolve, 200));
      click('#tab-calc'); const name = PLAYERS.players.filter(r => r[10])[3][0]; usePlayer(findPlayers(name, 1)[0]); click('#stylePlan');
      click('#share'); const hash = $('#shareBox input').value.split('#')[1];
      localStorage.clear(); location.hash = hash; await wait();
      const out = { hash, note: $('#shareNote span').textContent, undo: !$('#shareUndo').hidden, banner: !$('#planStyle').hidden && $('#planStyle span').textContent,
        player: $('#playerMatch').textContent, mix: JSON.parse(localStorage.getItem('ppc-style')),
        kept: $$('#planOutput .plan-table td.status').map(td => td.textContent).filter(t => /minimum/.test(t)) };
      click('#shareNote [data-close]'); return { ...out, name };`,
    v => { assert.match(v.hash, /&p=.+&s=.+&ps=.+&sf=/); assert.ok(v.note.includes('started from ' + v.name), v.note); assert.doesNotMatch(v.note, /replaced/); assert.ok(!v.undo);
      assert.ok(v.banner && v.banner.includes(v.name), v.banner); assert.ok(v.player.includes(v.name)); assert.equal(v.mix[0][0], v.name);
      assert.ok(v.kept.some(t => /Style minimum/.test(t)) && !v.kept.some(t => /Your minimum/.test(t)), v.kept.join(' | ')); });

    await step('a goal out of the build reach gets a one-click lower in Plan', `
      click('#tab-calc'); usePlayer(findPlayers(PLAYERS.players.find(r => r[2] === 'C' && r[4] >= 84)[0], 1)[0]);
      setPicks({ 'Limitless Shooter': 5 }); click('#tab-plan');
      const btn = $('#goalLower'), text = btn ? btn.textContent : ''; if (btn) click(btn);
      return { text, after: JSON.parse(localStorage.getItem('ppc-picks')), errors: $$('#planOutput .plan-error').length };`,
    v => { assert.match(v.text, /Limitless Shooter Amethyst → /); assert.ok(!v.after['Limitless Shooter'] || v.after['Limitless Shooter'] < 5); assert.equal(v.errors, 0); });

    await step('editing the build after planning with a style refits the style minimums', `
      click('#tab-calc'); usePlayer(findPlayers(PLAYERS.players.filter(r => r[10])[5][0], 1)[0]); click('#stylePlan');
      const before = JSON.stringify(planStyle.floors);
      click('#tab-calc'); click('#controls [aria-label="Next Anomaly"]'); click('#tab-plan');
      return { before, after: JSON.stringify(planStyle.floors), same: sameBuild(planStyle.build, build), errors: $$('#planOutput .plan-error').map(e => e.textContent), picks: JSON.stringify(picks),
        banner: $('#planStyle span').textContent, open: (click('#tab-calc'), $('#openPlan').textContent) };`,
    v => { assert.ok(v.same); assert.deepEqual(v.errors.filter(e => /minimum/.test(e)), []); assert.match(v.banner, /Refitted to this build/); assert.equal(v.open, 'Next: plan this build'); });

    await step('plans keep Speed, Acceleration and Stamina at the movement baseline unless it is turned off', `
      click('#tab-calc'); usePlayer(findPlayers(PLAYERS.players.find(r => r[2] === 'C' && r[10])[0], 1)[0]);
      click('#stylePlan');
      const row = k => [...$$('#planOutput .plan-table tbody tr')].find(tr => tr.cells[0].textContent === k);
      const read = k => { const r = row(k); return r && { planned: +r.cells[1].textContent, cap: parseInt(r.cells[2].textContent), why: r.cells[r.cells.length - 1].textContent }; };
      const on = { speed: read('Speed'), accel: read('Acceleration'), gap: $('#styleGap').textContent };
      const box = $('#planBaseOn'); box.checked = false; box.dispatchEvent(new Event('change'));
      const off = { speed: read('Speed'), saved: localStorage.getItem('ppc-plan-base') };
      box.checked = true; box.dispatchEvent(new Event('change'));
      return { on, off, back: localStorage.getItem('ppc-plan-base') };`,
    v => { for (const r of [v.on.speed, v.on.accel]) { assert.ok(r.planned >= Math.min(60, r.cap), JSON.stringify(r)); }
      assert.ok([v.on.speed.why, v.on.accel.why].some(w => /Movement baseline/.test(w)), JSON.stringify(v.on));
      assert.match(v.on.gap, /keeps Speed, Acceleration and Stamina at 60\+/);
      assert.equal(v.off.saved, '0'); assert.equal(v.back, '60'); });

    assert.deepEqual(problems, [], 'Page reported errors');
    console.log('Browser smoke test: PASS');
  } catch (error) {
    // The browser's own output often explains a failed start or a crash.
    if (stderr.trim()) console.error('Browser output (last 20 lines):\n' + stderr.trim().split('\n').slice(-20).join('\n'));
    throw error;
  } finally {
    browser.kill();
    await new Promise(resolve => browser.exitCode !== null ? resolve() : browser.once('exit', resolve));
    // Helper processes can still be writing to the profile for a moment after the browser exits.
    // Removing a temporary folder is housekeeping: a failure here is reported but does not fail the test.
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); }
    catch (error) { console.warn(`Could not remove the temporary profile ${profile}: ${error.message}`); }
  }
  if (problems.length) console.error(problems.join('\n'));
}

main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
