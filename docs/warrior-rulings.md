# Warrior rulings and simulation boundaries

Use the [combat chapter](../public/data/rulebook/system-walki.json) for play and
the [verification map](warrior-verification.md) for review and open work.
This register records decisions that affect more than one surface. When a rule
changes, update its chapter, the relevant row here, its example and its test
in the same change. A different simulation result also needs a replay decision.
Keep the original catalog description and any proposal separately reviewable.

## M10 owner rulings

The [manual rulings and examples](catalog-m10.md#manual-maneuver-rulings)
cover all 19 deferred descriptions. The separate membership review keeps
the existing riding ranks and all manually entered combat bonuses.

## M8 owner rulings

The owner accepted the 50 revised descriptions, including eight final
corrections and three cooldown values. The [supplement](../scripts/catalog-review/m8Wording.ts)
is part of the private candidate. The following rulings do not enable new
automatic duel effects.

- **Precyzyjny Zwrot I** subtracts 2 damage per weapon and damage die
  from the repeated attack. Two weapon dice and one damage die cost 6.
- **Kły Jadowe I–III** have cooldown 4 in the action field. After HP loss
  and failed Reflex, resolve Wytrwałość against the rank threshold plus
  venom marks. Each missing point costs one damage per die and one dodge,
  inflicts 1k4 lethal damage and adds one mark. Penalties and marks expire
  at the end of combat. The [rank definitions](../src/domain/data-quality/venomFangChange.ts)
  give the exact thresholds. Lab keeps the poison sequence manual.
- **Chłopski Zapał I** adds one per weapon or damage die actually rolled,
  including phantom and additional dice, then subtracts one from the whole
  hit. Three rolled dice give a net +2.
- **Przewaga Wysokości I** adds one per weapon and damage die to outgoing
  damage, on top of the ordinary higher-ground bonus per weapon die.
  **Sztuka Wojenna I–II** adds 1 or 2 once per attack. For two weapon dice
  and one damage die the successive totals are +2, +5 and +7 with rank II.
  Apply terrain manually as described in the combat chapter.

## M7 review rulings

The final batch review resolved two source ambiguities. The
[offline projection](../scripts/catalog-review/m7Wording.ts) applies these
rules to the pinned descriptions. It leaves rank identifiers, purchase
prices, mappings and character assignments intact.

- **Specjalizacja Użytkowa I** reduces the cost of utility perks and guardian
  spells by B, with a minimum of B. It increases the cost of offensive and
  defensive maneuvers and spells by B. The source copied the defensive
  specialization at rank II. Do not copy its category or its BB adjustment.
- **Choroba** triggers a Wytrwałość test after an attack actually removes
  health. Its ST is twice the HP lost in that attack. Losing five HP gives
  ST 10. Preserve the three stored grades 0, II and III, the respective
  k4/k6/k8 durations, 1/2/3 markers and post-combat thresholds of 6+/7+/8+.
  This wording does not automate the disease or the GM's decisions.

## M6 weapon pairs and catalog rulings

The [weapon pair test](../src/domain/characters/combat/followUpStrike.ts) is
shared by the character sheet and both physical attack paths in Lab. Starting
with `duel-23`, one pair of retained natural weapon faces in a melee hit grants
one Cios za ciosem die (k4/k6/k8). A 3 on the main weapon and a 3 on the other
one qualify. A triple and two separate pairs each grant just one die. Ignore
flat bonuses, placed results, empty grade-zero pools, discarded dice and
damage dice. The [attack tests](../src/domain/combat-lab/engine/__tests__/followUpStrike.test.ts)
exercise the new rule and the legacy manual marker. Keep archived inputs on
their recorded engine and keep the [reroll limitation](warrior-maneuvers.md)
visible. The current [catalog review](catalog-review.md#m6-wording-and-compatibility)
preserves recognized historical perk wording.

The owner also clarified the following manual rules. The player examples
live in [Manewry and Postawy](../public/data/rulebook/system-walki.json).

| Family | Rule |
| --- | --- |
| Błyskawiczny Chwyt Za Nadgarstki and Za Nadgarstwek | Keep both identities. Each uses Nadnatychmiastowa and needs both wins for the phantom k6. |
| Wyrok Dualisty I–III | Attacks collect markers. Activation spends the immediate action. |
| Cieniste Szpile and Masowe Cieniste Szpile | Each hit target tests Wytrwałość against base ST plus its active markers. Only a result below ST adds one marker. Both variants share the target's markers. Each gives −1 Siły and +1 to later ST and expires independently after ten of that target's turns. |
| Jager I | Choose a phantom k2–k30 damage die for the same shot. Subtract max(0, grade − 2) from the hit test only. The penalty is zero for k2 and k4. |
| Postawa Sokoła III | Against the same opponent, win four contested Fechtunek or Fortel tests in total or three consecutively. |
| Postawa Alcanlorów I–III | The attacking enemy loses 1/2/3 Initiative. The stance user loses 1/2/2 on each own turn. |
| Postawa Virtona Lenter I–III | Shorten maneuver cooldown by one round down to 4/3/2 rounds. Keep equal or shorter cooldowns and once-per-fight limits unchanged. |
| Postawa Zondro I–II | Remove 1/2 phantom dice from the incoming attack as a separate phantom-only immunity. |

## M5 action fields and spell estimates

The owner resolved three mismatches on December 24. Masowe Cieniste Szpile
I–II and Szpon Cienia II consume a full round. “Całorundowa” means
“Pełnorundowa”. Keep the action in the field and the range, targets and
tests in the description. Szpon Cienia I already has this action. All
three corrected ranks remain manual in Lab. Błyskawiczny Chwyt Za Nadgarstki
I requires two wins. After winning Fechtunek or Fortel, win Walka Wręcz
against the chosen defense to receive the phantom k6. Losing the second
test gives no die. The [guard](../src/domain/data-quality/timingChange.ts)
checks the source, action, text and exact manual effect state where applicable.
[Regression tests](../src/__tests__/scripts/catalogM2.test.ts) cover these inputs.

From `duel-22`, the value policy evaluates Diabelska Egida against the
declared spell's dice and hit chance. A caster with an empty default pool
can still threaten the defender with a 3k10 spell. The [regression](../src/domain/combat-lab/engine/__tests__/restoredReactions.test.ts)
also covers an unreachable spell. The price remains 10 essence.
Earlier recordings retain the old estimate. [Designer](warrior-designer.md)
also checks that each new comparison leaves Egida a source of essence.

## M4 initiative

From `duel-21`, the [Initiative test](../public/data/rulebook/cechy-i-umiejetnosci.json)
still uses the card die and full test modifier. Resolve a tie with identical
unmodified k6 rolls. Repeat only ties. Even a k8 profile facing a k6 profile
has an equal chance in this tie-break. Keep the two established results.

Mocne Rozpostarcie Skrzydeł I reduces the established result by one per
use. After two uses a 9 becomes 7. A new result of 9 on standing replaces
the 7 and starts the next round at 9. The resistance bonus still expires
at round end. See the [combat chapter](../public/data/rulebook/system-walki.json)
and [regression cases](../src/domain/combat-lab/engine/__tests__/wingSpread.test.ts).
Archived fights up to `duel-20` retain the former tie-break. The
`duel-20` Wing Spread penalty carries into subsequent rolls only on this
historical path.

## M4 defensive reactions

From `duel-21`, Nieuchwytność, Tajna Garda, Siłowa Parada and Szczwany
Ruch may be declared even when the attack skips the affected defense.
The action and use are spent. The attack still skips the layer. The bonus
survives for later eligible hits until normal expiry. For example, a shot
cannot consume the extra dodge from Nieuchwytność. A subsequent melee hit
can. Keep positive Strength and Fortel requirements. This ruling leaves
Garda, Garda Pięściarza and Nagła Zasłona under their own triggers.
Archived duels retain their previous options. See the [combat chapter](../public/data/rulebook/system-walki.json)
and [reaction gate](../src/domain/combat-lab/engine/actionEconomy.ts).

## M2 action corrections

Błyskawiczny Chwyt Za Nadgarstki I and Błyskawiczna Dźwignia I each spend
the single `Nadnatychmiastowa` slot. An earlier physical immediate reaction
leaves this slot available. Using either maneuver precludes the other that
round. Both require a winning Fechtunek or Fortel test. Dźwignia requires
a margin of at least four. Preserve cooldowns of six and four respectively.
See the [action example](../public/data/rulebook/podstawy.json) and the
[pending data correction](catalog-m2.md). Automated resolution of these two
maneuvers remains outside this correction.

## M1 and the four affected ranks

The [M1 review](catalog-m1.md) covers a single physical strike with both
weapons, the historical initiative penalty, the order and expiry of
temporary points and the declaration cost of a one-attack defense. See the
[combat chapter](../public/data/rulebook/system-walki.json) for examples.
Fresh duels use the [M4 correction](#m4-initiative). Archived fights keep their recorded effects.

## Priority review

- [Dualista and Balance](warrior-data.md). The proposed split preserves
  the three weapon dice and their modifiers. No new talent is inferred.
- [Nieuchwytność and Instynktowny Atak](warrior-priority.md). Count three
  own turns for the dodge capacity. A placed face contributes to damage
  but cannot trigger a critical, a natural double or a reroll. The report
  distinguishes capacity from a resolved die placement. Neither observation
  measures a counterfactual change in HP.
- [Remaining rank decisions](catalog-review.md). Keep the 64 unresolved
  warrior ranks manual. See the [recovery procedure](catalog-migration.md)
  before any data operation.

## Profile decisions

Use the [profile review](warrior-profiles.md) to choose an attack and equipment.
Tags alone never require a weapon to use a maneuver. The [melee rules](warrior-melee.md)
cover the choice of weapon die, contest penalties and the fist requirement.
The [shot rules](warrior-shots.md) cover both weapons, accuracy and damage.
The [attribute and defense rules](warrior-profile-study.md#attribute-and-defense-rules)
include examples for Napór, Surowa Siła and Długi Naciąg. A two-turn
crossbow skips the next own shot after firing, even on a miss. The shooter
can still react and defend.

## Local catalog review

The [second review](catalog-qualification.md) records the melee costs,
Wampirzy Instynkt, Wężowy Ruch and initiative timing in the
[withdrawal decisions](catalog-withdrawals.md). See the [new rank decisions](catalog-triage.md)
for Popielny Dech, Zmysły Bazyliszka, Dzicza Szarża and Uskok Drapieżnika.
Full Defense blocks hostile penalties even when no direct damage is rolled.

Use the [catalog rulings](catalog-rehearsal.md#rulings-for-this-copy) for
defense timing, dodge pools, Raptowny Uskok, Eteryczność, Szuler,
Fortyfikacja and the three perk clarifications. The combat chapter includes
examples of round counting and stance costs. [Maneuver tests](../src/__tests__/scripts/catalogManeuvers.test.ts)
check the activation window, spell exclusion and the claw declaration.
[Mode tests](../src/__tests__/scripts/catalogModes.test.ts) keep the full-cost
entry check manual. Review the [two assignment decisions](catalog-links.md#character-assignments)
separately from combat effects.

## Where a rule applies

The character sheet records choices, totals and damage entered by the player.
The [round guide](warrior-round.md) describes the actions it tracks. A Combat Lab
selection makes an independent copy. Its strategy chooses among modeled actions.
A strategy choice, an empty database field and the result of a simulation cannot
establish a rule of play. A manual or partially modeled entry stays visible as such.

| Decision | Rule and check | Boundary |
| --- | --- | --- |
| [W1 descriptions](warrior-description-standard.md) | Preserve the source and rank. Describe trigger, target, amount, duration, cost and expiry. Distinguish learning requirements from conditions in combat. | Review proposals offline. Neither catalog changes nor backfills follow from the text alone. |
| [W2 stance and state](../features-to-implement/data-quality-pilot-decisions.md) | Choose before the first turn. Replacing a stance removes its ongoing effects. An independent state persists. Postawa Defensywna V with Ostrość Umysłu gives −3 once per successful physical attack, including two weapons and a maneuver. | No spell bonus. Defensywny Rytm requires no shield in use, raises parry and penalizes the fencing test without lowering the base skill. |
| [W2 reactions and attacks](../features-to-implement/data-quality-pilot-decisions.md) | Roll Pełniejsza Zasłona or Instynktowny Unik once through round end. Koci Instynkt covers the incoming hit and refreshes without stacking. Both hooks charge parry on declaration. | Jager changes the shot's hit test. See the M6 ruling for rank I. Die selection remains manual. |
| [W3 perks](warrior-description-standard.md#w3-perk-review) | Większy Fechtunek is in the entered base. Treat Skupienie na Broni as included unless the player opts in per profile. Count actual weapon dice on both physical weapons, including phantom and ranged dice. | Preserve written totals. See the unarmed exclusion below. |
| [W4 actions and health](warrior-round.md#shared-rules) | One standard pair, separate physical and magical immediate actions and an over-immediate action, or full-round plus over-immediate. Refresh both sides together. Count own turns ending at nonpositive HP. Positive HP clears that count. | No exchanges. An early reaction spends the same round's slot. Track one-turn conditions through the end of the nearest own turn. |
| [W5 coverage](warrior-round.md#complex-rules-and-coverage) | A known trigger can be logged even if the remaining effect is manual. Check the participant's assignments and the reason for omission. | No independent Jager hits or assumed self-only Stadne Wycie. Missing coverage cannot measure effectiveness. |
| [W6 comparison](warrior-balance.md) | Freeze inputs and report outcomes, timeouts and sensitivity separately. | The study establishes no price or catalog change. |
| [W7 one hit](warrior-sources.md) | An addition uses the attack's one reaction and one defense. Only an explicit independent hit opens another window. Chwytne Szpony count both current profiles after stagger and immunity, including phantom dice and excluding temporary additions. | Two weapon dice and one damage die per side add 6 to one hit. No reaction chains. |
| [W8 physical attacks](warrior-maneuvers.md) | HP loss unlocks one Odwet against its source. Garda charges the next physical attack even on a miss. Zapał counts each die rolled once. Echo selects before rolling and keeps the better face. Precyzyjny Cios selects afterwards and keeps the last face. | A barrier loss alone gives no Odwet. Rerolls concern weapon and damage dice, including additional and phantom dice. |
| [W9 targets and defense](warrior-tactics.md) | Nagła Zasłona never makes a shot blockable. Tajna Garda doubles whole parry before spending. Przebijające Uderzenie adds one per two full margin points. | Zamaszysty Cios uses a separate calculator for one shared roll and one removal order, with defense and barrier per target. |
| [W10 equipment](warrior-equipment.md) | Declare shield, heavy armor and unarmed attacks. Keep entered Walka Wręcz values by default. Deduct included Defensywna Walka Wręcz against armed attackers. An armed melee attacker chooses an extra die from existing pools only. | The Lab does not infer gear from a name. Stagger or knockdown alone does not make an armed opponent unarmed. |
| [W10 knockdown](warrior-round.md#knockdown-on-the-sheet-and-in-a-duel) | Test Balance after a shield hit at margin 8 or greater if the defender remains in combat, even if all damage was absorbed. Beat the margin strictly. A prone target can react, loses its nearest turn and stands at the end of it. | The sheet requires manual adjudication. The Lab halves parry and dodge rounding down and updates initiative for the next round. |

## W11 decisions

W11 introduced `duel-10`. At that stage frozen selections from `duel-6` through
`duel-9` keep their previous behavior. The [replay check](../src/domain/combat-lab/persistence/reproduceFight.ts)
rejects W11-only markers on an earlier version. Rebuild the selection from the
character to apply current rules.

| Question | Decision | Check |
| --- | --- | --- |
| Unarmed damage | Remove base damage dice in both pools before applying explicit effects. Keep the fist roll, grades, flat bonuses and dice granted by effects. | With two base dice and one secondary damage die, the omission count is three. The builder and report show the warning. |
| Weapon Focus | Hide the option for a declared unarmed profile. Attribute no part of its bonus to Skupienie na Broni. | The player checks that a manually entered fist total does not already include the perk. |
| Interrupted maneuver | If a reaction staggers the attacker, cancel the unresolved maneuver. Keep paid costs and execute the ordinary restricted hit if legal. | An interrupted Odwet consumes the opportunity. No Echo reroll or shield contest remains. Already resolved effects and independent state modifiers keep their own rules. |
| Initiative | Use the [card die and full modifier](../public/data/rulebook/cechy-i-umiejetnosci.json) both initially and on standing. | Usually k6. Only the standing-up participant replaces their score. A tie-break changes the order within the tied group only. |
| Missing Balance | Keep a valid recorded talent. Treat an empty list as missing data. Compare the k6 + 0 assumption with k6 + 1, + 3 or + 5. | The [profile guide](warrior-equipment.md#resolve-the-attack) distinguishes a recorded roll from a saved variant. No variant writes back to the character. |

Check the [profile and initiative cases](../src/domain/combat-lab/engine/__tests__/warriorW11.test.ts),
[interruption cases](../src/domain/combat-lab/engine/__tests__/warriorRuntime.test.ts),
[replay tests](../src/domain/combat-lab/persistence/__tests__/warriorReplay.test.ts)
and [browser journey](../e2e/warrior-w10.spec.ts).

## W12 decisions

[Combinations and physical shots](warrior-combinations.md) covers the eight
families, sample rolls, comparison conditions and limits of the simulator.
The [combat chapter](../public/data/rulebook/system-walki.json) carries the
player-facing rules. W12 introduced `duel-11`. Compatible older selections
through `duel-10` cannot contain W12 markers.

| Question | Ruling |
| --- | --- |
| Pewny Cios | Choose one surviving melee die before rolling. After rerolls a face at or below its grade uses the grade and disables only that die's critical. Include fists, phantom and additional dice. |
| Ustawiczne Ciosy | Both fighters must fight unarmed. One extra point per blow against that target for 2, 3 or 4 rounds including the successful contest's round. |
| Finta and Podstępne Kopnięcie | The defender chooses fencing or artifice before each roll. A win adds the positive margin for Finta or 2 for the kick. The physical immediate kick accompanies the attacker's own melee blow and can share it with Finta. |
| Rozpłatanie | Take the floor of 10% of the complete melee blow including criticals before defense. |
| Szczwany Ruch | Positive Fortel including the ordinary bonus, excluding the test bonus. Add to remaining general reduction through round end, available immediately on eligible hits, including shots. |
| Aiming | Physical shots only. Pewny Strzał trades one Precision die grade above k2 for +1 on the test. Stabilny Strzał rounds the average of two complete tests up. Resolve one hit and one damage roll. |

## W13 decisions

[Trace a bonus](warrior-modes.md) from the interactive card through a
`duel-12` replay. The rules refer to the opponent who forced the actual
test. Ties never trigger these perks. A new trigger refreshes the same
benefit against that opponent without accumulating it.

| Question | Ruling |
| --- | --- |
| Riposta I–III | Strict loss using Fechtunek. Add rank to each landed physical attack against that opponent on the next own turn. Even a skipped turn expires it. |
| Stalowy Opór I–III | Strict win using Siła. Apply rank after resistance and before ordinary layers against that opponent's next eligible attack, including the current shield blow, a separate maneuver, shot or spell. A miss consumes it. Periodic damage and bypasses do not. |
| Postawa Wojmistrza | Once per landed physical attack and a general round reduction pool. Choose each time the stance is entered at II–V, keep the variant during rank changes and choose at promotion from I. The Lab can plan the choice in advance. |
| Akumulacja Postaw | Raise every active stance by one rank in each of the next 2, 3 or 4 rounds, including concurrent and replacement stances. Never raise a state. The sheet selector still models one stance. [M11.5](combat-lab-bestiary.md#m115-two-stances) models two with Perfekcja in Combat Lab. |
| Exclusion | Only an explicit ban forces exit. A defensive ban includes a stance with both tags. The stance does not return on its own. |
| Offensive and full defensive stances | Ofensywna lowers total available reduction with a floor of zero, leaving resistance intact. Pełna Defensywna prevents offensive actions and permits defensive reactions. |
| Manual values | In Lab apply only explicit mode selections. Ignore active sheet stance and state modifier profiles, preserve other active bonuses and entered sums. |

## M11.5 stance decisions

The owner clarified the interaction on December 29, 2026. The
[combat chapter](../public/data/rulebook/system-walki.json) carries the
player rules. [Combat Lab](combat-lab-bestiary.md#m115-two-stances)
documents the selection procedure and strategy limits.

- **Perfekcja I–III** opens the second slot on declaration. Count the
  current and lost own turns toward 2, 3 or 4 turns. At each round start
  either stance may change. The two families must differ. All bonuses,
  penalties and prohibitions apply. Offensive and defensive tags are
  compatible unless a specific ban says otherwise. Pełna Defensywna
  allows Perfekcja in either slot and forbids the accompanying attack.
  On expiry keep the current primary stance.
- **Przebłysk I** acts before the user's attack or as a reaction. Add
  one rank to each stance active at that moment through round end, on
  top of Akumulacja Postaw and capped per family. Update passives now.
  Preserve defense spent and skip turn-start triggers. Exiting ends
  that stance's increase. The state never receives it.
- **Strzał Dysonansu I** tests Balance once on a physical shot that
  hits, even if a barrier absorbs it or the target has no stance.
  Exceed 3 plus one per full 5 HP lost on the hit. Failure removes both
  stances and blocks entry through the end of the target's nearest own
  turn, including a lost turn. Keep the state and the Perfekcja clock.
  Two slots can reopen at the next legal declaration if time remains.

## M12 duel decisions

The [combat chapter](../public/data/rulebook/system-walki.json) carries the
player rules for all 15 families. The owner confirmed the composite test,
the eligible opponent, the full dodge pool, the order of die removal, the
base Artifice value, the two types of damage die and all shot choices.
See the [melee rulings](combat-lab-contests.md), [reactions and worked
examples](combat-lab-m12.md#defensive-reactions) and [shot rulings](combat-lab-advanced-shots.md).
They apply starting with duel-26. M12 leaves the historical Jager hold
on the stored catalog entries and replaces it only for the three exact
reviewed definitions in the simulator.

## W14 strategy boundary

[W14 decisions](warrior-decisions.md) are automated preferences or an explicit
sequence for the simulator. No action cost, duration or reaction trigger was
changed. The test opener is an explicitly independent attack in a synthetic
fixture. The usual one-hit rule for warrior supplements still applies.
A planned hold uses no action and confers no protection against incapacitation.

## W16 qualification

Under `duel-14`, Niewrażliwość can remove a non-phantom extra damage
die even if it would roll only after choosing the better blow. Choose
before the roll. In a duel, the attacker policy compares the expected
loss across eligible pools. A surviving late die still rolls once.
Pewny Cios can only use a surviving die. Chwytne Szpony count the selected
physical profiles on both sides. A magic profile contributes zero dice.
Pełna Defensywna also prevents maneuvers that inflict hostile control or
status without an offensive tag. Opaque plugins and unclassified debuffs
still need manual review. Keep earlier behavior for saved `duel-13`
and older fights.

## S1 duel corrections

The declared melee threat includes the same Walka Wręcz adjustment as the
resolved blow when the selected unarmed profile has the option to add it
enabled. This uses the effective skill value and ordinary bonus, including
applicable buffs. Profiles with damage already entered as a total keep that
total.

A separate spell consumes its eligible roll modifiers, even on a miss.
Queued melee-only additions stay available for the next melee attack in the
same turn. Interruption can still cancel the maneuver's unresolved addition.
An ability trace links a physical maneuver to the physical attack receipt
that confirms its application, including when a separate spell resolves first.
The spell receipt records retained melee rolls when it carries any forward.
Saved `duel-14` and earlier duels retain their original forecast and roll
consumption.

## M13 duel decisions

[Fortel, bleeding and dice](combat-lab-m13.md#rules-confirmed-with-the-owner)
apply to new duel-27 fights. The attacker's choice for Szósty Zmysł belongs
to the attacking profile, even though the defender pays for the reaction.
A missing phantom damage die prevents Podrzynanie on the current profile.
Do not infer equipment or edit the card to make a reaction or attack legal.
[The study](warrior-maneuver-study.md) records actual uses separately from
eligibility and describes where the policy declined a legal move.

## Evidence limits

The W1 export contains 218 characters. Of 1,500 direct maneuver references,
12 use 10 missing keys on 11 cards. Among the 54 warriors, 598 of 601 references
resolve. The three missing keys occur on two cards. [W16](warrior-qualification.md#historical-identities)
recovered all three identities from the historical catalog by ID. The
original descriptions were empty. Keep the references outside the resolved
denominator until the owner confirms the current abilities.

All 54 warriors lack recorded talent data. In a controlled shield contest,
a rank III attacker with 11 + k8 against 6 + k6 reaches margin 8 or more
in 21 of 48 equally likely pairs. With k6 + 0 or + 1 the target then falls
every time. With k6 + 5 the unconditional probability falls to 32.64%.
For two equal 6 + k6 profiles even rank III cannot reach that margin.
These are probabilities per shield attack against a surviving target.
Use actual defenses and talent data before evaluating a build or pricing a rank.
