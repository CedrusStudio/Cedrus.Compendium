# Combat Lab M12 · duel rules and verification

M12 introduced **duel-26**. Fresh selections now use [M13](combat-lab-m13.md). A saved comparison or fight
keeps its original rules. A new simulation can therefore differ from a replay
of a fight made with the same cards under duel-25.

## What to check

1. Open a [catalog search](catalog-search.md) for Przeszycie. Refresh the
   page and try both maneuver filters. A rule implemented by the engine can
   run with an empty list of stored effects. The loaded page count bounds
   both filters.
2. Select a fighter and an opponent in Combat Lab. Check the selected
   offense and declare any unarmed profile. The preview distinguishes an
   eligible rule from a rule that needs another profile or opponent.
3. For an isolated example use the scripted strategy and one maneuver.
   Review the declaration, contest or reaction and the resulting hit. The
   value strategy estimates a benefit and may skip a legal action.
4. Save the comparison locally in the Designer. Import the file and move
   from the original seed to another and back. Check the event where the two
   variants first differ. Matching seeds do not keep the remaining dice in
   step once one side makes an extra roll.

## Reviewed scope

The counts use the 54 warrior cards in the post-M10 copy. An assignment is
one maneuver rank on one card. Card counts overlap across batches.

| Batch | Rules | Catalog ranks | Ranks on cards | Assignments | Cards |
| --- | --- | ---: | ---: | ---: | ---: |
| M12.1 | [Atak Szubrawcy, Czinkciarz, Niski Kopniak, Sztuka Zabijania](combat-lab-contests.md) | 8 | 7 | 14 | 7 |
| M12.2 | [Zwinny Zwod, Instynkt Przetrwania, Zbicie Ciosu, Antyzapał](#defensive-reactions) | 6 | 5 | 13 | 10 |
| M12.3 | [Jager, Seryjny Strzał, Rozsądny Strzał, Mistrzowski Strzał](combat-lab-advanced-shots.md) | 8 | 8 | 10 | 7 |
| M12.4 | [Chwyt Szelmy, Rozprawa Fechmistrza, Przełamanie Gardy](combat-lab-contests.md) | 5 | 4 | 7 | 6 |
| Total | 15 families | 27 | 24 | 44 | 20 |

The original queue held 64 ranks in 44 families with 94 assignments on
28 cards. Manual resolution remains necessary for 40 ranks in 29 families
with 50 assignments on 18 cards. A separate set of 36 ranks with 67
assignments on 31 cards includes multi-target, movement and mounted rules
outside the ordinary duel. M12 leaves map range, group combat and prices
unchanged.

[Rank recognition](../src/domain/combat-lab/engine/duelRules.ts) checks
the reviewed text, rank, action, cooldown, tags, costs and requirements.
A changed definition or conflicting effect goes back to review. Only the
three reviewed Jager entries can supersede their specific historical hold
in memory. The catalog count of recognized ranks with an empty effect list
and no stored hold rose from 116 to 140. This count excludes those three
Jager entries. The simulator leaves every stored entry intact. No database
migration is required.

## Defensive reactions

A reaction uses the defender's physical immediate action for this round.
The attack does not open a second reaction window for its added dice.

| Reaction | Resolution |
| --- | --- |
| Zwinny Zwod I–III | Only against an unarmed melee hit. Add 1, 2 or 3 dodge points from that hit through round end. While prone, halve the modified pool and round down before subtracting spending. |
| Instynkt Przetrwania I | Double the full dodge pool until round end and preserve all spending. A pool of 8 with 3 spent leaves 13. It can be activated against an attack that skips dodge. The points remain available for later hits. |
| Zbicie Ciosu I | The defender rolls Fortel against the attacker's Fechtunek, Fortel or Siła, selected before rolling. Only a strict win removes one weapon die from this physical attack, including a shot or fist attack. A miss consumes the reaction. |
| Antyzapał I | Gain one temporary point per weapon or damage die actually rolled for this physical attack, including phantom and added dice. Removed and placed dice give no points. Count each die once even after a reroll. |

For Zbicie Ciosu the attacker can select a weapon pool, including one with
phantom dice. With no available preference the Lab removes a die with the
lowest expected weapon damage. Resolve stagger first. Form the attack dice
and the copies from Szachowa Podmiana before deflection, then apply ordinary
Niewrażliwość. A surviving k10 transformed into a k4 weapon and a phantom
k4 damage die keeps the damage die when deflection removes the weapon die.

Antyzapał shares the one-hit reduction layer with Stalowy Opór. Credit
Stalowy Opór first, then Antyzapał, then spend the round pools. For example,
three rolled dice grant three points. If only one point reaches this layer
and Stalowy Opór covers it, Antyzapał absorbs zero. Its remaining capacity
expires immediately. See the [defense cases](../src/domain/combat-lab/engine/__tests__/duelDefense.test.ts)
and the [combat chapter](../public/data/rulebook/system-walki.json).

The value and tactical strategies estimate Antyzapał and Zbicie Ciosu from
the prepared attack, including extra dice against an unarmed opponent and
the spectral copies from Szachowa Podmiana. A pending contest contributes
its chance of adding a die. The estimate uses no future rolls. The log shows
actual dice and points absorbed, which can differ from the forecast.

## M12.5 verification

Use a checksum-verified local copy. Keep the inputs, comparison files and
raw logs outside source control. The following counts describe a fixed
regression sample. They do not measure campaign balance.

- Pair the 54 warriors with every other warrior in both orders. Use their
  default melee profile, assigned maneuvers and perks, no optional states,
  stances or powers, the value strategy on both sides, seeds 0–3 and a
  20-round limit. Compare the full events with the duel-25 baseline from
  main at a8c46a41. All 11,448 archived logs matched on replay. All 11,448
  new logs also matched their duel-26 replays. The 2,517 changed logs first
  diverged at an M12 declaration or reaction. In 153 cases the final winner
  field differed. In 145 of those fights both versions ended in a knockout
  with opposite winners. Draws and round limits account for the other eight.
  The default melee sample exercised eight families.
- Isolate each of the 44 assignments with the correct attack and opponent.
  Script that maneuver against basic attacks and compare with the maneuver
  removed. Use both seats, seeds 0–31 and a 10-round limit. Add synthetic
  controls for Czinkciarz I, Zwinny Zwod III and Chwyt Szelmy I. This gives
  3,008 pairs per opponent setup, including 192 control pairs.
- For the second setup use a target with Siła 2 on k2 and no dodge or
  parry. Strengthen Fortel only for the synthetic controls. With both
  setups the isolated checks cover all 27 ranks. Declarations, reactions,
  gained capacity, applied effects and failed tests are separate observations.
  A single use can contribute to several columns.

| Opponent setup, 2,816 pairs excluding controls | Assignments used in both seats | With an effect or capacity | Declarations | Reactions | Capacity | Effects | Failures |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Reference | 44 | 39 | 1,987 | 843 | 645 | 1,685 | 74 |
| Adjusted | 44 | 44 | 1,926 | 810 | 629 | 2,065 | 77 |

Four reference assignments of Chwyt Szelmy faced a target with zero Siła.
One Niski Kopniak assignment produced no additional applied damage against
the reference defenses. A declaration alone would obscure these differences.

Recheck the three duel-24 and three duel-25 Designer comparisons over 100
seeds each, plus the W6 and W7 reference files. Run the [catalog](../e2e/catalog-search.spec.ts),
[mobile card](../e2e/warrior-round.spec.ts) and [Designer journey](../e2e/warrior-m12.spec.ts)
tests on the built application with fixtures. The local browser checks use
emulated viewports.

The owner accepted the six functional examples locally, covering Przeszycie,
Atak Szubrawcy III, Zbicie Ciosu I, Antyzapał I, Przełamanie Gardy I and the
Jager I comparison in Designer. The owner separately accepted the layout of the
[compact search bar](catalog-search.md) and the revised filter panel spacing.
Browser automation checks all twelve lists, including the maneuver selector
arrow with the longest label. Equipment, powers and races retain their own
search and pagination rules. Technical checks after the review also cover
retrying a failed page, changing rank during pagination, keeping a selected
perk group open and replaying the five local M12 Designer files.
