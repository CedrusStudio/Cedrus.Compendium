# Warrior rounds on the character sheet and in Combat Lab

W4 implements the owner's rulings on [combat](../public/data/rulebook/system-walki.json),
[conditions](../public/data/rulebook/podstawy.json) and
[health](../public/data/rulebook/zdrowie-i-regeneracja.json). W4 introduced `duel-5`.
[W5](#complex-rules-and-coverage) introduced `duel-6`.
[W8](warrior-maneuvers.md#replay-compatibility) introduced `duel-7`.
[W9](warrior-tactics.md#replay-compatibility) introduced `duel-8`.
[W10](warrior-equipment.md) adds the equipment declarations and knockdown rules.
[W11](warrior-rulings.md) introduced `duel-10`.
[W12](warrior-combinations.md) introduced `duel-11`.
[W13](warrior-modes.md) introduced `duel-12`.
[W14](warrior-decisions.md#replay-boundary) introduced `duel-13`.
[W16](warrior-rulings.md#w16-qualification) introduced `duel-14`.
[S1](warrior-stabilization.md) introduced `duel-15`.
[New runs](warrior-profile-study.md#storage-and-replay) use the current rules. Replay supports
compatible frozen `duel-6` through `duel-24` selections with distinct participants.
Older summaries remain readable. Start a new selection for current rules.

## Running a fight

1. On *Walka*, declare the stance and state before recording actions. Applying
   or withdrawing a linked profile saves that profile's activation on the character.
   Switching a selection suppresses bonuses linked to the previous selection
   in the combat view.
2. The round bar follows the stance and state selectors. Set *Oszołomienie*
   or *Ogłuszenie* there and open *Pasywy* for perks on this character.
   A listed conditional perk does not imply that it triggered. Roll as needed.
   *Zapisz w rundzie* beside the dice records the attack once. Rolling alone
   leaves the action available. Record a power
   attack, maneuver or spell through its own control. The bar shows the current round.
   *Historia rund* lists earlier rounds with their actions and slots. *Cofnij* removes the latest action in the current
   phase. It does not undo a hit or roll back a completed turn.
3. Before each separate hit, resolve the defender's response. Open the hit
   panel at *Defensywa*. Information buttons at *Defensywa* and *Ofensywa*
   show the corresponding breakdowns. Enter the damage
   before reduction, including critical damage. To reduce a critical, identify
   its contribution in the expandable section. Select the damage type and
   press *Rozlicz trafienie* once. The result updates the remaining layers,
   barrier and HP. The sheet does not connect two players' sessions.
4. Use *Zakończ turę* at the end of the character's own turn. An unused
   reaction can still be spent. *Następna runda* closes an unfinished turn
   exactly once and refreshes the round budget. HP and barrier carry over.
   *Reset walki* starts over. Switching character tabs preserves the local
   fight. Leaving the character page or refreshing it discards this session.

## Shared rules

| Check | Resolution |
| --- | --- |
| P04 and P11 | Each combatant has a standard, a physical immediate, a magical immediate and one over-immediate action per round. A full-round action permits only the over-immediate slot alongside it. No exchanges. |
| Standard action | Combine one weapon attack with one standard maneuver, or one power attack with one standard spell. Each pair spends one standard slot. A Lab spell attack includes its power roll. |
| P06 and P17 | Both sides refresh at the next round boundary. A reaction before the defender's turn spends the same budget as a later reaction. Zero or absent cooldown means once per fight. Cooldown one returns next round. |
| Reaction window | Add a maneuver bonus to its hit. One hit gives one opportunity to react and one use of resistance. Only an explicit separate attack opens a new window, including a standalone full-round attack. Reactions never trigger further reactions. A counter that incapacitates the attacker interrupts the pending action. If a counter causes stagger, cancel the unresolved maneuver, retain its costs and continue the restricted ordinary hit if legal. See the [W7 source review](warrior-sources.md#how-to-check-a-hit). |
| P15 | Resistance applies to the first six eligible positive sources each round. Then consume parry, dodge, block, armor and the remaining bonus separately. The implementation uses parry first where the book permits either guard. Direct and blockable damage skip ineligible layers. Unavoidable and lethal damage bypass reduction. Only lethal damage bypasses the barrier. |
| P16 | Ongoing stance protection applies before the first hit in either initiative order. A triggered effect on the wearer's turn keeps its own timing. |
| Stun and stagger | A one-turn effect applies immediately and expires at the end of the affected character's next own turn, counting a turn already in progress. Both suppress stance benefits. Stun prevents actions and active guards. Stagger prevents maneuvers, halves active guards, removes one weapon die before immunity and disables weapon criticals. Independent state bonuses still apply. |
| P09 and P19 | With positive survival and determination reserves, count every own turn ending at HP ≤ 0. Healing above zero clears the count. At Przeżywalność 5 and Determinacja 2, the permitted interval is −5 through 0 for two own turns. At −6 or with no Determination the combatant drops out immediately. |

For a maneuver bonus, include it in the damage entered in step 3. A power
attack with an attached effect also counts as one hit. Combat Lab treats
an authored `damage` effect as an independent source. Verify the exception
before using it. [W7](warrior-sources.md#catalog-review-and-replay) corrects
or omits reviewed legacy entries on new selections. Rebuilding the selection
and replaying an existing configuration are different operations.

## Choices and limits

- For stagger the attacker can choose a weapon die, including a phantom die.
  Immunity then removes eligible non-phantom dice. Combat Lab minimizes the
  expected loss per die, accounting for bonuses and applicable criticals.
  This heuristic cannot anticipate future choices. [W3 weapon focus](warrior-description-standard.md#w3-perk-review)
  counts only weapon dice actually rolled. New physical weapon profiles
  start with critical power one. Existing values, including zero, stay intact.
  Critical reduction only affects the critical contribution.
- The Lab reserves immediate physical maneuvers for reactions except for
  [Podstępne Kopnięcie](warrior-combinations.md#reproduce-a-turn), which
  spends the same slot immediately before the attacker's own melee blow.
  [Precyzyjny Cios](warrior-maneuvers.md#reviewed-rules) spends the
  attacker's over-immediate slot after the damage roll. A damage
  effect from a timed condition or passive mode is outside the separate
  maneuver window. Melee has no independent accuracy test. The simulator
  interprets supplied spell attack profiles as damaging attacks. Utility
  targeting and spell pricing still require a separate magic review.
- The sheet records human choices. Combat Lab processes modeled effects and
  records costs, order, reduction, barrier loss and remaining turns in replay.
  Unknown or complex descriptions require their own reviewed implementation.
  These checks establish timing and arithmetic. They do not measure balance.

See the [shared action budget](../src/domain/characters/combat/CombatActions.ts),
[defense rules](../src/domain/characters/combat/DefenseResolution.ts),
[round examples](../src/domain/combat-lab/engine/__tests__/roundContract.test.ts),
[die examples](../src/domain/combat-lab/engine/__tests__/weaponDiceRules.test.ts)
and [browser walkthrough](../e2e/warrior-round.spec.ts).

## Knockdown on the sheet and in a duel

The sheet tracks a round and lets the player mark stun or stagger. A fallen
character is a different case. Resolve the [prone rules](warrior-equipment.md#resolve-the-attack)
at the table, including the guard values, the missed turn and the new
initiative. Do not select stun or stagger as a substitute. Combat Lab
automates these steps after Shield Attack. Movement, charge and general
initiative changes still require adjudication.

## Complex rules and coverage

W5 qualifies a [limited set of families](../src/domain/characters/combat/complexRules.ts).
Use the [offline catalog](../scripts/README.md#offline-warrior-catalog-review-w1) to inspect
each rank and its original text. Check **Zakres symulacji** for both participants
before comparing results. The notes refer to the selected characters and modes
saved with the run. Absence of a note does not certify every legacy effect.

- **Pominięto** means the indicated effect is absent. New duel snapshots suppress
  reviewed invalid projections, including attacks inferred from examples in Jager
  and ally bonuses in Wezwanie Do Natarcia. [M12.3](combat-lab-advanced-shots.md)
  applies a chosen Jager die to the same shot. Unmapped and excluded maneuvers spend
  no actions. New setups omit empty or disabled stance ranks from the switch
  repertoire and report them in coverage. The synergy analysis skips omitted
  maneuvers and initial stances or states with no modeled effects.
- **Częściowo** identifies the subset used in the simulation. Its score can
  change when the missing part is resolved. Compare runs with the same coverage.
- Review original assignments on character sheets. The reverse lists in the
  catalog can disagree. A text pattern alone never grants a combat bonus.
  Review the event perk and stance guards again before adopting revised wording.

### What can be reproduced

| Rule | Supported scenario | Limit on interpretation |
| --- | --- | --- |
| Cios za ciosem | [A pair of equal natural results](warrior-rulings.md#m6-weapon-pairs-and-catalog-rulings) on either or both melee weapons adds one damage die, k4/k6/k8 by rank. On the sheet, explicitly mark the attack as melee. | Count retained weapon faces after rerolls, before bonuses. With this perk active, changing the weapon die count or grade clears the sheet roll. A grade-zero placeholder cannot form a pair. Extra weapon dice may make a pair possible later. Triples and multiple pairs still add just one die. Damage dice cannot trigger another die. Through duel-22, a pair spanning weapons or a more complex repeat required manual resolution. |
| Riposta and Stalowy Opór | [Strict opponent tests](warrior-modes.md) trigger physical damage on the next own turn or first-use reduction on the next eligible attack. | Check the actual statistic. Without a recorded effect capable of forcing the test, this matchup cannot evaluate the perk. |
| Postawa Wojmistrza | Compare either split on each entry. Rank I gives +1/+1. Declare the preferred split for a later promotion from I. | Lab uses the planned choice for that entry or promotion. With no choice it skips the higher-rank pair. The [breakdown](warrior-modes.md) distinguishes entered values, passive changes and defense spent. |
| Ściana z tarcz | Inspect the rank and reason for exclusion. | Cover on both sides, shield orientation, movement and incoming fire require a spatial scenario. |
| Stadne Wycie and group attacks | Identify allies, targets and shared limits needed for a separate encounter. | A duel cannot determine the strength of a group or the value of an area effect. |

[Przebijające Uderzenie](warrior-tactics.md#check-a-duel) can now force
a Fechtunek defense. Check the chosen skill in replay before evaluating
Riposta. For a single group attack use the separate
[Zamaszysty Cios calculator](warrior-tactics.md#check-one-shared-roll).

For a controlled comparison change one option, keep the same opponent and seed,
then inspect the replay for the event that would trigger the benefit. A missing
trigger provides no evidence about the size of the bonus.

See the [duel tests](../src/domain/combat-lab/engine/__tests__/complexDuels.test.ts),
[opponent tests](../src/domain/combat-lab/engine/__tests__/opponentMemory.test.ts),
[dice tests](../src/domain/combat-lab/engine/__tests__/followUpStrike.test.ts) and
[browser walkthrough](../e2e/warrior-complex.spec.ts).
