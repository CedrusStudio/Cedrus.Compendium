# W7 · When a damage bonus becomes a second hit

**Keep the current stance prices for now.** In this matchup, incorrectly
splitting an ordinary bonus into another hit raised the defender's knockout
win rate from 50.79% to 80.69% when the bonus applied every round. The effect
is large enough to reverse a balance decision before any numbers on a card
change. Review damage delivery first.

## How to check a hit

One physical attack with an ordinary maneuver bonus has one reaction window,
one application of the attacker's stance damage modifier and one source for
resistance. A power attack and its normal supplement also belong together.
Require an explicit exception to model a separate attack. A legacy damage
field or the verb *zadaje* alone cannot establish one. See the [round and
defense rules](warrior-round.md#shared-rules). The sheet records human choices.
Enter the combined damage once. The Lab does not turn free text into rules.

For example, with 11 points of available reduction and resistance 4, a single
26-point blow costs 11 HP. Two actual hits of 6 and 20 cost 7 HP in total.
Resistance absorbs 4 twice. The first hit spends 2 of the 11 shared points
and the second spends the remaining 9. Without resistance both cost 15 HP.
[Tests with separate attackers](../src/domain/combat-lab/engine/__tests__/warriorSourceSemantics.test.ts)
verify shared expenditure and the reaction and interruption windows. A duel
cannot model all decisions in a group fight.

## Chwytne Szpony

1. In Combat Lab, choose a character with the reviewed rank I maneuver,
   select a melee profile and check **Używam szponów** only if it represents
   claws. Equipment cannot be inferred from its name. Reconfirm after changing
   the profile, attack kind or character.
2. Check **Zakres symulacji**. The old flat 1 is omitted without confirmation.
   Use a strategy that actually selects this maneuver. A basic attack strategy
   never uses it. Its cooldown of 3 allows uses on rounds 1, 4, 7 and 10
   if used at the first opportunity.
3. Check the strike in replay. It shows the two counts and the bonus. Each
   profile with two weapon dice and one damage die gives three. Together
   they add **6 to one hit**, with no second damage source.

At resolution, after a possible reaction, use the two selected physical
profiles. Include secondary weapons, additional profile damage pools and
phantom dice. Apply current die grades and bonuses, cap each pool at its
profile count to exclude temporary extra dice, then remove a weapon die for
stagger and eligible dice for the other combatant's immunity. Stagger can
remove a phantom die. Immunity cannot. A missing profile contributes zero.
Queued bonus dice and spell dice do not count. An already staggered actor
cannot initiate the maneuver. [Implementation](../src/domain/combat-lab/engine/graspingClaws.ts)
and [examples](../src/domain/combat-lab/engine/__tests__/graspingClaws.test.ts).

## Catalog review and replay

On the frozen W1 export, 54 of 993 maneuver ranks contained a separate
damage effect. With one rank at a time on a synthetic melee character,
the new [snapshot rules](../src/domain/combat-lab/engine/ruleCoverage.ts)
gave the following results.

| Old damage rows | Treatment for a new duel |
| ---: | --- |
| 4 | Pełniejsza Zasłona and Instynktowny Unik grant defense. Lewy and Prawy Sierpowy add to the blow and charge the parry penalty on declaration. These match the W2 proposals. |
| 2 | Prawy Prosty and Dualny Cios add their flat amounts once to a melee blow. |
| 1 | Chwytne Szpony require the profile confirmation above. |
| 13 | W5 exclusions, including Jager. |
| 34 | Additional manual cases with incomplete targeting, requirements, costs or timing. |

These counts describe W7 before the [W8 maneuver review](warrior-maneuvers.md#coverage-and-limits).
Two passes through the W7 selection builder created 1,986 single-round duels.
With the declaration 30 ranks were used, without it 29. With it, 963 ranks
required manual treatment. First assigning W5 exclusions gives 27 W5, 34
additional W7, one other explicit exclusion and 901 remaining with no mapped
effects. These are mutually exclusive review categories. Execution in this
fixture does not certify full rules compliance, equipment eligibility or
usefulness in play. No tested maneuver produced a second hit.

[Legacy corrections](../src/domain/combat-lab/engine/legacyManeuverDamage.ts)
recognize specific old payloads. Revised descriptions and timing on old
simple mappings need review. A custom effect can still declare independent
damage. Check it against the text before relying on its results. The database,
original character records and saved configurations are unchanged. Existing
`duel-6` replays use their frozen effects, including any old mistakes. Create
a **new** selection from the character to benefit from these corrections.

## Experiment W7-SOURCES-1

Use the [W6 fighters](warrior-balance.md#what-was-measured) with Defensive III
(+4 resistance, −3 outgoing physical damage) or no stance on the focal side.
The opponent has no stance. Move six points from the opponent's k8+7 to
a synthetic standard maneuver. A adds 6 to the weapon hit. B applies 6 as a
distinct ordinary hit before the weapon. In B that first hit cannot penetrate
the initial defense. The remaining layers carry over to the next hit.
Neither fighter can react in this fixture. B deliberately models a mapping
error for a supplement. It is not a legal variant of Chwytne Szpony.

The primary comparison uses that maneuver every round. The secondary uses
it every third round. Both arms roll k8+1 on other rounds. Compare A and B
**within** each frequency. The schedules have different raw damage exposure.
Neither measures the effect of buying the maneuver or its best legal use.

Each phase used 6,144 seeds, both starting slots, two protection values,
two stance settings, two variants and both frequencies. Screening used
200001–206144 and confirmation 900001–906144. The 393,216 starts include
98,304 pairs without a stance. All such pairs matched on outcome, capped
losses on both sides, rounds and expenditure. The collector reconstructs
initiative with tie rolls and checks the raw total and critical flag from
the expected dice stream. Individual weapon faces are absent from the log.
The offline analysis checked the control pairs and computed the contrasts.
Every assignment checks cooldown and defense layers. See the
[reproduction commands](../scripts/README.md#warrior-damage-sources-w7).

## Results

The denominator includes every start. A knockout in round 10 still counts
as a knockout. A timeout requires both fighters to survive that round.
Points decisions and ties are reported separately. Each confirmation row
contains 12,288 starts per variant with Defensive III.

| Cooldown | Protection | A knockout wins | B knockout wins | B − A in pp | Timeouts A / B | Mean rounds A / B |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 2 | 3,991 | 8,491 | +36.62 | 2 / 120 | 5.09 / 6.17 |
| 1 | 6 | 8,491 | 11,339 | +23.18 | 120 / 436 | 6.17 / 6.64 |
| 3 | 2 | 7,892 | 9,663 | +14.41 | 77 / 219 | 6.05 / 6.39 |
| 3 | 6 | 11,120 | 11,593 | +3.85 | 378 / 498 | 6.61 / 6.67 |

| Cooldown | Screening B − A, pp | Confirmation B − A, pp | Exact fair dice, pp |
| ---: | ---: | ---: | ---: |
| 1 | +30.43 [26.97, 33.90] | +29.90 [26.43, 33.36] | +30.31 |
| 3 | +9.13 [5.66, 12.59] | +9.13 [5.67, 12.60] | +9.24 |

Each seed contributes one mean difference over both slots and protection
values. Two-sided 95% Hoeffding intervals use the W6 radius and assume
independent seeds. The primary lower bounds clear the prespecified +5 pp
margin in both phases. Both protection levels have the same sign. Independent
enumeration of 1,152 equally likely die triples per blow and propagation
through both initiative orders confirms the direction and magnitude.
The secondary schedule is descriptive. These weights describe the fixture.

Workbench CLI grouped eight consecutive seeds per unit for import. All 768
units retained the same mean. Designer reopened each paired study and the
reports matched CLI bytes. With fewer units the confirmation bounds widened
to [20.10, 39.70] and [−0.67, 18.93] pp respectively. Designer cleared +5 pp
for cooldown 1 and was inconclusive for 3. The 2×2 confirmation interaction
(protection 6 minus protection 2) was −13.44 and −10.56 pp respectively.

The combined confirmation effects on duration and timeouts were +0.77 rounds
and +1.77 pp at cooldown 1, +0.20 rounds and +1.07 pp at cooldown 3. No
combined comparison crossed the prespecified one-round or two-point warning
threshold. At cooldown 1, protection 2 alone added 1.08 rounds and protection
6 alone added 2.57 pp of timeouts. Review pace separately by armor before
applying a balance change. No human playtest or group encounter was performed.
