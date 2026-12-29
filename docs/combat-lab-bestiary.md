# Bestiary maneuvers in Combat Lab

M11.0–M11.4 add 17 ranks across twelve families to new duels. The [M10
rulings](catalog-m10.md#manual-maneuver-rulings) own the accepted text
and examples. At M10 closure these ranks covered all 30 assignments on
29 cards, including one card with two of them. Plugawy Oddech I, III and
IV had no assignments. The three M11.4 ranks also had no assignments.
Use controlled profiles to check those six ranks.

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
| Wywerna with Dzikość III, Imp with Zaczajenie I | Choose the defending skill before rolling using the higher expected total. One Mind die and one test bonus apply even when the trait is tripled. A strict win adds the rounded half to the attached physical attack. Losing a forced Strength contest as the attacker can trigger the defender’s Stalowy Opór on that very hit. |
| Plugawiec with Zryw Adrenaliny I | Read effective Endurance once, excluding test-only bonuses. The increased maximum caps healing. Five own turns include the activation turn and lost turns. Round 2 through 6 is five turns. Expiry only caps excess HP and does not inflict a wound. |
| Ogr Niszczyciel versus Gargulec | Roztarcie I raises a melee hit of 29 to 34. Antyrozpłatanie I removes 4, leaving 30 before critical reduction and ordinary defenses. It applies to one reducible attack, including shots and magic. Unavoidable and lethal damage bypass it. |
| Czart with Diabelska Kaźń I | With two damage pools choose one in the picker before immunity. The first existing pool is the default. The die retains its spectral property. A d6 with +9 becomes two d6 with +9 total. Zero dice with a flat bonus alone do not qualify. |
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
and checks the action, cooldown, tags, costs, requirements and mapping state.
A changed or conflicting definition needs review. The projected rule exists
only in a duel snapshot. No card, catalog effect or editor field is updated.
A current catalog selection can therefore differ from an archived fight.

[New fights and Designer comparisons](warrior-profile-study.md#storage-and-replay)
use duel-24. The saved version governs replay. Earlier snapshots cannot
acquire these markers, and duel-23 retains its cross-weapon pair rule.
Selecting a different offense clears the explicit damage-pool choice.
The optional glove choice is part of the frozen duel and Designer inputs.

## Local verification on the M10 export

The December 29, 2026 run used the local M10 export and the previous
engine at `03db6d26`. It covered three different questions.

- **Can the cards use the maneuvers?** All 30 assignments fired at least
  once across 240 scripted pairs with and without the selected maneuver.
  Each pairing used both starting sides and seeds 0 through 3.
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

## Remaining scope

Przebłysk and Strzał Dysonansu need a separate stance review. The current
duel has one active stance and one independent state. Multiple simultaneous
stances via Perfekcja require a separate scope decision. See the
[roadmap](../ROADMAP.md) for owner acceptance and subsequent work.
