# W13 · Tracing a warrior's bonuses

Use [the combat chapter](../public/data/rulebook/system-walki.json) for the
rules and the [decision register](warrior-rulings.md#w13-decisions) for
timing. This guide follows the numbers from one character to a saved fight.

## Trace a turn

1. On the interactive sheet, open the offense and defense breakdowns. Compare
   the entered values with each named active modifier. A weapon bonus can
   apply to every surviving die. A flat physical bonus applies once to a hit.
   A displayed parry pool is different from the amount one hit consumes.
   The player resolves conditional perks against the correct opponent.
   The sheet clears a conflicting stance when a reviewed state excludes it.
   Full defense blocks attacks, offensive tags and damaging maneuver effects.
   Check the description of an untagged action before using it. The sheet
   does not invent an effect for an unmatched catalog description.
2. In Combat Lab, use the same underlying profiles and open **Statystyki A**
   or **Statystyki B**. Check ordinary buffs, other modifiers and temporary
   additions. The [snapshot](../src/domain/combat-lab/engine/CombatantSnapshot.ts)
   excludes both sheet mode modifier lists even if no Lab mode is selected.
   Select a stance and a state explicitly. If a number already includes a
   stance by hand, use a clean comparison profile. The Lab cannot infer which
   points to subtract from a hand-entered sum.
3. For Postawa Wojmistrza, select the starting variant. For rank I the
   preference concerns promotion only. Use the repertoire to configure a
   different choice when entering again. With no preference the Lab omits
   the pair at ranks II–V. Compare two runs with the same seed. A scripted
   maneuver sequence and a policy choosing when to switch are different
   experiments.
4. Run a single fight. Read the stance and state entries, the forced test,
   the attack and its remaining defense resources. Compare the effective
   profile to the layers actually spent. Check turn end for unused Riposta
   and the next round for expiry, replacement or a continuing state.
   Save and reopen the run. A new selection is needed to change the rules.

## Examples with fixed damage

Give both sides a flat physical hit of 12 and enough HP to survive. Start with
no armor, barrier, guard or other bonuses except those specified.

| Setup | Outgoing raw damage | Incoming HP loss | What to check |
| --- | ---: | ---: | --- |
| Neither mode | 12 | 12 | Baseline |
| Wojmistrz III, favor damage | 15 | 10 | The same totals in the next round, without stacking |
| Wojmistrz III, favor reduction | 14 | 9 | One point shifts from attack to defense |
| Defensywna V and Ostrość Umysłu | 9 | 4 | 12 − 5 + 2 outgoing, 12 − 8 incoming |
| Defensywny Rytm III without a shield | 12 | 9 | Parry +3, fencing **test** −3 |
| Ofensywna III with 10 regular reduction | 16 | 5 | The penalty leaves 7 even with no positive general bonus |
| Pełna Defensywna III | No attack | 5 | Resistance 4, then 3 reduction. Defensive reactions remain available |

Try **Finta** against a fighter with Riposta II. Force a strict loss using
Fechtunek. A physical hit of 12 against the same attacker becomes 14 on the
defender's next turn. Repeat with Fortel or a tie. Neither triggers the perk.
For **Atak Tarczą**, win the defense strictly with Siła. With 7 resistance,
Stalowy Opór II and 5 parry, a hit of 12 spends 7, 2 and 3. Two parry remain.

## Library and limits

The W1 copy has 217 stance ranks in 64 families and 30 state ranks in 15.
All have empty effect fields. New selections use [reviewed rank projections](../src/domain/combat-lab/effects/warriorModes.ts)
and the [Warlord guard](../src/domain/characters/combat/warlord.ts).
The [library query](../src/application/combat-lab/hooks/useModeFamilies.ts)
reads all pages in ID order. A name match alone never grants a reviewed effect.
A duplicate rank in the Lab selection, a disabled row or an unverified legacy
description cannot supply the projection. Explicitly authored effects have
their own validation. Review them separately before a catalog update.

| Family | Ranks | W1 assignments on 54 warriors | Timing and conditions |
| --- | --- | ---: | --- |
| Postawa Defensywna | I–VI | 25 | Physical damage penalty and resistance from entry until exit |
| Postawa Ofensywna | I–VI | 24 | Physical damage and a penalty to available reduction |
| Postawa Pełna Defensywna | I–V | 10 | No attacks, offensive maneuvers or damage spells. Rest has no duel action |
| Postawa Fechmistrza | I–IV | 9 | Changes Fechtunek itself |
| Postawa Kruka | I–IV | 3 | Changes Fortel itself |
| Postawa Wojmistrza | I–V | 0 | Choose higher damage or higher general reduction from II |
| Ostrość Umysłu | I | 0 | Independent physical damage bonus |
| Defensywny Rytm | I–III | 0 | Requires explicit no-shield declaration |
| Wir Walki | I–IV | 0 | Modifies strength, constitution and reduction. Forces exit from a defensive stance |

This covers 30 stance ranks and 8 state ranks. Of 83 stance assignments,
71 on 25 warriors have a reviewed projection. The remaining 12 are Postawa
Miecznika (5), Postawa Tygrysa (4) and Postawa Węża (3). Keep their initiative
and critical interactions manual. No warrior has any state assignment.
All 12 state assignments on other cards fall outside these three families.
The catalog and actual assignments have different denominators.

Of 68 warrior perk references, 43 resolve. The other 25 reference 17 missing
IDs on 10 cards. Across all 218 characters, 136 of 165 references resolve.
None of the resolved warrior assignments grant Riposta or Stalowy Opór.
Only one card in the whole copy has a confirmed Stalowy Opór. Treat the
controlled contests as technical checks. No balance or pricing conclusion
follows. [W16](warrior-qualification.md#historical-identities) identified the 17 old
perk IDs. Preserve the unresolved keys until each sheet has been reviewed.

The simulator supports one selected state through the duel. Run another
selection to compare a different state. A stance can change at round start.
A state's explicit ban removes a conflicting stance, including one with
both offensive and defensive tags. Temporary loss of stance benefits during
stagger has a separate lifecycle. Timed effects retain their own expiry.
Automatically chosen actions are estimates. Generic damage with no physical
classification cannot gain Riposta. Custom profiles that change dice or
critical fields require inspection of the original profile in addition to
the log of flat bonuses. The interactive sheet does not rewrite printed totals.

## Reproduction

W13 introduced `duel-12`. [W14](warrior-decisions.md#replay-boundary) adds the current decision trace.
Compatible frozen selections from `duel-6` through
`duel-11` keep their previous mode behavior and trigger-only perk records.
The [replay boundary](../src/domain/combat-lab/persistence/reproduceFight.ts)
does not load the current library. Check the [rank projections and exclusions](../src/domain/combat-lab/engine/__tests__/warriorW13.test.ts),
[opponent memory](../src/domain/combat-lab/engine/__tests__/opponentMemory.test.ts),
[entry choices](../src/domain/combat-lab/engine/__tests__/complexDuels.test.ts),
[profile preview](../src/application/combat-lab/builder/CombatantStatsCard.test.tsx)
and [browser flow](../e2e/warrior-w13.spec.ts).
