# Improvement plan

Audit of the repository as of `66fb4f5` (2026-12-05).
Ratings: **Impact** H/M/L (benefit to users or maintainers), **Effort** S (< 1 h), M (a few hours), L (a day or more).

## Progress

- **Done:** batch 1 (A1, D1, D2, E3, V1, plus V2) in PR #1; batch 2 (T1, T2, V3) in PR #2; E5 in PR #3; P1 in PR #4; E1, E2, E4 in PR #6; A3 in PR #7; R1, D6, O1–O3 in PR #8; A2, R2, R3, S1, S2 in PR #9; A4, P2 in PR #10; D3, D4, D5 in PR #11.
- **Found while testing:** E5 (wingspan offset lost on position change), fixed in its own PR.

## Recommended order

1. ~~**Quick fixes that change no behaviour:** A1, D1, D2, E3, V1 (all S).~~ Done.
2. ~~**Safety net before any refactor:** T1, T2, V2, V3. These make later changes verifiable.~~ Done.
3. **The visible performance problem:** ~~P1~~ (done), then P2 if needed.
4. **Robustness and UX:** ~~E5, E1, E2, E4~~ (done), A3 (done: one shared setting, defaulting to either dunk).
5. **Structural cleanup, now covered by tests:** A2, R1, R2, A4.
6. **Docs:** O1, O2, O3 (can be done at any point, in parallel).

## Architecture and module boundaries

| ID | Issue | Impact | Effort |
|---|---|---|---|
| A1 | `src/template.html` has no `<!DOCTYPE html>`/`<html>`/`<head>`/`<body>`, so browsers render it in quirks mode (affects box sizing, table and line-height behaviour). There is also a leftover `<meta name="claude:viewport-fit-sides">`. Add a standard document shell; check the layout afterwards. | M | S |
| A2 | **Done:** The template is a 670-line monolith: CSS, markup, model maths, badge data and three tabs' UI in one `<script>`. The checks reach into it by slicing text between markers (`const NAMES=`, `// ---- badges`, `// ---- state ----`), which breaks on harmless edits. Move `compute()` and the badge table/parser into `src/*.js` files that are inlined by `build.py` like the planner, and export them for Node. | H | M |
| A3 | **Done:** one shared setting, saved as `ppc-dunk`, defaulting to "Either: whichever is higher"; the Calculator shows which is in use. Original finding: Two independent "Dunk means" settings (Finder `dunkMode`, Optimizer `planMode`), each saved separately, can drift apart. Decide whether they should be one setting; if kept separate, label them distinctly. | L | S |
| A4 | **Done (render part):** the optimizer re-plans only while its tab is visible, and a calculator change marks it stale for the next visit. State is still module-level globals. Original note: State is module-level globals mutated from many handlers, and `update()` re-renders every tab (including a full optimizer run) on every stepper click. A small render-on-change split per tab would make the UI easier to reason about. Do only after T2. | M | L |

## Duplicated code

| ID | Issue | Impact | Effort |
|---|---|---|---|
| R1 | **Done:** `research/scripts/common.py`; every script's output is unchanged. Original finding: `ATTR`, `PG_BASE`/`BASE` rows, `HREF`, `WREF` are pasted into about 10 Python scripts and again in the template, and the observation-file parser is re-implemented in each script. Move them into one `research/scripts/common.py`. A wrong copy would silently skew a fit. | M | M |
| R2 | **Done:** Tier evaluation exists three times: `tierOf`/`tierShort` in the template, `planTier` in the template and `tier` inside `ThresholdPlanner.maximize`, each with its own dunk handling. Keep one implementation (after A2). | M | S |
| R3 | **Done:** Dead or unreachable code: `RANGE.oh/ow` equal `h/w`, so the "outside the recorded range" warnings and `allBuilds(…, wide)` never do anything; `ta>t?"might be "+ta:"might be "+ta` has identical branches. Either fill in the real recorded ranges (`model.json` already has `heights`/`weights`) or remove them. | L | S |

## Error handling

| ID | Issue | Impact | Effort |
|---|---|---|---|
| E1 | **Done:** `parseBadges()` checks names, categories, tier count, attributes and thresholds, and throws naming the badge, tier and text; tested in `check-calculator.cjs`. Original finding: A malformed badge string in `RAW` (typo in a number or attribute name) throws on page load (`m` is null) and blanks the whole page; an unknown attribute name becomes `undefined` silently. Validate at parse time with a message naming the badge, and add this to T1. | M | S |
| E2 | **Done:** empty fields are ignored with a note; out-of-range or fractional values are named and highlighted instead of reaching the planner. Original finding: Clearing an Optimizer minimum or maximum field stores `null`, the planner throws "Invalid minimum/maximum", and the user sees the generic "Check your badge targets and attribute limits". Treat an empty field as "not set", or show which field is invalid. | M | S |
| E3 | `export-model.py` (and `fit.py`, `fit-multi.py`, `predict.py`) open data files without an encoding and write output with platform newlines. On Windows this writes CRLF (every line of `model.json` changes on refit) and would misread any BOM or non-ASCII data. Use `encoding="utf-8"` and `newline="\n"` everywhere, as `build.py` already does. | M | S |
| E4 | **Done:** every saved setting is checked on load; unknown badges, attributes and options are dropped, and anything unusable falls back to its default. Original finding: `store.get`/`store.set` swallow all errors, and saved settings are not validated (e.g. a stale `build` with a position that no longer exists). Validate saved values on load and fall back to defaults. | L | S |
| E5 | **Done.** Changing position keeps height and weight relative to the position's reference build, but not wingspan: `build.WS=build.H+(build.WS-build.H)` runs after `build.H` is updated, so it does nothing. PG 6'3 / WS 6'8 becomes SG 6'7 / WS 6'8 (+5 becomes +1). Capture the offset before changing height. Found by the browser smoke test, which now checks the offset across every position. | M | S |

## Security

No secrets, credentials or tokens were found in tracked files. There are no package dependencies, so there are no dependency vulnerabilities.

| ID | Issue | Impact | Effort |
|---|---|---|---|
| S1 | **Done:** Many renders use `innerHTML` with interpolated values. All of them come from constants or the user's own `localStorage`, so the risk is limited to self-inflicted XSS. Escaping, or `textContent` for the few dynamic strings, would remove the class of bug before any shared or URL-based input (e.g. shareable build links) is added. | L | M |
| S2 | **Done:** Google Fonts is loaded from a third party on every visit (sends visitor IP to Google) and the page has no Content-Security-Policy. Consider self-hosting the two fonts or using system fonts, and adding a CSP `<meta>`. Added the CSP (Google Fonts is the only outside source it allows); self-hosting the fonts is still open, since it means downloading the font files into the repo. | L | S |

## Performance

| ID | Issue | Impact | Effort |
|---|---|---|---|
| P1 | **Done:** the search now runs only when the Finder is first opened or Find builds is pressed, in 25 ms slices with progress, and cancels if requirements change mid-search. Page load went from about 906 ms to 85 ms in the desktop browser used for testing. Original finding: `runFinder()` runs on every page load, with "Any position" and two default picks, so it evaluates all 45,000 builds × 40 badges on the main thread. The same loop takes about 3.7 s in Node on this machine; in a browser this freezes the page at startup (to measure there). Don't run the search on load, or run it in a Web Worker / in chunks with progress. | H | S–M |
| P2 | **Done:** `compute()` prepares each position's data once, and the costly tie-break keys (all-badge tiers, estimated count) are worked out only for builds still tied at the top-15 cut, with a test that the ranking equals a full sort. A full 45,000-build search went from about 500 ms to about 190 ms in Node (about 2.5×). Original note: The search loop itself: `compute()` recomputes coverage flags with `Array.includes` for every attribute, `tierShort` allocates arrays via `Math.min(...map)`, and every build computes tiers for all 40 badges even when only the top 15 are shown. Precomputing per-position constants and computing "extra" badges only for the shown results should give a several-fold speedup. | M | M |
| P3 | Every stepper click rebuilds all controls and the badge list, then reruns `maximize` (about 30 ms on the test profile) even when the Optimizer tab is hidden. Fine today; fold into A4. | L | — |

## Test coverage gaps

| ID | Issue | Impact | Effort |
|---|---|---|---|
| T1 | No direct tests for `compute()` (rounding, ±1 edge flags, PG ID/Defense 70 cap, body/anomaly offsets), the `RAW` → `BADGES` parser, or `tierOf` prefix semantics. Add a small Node test file that runs a few fixed profiles with expected values. | H | S |
| T2 | No UI or browser test. A smoke test (load the page, switch tabs, run the Finder, run the Optimizer, no console errors) would catch the class of breakage A1/A2/P1 work could cause. Requires a headless browser (a dev dependency, the first one) or a manual checklist. | M | M |
| V1 | `check-pblab.cjs` never fails on accuracy, so a model regression passes silently. Add an optional threshold (e.g. `--min-exact 1480 --max-error 1`) for use in CI. | M | S |
| V2 | No test that a refit reproduces `src/model.json` (it currently does exactly). Add a script/check that refits into a temp file and compares. | M | S |
| V3 | Python research scripts have no tests; at minimum, the scripts in the README path (`export-model.py`, `eval-model.py`) should be smoke-run by CI. | L | S |

## Developer experience

| ID | Issue | Impact | Effort |
|---|---|---|---|
| D1 | No CI. A GitHub Actions workflow that runs `build.py` and fails on a diff, both Node checks, and the refit comparison (V2) needs no dependencies. | H | S |
| D2 | No `.gitattributes`/`.gitignore`. Add `* text=auto eol=lf` (the repo is LF; `core.autocrlf=true` locally) and move the `observations/` exclusion into `.gitignore` if it should apply to every clone (to confirm). | M | S |
| D3 | **Done:** `package.json` with `build`, `check`, `smoke`, `lint` and `refit` scripts, no dependencies. Original note: No single entry point for commands. A `package.json` with `scripts` (no dependencies), or a `Makefile`, for `build`, `check`, `refit`. | L | S |
| D4 | **Done:** `eslint.config.cjs` with correctness rules only, run by `npm run lint` and in CI through a pinned `npx eslint`, so nothing is installed. Original note: No linter or formatter. The template's compact one-line style would make Prettier churn every line; an ESLint config with correctness rules only (no style rules) is the low-noise option. | L | S |
| D5 | **Done:** CI runs on Node 20 and 22; docs say Node 20+. Original note: Docs say Node 18+; Node 18 has been end-of-life since April 2025. Test on and document Node 20/22. | L | S |
| D6 | **Done.** Several Python files start with a UTF-8 BOM (`export-model.py`, `fit.py`, `predict.py`). Harmless but inconsistent; strip it. | L | S |

## Documentation

| ID | Issue | Impact | Effort |
|---|---|---|---|
| O1 | **Done.** Script docstrings, `formulas.md` and `test-builds.md` refer to `player-builder-*.py` / `player-builder-observations.txt`, which don't exist under those names. Update the names. | M | S |
| O2 | **Done:** a "Current model" section opens `formulas.md`; the PG-only sections are marked history. Original finding: `formulas.md` opens with the early point-guard-only formula (reference 6'0/190 lb, `WS − H`), which differs from the shipped model (per-position reference, `WS − H − 2`), and its "Still ambiguous" section says only PG was recorded. Add a short "current model" summary at the top and mark the older sections as history. | M | S |
| O3 | **Done:** README, `formulas.md` and the page footer say 4,939 of 5,110 (96.7%); `formulas.md` explains `eval-model.py`'s 96.2%. Original finding: Accuracy figures disagree slightly: README says 96–97%, the page footer says 97%, the refit gives 96.65%. Use one figure. Also document which research scripts are current versus historical (see CLAUDE.md "To confirm"). | L | S |
