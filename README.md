# Practical Builder

An attribute cap calculator and badge finder for the Roblox player builder. Pick a position, height, wingspan, weight, anomaly and body type to see 22 predicted maximum caps and potential badge eligibility. These predictions do not establish an attribute allocation achievable at 99 OVR; confirm that allocation in the game creator. Badge names and thresholds are community-reported, corrected where the game's own badge descriptions or in-game tests differ; most higher tiers are still unverified.

Open `index.html` in any browser. It's a single file with nothing to install. To host it, turn on GitHub Pages for this repo (Settings → Pages → deploy from `main`, root folder).

## Features

- **Calculator:** every position (PG, SG, SF, PF, C) with the game's real limits: height and weight ranges, wingspan from height to height + 5", all five body types, and each position's anomalies.
- **Start from an NBA player:** search current NBA players by name to fill in the nearest legal profile. Height and weight are their NBA.com listings and wingspan comes from the draft combine where they were measured (otherwise a typical +4" is assumed). Everything is clamped to the game's limits, and the page lists every change or guess: the position (when a player is listed as G, F or G-F, it is picked by size, with assists favouring Point Guard), the body type (from weight for height) and the anomaly (left at None). It copies a player's size, not how the game would rate them.
- **Playing style:** after picking a player, their NBA stats score 19 attributes. Each score is a percentile against players matched to the same position (blocks, interior defense, rebounding and strength against the whole league), from stats like 3-point attempts and accuracy, assist %, rebound %, blocks, deflections, contested shots, listed weight, restricted-area and post-up volume. Mix up to four players' styles with weights (for example one player's body with another's defense): players add their strengths rather than being averaged, so a shooter's shooting isn't watered down, and a lower weight keeps a player's strengths but lower. The top-weighted player's style is fitted first and the others' strengths in the meter that's left, so mixing someone in never lowers the main player's minimums. With a style in the plan, the Optimizer's extra badge tiers favour badges on the style's stronger ratings. **Plan with these minimums** turns the blend into Optimizer rating minimums for strengths only (a score of 75 or more): elite traits (90+) aim for the build's cap, lesser strengths lower, and the lesser ones give way first when the predicted meter runs short. Middling traits get no minimum. It's a hand-made mapping, not fitted to the game. Perimeter Defense and Lateral Speed are only hinted at by deflections and contested threes, Strength by weight, weight for height, free throws drawn and rim attempts; Speed, Acceleration and Vertical have no public stat, so they are left to you. Stats come from the last full season (500+ minutes), or the current one for newer players (200+).
- **±1 flag:** marks values that sit on a rounding edge, where the game may show one higher or lower.
- **Badge goals:** the Badge Finder and the Optimizer share one list of badge goals (a minimum tier per badge), saved in the browser. Pick a tier in either tool and the other uses it; both have a search box for badge names. In the Optimizer, tiers above what the profile's caps and your maximums allow are drawn dashed.
- **Badge Finder:** searches every legal build (about 45,000) for your badge goals, optionally within a height and wingspan range. Tiers are shown by name and colour (Bronze, Silver, Gold, Diamond, Amethyst) in every tool.
- **Attribute limits:** in the Badge Finder, add "at least N", "at most N", "highest" or "lowest" for any attribute.
- **Threshold Optimizer:** step 3 (Plan). Reach it from a Badge Finder result (**Plan this build**) or from the Build step (**Next: plan this build**). Choose minimum badge tiers and gameplay ratings (for example Free Throw). The first pass protects those requirements; the second tries to increase total badge tiers while the predicted meter stays within 99 (see the meter model below). AND/OR rules and shared attributes are accounted for. The second pass counts badge tiers, not which badges matter to you, so it can lower a rating you care about to fit several cheap tiers; add a minimum for every rating you need. Turn off **Add extra tiers after the goals** to inspect the minimum plan alone. All 22 ratings, supporting badges, per-attribute meter costs, the predicted meter, rounding options and a copy action are included. Unreachable minimums are reported explicitly. Preferences stay saved in the browser.
- **Movement baseline:** plans keep Speed, Acceleration and Stamina at 60 or more (or the cap, if lower), since a player at 25 barely moves. Your own minimum or a lower maximum on those ratings takes priority. Change the value or turn it off in Plan. It's a judgement call, not a game rule. Style plans count it in their meter budget.
- **Steps:** the tabs follow one workflow: **1 Goals** (badge goals and the Badge Finder), **2 Build** (the calculator, with how far its caps get toward each goal) and **3 Plan** (the Optimizer). Each has its own panel. Switch tabs with Left/Right, Home or End; Tab moves into the selected panel.
- **Share links:** **Share link** copies a link to the current build, badge goals, Optimizer minimums and maximums, and step. Opening it replaces only what the link names, says what it replaced and offers **Undo**; parts it cannot read are skipped. The link is removed from the address afterwards, so reloading keeps your own edits.
- **Search freshness:** results retain a summary of the requirements used. Changing position, height or wingspan range, badge picks or attribute limits marks results outdated and disables the result buttons until you search again or restore those requirements. Attribute limits apply to predicted caps, not allocated ratings.
- **Optimizer attribute limits:** choose an attribute, then **Add minimum** or **Add maximum**. Both passes respect these ratings as hard limits. Equal minimum and maximum values lock an exact rating. Limits persist in the browser; conflicting minimums or badge requirements are reported instead of being silently relaxed. The result shows your maximum separately from the physical cap.

## The formula

The Optimizer prices builds with a meter model fitted to in-game readings of the Player Upgrade meter (the "N / 99" bar). Each rating point costs 1 from 25 to 89 and 3 from 90 up, the same for all 22 attributes, so 89 costs 64, 90 costs 67 and 99 costs 94. How fast the meter fills depends on the build: it shows about `round(−0.3 + total / d)`, never below 25, where `d = 0.0074 × (sum of the build's 22 predicted caps) − 4.02`, plus 1.14 for a PG. A 6'5 SG gets about 9.3 per meter point and a 6'7 Bulky PF about 10.2, so the total that fills the meter ranges from 914 to 1055 on the builds tested, and the game blocks upgrades there. Plans stay within 98.3 × d for the selected profile, at or under every limit seen in the game. On 270 readings from six builds (PG 5'9 and 6'6 Bulky, SG 6'5, SF 6'7, PF 6'7 Bulky, C 6'9 Bulky) and twelve variants of the SG with one setting changed, it is within ±1 every time (241 exact). Wingspan and height move the rate through the caps; weight barely does. Every rating tested moved the meter at the same rate. Five builds left out of the fit were checked afterwards, each within ±1 on every reading and stopped by the game above its plan limit: a C 7'3 (7'8, 310 lb, Normal; 9 of 10 exact, stopped at 929, limit 921), an SF 6'10 (7'3, 260 lb, Normal; 10 of 12, 1009, limit 1005) an SG 6'8 (7'1, 225 lb, Bulky; 13 of 15, 962, limit 957) a PF 6'7 (6'7, 230 lb, Narrow; 12 of 14, 984, limit 981) and the fitted PF with the Shooting anomaly (14 of 15, 969, limit 965). The anomaly changes the rate through the caps like any other setting; that is the only anomaly tested. Each position has at most three builds tested, so the predicted meter is **unverified** on most profiles; check it in the game before relying on a plan near the limit. Data and method are in `research/meter-cost-plan.md`, `research/meter-cost-data.csv`, `research/meter-other-builds.csv` and `research/scripts/meter-build-fit.cjs`. Some ratings are linked in the game: raising one pulls another up to within a fixed gap (Driving Dunk keeps Vertical within 20, Driving Layup keeps Close Shot within 30, Mid-Range Shot keeps Three-Point and Moving Shot within 30 and Free Throw within 45, and so on). The plan applies all 12 measured links, counts the pulled ratings in the cost and marks them in the table; the rules are in `research/rating-links.md`, measured on the PF build and re-checked on the Center and guard ones. The first pass finds the cheapest plan that meets your minimums. The second uses a bounded search to increase the sum of eligible badge tiers within the meter, without reducing required tiers or minimum ratings, then trims ratings to the achieved badge thresholds. It is not a proven global maximum. Run `node research/scripts/check-threshold-planner.cjs` for solver checks, the meter model against every recorded reading, exhaustive small-case comparisons and actual badge/profile cases.

```
FINAL = min(cap, round(base + h·(height − ref height) + w·(wingspan − height − 2)
                      + c·(weight − ref weight) + body offset + anomaly))
```

Each position has its own base row, slopes and anomaly values. The cap is 99, except Interior Defense with the Defense anomaly at PG, which is capped at 70.

| Position | Reference build | Height | Weight |
|---|---|---|---|
| PG | 6'1, WS 6'3, 180 lb | 5'9–6'6 | 160–205 |
| SG | 6'5, WS 6'7, 200 lb | 6'3–6'8 | 180–225 |
| SF | 6'7, WS 6'9, 230 lb | 6'5–6'10 | 200–260 |
| PF | 6'9, WS 6'11, 260 lb | 6'7–7'0 | 230–290 |
| C | 7'0, WS 7'2, 275 lb | 6'9–7'3 | 245–310 |

The model was fitted to 5,110 recorded values below the cap. It reproduces 4,939 of them exactly (96.7%), and nearly all the rest are off by 1. Height, wingspan and weight each change attributes in a straight line on their own. The leftover ±1 errors only appear when several settings change at once. Details are in [`research/formulas.md`](research/formulas.md).

## Repo layout

| Path | What it is |
|---|---|
| `index.html` | The built calculator |
| `src/template.html` | Page source (markup, styles, UI); `build.py` fills in the model, optimizer and calculator |
| `src/calculator.js` | Cap formula, badge table and tier rules |
| `src/model.json` | Fitted coefficients |
| `src/players.json` | Current NBA players' listed size, combine wingspans and style stats (`python -I research/scripts/fetch-players.py src/players.json`, needs network) |
| `src/build.py` | Rebuilds `index.html` (`python src/build.py`) |
| `research/data/` | Recorded attribute values (video reads and one-setting-at-a-time sweeps) |
| `research/scripts/` | Fitting, cross-validation and evaluation scripts (plain Python, no dependencies) |
| `research/formulas.md` | Full write-up of the findings |

To refit the model and rebuild the page:

```
python research/scripts/export-model.py src/model.json research/data/observations.txt research/data/observations-SG.txt research/data/observations-SF-PF-C.txt research/data/observations-sweeps.txt
python src/build.py
```

Badge thresholds come from a community badge sheet, checked against the game's badge descriptions. "/" means either option counts, and "&" means both are needed. Two badges (Alley-Oop Finisher, Traffic Finisher) require "Dunk" without saying which. Either Driving or Standing Dunk counts, whichever is higher. In-game checks found Standing Dunk meeting both with Driving Dunk at 25 (Alley-Oop Bronze and Silver, Traffic Bronze); higher tiers are assumed to work the same way. The earlier setting to restrict this to one dunk was removed. High Flyer did not light with Standing Dunk alone, so its rule uses Driving Dunk. Putback Finisher has separate, lower Standing Dunk thresholds, measured on one build, and its rule lists both. Alley-Oop Bronze also has a lower Standing Dunk value (61). Where the game's own badge descriptions differ from the sheet (Alley-Oop, Traffic, Relentless Finisher, Tunnel Vision, Intimidator and Trampoline), the rules follow the game; tiers the descriptions don't show still come from the sheet. The descriptions are not always right: Dish Out's lists lower Pass Accuracy and a Vertical requirement, but in game it follows the sheet, so its rule does too. The other description-based changes were checked in game on every tier one build could reach (Relentless Finisher all five, Tunnel Vision to Silver, Intimidator to Gold, Trampoline Gold) and match. So do Rebound Chaser, Thief and Gymnast Bronze. The same tests showed Catch & Pop Silver on the Three path also needs 65 Mid-Range, so its rule now says so. See [in-game badge notes](research/ingame-badge-notes.md), which also record badge effect descriptions and the Moving Shot link.

## Independent cap comparison

PBLab contributed 71 distinct recorded profiles (1,562 FINAL ratings), kept separate from model fitting. Run `node research/scripts/check-pblab.cjs --summary` with Node.js 20+ to compare the calculator with them, or omit `--summary` for individual discrepancies. See [provenance, baseline results and limitations](research/pblab-validation.md).
