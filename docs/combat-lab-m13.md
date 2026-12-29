# Combat Lab M13 · Fortel and attack dice

Use **duel-27** for new comparisons. Previous studies retain their frozen
profiles and effects. An old manual entry stays manual on import. The
[rank matcher](../src/domain/combat-lab/engine/trickRules.ts) verifies the
original wording, action, cooldown, tags and learning requirements. Changing
one of them or adding a stored effect sends that entry back for review.
This update needs no database migration.

[M14](combat-lab-m14.md) corrects the report for the active Fortel bonus
and tests the contribution of Cios W Słaby Punkt without changing these rules.

## Rules confirmed with the owner

The offensive maneuvers accompany a single physical attack, including a shot
or an unarmed strike if the required dice exist. The defender chooses a
legal pool before rolling. Only a strictly positive margin wins. Extra dice
belong to the same hit. Do not spend a second reaction or apply defense again.

| Maneuver | Resolution |
| --- | --- |
| Podstępny Zwrot I–III | Fortel against Fechtunek or Fortel. Winning grants +3/4/5 to current Fortel for the next own turn, even if the shot misses. It affects tests and effects using current Fortel. A lost turn consumes it. Sztuka Zabijania still uses base Fortel for damage. |
| Krwawiący Cios I–III | Win Fortel against Wytrwałość and cause HP loss after barriers. For a loss of H, bleed for min(H, 6), min(H + 2, 8) or min(H + 4, 10) turns. Deal one point of mortal damage at the start of each of the target’s own turns, including lost turns. Keep the longer remaining duration on refresh. |
| Fałszywy Zwód I | A physical immediate reaction, once per fight. Win Fortel against Fortel or Fechtunek and roll one die with grade equal to the margin, capped at k30. A margin of 3 gives one k6. Add the result to general reduction from the current attack through round end. A bypassing attack leaves the points available. |
| Ruch Skrytobójcy I | Before immunity, exchange one ordinary damage die for a die of the chosen weapon with that weapon’s grade, modifiers and critical parameters. Keep the damage pool’s flat bonus once. |
| Podrzynanie I | One existing phantom damage die gains the selected weapon’s critical range and power. Preserve its grade. Do not copy the flat weapon bonus. |
| Cios W Słaby Punkt I | Add one phantom k4 for each die actually removed by immunity. Immunity 3 with one removable die grants one k4. |
| Wszystko na Jedną Kartę I–III | For each weapon, add its previous critical range and 3/5/7 to critical power and set the range to zero. A natural maximum remains eligible. |
| Śmiartelna Precyzja I | The catalog retains this spelling. Test Fortel + Zręczność against one of four pairs, Fortel or Fechtunek plus Siła or Zręczność. Roll the first skill’s die once and include each test modifier once. On a win both weapons use current Fortel including the ordinary bonus, excluding test modifiers, as critical power. |
| Szósty Zmysł I | React to one physical attack with an available damage die. The attacker chooses one damage die before immunity, including a phantom die. Raise it by two grades and apply one additional point of ordinary immunity to this attack. Without a damage die there is no reaction. |

## Reading a comparison

In the profile picker, select the correct attack type and offense. Pool
selectors appear only for a choice between different sources. The attacker
can declare a preferred damage pool against Szósty Zmysł. In the log, follow
the contest, the hit and the later use or expiry of a grant separately.
A granted reduction pool may never be spent. A change to critical parameters
may never produce a critical hit.

In the post-M10 copy, the profiles of **Skrytobójca**, **Zabójca** and
**Assassyn** have ordinary damage dice only. Their Podrzynanie remains
unavailable. The fixture with a phantom die is a separate positive control.
Keep those three cards unchanged. The unassigned first rank of Wszystko na
Jedną Kartę is likewise tested separately from the roster.

## Verification and owner review

The [maneuver study](warrior-maneuver-study.md) measures 14 assigned ranks
in nine families. The extra first rank of Wszystko na Jedną Kartę brings
the recognized total to 15. Of the 22 assignments on four cards, 19 have
at least one observed effect. The other three require a different profile.
Recognition removes 14 of the previous 40 manual ranks from the queue.
It leaves 26 ranks with 28 assignments across 14 cards on this copy.

The version check uses 54 warrior snapshots, each ordered pair of distinct
fighters, seeds 0–3 and a 20-round maximum with value policies. This is a
melee regression panel. The separate maneuver study explicitly selects
ranged and unarmed profiles. All 11,448 recorded duel-26 logs reproduced
their original digests. All 11,448 new logs matched their own replays.
New simulations diverged from the frozen fights in 1,153 logs, first at
Krwawiący Cios (482), Podstępny Zwrot (279), Ruch Skrytobójcy (220) or
Cios W Słaby Punkt (172). The final winner field changed in 73 cases.
A changed outcome can also reflect a different sequence of random draws.

For the local review, open **Projektant** and choose **Odtwórz z pliku**.
Each of the nine synthetic files compares a base profile to a copy with
one new maneuver. Each contains 100 pairs, the same opponent on both sides
and a 12-round cap. Choose the indicated seed and inspect the variant log.

| File number | Seed | What to inspect |
| --- | ---: | --- |
| 01 | 0 | Fortel changes on the following turn and affects a second contest. Compare seed 1. |
| 02 | 0 | Trace a wound to the first bleeding tick. Compare seed 10. |
| 03 | 0 | Compare the reduction roll to the points spent. Compare seed 3. |
| 04 | 0 | Match phantom k4 dice to removed dice. |
| 05 | 0 | Trace the weapon conversion and the retained flat bonus. |
| 06 | 1 | On a synthetic profile with a phantom die, inspect its critical. Compare seed 0. |
| 07 | 1 | Check the natural maximum with a zero critical range. |
| 08 | 9 | Compare the compound contest to critical power on the hit. |
| 09 | 0 | Inspect the raised die and additional removal separately. |

The owner accepted the nine local examples at `06817cb5`, including the
separate control for Podrzynanie. The first difference provides context.
Use **Które zdolności zadziałały?** and the variant’s **Potwierdzony efekt**
to find the relevant event when another decision diverges earlier.

The final technical review reproduced those nine files and the selected
logs after correcting reaction forecasts, critical attribution and the
two-step study control. It also checked 11 earlier Designer files. The
owner decision covers the examples above. It does not set prices or
approve changes to character data.

New Designer comparisons reject a physical pool with dice of grade zero.
An empty pool may still carry a flat bonus. Historical files keep their
original validation and replay rules. The value policy estimates outcomes
from ordinary rolls. Picking a better or worse set of dice can change the
distribution of critical damage. Inspect the actual log for a single hit.

See [M12 and its replay boundary](combat-lab-m12.md) and
[profile selection](warrior-profiles.md).
