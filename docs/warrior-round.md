# Warrior rounds on the character sheet and in Combat Lab

W4 implements the owner's rulings on [combat](../public/data/rulebook/system-walki.json),
[conditions](../public/data/rulebook/podstawy.json) and
[health](../public/data/rulebook/zdrowie-i-regeneracja.json). W4 introduced `duel-5`.
[W5](#complex-rules-and-coverage) uses `duel-6`. Older summaries remain readable. Start a new simulation to obtain a
replay with the current timing and die selection. The original characters,
descriptions and recorded runs remain unchanged.

## Running a fight

1. On *Walka*, declare the stance and state before recording actions. Apply
   their linked profiles as required. Switching a selection suppresses bonuses
   linked to the previous selection in the combat view.
2. Roll as needed. *Zapisz atak* commits a weapon attack. Record a power
   attack, maneuver or spell through its own control. The history shows each
   component and its slot. *Cofnij* removes the latest action in the current
   phase. It does not undo a hit or roll back a completed turn.
3. Before each separate hit, resolve the defender's response. Enter the damage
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
| Reaction window | A separate damaging maneuver opens a window before damage, even when full-round. Its accompanying weapon attack opens its own window. An addition to a weapon hit shares the hit's window. Reactions never trigger further reactions. A counter that incapacitates the attacker interrupts the pending action. |
| P15 | Resistance applies to the first six eligible positive sources each round. Then consume parry, dodge, block, armor and the remaining bonus separately. The implementation uses parry first where the book permits either guard. Direct and blockable damage skip ineligible layers. Unavoidable and lethal damage bypass reduction. Only lethal damage bypasses the barrier. |
| P16 | Ongoing stance protection applies before the first hit in either initiative order. A triggered effect on the wearer's turn keeps its own timing. |
| Stun and stagger | Apply immediately through the end of the target's next own turn, including a turn in progress. Both suppress stance benefits. Stun prevents actions and active guards. Stagger prevents maneuvers, halves active guards, removes one weapon die before immunity and disables criticals. Independent state effects remain. |
| P09 and P19 | With positive survival and determination reserves, count every own turn ending at HP ≤ 0. Healing above zero clears the count. At Przeżywalność 5 and Determinacja 2, the permitted interval is −5 through 0 for two own turns. At −6 or with no Determination the combatant drops out immediately. |

## Choices and limits

- For stagger the attacker can choose a weapon die, including a phantom die.
  Immunity then removes eligible non-phantom dice. Combat Lab minimizes the
  expected loss per die, accounting for bonuses and applicable criticals.
  This heuristic cannot anticipate future choices. [W3 weapon focus](warrior-description-standard.md#w3-perk-review)
  counts only weapon dice actually rolled. New physical weapon profiles
  start with critical power one. Existing values, including zero, stay intact.
  Critical reduction only affects the critical contribution.
- The Lab policy reserves immediate physical maneuvers for reactions. A damage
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

## Complex rules and coverage

W5 qualifies a [limited set of families](../src/domain/characters/combat/complexRules.ts).
Use the [offline catalog](../scripts/README.md#guarded-content-change-sets) to inspect
each rank and its original text. Check **Zakres symulacji** for both participants
before comparing results. The notes refer to the selected characters and modes
saved with the run. Absence of a note does not certify every legacy effect.

- **Pominięto** means the indicated effect is absent. New duel snapshots suppress
  reviewed invalid projections, including attacks inferred from examples in Jager
  and ally bonuses in Wezwanie Do Natarcia. Empty or excluded maneuvers and
  unavailable stance switches cannot consume actions. An omitted option has
  no score in the synergy comparison. A measured change of zero is a different result.
- **Częściowo** identifies the subset used in the simulation. Its score can
  change when the missing part is resolved. Compare runs with the same coverage.
- Review original assignments on character sheets. The reverse lists in the
  catalog can disagree. A text pattern alone never grants a combat bonus.
  Review the event perk and stance guards again before adopting revised wording.

### What can be reproduced

| Rule | Supported scenario | Limit on interpretation |
| --- | --- | --- |
| Cios za ciosem | One pair of equal natural results on the same melee weapon adds one damage die, k4/k6/k8 by rank. On the sheet, explicitly mark the attack as melee. | Count weapon dice that remain in the chosen roll, before bonuses. Extra damage cannot trigger another die. Triples, multiple pairs and matches across weapons require manual resolution. |
| Riposta and Stalowy Opór | A lost fencing test or won strength test forced by an opponent records the perk, rank and forcing participant in replay. | The bonus and its duration remain manual. Without a recorded effect capable of forcing the test, this matchup cannot evaluate the perk. |
| Postawa Wojmistrza | Compare fixed strategies in Combat Lab. Rank I gives +1/+1. For ranks II–V choose the higher damage or higher reduction variant in the initial stance and any switch options. | The scenario adds damage once per physical hit and increases the round reduction pool. Each re-entry uses the same choice. With no choice for II–V the bonuses are omitted. This is a scenario assumption pending a ruling. |
| Ściana z tarcz | Inspect the rank and reason for exclusion. | Cover on both sides, shield orientation, movement and incoming fire require a spatial scenario. |
| Stadne Wycie and group attacks | Identify allies, targets and shared limits needed for a separate encounter. | A duel cannot determine the strength of a group or the value of an area effect. |

For a controlled comparison change one option, keep the same opponent and seed,
then inspect the replay for the event that would trigger the benefit. A missing
trigger provides no evidence about the size of the bonus.

See the [duel tests](../src/domain/combat-lab/engine/__tests__/complexDuels.test.ts),
[opponent tests](../src/domain/combat-lab/engine/__tests__/opponentMemory.test.ts),
[dice tests](../src/domain/combat-lab/engine/__tests__/followUpStrike.test.ts) and
[browser walkthrough](../e2e/warrior-complex.spec.ts).
