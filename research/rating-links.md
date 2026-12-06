# Rating links

Some ratings in the Player Upgrade screen are linked: raising one raises another to keep it within a fixed gap. Measured 2026-12-05 on one profile (PF 6'7, wingspan 7'0, 230 lb, no anomaly, Bulky, right-handed), starting from all 25s and raising one rating at a time.

## Rules

Each rule is a floor: the target can't go below the source minus the gap. Raising the source pulls the target up to that floor. The game also refuses to lower the target below it (Three-Point Shot stayed at 40 with Mid-Range Shot at 70).

| Source | Target | Floor |
|---|---|---|
| Mid-Range Shot | Three-Point Shot | MR − 30 |
| Mid-Range Shot | Moving Shot | MR − 30 |
| Mid-Range Shot | Free Throw | MR − 45 |
| Three-Point Shot | Mid-Range Shot | TP − 30 |
| Moving Shot | Mid-Range Shot | MS − 30 |
| Driving Dunk | Vertical | DD − 20 |
| Ball Handle | Stamina | BH − 23 |
| Speed | Acceleration | SP − 30 |
| Speed | Lateral Speed | SP − 30 |
| Acceleration | Speed | AC − 30 |
| Lateral Speed | Speed | LS − 30 |
| Driving Layup | Close Shot | DL − 30 |

The links are one-way where the table says so: Three-Point Shot does not pull Moving Shot or Free Throw, and Lateral Speed does not pull Acceleration.

These ratings pulled nothing when raised alone to their caps: Close Shot, Standing Dunk, Free Throw, Pass Accuracy, Post Control, Interior Defense, Perimeter Defense, Steal, Block, Rebound, Strength, Vertical, Stamina.

## Readings

Each line is one rating raised from 25, with every other rating at 25 unless listed.

| Raised | Pulled |
|---|---|
| MR 83 | TP 53, MS 53, FT 38 |
| MR 75 | TP 45, MS 45, FT 30 |
| MR 70 | TP 40, MS 40, FT 25 |
| TP 81 | MR 51 |
| MS 76 | MR 46 |
| DD 99 | VE 79 |
| DD 60 | VE 40 |
| BH 72 | STA 49 |
| BH 60 | STA 37 |
| SP 81 | AC 51, LS 51 |
| SP 60 | AC 30, LS 30 |
| AC 78 | SP 48 |
| LS 84 | SP 54 |
| DL 97 | CS 67 (2026-12-06) |

Earlier sessions agree: DD 97 → VE 77, LS 82 → SP 52, SP 66 → AC 36 (`meter-cost-plan.md`), and on 2026-11-03 Moving Shot could not go below 51 with Mid-Range and Three-Point at 81 (`ingame-badge-notes.md`).

## Corrections to earlier notes

- The first PF pass listed Driving Layup among the ratings that pulled nothing. On 2026-12-06 Driving Layup pulled Close Shot to DL − 30 on the same PF build (97 → 67) and on an SG 6'8 Bulky (96 → 66, read twice); Close Shot 96 pulled nothing. Either the first pass misread it or the game added the link since; the Optimizer now applies it.

- The Stage 1b note "Stamina 73 pulled Speed to 30" was Lateral Speed 60 pulling Speed to LS − 30 = 30. Stamina pulls nothing.
- `meter-cost-data.csv` row 17 (the second `stage1b-setup` row) records Ball Handle 60 and Lateral Speed 60 with Stamina and Speed at 25. The links make that state impossible: Stamina must have been at least 37 and Speed at least 30. With those values the meter model predicts that row's reading (56) exactly; as recorded it is the model's largest miss (predicted 54.5). The row is left unchanged because the screen values were not re-read; correct it only if the source screenshot confirms.

## Use

The Optimizer applies these rules (`LINKS` and `applyLinks` in `src/threshold-planner.js`): every plan is raised to satisfy them before it is costed, a route whose pulled ratings exceed a cap or your maximum is skipped, and pulled ratings are marked in the plan table. A link can't push a rating past its cap: the game stops the source instead (below), and the planner does the same.

## Second profile

Re-checked on C 6'9, wingspan 7'2, 245 lb, no anomaly, Bulky (2026-12-05): Mid-Range 83 → Three-Point 53, Moving Shot 53, Free Throw 38; Ball Handle 68 → Stamina 45; Speed 73 → Acceleration 43, Lateral Speed 43. Same gaps.

On that build Vertical caps at 73, below Driving Dunk's cap (99) − 20. Driving Dunk stopped at 93 with Vertical at 73, and further presses were refused: **the game limits the source to the target's cap + gap**. Only Centers have such a conflict among the 45,000 legal builds (459 of them, all Driving Dunk → Vertical).

## Guard

Re-checked on PG 5'9, wingspan 5'11, 160 lb, no anomaly, Normal (2026-12-05): Mid-Range 93 → 63/63/48, Ball Handle 99 → Stamina 76, Driving Dunk 65 → Vertical 45, Speed 99 → Acceleration 69, Lateral Speed 69. Same gaps.

**Links chain.** Acceleration 99 pulled Speed to 69, and Speed then pulled Lateral Speed to 39. Three-Point 93 pulled Mid-Range to 63, which pulled Moving Shot to 33; Moving Shot 95 then pulled Mid-Range to 65. `applyLinks` repeats until nothing changes, so it already handles chains.

## Shooting guard

SG 6'8, wingspan 7'1, 225 lb, no anomaly, Bulky (2026-12-06): Driving Layup 96 → Close Shot 66, read twice after a reset. Driving Dunk 68 left Vertical at 83 (already above DD − 20).

## Open

- Small forwards: the other gaps were checked on a PG, a PF and a C, and only the Driving Layup link on an SG.
