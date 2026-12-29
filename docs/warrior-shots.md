# Warrior shot maneuvers in Combat Lab

In a new duel, select a physical ranged attack and the offense that represents
the equipped weapon. To check a specific maneuver, use a scripted policy with
that maneuver as the only instruction. The Lab spends its standard maneuver
slot and cooldown on declaration. The shot follows the ordinary reaction
window, accuracy test and damage resolution. Check the replay for the test
result and any shot modifiers applied on a hit.

See [advanced shots](combat-lab-advanced-shots.md) for Jager, Seryjny Strzał,
Rozsądny Strzał and Mistrzowski Strzał.

| Maneuver | Rule for one physical shot |
| --- | --- |
| Przeszywający Strzał I–III | Add one damage per point by which the complete accuracy result exceeds the effective threshold, capped at +3/+6/+9. The threshold is the higher of the scenario's distance ST and the defender's current Reflex with cover. |
| Precyzyjny Strzał I | Add 1 to the Precision test modifier. |
| Znakomity Strzał I | Increase the Precision test die by one grade. |
| Mierzony Strzał I–II | Increase critical range by 1/2. |
| Krytyczna Strzała I–III | Increase critical power by 1/2/3. |
| Wytrawny Strzelec I–IV | Add power/range of +1/+1, +1/+1, +2/+1 and +2/+2. |
| Roztrzał I | Increase the Precision test die by two grades and subtract 2 from the Precision test modifier. |
| Strzał Weterana I | Increase weapon dice grade and critical range by 1. |
| Długi Naciąg I | Add half of current Dexterity (value plus bonus), rounded down. Exclude its test bonus. Negative Dexterity can reduce the shot's damage. |

Weapon adjustments apply to both weapon pools of the selected offense,
including phantom weapon dice. Damage bonus pools keep their own dice.
Apply normal critical suppression, immunity and reduction. A critical range
of zero includes the highest face. Critical power supplies the damage for
each qualifying weapon die.

The greedy and value policies compare estimated damage with the basic shot
at the current threshold. The pre-reaction estimate uses the accuracy dice
and surviving pools after immunity. Actual defense expenditure follows the
reaction and damage rolls. Cover can reduce
the margin bonus of a guaranteed piercing hit, so the reaction policies
consider this change alongside the probability of preventing the hit.

The [catalog review](catalog-qualification.md) records the source and reasons
these ranks previously required manual resolution. [Round rules](warrior-round.md)
own action economy, interruptions and cooldown timing. The [shot tests](../src/domain/combat-lab/engine/__tests__/warriorShots.test.ts)
exercise the hit threshold, modifiers and replay events. See the [replay
compatibility check](../src/domain/combat-lab/persistence/reproduceFight.ts)
for the allowed saved rules versions.
