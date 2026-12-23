# W12 · Melee combinations and physical shots

Open **Combat Lab** and start a fresh duel. The [combat chapter](../public/data/rulebook/system-walki.json)
defines the rules at the table. The [register](warrior-rulings.md) records the
decisions that also affect other screens. W12 adds eight families and fourteen
ranks. [Compare the original and proposed text](../scripts/README.md#additional-warrior-maneuver-review-w12)
offline before considering any catalog edit.

## Reproduce a turn

Use an attacker who knows the relevant rank. Check the selected profile, the
two equipment declarations and the attack kind. The scripted strategy takes a
comma-separated list of maneuver names. Run one duel, inspect the first
difference in replay, save and reopen the run. Keep the seed and both profiles
fixed when comparing two choices. A different number of rolls changes later
results even with the same seed.

| Try | Expected resolution | Boundary to check |
| --- | --- | --- |
| Pewny Cios | Once per fight, choose one surviving melee weapon or damage die before rolling. It may be a fist, phantom or extra die. Apply its grade as the minimum after rerolls. Up to and including that grade, only this die loses its critical. | The replay shows the natural face and the adjusted value. A natural pair uses the final rolled faces. No initial choice means no declaration. If a later reaction removes the last die, the cost stands. |
| Ustawiczne Ciosy I–III | Declare both profiles unarmed. Win Walka Wręcz against Walka Wręcz. Add one point per unarmed blow against this target, including the opening blow, for 2, 3 or 4 rounds including this one. | Once per fight. No new bonus on a tie or loss. In W1 no holder had two ranks. For synthetic multi-rank fixtures keep the longer remaining duration without stacking. |
| Finta I–III | Attach to a melee blow. Fortel gets +1, +3 or +5. The defender chooses Fechtunek or Fortel before rolling. Add a positive margin in full. | A tie or loss leaves the blow intact. Cooldown 3. |
| Podstępne Kopnięcie | Before the attacker's own melee blow spend the physical immediate slot. Roll Fortel against the defender's choice of Fechtunek or Fortel. A win adds exactly 2. | Cooldown 4. A prior immediate physical reaction can preclude the kick and the kick can preclude a later reaction. |
| Rozpłatanie I–III | Add one tenth of the entire melee blow, rounded down, after flat adjustments and criticals but before reductions. A total of 29 becomes 31. | The bonus cannot be negative. One use every 5, 4 or 3 rounds. |
| Szczwany Ruch | React once per fight when general reduction can apply, including against a physical shot. Add positive Fortel including its bonus but excluding the test modifier to the remaining general pool through round end. | The pool is spent across hits. No refund of prior expenditure. Damage that bypasses reduction creates no such opportunity. |
| Pewny Strzał | For this physical shot reduce the Precision test die by one grade and add 1 to the test. | Unavailable at k2. The damage pool stays intact. Cooldown 5. |
| Stabilny Strzał | Average two complete Precision tests, rounding up. Compare once against the higher of distance and effective Reflex. | A tie misses. Roll damage only on a hit and only once. Cooldown 5. |

To combine the standard maneuver and immediate kick, enter
`Finta, Podstępne Kopnięcie`. Check two declarations, one reaction window,
two separate contests, one attack and one defense. If a reaction staggers the
attacker first, neither pending contest resolves. The ordinary restricted hit
can still proceed. A nonpositive margin never subtracts damage. A turn spent
standing up still advances the round clock of an existing effect.

## What the simulator chooses

- The Lab chooses among the available dice by expected gain before the roll.
  A die created by a later double is not in that selection. A scripted strategy
  may still use the maneuver when the best available gain is zero or negative.
- The defender chooses the contest statistic with the higher expected total
  before either roll. On equal expected totals the first eligible skill wins.
  A player at the table can choose differently.
- The value strategy estimates the remaining blows for Ustawiczne Ciosy and
  uses the rounded-down tenth of expected profile damage for Rozpłatanie.
  Actual hits use the realized total including criticals. These estimates
  ignore future interruptions and may undervalue a high roll. A strategy may
  spend an immediate action that would have been valuable later.
- The shot strategy compares the exact chance to hit before a new reaction.
  Nagła Zasłona is useful to that test only if raising Reflex can prevent a hit.
  Neither aiming maneuver applies to magical shots. The name of a maneuver
  cannot establish that it is always beneficial.

For example, with k8 + 4 Precision the ordinary shot has 8 possible faces.
Pewny Strzał uses k6 + 5. Stabilny Strzał uses 64 equally likely ordered
pairs. The target number must be exceeded.

| Target number | Ordinary | Pewny Strzał | Stabilny Strzał |
| ---: | ---: | ---: | ---: |
| 5 | 87.50% | 100% | 98.44% |
| 8 | 50% | 50% | 56.25% |
| 11 | 12.50% | 0% | 4.69% |

## W1 coverage and limitations

Of 601 warrior assignments, three unresolved keys remain outside the
denominator. W12 covers 61 different assignments on 36 of the 54 cards across
the tested conditions. Repeating the original W10 comparison uses the same
two weapon dice, no declared claws, Walka Wręcz 5 and Fortel 0. The left column
counts the previous supported assignments. The right column also requires the
new maneuver's declaration conditions to be met. Counts concern assignments,
not distinct cards, observed uses or win rates.

| Profile | Before | W12 | Distinct cards with a newly eligible maneuver |
| --- | ---: | ---: | ---: |
| Armed melee, no shield | 210 | 240 | 19 |
| With shield | 252 | 282 | 19 |
| With shield and heavy armor, protection 10 | 267 | 297 | 19 |
| Same gear against an unarmed opponent | 277 | 307 | 19 |
| Armed melee, no shield, Fortel 5 | 210 | 248 | 20 |
| Both unarmed, Fortel 5 | 205 | 252 | 29 |
| Physical shot, Fortel 5 | 179 | 201 | 15 |

The last three rows are controlled alternatives with their own baselines.
The same assignment can appear in several rows. The card-level follow-up used
32 seeds per holder and scenario, ten rounds at most, the value strategy and
a fixed basic opponent. It compared the reviewed W8–W10 assignments with and
without the W12 additions. Of 36 eligible holders, 31 used at least one new
maneuver across the four scenarios. For all 36 the export lacked a default
offense identifier, so the first profile was used. The declared attack types
and equipment are assumptions. This is a technical check of choices with
partial builds, not evidence for a price change or a complete character model.

## Replay and verification

W12 introduced `duel-11`. [W13](warrior-modes.md) introduced `duel-12`.
[W14](warrior-decisions.md#replay-boundary) introduced `duel-13`.
[W16](warrior-rulings.md#w16-qualification) introduced `duel-14`.
[S1](warrior-stabilization.md) introduced `duel-15`.
[New runs](warrior-profile-study.md#storage-and-replay) use `duel-19`.
Compatible frozen selections from `duel-6`
through `duel-10` retain their rules and reject W12 markers. Rebuild a selection
to apply W12. The sheet still relies on the player's declarations and entered
totals. The Lab cannot infer gear or correct manually included bonuses.

Check [rank recognition](../src/domain/combat-lab/engine/__tests__/warriorManeuvers.test.ts),
[all-rank replays](../src/domain/combat-lab/engine/__tests__/warriorW12.test.ts),
[dice and shots](../src/domain/combat-lab/engine/__tests__/warriorW12Dice.test.ts),
[contests and interruptions](../src/domain/combat-lab/engine/__tests__/warriorW12Contests.test.ts)
and the [browser journey](../e2e/warrior-w12.spec.ts).
