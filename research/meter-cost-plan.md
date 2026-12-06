# Plan: estimating the attribute meter cost

Status (2026-12-05): 270 readings in `meter-cost-data.csv` and `meter-other-builds.csv` from six builds (PF, C, PG 5'9, SF, SG, PG 6'6 Bulky) and twelve SG profile variants. Each build fills the meter at its own rate, set by the sum of its 22 caps: `meter = round(−0.3 + Σ cost / d)`, `d = 0.0074 × Σ caps − 4.02` (+1.14 for PG), all 270 within ±1, 241 exact (Stage 5 "Profile test", fit in `research/scripts/meter-build-fit.cjs`). The Optimizer uses it (Stage 6) with a per-build limit of 98.3 × d and the game's rating links (`rating-links.md`). Still to do: check the formula on a build not used in the fit, and on more than one build per position.

## Goal

Build two models that the optimizer can use in place of the current "3 per step from 90" rule:

1. **Caps model:** physical profile → 22 attribute caps. The calculator (`src/model.json`) already has this. This plan checks it against the in-game Final column and fixes any profile where it's off.
2. **Meter model:** set of 22 attribute values → meter reading out of 99. This is the cost model. The meter fills as points are invested and stops upgrades at 99.

The Points Needed to Max figure on the attribute screen is a badge figure and is not used here.

## What we already know

- The Player Upgrade screen has a bottom-right bar labelled 25 to 99 with a reading such as `78 / 99`. This is the meter.
- The meter is `78` with Close Shot 25 and Driving Dunk 99. At Close Shot 96, it's `86`.
- Driving Dunk from 99 down to 25 moved the meter from 78 to 69. Going down freed about 1 meter point per 4 to 7 Driving Dunk points near the top, and about 1 per 10 or more below 80.
- Points Needed to Max stayed at 51 while Close Shot moved from 25 to 91. It is not the meter.
- The planner's cost rule (3 per step from 90, ceiling 99) is user-reported and unverified. Sub-90 costs are treated as free, which is wrong, since the meter moves below 90 too.
- Profile values: the Player Profile's Final column shows the 22 caps for the chosen profile. For the starting profile (PF, 6'7, 7'0, 230 lb, None, Bulky, Right), the calculator matched 16 of 22 exactly and was off by 1 on the other 6.
- Changing Position resets Height, Wing Span, Weight, Anomaly and Body Type to the new position's ranges.

## Controls (what works on the screen)

- **Player Upgrade, left arrow (Driving Dunk row, about x=162):** press-and-release works. A plain click did not register.
- **Player Upgrade, right arrow (about x=240):** plain click works on Close Shot, press-and-release works on Close Shot and Driving Dunk.
- **Holding an arrow** repeats the change at about 25 to 28 points per second. Useful for big moves; too coarse for single points.
- **Player Profile:** left and right clicks mostly work. The Position arrow once did not register, and once changed Position on its own. Verify every change with a zoom before the next.
- Everything can be read with zoom on the value and bar regions. Read after every batch, not after every click.
- **Reliable press (2026-12-05):** the game often misses a cursor jump. Move to a point a few pixels off the target, then onto it, wait about 1 s, then press. A press with no hold between down and up gives exactly one step; holding 0.15 s already gives about 4 steps. NEXT on the Profile screen and CONFIRM on the Upgrade intro dialog need the same move-then-hover.
- The Roblox window can drop out of fullscreen during a session, which moves every row up about 10 px. Take a fresh screenshot if presses stop registering.
- Hold lengths (with the move-then-hover first): 0.18 s ≈ 5 steps, 0.25 s ≈ 7, 0.3 s ≈ 9, 1.2 s ≈ 35 (once 48 on Stamina). Read after every hold; the first press after a pause is sometimes swallowed.
- **RESET** (appears next to NEXT once values change) asks "Are you sure?" and then sets every attribute back to 25, leaving the profile alone. The meter keeps showing the old reading until any arrow is pressed.

## Method

### Stage 1: Meter probe (one attribute, fine steps)

Pick one attribute and take single steps through its top band, reading the meter after each step. Use Driving Dunk, which goes from 25 to 99 on the current build. This gives the exact step pattern for the top band: where the meter moves and by how much.

Output: a table of value → meter for Driving Dunk from 99 down to 90 at single steps.

**Result (2026-12-05), PF 6'7 / 7'0 / 230 / None / Bulky / Right, every other attribute at 25:** the meter read `25 / 99` at every Driving Dunk value from 87 to 99, and at all-25. Rows are in `meter-cost-data.csv`. Findings:

- The meter's floor is 25, not 0, and with everything else at 25 Driving Dunk alone does not move it. Stage 1b (below) explains this: the meter only rises once the total cost passes a threshold.
- **Linked attribute:** raising Driving Dunk pulls Vertical up to Driving Dunk − 20 (97 → 77, 99 → 79). Lowering Driving Dunk leaves Vertical where it is. Restore Vertical separately after any Driving Dunk probe.
- Points Needed to Max went 0 → 9 with Driving Dunk at 97 and above (Finishing badge count 4). It is a badge figure, as noted above.
- The brief's "current build" (Mid-Range 96, Three-Point 96, Ball Handle 75, Speed 86, Acceleration 85, Driving Dunk cap 86) does not fit this profile's caps (Mid-Range 83, Three-Point 81, Ball Handle 72, Speed 81, Acceleration 78, Driving Dunk 99); it was recorded on some other profile. The game had also been reset to PG 6'1 with every attribute at 25.

### Stage 1b: Driving Dunk probe on a 60s build (2026-12-05)

Same profile. Every attribute at 60 except Vertical 79 (so the Driving Dunk link never moves it) and Driving Dunk itself. Rows `stage1b-*` in `meter-cost-data.csv`.

- Setup readings: all skills except Driving Dunk at 60 with physicals at 25 → 56; all at 60 except Driving Dunk and Vertical at 25 → 68; all at 60 except Driving Dunk → 72; Vertical 79 → 73.
- Driving Dunk single steps 99 → 90: 83, 82, 82, 82, 82, 81, 81, 81, 80, 80. The up path (93 → 99) read the same at every value.
- Driving Dunk 85 → 25 in steps of 5: 79, 79, 78, 78, 77, 77, 76, 76, 75, 75, 74, 74, 73. Back at 25 the meter read 73 again, so the path doesn't change the result.
- More links: raising Speed pulled Acceleration up (Speed 66 → Acceleration 36). The Speed 30 seen here was Lateral Speed 60 pulling Speed, not Stamina; see [rating-links.md](rating-links.md).

**Exploratory fit** (scratch, not yet `meter-cost-fit.py`), across all 53 rows:

    cost(v)  = (min(v, 89) − 25) + 3 × max(0, v − 89)     # 1 per point to 89, 3 per point from 90
    meter    = max(25, round(0.96 + Σ cost / 10.39))

49 of 53 rows exact, the other 4 off by 1. Weights of 1, 2, 2.5, 3.5 and 4 per point from 90 fit worse (32, 38, 43, 46 and 45 exact). So the community "3 per step from 90" ratio holds, and points below 90 cost 1 each (they aren't free). The threshold (Σ cost ≈ 250 before the meter leaves 25) explains why Driving Dunk alone (cost 92) didn't move it from all-25. The older reading (Driving Dunk 99 → 25 moved the meter 78 → 69, a cost change of 92) also fits.

Caveats: one profile, one build family (60s), every attribute weighted the same, and nothing held out for validation yet. Stage 2 should vary attributes unevenly, include physicals above 60 and several attributes at 90 or more, and get near the top of the meter, to test equal weights and whether the 99 ceiling is exactly Σ cost ≈ 1019.

### Stage 2: uneven path to the ceiling (2026-12-05)

Same profile, starting from all 25s. One attribute at a time was held up to its cap, with the meter read after each (rows `stage2-path`): FT 99 → 25, RB 99 → 25, PA 92 → 25, STA 99 → 34, CS 96 → 43, DL 97 → 51, DD 99 (Vertical pulled to 79) → 66, ID 89 → 72, SD 88 → 78, PC 87 → 84, ST 85 → 90, LS → 99. Then Free Throw went down from 99 to 89 in single steps (rows `stage2-FT-down`): 98, 98, 98, 97, 97, 97, 96, 96, 96, 96.

- **Pre-registered validation:** the Stage 1b fit predicted these 22 readings before they were taken: 13 exact, **22/22 within ±1**. That meets the Stage 4 acceptance bar. `meter-cost-fit.py --holdout stage2` reproduces it.
- **The ceiling blocks upgrades.** The Lateral Speed hold stopped at 82 (cap 84) once the meter reached 99. The fit puts that configuration at 98.4, so the game counts it as 99 a little early (or rounds up there).
- **The 3× rule holds on another attribute.** Free Throw 99 → 89 freed 30 cost and dropped the meter 3, as predicted.
- **Physicals weigh the same as skills.** A separate physicals weight fits best at 1.0 (0.9 gives 62/75 exact, 1.1 gives 55/75).
- **Links.** Lateral Speed pulled Speed up to 52 (Lateral Speed − 30). Stamina 99 did not pull Speed; the Stage 1b "Stamina pull" was Lateral Speed. The full set of link rules is in [rating-links.md](rating-links.md).
- The game resets to the PG default profile and all 25s after about 20 minutes idle.

**Fit after Stage 2 (75 PF rows, `research/scripts/meter-cost-fit.py`; superseded by the three-build fit in the status line):**

    cost(v) = (min(v, 89) − 25) + 3 × max(0, v − 89)
    meter   = clamp(round(−0.40 + Σ cost / 10.20), 25, 99)

All 75 within ±1, 71 exact. Least squares gives about −0.35 and 10.22; the script then searches near that line for the offset and divisor that put the most rounded readings within 1 ("rounded fit" line). An earlier version of this note quoted the least-squares line as "70 of 75 exact, all within ±1"; rounded, that line actually leaves one reading off by 2. Fitted without the Stage 2 rows, the same search gives 14/22 exact and 22/22 within ±1 on them. The highest total the game accepted was 1009 (meter 99), which the planner uses as its budget.

The link rules and a second profile were measured later; see Stage 5 below and `rating-links.md`.

### Stage 2: Batched configurations (main fit)

Each reading is one configuration: a set of 22 attribute values with one meter reading.

- Start from a known baseline (the starting build, Close Shot 25 and Driving Dunk 99, meter 78).
- Design about 40 configurations. Each moves 5 to 8 attributes to chosen values. Mix bands: low (25 to 69), mid (70 to 84), high (85 to 91), top (92 to 99).
- Move attributes with holds for coarse moves, then single steps to land on the target value. Read the meter after each configuration.
- Record each configuration as one row: 22 values, meter reading, and the caps for the profile in use.

### Stage 3: Model fit

- Model: meter ≈ c0 + Σ_k cost_k(value_k), where cost_k is piecewise-linear with bands (25–69, 70–84, 85–91, 92–95, 96–99). Use shared bands for skills, and test a separate curve for the physicals.
- Fit by least squares on the configuration rows. Each reading is rounded to whole numbers, so treat each residual as ±0.5.
- Check linked attributes. The in-game notes say Mid-Range, Three-Point and Moving Shot move together. Test that pair directly. If a link is real, model it as one term, not three.

### Stage 4: Validation

- Hold back 5 configurations from the fit.
- Predict their meter readings. Accept if each prediction is within ±1.
- If a configuration misses by more than 1, add configurations in that band and refit.

### Stage 5: Caps check

**Done on one Center profile (2026-12-05).** C 6'9, wingspan 7'2, 245 lb, no anomaly, Bulky, right-handed: picked because it is the most extreme of the 459 legal builds (all Centers) where Driving Dunk's cap − 20 exceeds Vertical's cap.

- **Caps:** 21 of 22 match the calculator, counting the three it marks ±1 (Mid-Range 83, Interior Defense 92, Steal 81, all the flagged alternative). Standing Dunk reads 97 where the calculator predicts 96 without a ±1 flag. Not added to the training data.
- **Link past a cap:** Driving Dunk stopped at 93 with Vertical at its cap of 73 (73 + 20), and single presses were refused. The game limits the source, which is what the planner already assumed.
- **Links:** Mid-Range 83 → Three-Point 53, Moving Shot 53, Free Throw 38; Ball Handle 68 → Stamina 45; Speed 73 → Acceleration 43, Lateral Speed 43. Same gaps as on the PF build.
- **Meter** (rows `stage5-C-path`, `stage5-C-ST-down`): ratings raised one at a time to their caps (39, 47, 55, 64, 71, 80, 87, 93, 99), then Steal lowered one point at a time from 79. Fitted only on the PF rows, the model predicted all 26 within ±1, 22 exact. Refitting on all 101 rows keeps the same constants (93 exact, all within ±1).
- **Ceiling differs a little.** Here the meter showed 99 at a total of 1006 and refused any further point; the PF build showed 98 at 1006 and accepted 1009. At 996 to 998 this build reads 98 where the PF build read 97 at 997. So the meter is not exactly the same function of total cost on both builds, but stays within ±1. The budget became 1006 after this check, then 994 after the guard.

**Guard (2026-12-05).** PG 5'9, wingspan 5'11, 160 lb, no anomaly, Normal body, right-handed.

- **Caps:** all 22 match the calculator (Driving Layup 83 and Lateral Speed 99 through the ±1 flag).
- **Links:** same gaps, and they chain: Acceleration 99 pulled Speed to 69, which pulled Lateral Speed to 39; Three-Point 93 pulled Mid-Range to 63, which pulled Moving Shot to 33.
- **Meter** (rows `stage5-PG-*`): the PF/C constants (−0.40, 10.20) predicted 17 of 19 within ±1; two were off by 2 (Standing Dunk 36 read 97 for a predicted 95.1). The guard reads about 1 high through the middle and up to 2 near the top. It hit 99 and refused any further point at a total of **994**.
- **Each build has its own line.** Fitted separately, every build is exact or nearly so: PF −0.29 + Σ/10.22 (55 of 56 between floor and ceiling), C −0.78 + Σ/10.13 (25/25), PG −0.73 + Σ/10.01 (18/18). The divisor is not proportional to the build's total cap cost (PG 1404, PF 1490, C 1523) or summed caps (1206, 1374, 1365), so it can't be predicted for other builds yet. A shared fit, −0.80 + Σ/10.11, kept all 120 readings within ±1 (74 exact). The budget is 994, the lowest ceiling seen.

**Small forward (2026-12-05).** SF 6'7, wingspan 6'9, 230 lb, no anomaly, Normal (the SF reference build).

- **Caps:** all 22 match the calculator.
- **Meter** (rows `stage5-SF-carry`, `stage5-SF-path`): switching profile keeps the ratings, clamped to the new caps, so the SG's ceiling ratings were read on the SF: **89** at a total of 905, where the SG had shown 98 for nearly the same ratings. Then Standing Dunk, Interior Defense, Block and Rebound were raised to the ceiling, reading every 1 to 5 points. All 35 readings are within ±1 of the shared line (it reads up to 1.3 high near the top). The meter showed 99 at a total of **996** and refused Rebound 84.
- Refitting on PF, C, PG and SF together gives `−0.90 + Σ/10.10` (84 of 155 exact, all within ±1), which the planner now uses. A PF reading taken while restoring the build (89 at 917, row `stage5-PF-carry`) also fits.

**Other builds (2026-12-05).** Two builds read far from that line. Their rows are kept apart in `meter-other-builds.csv`, so the planner check doesn't require them within ±1.

- **SG 6'5, wingspan 6'7, 200 lb, Normal.** Caps: all 22 match. Earlier cost → meter pairs on the way up (full ratings not recorded): 188→25, 251→27, 307→33, 367→39, 429→46, 491→52, 554→59, 602→64, 639→68, 679→73, 715→77, 753→81, 783→84, 863→93, 893→96. Rows `stage5-SG-*` cover 893 to 914. The SG reads about 3 above the shared line at 250, 4 at 500 and 8 to 9 near the top (a slope near 1/9.3). The game refused any raise at a total of **914** while the meter still showed **98**: Driving Dunk 75 + Acceleration 26 and Driving Dunk 74 + Acceleration 27 were both the limit. This is the only build seen to stop below 99.
- **PG 6'6, wingspan 6'11, 205 lb, Bulky** (rows `stage5-PGB-path`). Caps: 20 of 22 match; Interior Defense reads 70 where the calculator predicts 73 without a ±1 flag, and Rebound 63 for 64 (flagged). Not added to the cap data. The meter started at **78** at 838 (shared line 82), then big-man ratings, finishing, Pass Accuracy, Steal, Perimeter Defense and Acceleration were raised. It reads 4 to 5.5 below the shared line throughout and showed 99 at **1055** (Acceleration 35 refused).
- **What it rules out.** The ceiling isn't a fixed share of the build's total cap cost (0.66 to 0.77 across the six builds), and position alone doesn't decide it (the two PGs differ by 61). Same ratings on different builds read 98 (SG), 89 (SF) and, for the PG 6'6 ratings carried to the PF, 89. The first guess was that the meter is an OVR-style weighted average with per-position weights on each attribute, so its rate depends on which ratings were raised. On the PG 6'6 path, Steal raised the meter about 1 per 14 cost and Pass Accuracy about 1 per 9, but rounding to whole points makes single segments unreliable.
- **Planner impact.** The budget stays 994, and the page now says the meter can be up to 9 off on builds outside the four fitted. A 6'5 SG plan near 994 would be refused in the game; a 6'6 Bulky PG could spend about 60 more.
- **Swap test: no per-attribute weights (2026-12-05).** On the SG, four ratings were raised one point at a time and every meter tick noted (rows `stage5-SG-swap`). Free Throw ticked every 9 to 10 points, Interior Defense took 9 from the Free Throw edge, Block ticked at 34 and 43 and Pass Accuracy at 27 and 36. A guard rating, a shooting rating and two big-man ratings cost the same per tick. Against total cost the ticks fall on one line: 288→31, 297→32, 306→33, 315→34 (Block, Pass Accuracy), 325→35, 334→36, 344→37, 353→38 (Free Throw, Interior Defense; the game had restarted between the two sets). All 43 SG readings fit `−0.5 + Σ/9.27` (41 exact, all within ±1), which also gives 98 at the 914 stop. So the meter is still one function of total cost per build, with the same per-point costs; what changes between builds is the divisor (9.27 SG, 10.0 to 10.2 on the four fitted builds) and so the total that reaches 99. The weighted-average guess above is ruled out for these four ratings. The PG 6'6 segments that looked like 14 and 9 per point were rounding.
- **Profile test: the divisor follows the build's caps (2026-12-05).** On the SG, 13 ratings were raised to their caps (total 753, meter 81), then one setting was changed at a time and the meter read again (rows `stage5-SG-profile`). Switching profile clamps ratings to the new caps, and they stay clamped, so the totals drift down (753 → 703); each row records the ratings as read.

  | Change | Total | Meter | Σ caps (predicted) |
  |---|---|---|---|
  | none (6'5, 6'7, 200, Normal) | 753 | 81 | 1799 |
  | Built / Bulky | 750 / 748 | 80 / 79 | 1803 / 1809 |
  | Narrow / Slim | 728 / 728 | 78 / 78 | 1797 / 1801 |
  | height 6'3 | 718 | 78 | 1785 |
  | height 6'8 (wingspan 6'8) | 703 | 74 | 1827 |
  | wingspan 6'5 / 6'8 / 6'10 | 703 | 76 / 75 / 74 | 1790 / 1804 / 1815 |
  | weight 180 / 225 | 703 | 75 / 75 | 1800 / 1801 |

  At the same 703 total, wingspan moved the meter by 2 and height by 1, while weight did nothing. In each case the reading drops as the sum of the build's 22 predicted caps rises (weight trades caps between attributes and leaves the sum almost unchanged). The positions follow the same rule: SF, PF and C sit on the SG's line, and the two PGs share a line about 1.1 higher.

  **Model.** `meter = round(−0.3 + Σ cost / d)`, with `d = 0.0074 × Σ caps − 4.02`, plus 1.14 for PG (between 25 and 99, Σ caps from the calculator). It fits all 270 readings in `meter-cost-data.csv` and `meter-other-builds.csv` within ±1, 240 exactly, including the SG (36 of 44) and the PG 6'6 Bulky (59 of 60) that the shared line missed by up to 9. The ceilings follow too: 98.8 × d gives PF 1008 (seen 1009), C 1003 (1006), SF 996 (996), PG 5'9 999 (994), PG 6'6 1055 (1055) and SG 918 (914, where the game stopped at 98). Caveats: one build per position except PG, the PG term rests on two builds, Σ caps uses predicted caps (a ±1 cap error moves d by 0.007), and the search was a plain grid (`a`, `b`, the PG term and the offset), not a held-out test.
- **Next.** The planner now prices plans this way (Stage 6). Check the prediction on a build not used here (an SF or C of a different size, or an SG with an anomaly).

**Holdout check: C 7'3, wingspan 7'8, 310 lb, Normal (2026-12-05).** Chosen because the formula, fitted without it, predicted it fills much faster than the C 6'9 Bulky (d 9.37 vs 10.15) and stops near 921 to 929 instead of 1006. Rows `stage5-C-holdout`.

- **Caps:** 21 of 22 match the calculator (4 through the ±1 flag). Stamina reads **99** where the calculator predicts 97, unflagged. Not added to the cap data.
- **Meter:** ten ratings raised to their caps one at a time, read after each. With the calculator's caps (as the page uses them) 9 of 10 readings are exact and all are within ±1: 282→30, 376→40, 470→50, 564→60, 658→70, 752→80, 846→90 (each predicted 0.1 to 0.3 below the reading, so all rounded right), 928→98 (predicted 98.7, the one miss). The old shared line would have read 3 to 8 low (83 at 846).
- **Ceiling:** Strength stopped at 95 (total 928, meter 98). Steal 26 was then accepted (929, meter 99) and Steal 27 and Strength 96 refused, so the ceiling is **929**. The planner's limit for this build is 921 (924 on the game's caps), under the ceiling.
- With the game's caps (Σ 1814, d 9.40) the readings sit 0.3 lower and 929 rounds to 98 instead of 99; on either set of caps the formula is within ±1.

**Holdout checks: SF 6'10, wingspan 7'3, 260 lb, Normal (2026-12-05) and SG 6'8, wingspan 7'1, 225 lb, Bulky (2026-12-06).** Both left out of the fit and predicted beforehand: the largest SF (d 10.23, limit 1005) and an SG well above the 6'5 tested (d 9.74, limit 957). Rows `stage5-SF-holdout` and `stage5-SG-holdout`.

- **Caps:** SF Block reads **95** where the calculator predicts 97 (flagged 96); SG Steal reads **83** where it predicts 82, unflagged. Everything else matches. Not added to the cap data.
- **SF meter:** 12 readings, 10 exact, all within ±1. 795→78 (predicted 77.4) and the maxed-out 1009→99 (98.3) are the misses.
- **SF ceiling:** Steal stopped at 53 with BUILD MAXED OUT at **1009**. The plan limit is 1005.
- **SG meter:** 15 readings, 13 exact, all within ±1. 349→35 (predicted 35.5) and the maxed-out 962→99 (98.4) are the misses.
- **SG ceiling:** Driving Dunk stopped at 68 at **962**; one more Ball Handle point was refused. The plan limit is 957.
- **New link:** on the SG, raising Driving Layup to 96 pulled Close Shot from 25 to 66, read twice. The PF then showed the same (Driving Layup 97 → Close Shot 67), and Close Shot 96 pulled nothing. See `rating-links.md`.
- Refitting with both builds included leaves the constants unchanged: 273 of 307 readings exact, all within ±1.

**Holdout check: PF 6'7, wingspan 6'7, 230 lb, Narrow (2026-12-06).** The same height and weight as the fitted PF but the shortest wingspan and the narrowest body, so it fills faster: predicted d 9.99 and limit 981, against 10.22 and 1004. Rows `stage5-PF-holdout`.

- **Caps:** Pass Accuracy 92, Perimeter Defense 79, Block 75 and Vertical 92 each read 1 below the calculator; the other 18 match. Not added to the cap data. On the game's caps d would be 9.96.
- **Meter:** 14 readings, 12 exact, all within ±1. 946→95 (predicted 94.4) and the maxed-out 984→99 (98.2) are the misses.
- **Ceiling:** Steal stopped at 63 with BUILD MAXED OUT at **984**; one more Ball Handle point was refused. The plan limit is 981.
- Refitting with it included leaves the constants unchanged: 285 of 321 readings exact, all within ±1.

**Anomaly check: PF 6'7, wingspan 7'0, 230 lb, Bulky, Shooting anomaly (2026-12-06).** The fitted PF build with only the anomaly changed, the first build with an anomaly. The anomaly lowers the predicted cap sum from 1924 to 1871, so the formula predicts d 9.83 and limit 965, against 10.22 and 1004 without it. If the meter ignored the anomaly, readings would follow the plain PF instead. Rows `stage5-anomaly-holdout`.

- **Caps:** Ball Handle reads 70 (predicted 69); Lateral Speed 76, Acceleration 78 and Vertical 88 read 1 below. The other 18 match. Not added to the cap data.
- **Meter:** 15 readings, 14 exact, all within ±1; the miss is the maxed-out 969→99 (predicted 98.3). Ignoring the anomaly (d 10.22) would read 1 to 4 low from 306 up (89 instead of 93 at 912). The meter follows the anomaly through the caps like any other setting.
- **Ceiling:** Strength stopped at 82 with BUILD MAXED OUT at **969**; one more Ball Handle point was refused. The plan limit is 965.
- The first Stamina hold did not register, so Stamina was raised sixth; the rows record the ratings as they were.

**End-to-end plan check: PF 6'7, wingspan 7'0, 230 lb, Bulky (2026-12-06).** The Optimizer's plan for this build with every badge allowed and no minimums (`maximize` over all badges, dunk mode `max`) was entered in the game in full. Row `stage7-plan-check`.

- **Plan:** CS 83, DL 96, DD 89, MR 81, TP 81, MS 70, FT 36 (pulled by MR), PA 91, BH 70, PC 83, PD 81, LS 83, BL 83, SP 80, AC 50 (pulled by SP), STR 81, VE 89, STA 95, the rest 25. Cost 1002 of a limit of 1004; predicted meter 98; 38 badges, 116 tiers.
- **Game:** every rating was accepted at the planned value, the links pulled Free Throw and Acceleration as planned, and the meter read **98**. The badge panel showed 38 badges (Finishing 8, Shooting 9, Playmaking 12, Defense 9). By icon colour the tiers match the plan in each category: Finishing four at 5 and four at 4, Shooting three at 3, five at 2 and one at 1, Playmaking and Defense together four at 4, twelve at 3, three at 2 and two at 1. Tier colours were read as purple 5, cyan 4, gold 3, silver 2, bronze 1, which is the only assignment consistent with the counts.
- Six game caps on this build differ from the calculator by 1 (Close Shot 96, Driving Layup 97, Mid-Range 83 above; Pass Accuracy 92, Acceleration 78, Vertical 89 below). Vertical 89 is the plan's value, so the plan still fit; a plan that needs a predicted cap the game doesn't have would not.
- This checks one plan on one build, and only badge counts and tier colours, not each badge by name.

The original plan:

- For each position, read the Final column for a set of profiles covering the height, wingspan, weight, body type and anomaly ranges.
- Compare against the calculator. Record every attribute that's off by more than 1, and note the profile.
- This replaces a full sweep of all 45,000 profiles: the calculator is the baseline, and the screen check targets the profiles where it's uncertain.

### Stage 6: Planner integration (done, 2026-12-05)

`METER`, `stepCost`, `meterCost` and `meterReading` in `src/threshold-planner.js` hold the model; the Optimizer plans within a total cost of 994 (1009 at first, 1006 after the Center check; constants −0.80/10.11 until the SF readings, now −0.90/10.10) and shows the predicted meter. `check-threshold-planner.cjs` checks every row of `meter-cost-data.csv` stays within ±1 (`meter-other-builds.csv` is kept out of that check). Since the profile test the planner uses `meterFor(caps, position)`: each build's own divisor and a limit of `floor(98.3 × d)` (913 for the 6'5 SG, 994 for the PG 5'9, 1004 for the PF 6'7 Bulky, 1050 for the PG 6'6 Bulky), and the check covers both CSV files, each row on its own build's line. Rating links were added afterwards (`research/rating-links.md`). Physical minimums use the Optimizer's existing attribute limits. The original plan:

- Replace `knownCost` in `src/threshold-planner.js` with the fitted meter model. Remove the "below-90 unpriced" language.
- Replace the 3-per-step rule in `README.md` and the planner's `COST_RULE`.
- Add physical minimums (Speed, Acceleration, Stamina, and any others you choose) as constraints in the planner.
- Keep the research data and fit script in `research/` so the fit can be reproduced.

## Data to record

- Per configuration: the 22 values, the meter reading, the profile (position, height, wingspan, weight, anomaly, body type), and the date.
- Per caps check: the profile and the 22 Final values.

## Risks

- **Rounding:** the meter shows whole numbers, so a single reading can't pin down one point. The fit depends on many configurations.
- **Linked attributes:** links can make a simple sum wrong. Test them directly (Stage 3).
- **UI resets:** changing Position resets the physicals. Re-check the full profile after any Position change.
- **Accidental changes:** record the starting state before each stage and restore it at the end.

## Open questions

- Minimum Speed, Acceleration and Stamina for every build. Needed for Stage 6.
- Does the meter start at 0 when every attribute is 25, or is there a baseline? Stage 2 will show it, but a direct reading would settle it.
- Does Handed change anything? So far it doesn't appear to change caps.

## Deliverables

1. `research/meter-cost-data.csv`: configuration and caps readings.
2. `research/scripts/meter-cost-fit.py` (stdlib only) that fits the model and prints residuals. Done; CI runs it with `--holdout stage2`.
3. An updated `research/meter-cost-plan.md` with the fitted bands and validation results.
4. Planner changes in `src/threshold-planner.js` and `README.md`, in a separate branch and PR.
