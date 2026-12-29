# Warrior profiles and equal-price duels

Use [the picker](warrior-profiles.md) to review both combatants before
comparing a build. On the [local catalog candidate](catalog-qualification.md)
the largest change in the share of elimination wins came from the attack
selection. Keep current learning prices. Confirm the intended equipment
and the actual use of both maneuvers before revisiting a price.

For a single-maneuver comparison against an omitted-maneuver control, use
the [M13 paired study](warrior-maneuver-study.md).

## What changed

The earlier pass had eight profiles with no eligible maneuver. Seven gained
a physical shot and one gained a shield declaration. Ten other profiles
use the unarmed declaration. The offline study selects these variants.
The interactive picker offers the choices to the player. Two reviewed
crossbow profiles fire immediately, then skip the next own shot after each
attempt, including a miss. Their defenses and reactions remain available.

| Selection on the same 54 sheets | Eligible assignments | Profiles with none | Equal-price pairs |
| --- | ---: | ---: | ---: |
| Historical defaults | 263 | 8 | 91 |
| Reviewed choices, prior set of maneuvers | 288 | 0 | 110 |
| Reviewed choices, expanded set | 373 | 0 | 221 |

The [rank registry](../src/domain/combat-lab/engine/profileRanks.ts)
covers 42 ranks in 20 families. It recognizes the reviewed original and
edited descriptions and checks the rank, tags, timing, costs and
requirements. A changed definition needs review. The extra rules run
on the selected combat snapshot. The database, export, previous rehearsal
and proposed migration remain unchanged. The earlier totals of 58 enabled
stored lists and 47 separately recognized ranks belong to that rehearsal.

Of 42 new ranks, 37 occurred across 27 warriors. They account for the three
open attribute rulings and 34 of the 100 ranks that lacked engine support
on these sheets. The remaining 66 ranks cover 46 families and 103 direct
assignments on 30 cards within that specific backlog. They include
Nieuchwytność I and Instynktowny Atak II. No automatic effect is implied
by a tag or by owning the ability.

## Attribute and defense rules

Read the current value plus its bonus. Exclude the separate test modifier.
Round fractions down, except the cost of Napór. Each attack addition
applies once before defense. An interrupted declaration retains its
round cost. See [melee contests and dice](warrior-melee.md) and
[physical shots](warrior-shots.md).

| Rule | Example and timing |
| --- | --- |
| Długi Naciąg I | Dexterity 5 adds 2 damage to this hit. A value of −1 gives −1. |
| Napór I | Fortitude 5 adds 5 to one melee hit. Reduce total available reduction by 3 from declaration through round end, even on a miss. The implementation floors the cost at zero for negative Fortitude. |
| Surowa Siła I | Strength 5 adds 1 to the melee hit and 1 to general reduction through round end. Strength −1 gives −1 to both. |
| Uderzenie Jastrzębia I | Add the base Fencing value to one melee hit as specified in the description. |
| Siłowa Parada I | Positive Strength adds that much general reduction from the triggering attack through round end. |
| Świadomość Otoczenia I–III | Gain 1 immunity from the triggering attack through round end. |

Equipment requirements on the last two reactions govern learning.
Cios Zawodowca requires fists. Category tags alone impose no weapon
restriction. The [handbook](../public/data/rulebook/system-walki.json)
contains the play examples.

## Results on December 23, 2026

The [matrix](../scripts/warrior-balance/qualifiedMatrix.ts) pairs every
card with each of the other 53, in both seats. Each row uses seeds
190001–190032 with balanced policies and fixed ST 5. There are 2,862
ordered rows and 91,584 fights per column. Each fighter appears in
3,392 fights per column. A win here requires elimination. A lead at the
round limit and a tie both count as unresolved.

| Elimination wins | Defaults, 8 rounds | Reviewed, 8 | Expanded, 8 | Expanded, 16 |
| --- | ---: | ---: | ---: | ---: |
| Strzelec | 32.55% | 48.56% | 49.50% | 49.50% |
| Mistrz Sztuk Walki | 51.47% | 44.34% | 50.50% | 53.30% |
| Pięściarz | 34.99% | 28.80% | 31.84% | 32.05% |
| Kusznik | 20.52% | 19.87% | 19.75% | 19.75% |
| Kusznik Wyborowy | 29.66% | 29.83% | 30.04% | 30.04% |
| **Unresolved fights across the roster** | **5,632** | **4,702** | **4,604** | **1,522** |

Column one uses `duel-17`. Column two uses `duel-18` with the reviewed
profiles and reload timing, excluding the new ranks. Both fighters can
change. Columns three and four enable the new ranks. Expanding the set at
eight rounds changed 2,754 outcome codes, including 1,658 reversals
between elimination winners. Repeating the first seed in every row of
each column reproduced all 11,448 logs.

In the expanded eight-round column the seat A log recorded 46,245 declarations
or reactions across 74 of the 85 added assignments, covering 36 distinct
ranks. This counts use, including failed attempts. It does not measure
damage attributable to a maneuver. The tactical policies use estimates,
including approximations of changes to the dice after a reaction.

**Roztrzał I** had no use in that column or in its eleven price pairs.
For these five users compare k6 + P with k10 + P − 2 where P is the full
Precision test modifier. A hit requires exceeding the effective threshold.
Enumerating every face for thresholds 5–18 verified that the maneuver
improves hit probability only at P + 4 through P + 7. For Łucznik at P = 5,
ST 5 gives 100% versus 80%. ST 9 gives 33.33% versus 40%. The unmodified
opponents in this cohort have Reflex at most 8. This explains why a
scripted check at a higher threshold matters.

As a separate sensitivity check remove only the subject's reload flag
and reuse the expanded eight-round rows. Kusznik rises from 670 to
1,004 eliminations and Kusznik Wyborowy from 1,019 to 1,378 out of 3,392
each. Keep the stated pause when assessing crossbows.

## Price review

The [runner](../scripts/warrior-balance/runQualified.ts) screens all
221 equal-cost pairs on 48 sheets. For each pair keep the first alone,
the second alone, or neither, leaving all other options available.
Use three opponents at positions +1, +7 and +19 with wraparound, both
seats, four subject policies (balanced, aggressive, tacticalDefense and
conserve) against balanced, ST 5 and eight rounds. Learning prices are
labels for matching abilities and never enter a combat roll.

* The screen used seeds 180001–180128, or 3,072 fights per arm and
  2,036,736 in total. Both options saw use in 137 pairs, one in 55 and
  neither in 29. The largest absolute gap was 4.52 percentage points.
* The second pass took the twelve largest absolute gaps with use on both
  sides, at most one per sheet. The repeated screens matched exactly.
  Seeds 181001–181512 added 442,368 fights. No pair passed the
  [review criteria](../scripts/warrior-balance/measure.ts). These require
  a gap of at least ten points in the same direction twice, an interval
  of ±2 seed-block standard errors excluding zero on confirmation, a
  consistent sign across seat, rival and policy groups, use of both
  options and improvement over the control. This is exploratory screening.
  Reused seeds, selected cases and shared cards preclude treating every
  fight as an independent sample or generalizing to human play.
* Dualista's Przebijające Uderzenie II led Garda II by 5.09 points on
  confirmation. The gap was 15.06 against Dzikus Wojownik and zero
  against Szelma. An extra check used all 53 opponents, both seats, the
  same policies and seeds 200001–200128. Across 54,272 fights per arm
  the lead shrank to 0.78 points at eight rounds and 0.32 at sixteen.
  The sheet also lacks the off-hand pool needed by two other maneuvers.

Retain prices. Review missing equipment and entered bonuses, especially
on profiles used in a proposed change. All 54 sheets still lack a recorded
balance talent. The simulator uses k6 with no bonus for that missing input.
Group combat, movement and distance modeling remain outside this study.

## Storage and replay

The results above remain tied to the recorded revision. See the later
[card review](warrior-data.md) and [priority rules](warrior-priority.md).
New selections use [M13 duel rules](combat-lab-m13.md), [M12 duel rules](combat-lab-m12.md), [M11 bestiary maneuvers](combat-lab-bestiary.md), [M6 weapon pairs](warrior-rulings.md#m6-weapon-pairs-and-catalog-rulings), [the M5 spell policy](warrior-rulings.md#m5-action-fields-and-spell-estimates) and the [M4 initiative rules](warrior-rulings.md#m4-initiative). The [replay adapter](../src/domain/combat-lab/persistence/reproduceFight.ts)
retains compatible frozen fights from `duel-6` through `duel-26`, subject
to the [script cursor limitation](warrior-decisions.md#replay-boundary).
[Designer](warrior-designer.md) reads comparisons from `duel-13` through
`duel-27`. A fresh selection is required to apply profile changes.
The study round-trips one ten-seed Designer receipt for each sheet against
the next one, using its first eligible pair or a +2 damage adjustment.
These receipts check reproducibility. The price results come from the
separate three-arm panel.

Use the [private runner instructions](../scripts/README.md#warrior-profile-study)
for the main panel. The recorded engine revision was `647a14c` on Node
26.15.0. The optional crossbow, accuracy and 53-opponent checks above
were run separately. Keep the candidate and results in private storage.
