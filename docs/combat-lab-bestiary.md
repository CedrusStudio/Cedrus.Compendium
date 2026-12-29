# Bestiary maneuvers in Combat Lab

M11.0–M11.5 cover all 19 [M10 ranks](catalog-m10.md#manual-maneuver-rulings)
across 14 families. Perfekcja I–III adds three ranks in a separate family.
The M10 export contains 30 assignments on 29 cards. Eight M10 ranks have
no assignments. These are Plugawy Oddech I, III and IV, the three M11.4
ranks, Przebłysk and Strzał Dysonansu. No card has Perfekcja either.
Use controlled profiles to exercise those cases without editing a card.

## Try a duel

1. Select a character in Combat Lab, a physical attack profile and an
   opponent. In a scripted strategy, enter the exact maneuver name without
   its rank. Select a seed and run one fight. For a reaction, give the
   opponent a suitable attack. A character can lose before it gets a turn.
2. Check the coverage report before attributing an outcome to a maneuver.
   Distinguish an unsupported definition, an ineligible profile, a declined
   choice, an interrupted declaration and a completed effect worth zero.
3. Inspect the action, test and damage in the replay. Repeat with the same
   seed. Changing a rule can change how many dice are rolled. Compare the
   first changed event before comparing wins.

## Action and timing decisions

| Example | What to check |
| --- | --- |
| Wywerna with Dzikość III, Imp with Zaczajenie I | Choose the defending skill before rolling using the higher expected total. One Mind die and one test bonus apply even when the trait is tripled. A strict win adds half the effective trait, rounded down without a minimum, to the attached physical attack. Losing a forced Strength contest as the attacker can trigger the defender’s Stalowy Opór on that very hit. |
| Plugawiec with Zryw Adrenaliny I | Read effective Endurance once, excluding test-only bonuses. The increased maximum caps healing. Five own turns include the activation turn and lost turns. Round 2 through 6 is five turns. Expiry only caps excess HP and does not inflict a wound. |
| Ogr Niszczyciel versus Gargulec | Roztarcie I raises a melee hit of 29 to 34. Antyrozpłatanie I removes 4, leaving 30 before critical reduction and ordinary defenses. It applies to one reducible attack, including shots and magic. Unavoidable and lethal damage bypass it. |
| Czart with Diabelska Kaźń I | With two damage pools choose one in the picker before immunity. The first existing pool is the default. The die retains its spectral property. A d6 with +9 becomes two d6 with +9 total. A flat bonus alone does not qualify. If a buff can add the required die, Designer keeps the maneuver available for comparison. Eligibility depends on the active pool at declaration. |
| Jaszczurolud with Przeszycie I | Defense, temporary barrier and regular barrier act first. For an original loss of 5 HP, deduct another 2 directly on that hit. No recursive damage or second reaction. |
| Banshee with Krzyk Banshiee I | Spend the shared immediate action before attacking on the user's own turn or as a reaction. A proactive cry permits a response. Reactions never start a chain. A Will test of 6 against 8 yields two separate d4 rolls summed into one lethal source. A tie deals nothing. |
| Plugawiec with Plugawy Oddech II | Choose between this and Zryw for the standard action. After a successful physical hit, even one absorbed by defense, roll one Endurance save. At 9 against 14 the target takes 5 unavoidable damage, of which a remaining barrier of 3 absorbs 3. A miss skips the save. The attached attack has one reaction window. |

The simulator skips the breath test if the weapon hit itself eliminates
the target. A target still fighting at zero HP through Determination rolls
the save. This ordering keeps the eliminating event visible in the replay.

Ordinary attached attacks use the same physical action and defense rules
as [other supplements](warrior-sources.md). An interrupt before the hit
can remove a pending effect without restoring the cost. The value strategy
considers defense and temporary health. A damage-only strategy may pass on
both. Estimates use the public profile and do not consume random rolls.

## M11.4 equipment and timing

All three maneuvers have one use per fight. The following decisions
supplement the M10 descriptions. Equipment and trait choices belong
to the duel setup and do not change the character sheet.

- **Chwyt:Blokada I.** Explicitly confirm a glove on the other hand
  and choose Strength or Dexterity. Without confirmation the reaction is
  unavailable. At the reaction, add the current positive trait including
  ordinary bonuses, excluding test-only bonuses, to remaining general
  reduction until round end. The reaction can precede a hit that bypasses
  reduction. That hit spends none of the new pool. A later eligible hit
  in the same round can use it.
- **Szachowa Podmiana I.** Requires an armed melee attack. For each weapon
  die in the attack, halve its rank, round down with a d2 minimum, preserve
  weapon bonuses and critical rules, and add a spectral damage die of the
  resulting size. The added die carries no weapon bonus or critical.
  Form the pairs after die loss from stagger and before immunity. A d6
  and a d8 yield d2 and d4 plus spectral d2 and d4. Both spectral dice
  survive even when immunity removes one or both ordinary weapon dice.
  Interruption of the declared maneuver still cancels the entire swap.
- **Zgromadzenie Siły I.** Requires positive Strength. Read Strength
  including ordinary bonuses and excluding test-only modifiers when
  executing the first physical attack. A miss starts the clock. Interruption
  before the attack cancels the effect. Each physical hit during the window
  gets +1 once, including fists and physical shots. Strength 3 in round 2
  covers rounds 2 through 4. Lost turns do not extend the window. Spells
  and unclassified damage sources receive no bonus.

## Recognition and compatibility

The [rank registry](../src/domain/combat-lab/engine/bestiaryRules.ts)
uses the [accepted wording](../src/domain/combat-lab/effects/m10Description.ts)
for the M10 ranks and the catalog text for Perfekcja. It checks the action,
cooldown, tags, usage costs, learning requirements and mapping state.
Learning price is separate from combat eligibility.
A changed or conflicting definition needs review. The projected rule exists
only in a duel snapshot. No card, catalog effect or editor field is updated.
A current catalog selection can therefore differ from an archived fight.

[New fights and Designer comparisons](warrior-profile-study.md#storage-and-replay)
use [duel-27](combat-lab-m13.md). The optional second stance and the three M11.5 maneuver
markers require duel-25 or later. Duel-24 retains M11.0–M11.4. Duel-23
retains its cross-weapon pair rule. A replay uses its frozen definitions.
Selecting a different offense clears the explicit damage-pool choice.
The optional glove choice is part of the frozen duel and Designer inputs.

## Local verification on the M10 export

The December 29, 2026 run used the local M10 export and the previous
engine at `03db6d26`. It covered three different questions.

- **Can the cards use the maneuvers?** All 30 assignments were declared
  or used as reactions across 240 scripted pairs with and without the
  selected maneuver. The check used both starting sides and seeds 0–3.
  The log confirmed an effect for 29 assignments. Utopiec lost all seven
  contests for Dzikość I. A separate check on the same pair with seeds
  4–31 confirmed seven successful effects, the first at seed 4.
- **Do they affect duels?** The 29 affected cards produced 3,248 ordered
  comparisons with seeds 0 through 3. Both sides used the value strategy,
  melee profiles, maneuvers and perks, with a 20-round limit. Removing
  only the newly supported ranks changed the winner or draw in 147 cases.
  The winner, end reason or duration differed in 1,232 cases in total.
  These repeated scenarios exclude spells, stances and states. They cannot
  establish balance or predict how people play.
- **Are earlier results reproducible?** All 3,248 saved duel-23 cases
  matched the original event logs. Replaying all 3,248 new cases also
  matched. On the separate 54-warrior roster, all 11,448 ordered cases
  retained the same full logs as before M11.

After the duel-25 change, all 3,248 applicable duel-24 replays also
matched the new logs for those assignments. The archived W6 and W7
collectors reproduced 33 and 81 files respectively, including results
for 540,672 starts under the original duel-6 rules. Every file matched
the December 21 local campaign by SHA-256.

The [browser test](../e2e/warrior-m11.spec.ts) selects a spectral die
from a second pool and checks its roll in the worker result. It passed
on desktop and at 320 and 390 CSS pixels. Owner review remains separate.

## Checking M11.4 without editing a character

The M11.4 checks use the same local M10 definitions as the catalog
mapper. For each rank, compare a sample attacker with a copy that knows
the maneuver against a matching opponent without it. Use both starting
sides, the value strategy, seeds 0 through 99 and a 20-round limit.
No character in the M10 export gets a new assignment.

| Rank | Profile | What to inspect at seed 0 |
| --- | --- | --- |
| Chwyt:Blokada I | Glove on the second hand, Dexterity 5 | The reaction increases the pool by 5. Capacity alone does not prove that all 5 points were spent. |
| Szachowa Podmiana I | One d6 and one d8, immunity 1 | Compare both converted pools and both spectral rolls with the weapon die removed by immunity. |
| Zgromadzenie Siły I | Strength 3 | Follow the bonus on the first three hits and check the fourth round without it. |

In **Projektant**, choose **Plik porównania** to replay a local comparison.
The worker recomputes the results. Keep the two seat orders separate.
The three samples each test one mechanic against one opponent. Changing
the dice pool can also change the later random draws for a shared seed.

[Engine checks](../src/domain/combat-lab/engine/__tests__/bestiaryRounds.test.ts)
also cover a missed first shot followed by two hits, an interrupted
maneuver and zero damage. [Dice checks](../src/domain/combat-lab/engine/__tests__/chessSwap.test.ts)
cover immunity and spectral dice. The [browser scenario](../e2e/warrior-m114.spec.ts)
verifies the chosen trait and the resulting reaction in the replay.

## M11.5 two stances

The [owner rulings](warrior-rulings.md#m115-stance-decisions) cover
duration, restrictions and timing. Use the following procedure to
review the interaction.

1. For a profile with Perfekcja, choose a starting stance. In
   **Dodatkowa postawa przy Perfekcji**, choose a different supported
   family. Set the Wojmistrz variant for higher ranks. Check the preview.
   The extra selection starts inactive. A planned promotion without a
   Wojmistrz variant leaves its higher-rank bonuses unmodeled.
2. Use **Perfekcja** in a scripted strategy. Inspect the first attack
   and both sources of its modifiers. The turn-end entry counts down
   the remaining own turns. A lost turn advances the clock. With
   Pełna Defensywna, look for the skipped attack instead.
3. Add **Przebłysk** after **Perfekcja** in the sequence. Check both
   ranks and the next round. The immediate action is shared with
   reactions. A reaction can consume the step before the user's turn.
4. Give the opponent **Strzał Dysonansu** and a physical ranged profile.
   Follow the shot, HP loss, Balance roll, exits, unlock and next legal
   round-start declaration. Missing Balance data uses d6 without a bonus.
   Compare +1, +3 and +5 separately. A tie fails.
5. Without a repertoire, fixed choices are declared again at the first
   legal round start after a failed Balance test. With a repertoire,
   the strategy compares candidates for the primary slot and then for
   the second slot. Neither decision observes the other combatant's
   new choice. An expired second slot cannot reappear on unlock.

The value strategy estimates the immediate exchange. It uses a
representative die for rolled defenses and a projected wound for the
Balance threshold. It can decline an available maneuver, including
a shot at a target with no active stance. A scripted strategy can
exercise that legal shot. The strategy does not search future rounds
or optimize all possible stance pairs.

### Catalog pair checks

The local M10 export supplied 64 usable starting ranks in 15 stance
families. The first-turn check paired each rank with every rank of a
different family, tested both slot orders and cycled Perfekcja I–III.
The script requested Perfekcja, then Przebłysk. All 3,802 pairs
entered the second stance. The 590 pairs containing Pełna Defensywna
blocked the strike. Every other pair allowed it. This checks declaration
and attack legality on controlled profiles, without certifying each
stance's description or the build's learning prerequisites.

### Local comparison examples

The three local Designer files use synthetic fighters and reviewed
definitions from the M10 export. Each compares 100 paired seeds
from 0 to 99 with the value strategy and a 20-round limit. The only
change between A and B is the named maneuver and its selection.
Numbers are elimination wins for the focal profile. Reversing the
seats yielded the same counts in these examples.

| Added in B | A | B | Seed 0 in B |
| --- | ---: | ---: | --- |
| Perfekcja I | 59 | 76 | Postawa Wojmistrza joins Postawa Ofensywna for two own turns. |
| Przebłysk I | 86 | 87 | With Perfekcja III in both variants, both stances rise from I to II. |
| Strzał Dysonansu I | 89 | 94 | Losing 9 HP gives difficulty 4. A roll of 4 removes both stances. |

These cases check mechanics on specific profiles. The three rows
have different starting conditions. They do not measure relative
maneuver strength. Replaying all 600 baseline and variant logs from
the files gave identical events. The three M11.4 files also reproduced
under their saved duel-24 rules.

[Full duels](../src/domain/combat-lab/engine/__tests__/stanceManeuvers.test.ts)
cover lost turns, interruptions and expiry. [Lifecycle checks](../src/domain/combat-lab/engine/__tests__/multipleStances.test.ts)
cover passive spending, changes and reentry. The [browser scenario](../e2e/warrior-m115.spec.ts)
verifies both bonuses on one attack and reopens the saved replay.

## M11.6 verification

The controlled check used the 19 M10 definitions and Perfekcja I–III
from the same local export. Each rank had a suitable profile, a scripted
strategy, both seating orders and seeds 0–7. All 352 logs reproduced
from serialized inputs. Each rank was declared or used as a reaction in
every case. The logs showed at least one effect per rank except for
Chwyt:Blokada, which records added defense capacity. In all 16 of its
cases the defensive ledger spent 3 points and a 21-point hit left 82
of 100 HP. These tests cover the eleven ranks without card assignments.

When reviewing a comparison, check the following distinctions.

- Removing the reserved second stance keeps its family available for
  ordinary selection if the repertoire includes it. A switch of the
  primary stance updates the restrictions for the second selection.
  Value and Balanced account for the attack a secondary change can cost.
- Przebłysk requires an available attack for proactive use. It can still
  be a defensive reaction when the user cannot attack. Strategy estimates
  take the selected distance and the declared threat into account.
- If starting Endurance including bonuses is zero or lower, Lab flags
  Zryw Adrenaliny as conditional. An interrupted Plugawy Oddech stays attributed
  to the interruption even when the remaining shot misses.
