// Write the built page's <script> to .lint/page.js so ESLint can check it as one script
// (model, optimizer, calculator core and UI together, so names shared between the files resolve).
// Run from any directory: node research/scripts/extract-page-script.cjs  (npm run lint runs it first)
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (scripts.length !== 1) throw new Error(`Expected one inline <script> in index.html, found ${scripts.length}`);
// Keep line numbers equal to index.html's, so a lint message points at the right line there.
const before = html.slice(0, scripts[0].index + '<script>'.length).split('\n').length - 1;
fs.mkdirSync(path.join(root, '.lint'), { recursive: true });
fs.writeFileSync(path.join(root, '.lint/page.js'), '\n'.repeat(before) + scripts[0][1]);
