# W8 · Warrior maneuvers in Combat Lab

Start a **new selection** in `/combat-lab`. Choose a physical melee or ranged
profile and check the selected maneuver in the character preview. Use
*Skryptowana (sekwencja manewrów)* with just *Zapał Wojownika* to isolate
that rule on a character who knows it. Run one duel and open the replay.
With two weapon dice and one damage die left after immunity, look for
*Zapał Wojownika · 3 kości → +3* on a single attack. Compare with a basic
attack on the same profile. The [browser test](../e2e/warrior-roster.spec.ts)
also opens the saved run with a controlled API.

For a second check, try a character with Garda against a melee opponent.
Use the value policy or a script. Follow the parry increase to the next
physical attempt, especially when the defender already acted this round.
The replay shows how much damage the attacker gives up. With Odwet, check
the HP change on the previous wound. A full barrier can prevent eligibility.

## Reviewed rules

One standard physical maneuver accompanies one attack. Shared action slots,
interruptions, defense and cooldowns follow the [round rules](warrior-round.md).
Extra rolls never create another defense window. The accuracy test and magic
are outside these rolls. Use the same rule for physical shots and melee.

| Maneuver | When and how to resolve it |
| --- | --- |
| Odwet I–III | Track HP lost to each opponent after reductions and barrier. A wound unlocks +1/+2/+3 against that opponent. Multiple wounds refresh one opportunity. Declaring the maneuver spends it, even on a miss. A later wound can unlock another use once the cooldown allows it. |
| Garda I–III | React to an attack that allows parrying. Add current Fechtunek including its bonus, excluding the test bonus. Parry lasts through round end. Deduct the captured amount once from the next physical attempt, even in a later round. A miss clears the cost. Magic leaves it pending. Cooldowns are 7/6/5 rounds. |
| Zapał Wojownika I | Add 1 for each retained weapon and damage die actually rolled, including both weapons, phantom dice and additional dice. Count each die once even after rerolls. Weapon focus applies separately to weapon dice. |
| Echo Ciosu I | Before rolling damage choose one eligible die, roll two copies of it and keep the higher face. Other dice retain their normal rolls. |
| Precyzyjny Cios I–IV | After the roll and before defense, use the attacker's over-immediate slot. Reroll up to one damage die at I, one weapon or damage die at II, one of each at III or any two at IV. Always keep the last face, even when lower. Charge the slot and cooldown only for an actual reroll. |

Echo and Precyzyjny Cios can use phantom and additional dice in an eligible
pool. Apply stagger and immunity first. Echo chooses among dice available
before the roll. Advantage or disadvantage selects a candidate blow before
the optional reroll. Recalculate criticals and the *Cios za ciosem* trigger
on the final weapon faces. The conditional die exists only after a double.
[One bonus die](warrior-round.md#complex-rules-and-coverage) covers all qualifying pairs in a blow, even across weapons.

The value and greedy policies estimate immediate damage. Echo maximizes the
expected gain from taking the higher face. Precyzyjny Cios selects only
positive expected improvements by die, including applicable critical damage.
The estimate cannot predict future reactions, skill combinations, cooldown
opportunities or the value of a kill. The value policy uses Garda while
there is no pending cost. The greedy policy ignores defensive utility.
A script requests a maneuver by name. Dice choices remain automatic.

Check two unusual combinations manually. A standalone authored damage
effect does not identify a physical weapon attack. The Lab tracks Garda's
cost on the next weapon attempt. After rerolling a weapon die, the Lab does
not extend that same use of Precyzyjny Cios III or IV to a newly granted
*Cios za ciosem* die. The coverage panel flags these combinations. Neither
case occurs in the trials below.

## Coverage and limits

Use the [offline review](../scripts/README.md#warrior-maneuver-review-w8)
for the proposed Polish descriptions. The [rank table](../src/domain/combat-lab/engine/warriorManeuvers.ts)
matches only the reviewed names, grades, descriptions, activation times and
cooldowns. It leaves authored effects and explicit assessments alone.
Changed wording needs review. The normalized wording and the rule identifier
live in a fresh duel snapshot. Original catalog records and player sheets
remain unchanged. The review does not grant training or check every equipment
requirement.

On the frozen W1 export, 54 warrior-tagged cards had 598 distinct, resolvable
card–rank pairs. Three unresolved references are outside the denominator.
Each card counts once per directly assigned rank. Use a common physical
profile with no claws declaration to compare support across revisions.

| Coverage on that profile | Before W8 | With W8 |
| --- | ---: | ---: |
| Supported rank entries across the full 993-row catalog | 29 | 41 |
| Supported assignments among the 598 pairs | 37 | 163 |
| Assignments requiring manual treatment | 561 | 435 |

11 of the 12 new ranks appeared on 33 cards. Precyzyjny Cios IV had no
direct assignment. Every one of the 54 cards still has at least one manual
rank. These counts measure available rules. They say little about how often
a tactic works in a fight.

A separate check used the base statistics, health, first offense and defense
profiles and W8 maneuvers of those 33 cards. Each had just one offense.
With melee assumed, the value policy against a fixed synthetic basic attacker
used 113 of the 126 new assignments at least once in 32 seeds per card.
The remaining 13 were Odwet III on characters who lost no HP. This check
omits other abilities, equipment decisions and player choices. It cannot
establish prices or overall character balance.

Raising the same opponent's flat damage by 12 and 24 increased the number
of cards that used Odwet III from 9/22 to 16/22 and 19/22 respectively.
In the baseline comparison, removing only Garda from the 26 cards that knew
it increased knockouts of those characters from 162 to 192 in 832 fights.
The cohorts share seeds. Other choices and later random draws can diverge.
A timeout is not a knockout. These results concern one matchup and policy.

## Replay compatibility

W8 introduced `duel-7`. [W9](warrior-tactics.md#replay-compatibility) introduced `duel-8`.
[W10](warrior-equipment.md#replay-compatibility) introduced `duel-9`.
[W11](warrior-rulings.md) introduced `duel-10`.
[W12](warrior-combinations.md) introduced `duel-11`.
[W13](warrior-modes.md) introduced `duel-12`.
[W14](warrior-decisions.md#replay-boundary) introduced `duel-13`.
[W16](warrior-rulings.md#w16-qualification) introduced `duel-14`.
[S1](warrior-stabilization.md) introduced `duel-15`.
[New runs](warrior-profile-study.md#storage-and-replay) use the current rules.
The [replay check](../src/domain/combat-lab/persistence/reproduceFight.ts)
accepts existing `duel-6` snapshots with distinct valid participants and no
warrior rule identifiers. Their old effects stay frozen, including any mistakes.
Older results remain readable as summaries. W6 and W7 studies retain their
original `duel-6` inputs and reject all warrior markers. Compare their complete
output directories by relative path and SHA-256 after any engine change.
