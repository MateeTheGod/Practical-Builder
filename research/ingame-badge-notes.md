# In-game badge notes from PBLab

Observations made in the live game while building and checking builds with PB Build Lab, November 2026. They complement the community threshold sheet used by the calculator. They are not developer-confirmed, and the game shows no version number.

## Threshold observations

Center, 7'0 / 7'2 / 275, None, Normal, Right (Player Upgrade screen, 2026-11-24). Driving Dunk was 25 and Vertical 71 in every reading.

| Standing Dunk | Strength | Traffic Finisher shown |
| ---: | ---: | --- |
| 87 | 92 | Diamond |
| 95 | 95 | Amethyst |
| 94 | 95 | Diamond |

With Driving Dunk at 25, the Dunk requirement for Traffic Finisher was met by Standing Dunk. Amethyst needed Standing Dunk 95 even with Strength 95, which matches this calculator's `95 Dunk & 94 Strength` rule with **Dunk = Standing Dunk** (or *Whichever is higher*). It contradicts reading the sheet's Strength path as Strength alone. Only Traffic Finisher was checked here; the other Dunk badges are covered below.

### Which dunk each Dunk badge uses

Power Forward, 6'7 / 7'0 / 230, None, Bulky, Right (Player Upgrade screen, 2026-12-06). Vertical 89, every other rating 25 unless listed. Tiers read from the badge icon colours in the Badges panel (bronze, silver, gold, cyan for Diamond, purple for Amethyst).

- Vertical 89 alone: no Finishing badges.
- Driving Dunk 99: Alley-Oop Finisher Amethyst; High Flyer, Putback Finisher and Traffic Finisher Diamond.
- Standing Dunk 88, Driving Dunk 25: Alley-Oop, Putback and Traffic Finisher Diamond; **no High Flyer at all**, though the sheet's Bronze needs only 65 Dunk and 60 Vertical.

Standing Dunk was then lowered one point at a time (Driving Dunk 25):

| Standing Dunk | Alley-Oop | Traffic | Putback |
| ---: | --- | --- | --- |
| 88 | Diamond | Diamond | Diamond |
| 86 | Diamond | Gold | Diamond |
| 85 | Diamond | Gold | Diamond |
| 84 | Diamond | Gold | Gold |
| 83 | Gold | Gold | Gold |
| 80 | Gold | Silver | Gold |
| 77 | Gold | Silver | Gold |
| 76 | Gold | Silver | Silver |
| 75 | Silver | Bronze | Silver |
| 73 | Silver | Bronze | Silver |
| 72 | Silver | Bronze | Bronze (colour hard to tell from gold) |

- **High Flyer uses Driving Dunk only**, as its description says ("dunk range on driving dunk attempts"). Its rule now names Driving Dunk, and the dunk setting does not apply to it.
- **Alley-Oop and Traffic Finisher accept Standing Dunk**, and every tier change above falls exactly on the sheet's Dunk threshold. Driving Dunk also met them. That fits the default (*whichever is higher*); whether the game uses the higher of the two or each separately was not tested with both raised.
- **Putback Finisher accepts Standing Dunk, with its own lower thresholds** (follow-up below).

### Dunk thresholds measured one point at a time

Same build, same day. Each value is the lowest that lit the tier, with the other requirement met; one point less dropped a tier.

| Badge, path | Bronze | Silver | Gold | Diamond | Sheet (Dunk & Vertical) |
| --- | --- | --- | --- | --- | --- |
| Putback, Driving Dunk (Vertical 80) | – | DD 78 | DD 84 | – | 70&70, 78&75, 84&80, 89&88 |
| Putback, Standing Dunk | SD 68 & VE 70 | SD 73 & VE 75 | SD 77 & VE 80 | SD 85 & VE 85 | same |
| Alley-Oop, Standing Dunk | SD 61 (VE 70) | SD 67 (VE 70) | SD 76 | SD 84 | 64&60, 71&67, 76&75, 84&82 |
| Traffic, Standing Dunk | SD 70 (VE 70) | SD 76 | SD 81 | SD 87 | 67&66, 76&73, 81&85, 87&89 |

- Putback's Driving Dunk path follows the sheet and the game's description (Silver 78, Gold 84). Its Standing Dunk path is lower at every tier tested, and Diamond needs only Vertical 85 there. The Standing Dunk path's Amethyst is unknown (Vertical caps at 89 on this build). Rebound 99 did not change Putback.
- The game's own descriptions (screenshots above) give Alley-Oop Silver as **67** Dunk and Traffic Bronze as **70** Dunk. The sheet has 71 and 67; the measured values agree with the game, so the rules now use 67 and 70.
- Alley-Oop Bronze lit at Standing Dunk 61, below the game's stated 64. A later check (below) found Driving Dunk needs 64, so Bronze has a separate Standing Dunk value like Putback.
- Rules now: High Flyer names Driving Dunk; Putback lists a Driving Dunk and a Standing Dunk alternative per tier (Amethyst uses the sheet's 96 & 92 for both); Alley-Oop Bronze lists both dunks (64 Driving, 61 Standing); the rest of Alley-Oop and all of Traffic keep "Dunk", read through the dunk setting.

### Driving Dunk check (same build, 2026-12-06)

Vertical 89, Standing Dunk 25, Driving Dunk raised one point at a time from 60: Alley-Oop Bronze at **64**, High Flyer Bronze at 65, Alley-Oop Silver at **67**, Putback and Traffic Bronze at **70**. All five match the game's own descriptions.

## Game descriptions compared with the badge table

On 2026-12-06 the requirement lines in all 35 description screenshots listed above were compared with `RAW` in `src/calculator.js`. A screenshot shows only some tiers (those up to the player's next one), and only one path where the sheet lists alternatives (Catch & Pop shows Mid-Range only, Perfect Lays and Glove one path each). The dunk tests above agreed with the game's text where the sheet did not, so these were changed to the game's values. A later test showed the text can be wrong too: Dish Out follows the sheet, not its own description (see the tier checks below), so its rule went back to the sheet.

| Badge | Game text | Sheet before |
| --- | --- | --- |
| Relentless Finisher | Layup 65 / 72 / 79 (Diamond 84) with Stamina 74 / 78 / 85 / 91 | Layup 60 / 67 / 75 |
| Tunnel Vision | 66 Three & 59 Mid-Range, 72 & 65, 83 & 72 | Three only: 66, 75, 83 |
| Dish Out | 63 Pass & 40 Vertical, 71 Pass & 45 Vertical | 68, 77 Pass only (kept: the game follows the sheet) |
| Intimidator | 62 Perim D & 40 Speed, 73 & 48, 80 & 57, 90 & 63 | Perim D only: 64, 73, 80, 90 |
| Trampoline | Gold 79 Block & 76 Vertical | Gold 74 Block |

Tiers the screenshots don't show keep the sheet's values (for example Tunnel Vision Diamond and Amethyst have no Mid-Range requirement, which may be too lenient). Every other requirement line shown matched the table. Gymnast's Bronze line is hidden behind a leaf.

### Tier checks in the game (PF 6'7 Bulky test build, 2026-12-06)

One rating raised or lowered a point at a time, all others at 25, reading the badge icon colours on the Player Upgrade screen.

| Badge | Checked | Result |
| --- | --- | --- |
| Rebound Chaser | Rebound, every tier | 59 / 71 / 82 / 90 / 97, as in the sheet |
| Thief | Steal, Bronze to Gold | 61 / 72 / 84, as in the sheet |
| Dish Out | Pass Accuracy, all tiers, Vertical 25 | Lit from **68**, Silver from **77**, Gold 86, Diamond 91: the sheet's values. Vertical is not needed (Gold at Vertical 25), so the description's 63 / 71 and its Vertical lines are wrong |
| Relentless Finisher | Every tier | Bronze from **65** Layup (none at 64 with Stamina 78, where the sheet's 60 would light it), Silver from **72** (Bronze at 71, where the sheet's 67 would give Silver), Gold from **79** with Stamina 85 (Silver at Layup 78 or Stamina 84). Diamond needs both 84 Layup and 91 Stamina (Gold at 83 or 90); Amethyst both 93 and 95 (Diamond at 92 or 94). All five match the description |
| Gymnast | Bronze | 75 Layup & 62 Vertical: not at Vertical 61 or Layup 74 |
| Tunnel Vision | Bronze and Silver | Not lit at 66 Three with Mid-Range 36, so Mid-Range is required (the sheet has Three only). Bronze at 66 Three & **59** Mid-Range (none at 58); Silver at **72** Three & **65** Mid-Range (Bronze at Three 71 or Mid-Range 64), as the description says. Gold (83 Three) is above this build's Three-Point cap of 81 |
| Intimidator | Bronze to Gold | No badge at 64 Perimeter Defense with Speed 25, so Speed is required (the sheet has Perimeter Defense only). Bronze at **62** & **40** Speed (none at Speed 39 or Perimeter Defense 61), Silver at **73** & **48**, Gold at **80** & **57**, each one point under on either rating dropping a tier: the description's values. Diamond (90) is above this build's cap of 82 |
| Trampoline | Silver and Gold | Silver at Block 74 & Vertical 76, where the sheet would give Gold; Gold at **79** Block & **76** Vertical (Silver at Block 78 or Vertical 75), as the description says |
| Catch & Pop | Silver, Three path | Found during the Tunnel Vision test: Silver at 71 Three & 65 Mid-Range, Bronze at 70 Three & 65 Mid-Range and at 72 Three & 64 Mid-Range. So the Three path also needs Mid-Range 65 (the sheet has 71 Three alone). The 76 Mid-Range path and higher tiers are untested. Bronze lit at 63 Three with Mid-Range 34, so a Mid-Range need there, if any, is 34 or less |

Dish Out is the only description found wrong so far. Every other description-based change was confirmed on each tier this build can reach. Tunnel Vision Gold and Intimidator Diamond are above this build's caps.


## Attribute link

On the same build, Moving Shot could not be lowered below **51** (cap 71) while Mid-Range Shot and Three-Point Shot were both 81. Raising Mid-Range or Three-Point raises Moving Shot, so lowering Moving Shot alone does not free points. On 2026-11-03 the default Small Forward showed the same kind of link: raising Three-Point Shot raised Mid-Range, and raising Mid-Range raised Three-Point and Moving Shot. The rule was measured on 2026-12-05: Moving Shot and Three-Point Shot can't go below Mid-Range − 30, and Mid-Range can't go below either of them − 30. See [rating-links.md](rating-links.md).

## Cost note

On that build the player could not afford Strength 92 → 95 until other ratings were lowered. This is consistent with the reported rule that each step from 90 upward costs 3, but it does not verify it.

## Points Needed to Max (2026-12-08)

The badge panel on the Player Upgrade screen shows "Points Needed to Max". It is **not** a badge count. The per-category numbers are the badge counts, and **Other** read 30 on every build and rating set tried, even with no badges at all. The figure behaves like a badge score: each badge's tier adds a fixed amount, and the total is rounded down.

All readings below are on PF 6'11, 7'4, 235 lb, Shooting anomaly, Normal (Kevin Durant's match). On every reading, the game's badge icons showed exactly the badges and tiers the page predicts.

| Ratings (others 25) | Badges (page tiers, confirmed by icon colour) | Figure |
|---|---|---|
| all 25 | none | 0 |
| Free Throw 79 / 84 / 89 / 96 / 99 | Whistle Wizard Bronze / Silver / Gold / Diamond / Amethyst | 0 / 1 / 3 / 6 / 9 |
| Free Throw 79, Rebound 99 | + Rebound Chaser Amethyst | 9 |
| Free Throw 99, Rebound 99 | two Amethysts | 18 |
| + Pass Accuracy 88 | + Dimer Diamond, Dish Out Gold, Quick Pass Diamond | 33 |
| the user's 98/99 Durant build (Close Shot 73, Driving Layup 81, Driving Dunk 55, Standing Dunk 45, Mid-Range 89, Three 88, Moving 83, Free Throw 99, Pass 88, Handle 64, Post Control 78, Interior 46, Perimeter 87, Lateral 68, Steal 45, Block 44, Rebound 25, Stamina 85, Speed 80, Acceleration 77, Strength 71, Vertical 35) | 30 badges: 3 Bronze, 7 Silver, 13 Gold, 6 Diamond, 1 Amethyst | 106 |
| the page's badge-points plan for the same build (2026-12-08): as above but Close Shot 77, Driving Layup 86, Post Control 83, Acceleration 80, Stamina 91, Strength 43 | 27 badges (Finishing 3, Shooting 9, Playmaking 9, Defense 6), meter 98/99, as predicted | 112 (predicted 112) |

From that build, ratings were lowered one at a time: Free Throw 44, Pass 25, Mid-Range 58 and Three 28 → 44; Close Shot 31 → 40; Driving Layup 25 → 33; Ball Handle 25 → 31; Post Control 25 → 25; Perimeter 25 → 7; Lateral 25 → 7; Strength 25 → 5 (Iron Screens Silver); Speed 47 → 0 (Fast Breaker Silver, Hustler Gold).

Tiers count cumulatively: a badge is worth 1 at Bronze, 3 at Silver (1+2), 6 at Gold, 10 at Diamond and 15 at Amethyst, and the game shows 0.6 of the sum, rounded down (0.6, 1.8, 3.6, 6, 9 a badge). That rule fits all 19 readings. It sits inside the ranges a free fit of one value per tier allows (Bronze 0–0.85, Silver 1.70–1.95, Gold 3.50–3.70, Diamond 6.00–6.20, Amethyst 9.00–9.20; `floor`, as plain rounding fits none). A single tier's value can't be read directly, because the game shows the rounded total: a Silver alone shows 1 while two Silvers and a Gold show 7. Plain tier numbers (Bronze 1 … Amethyst 5, scaled) give 91 for the Durant build, not 106. What the 0.6 scales against is unknown. The page shows badge points (`gamePoints`) in the Optimizer plan and the Build options, and ranks Build options by them; `check-calculator.cjs` replays these readings.

## In-game badge descriptions

Effect text paraphrased from the game's badge descriptions on 2026-11-22. A filename is the source screenshot (kept locally, not in this repository); *user-reported* means the effect was described by the player without a screenshot.

| Badge | Effect | Source |
| --- | --- | --- |
| Alley-Oop Finisher | Increases make percentage for a successful alley-oop catch. | `RobloxScreenShot20261122_205046636.png` |
| Gymnast | Boosts difficult layups, including spin, half-spin, hop-step, euro-step, cradle, reverse, and change-shot attempts; also helps beat defenders with gathers. | `RobloxScreenShot20261122_205048416.png` |
| Putback Finisher | Improves the ability to catch the ball on putback attempts. | `RobloxScreenShot20261122_205049649.png` |
| Perfect Lays | Adds a boost for good layup timing, including slightly early, slightly late, or excellent timing. | `RobloxScreenShot20261122_205051032.png` |
| Traffic Finisher | Helps slashers finish contact layups below the rim and helps dunkers complete more contact dunks. | `RobloxScreenShot20261122_205052249.png` |
| Relentless Finisher | Improves contact layups, helps absorb contact while finishing, and reduces energy lost from contact layups. | `RobloxScreenShot20261122_205053682.png` |
| Aerial Assault | Increases the chance of making floaters. | `RobloxScreenShot20261122_205055131.png` |
| High Flyer | Improves dunk range on driving dunk attempts. | `RobloxScreenShot20261122_205056599.png` |
| Fade Artist | Improves the ability to make acrobatic shots. | `RobloxScreenShot20261122_205058584.png` |
| Formless Shooter | Improves difficult off-dribble shots, including hop steps, spins, stepbacks, and pull-ups. | `RobloxScreenShot20261122_205059931.png` |
| Quick Draw | Speeds up the jumpshot when shooting off the catch. | `RobloxScreenShot20261122_205101066.png` |
| Tunnel Vision | Reduces the shot-contest penalty from a closing defender on mid-range and three-point jump shots. | `RobloxScreenShot20261122_205102431.png` |
| Catch & Pop | Boosts the chance of making a jump shot immediately after a catch; briefly boosts outside shooting after receiving a pass. | `RobloxScreenShot20261122_205103867.png` |
| Limitless Shooter | Increases the effective range of standing three-point shots. | `RobloxScreenShot20261122_205105465.png` |
| Relentless Shooter | Reduces the shot percentage penalty when shooting with low stamina. | `RobloxScreenShot20261122_205106931.png` |
| Corner Spot-Up | Boosts shots near the corner, including deep baseline mid-range and three-point shots, off the dribble or off the catch. | `RobloxScreenShot20261122_205108397.png` |
| Mid-Range Maestro | Increases the chance of making mid-range shots. | `RobloxScreenShot20261122_205109898.png` |
| Whistle Wizard | Improves the likelihood of a foul being called. | `RobloxScreenShot20261122_211840402.png` |
| Quick Pass | Speeds up how quickly the ball is released and increases pass velocity. | `RobloxScreenShot20261122_205510955.png` |
| Space Maker | Improves the ability to create separation from a defender with stepback moves and shots. | `RobloxScreenShot20261122_205512437.png` |
| Soul Snatcher | Improves the chance of freezing or dropping a defender with dribble moves. | `RobloxScreenShot20261122_205513938.png` |
| Dimer | Boosts open teammates’ shot percentage after a catch-and-shoot pass in the half court. | `RobloxScreenShot20261122_205515238.png` |
| Quick Handles | Improves the ability to chain dribble moves quickly. | `RobloxScreenShot20261122_205516488.png` |
| Tireless Handles | Reduces energy lost on consecutive dribble moves, helping chain combos faster for longer. | `RobloxScreenShot20261122_205517572.png` |
| Fast Breaker | Improves player speed during the fast break. | `RobloxScreenShot20261122_205518920.png` |
| Dish Out | Improves successful mid-air passes; passing out of a jump shot or layup produces fewer errant passes. | `RobloxScreenShot20261122_205520271.png` |
| Glove | Reduces the chance of being stripped and makes the ball harder to poke free during dribble moves. | `RobloxScreenShot20261122_205521771.png` |
| Intimidator | Makes offensive players miss more often, lowers their success when tightly contested, and boosts shot-defense ratings while closely guarding. | `RobloxScreenShot20261122_205523821.png` |
| Locks | Helps stay in front of perimeter ball handlers, cut off moves, and succeed when bumping or hip-riding them. | `RobloxScreenShot20261122_205525255.png` |
| Hustler | Improves overall speed and loose-ball recovery, and increases defensive speed during fast breaks. | `RobloxScreenShot20261122_205526387.png` |
| Tough Ankles | Reduces the chance of getting crossed over or having ankles broken by dribble moves. | `RobloxScreenShot20261122_205527522.png` |
| Lurker | Improves the ability to get chasedown blocks. | `RobloxScreenShot20261122_205528804.png` |
| Trampoline | Makes the player jump higher. | user-reported |
| Navigator | Improves the ability to navigate through screens effectively on defense. | `RobloxScreenShot20261122_205531420.png` |
| Rim Saver | Improves shot blocking, increases takeover for the blocker and teammates after a block, and unlocks special block animations. | `RobloxScreenShot20261122_205532520.png` |
| Iron Screens | Makes screens more effective, drains more energy from opponents on contact, and makes it harder for defenders to get through or around screens. | `RobloxScreenShot20261122_205533820.png` |
| Rebound Chaser | Improves a player’s ability to chase down rebounds and track down rebounds from farther distances than normal. | `Rebound-Chaser-2026-11-22.png` |
| Thief | Improves the ability to steal the ball from a ball handler, increases steal chances, reduces fouls when attempting strips, and improves successful layup strips. | `Thief-2026-11-22.png` |
| Deep Post Bag | Makes post shots faster. | user-reported |
| Paint King | Increases the chance of strong bumps in the post. | user-reported |
| Post Footwork | Increases the speed of post moves. | `RobloxScreenShot20261122_211538793.png` |
| Post Lockdown | Improves the defender’s ability to defend post moves and increases bumps or pushbacks that stop offensive post moves from succeeding. | `RobloxScreenShot20261122_211610457.png`, `RobloxScreenShot20261122_211502694.png` |
