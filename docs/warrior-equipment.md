# W10 · Equipment and unarmed combat

Open `/combat-lab` and start a new duel. The [rulings index](warrior-rulings.md)
tracks the sheet, simulator and manual cases across the warrior work. The [combat chapter](../public/data/rulebook/system-walki.json)
defines the rules at the table. The [reviewed descriptions](../src/domain/combat-lab/engine/warriorManeuvers.ts)
and [offline review](../scripts/README.md#equipment-review-w10) cover eleven ranks.
These projections leave the catalog, character totals and earlier fights intact.

## Check the selected profiles

1. Choose the attack and defense profiles. Select **Atakuje bez broni** only for
   an unarmed melee attack. A name, a fist icon, the skill and the presence
   of a maneuver cannot tell the Lab how the character is attacking.
2. Keep the existing totals unless you know a skill is missing. In **Premie
   Walki Wręcz**, select missing parry and damage contributions independently.
   Each adds the signed skill value plus its bonus once, excluding test bonuses.
   In an unarmed profile this skill replaces Fechtunek for parry. If the stored
   number already includes Fechtunek, prepare a suitable defense first.
3. For an unarmed defender with **Defensywna walka wręcz**, the stored parry
   normally includes the highest reviewed rank. Against an armed attacker
   the Lab subtracts that rank. Against another unarmed fighter the Lab keeps
   the total. If the profile omits the perk, enable the third option. The Lab
   will then add the rank only against unarmed attacks.
4. Recheck the options after changing profiles. Changing defense clears the
   parry choices. Changing offense or attack kind clears the unarmed choices.
   Shield and heavy armor are explicit declarations. Check both after a gear change.

| Example with skill 6 and perk II | Parry vs armed | Parry vs unarmed |
| --- | ---: | ---: |
| Stored 8, both included | 6 | 8 |
| Stored 6, only perk missing | 6 | 8 |
| Stored 0, both missing | 6 | 8 |

These are three ways to represent the same fighter. A reactive parry bonus
is separate. In the W1 export, 79 of 218 characters had positive skill.
On 10 of those 79 the default parry was below the skill. Eight of the ten
Boxer Guard cards matched skill plus perk exactly. These observations support
a conservative default and cannot establish how each author entered a total.

An explicitly unarmed profile omits the base counts of both damage pools
before applying buffs. The fist roll, flat amounts, die grades and dice
granted by effects remain. Check the warning in the builder and the saved
report. Weapon Focus has no automatic contribution or attributed share
here. If somebody typed that perk into the total, prepare a fist profile
without it. The Lab cannot infer how that total was calculated.

## Resolve the attack

An armed melee attacker against an unarmed target chooses an extra weapon or
damage die from an existing pool. With no damage pool only the weapon is
available. Two unarmed fighters get no such die. A stunned target cannot
fight and qualifies for this particular advantage. Stagger or falling alone
does not qualify. Adjudicate other causes of complete incapacity at the table.
A prone target independently grants an extra weapon die to a melee attack.

Use a scripted action with the exact maneuver name for a controlled check.
Inspect the attack, reaction and next turn in the replay. A standard maneuver
and its ordinary attack share one standard action and one defense window.

| Maneuver | Conditions and resolution |
| --- | --- |
| Rycerski Ruch I | Once per fight. Select one weapon for the next melee blow. Add a die of that weapon before immunity, preserving its modifiers, critical and phantom rules. |
| Zakuty W Stal I | Once per fight as a reaction. Heavy armor must have 10 unspent protection. Reduce armor protection by 10 and increase immunity by 1 from this hit through round end. Other reduction cannot pay the cost. |
| Podkulenie Ogona I–III | Use a shield. Add 2/3/4 block through round end alongside the ordinary attack. This stacks with Nagła Zasłona. Shield grade concerns learning. |
| Atak Tarczą I–III | Use a shield in melee. Roll Siła with −1/0/+1 against the defender's choice of Siła or Zręczność. Choose before rolling. A win adds 1 plus the margin to the single hit. A tie or loss leaves the ordinary hit. |
| Garda Pięściarza I–III | React to an unarmed blow with positive Walka Wręcz including its bonus. Add that value to parry against unarmed attacks until round end. Subtract the same amount from the next physical attack even in another round. A miss consumes the cost. |

At a shield margin of at least 8, a surviving defender tests **Zachowanie
Równowagi** after the hit even if protection absorbed everything. Roll the
talent die with its entered bonus. Without the talent roll k6 with no bonus.
The roll must exceed the margin. A tie fails. For ST 8 even k6 + 1 fails
on every face. With k6 + 3 only a 6 succeeds. With k6 + 5 a 4, 5 or 6
succeeds. These figures assume the shield contest already reached margin 8.

An empty list means **missing data**. In the W1 export 215 of 218 characters,
including all 54 warriors, have empty talent lists. Only three have entered
Balance rolls. The Lab uses the first valid recorded die and bonus. Otherwise
open **Zachowanie Równowagi** under defense to compare the assumed k6 with
k6 + 1, + 3 or + 5. Keep the seed and profiles fixed. Read the report for the
assumption, card value or temporary variant. This choice never writes to the
character. Confirm the talent data before using results to set a price.

A fallen defender may react. Halve parry and dodge separately, rounding
down. Keep full block. Tajna Garda doubles current whole parry before spent
points are deducted. Parry 5 becomes 2 while prone and 4 with that reaction.
Halve the Strength test modifier against a standing opponent. The target
misses the nearest own turn, gets up at its end and rerolls its initiative.
At the start of combat and after standing, use the Initiative die on the card
(normally k6) plus value, bonus and test modifier. The new order starts next
round. The standing opponent keeps its roll. A tie-break changes only the
order within the tied group. It leaves the established totals intact.
Use the [unmodified tie-break](warrior-rulings.md#m4-initiative).

## Simulator choices and limits

- Shield defense uses the higher total test value plus die grade, preferring
  Siła on a tie. The value strategy estimates bonus damage before defense.
  It does not price the missed turn. For Rycerski Ruch the automatic choice
  favors the higher expected weapon die. A player may choose differently.
- The armor estimate compares the next die removed with the 10-point cost.
  Check the actual pool, immunity and remaining armor. The estimate ignores
  future hits. Better protection against a single large die can be worse
  against many small dice.
- Against a physical shot the value strategy saves Nagła Zasłona if no
  possible die face can turn a hit into a miss. It checks the possible range
  before the roll. Scripted decisions and blockable attacks retain their own
  behavior. A saved reaction need not change the damage or winner.
- On the same W1 melee test profile as [W9](warrior-tactics.md), without
  claws or declared gear, 210 of 598 resolved warrior assignments qualify.
  A shield raises that count to 252. With heavy armor and 10 available
  protection it reaches 267. Against a declared unarmed opponent it reaches
  277. The last two figures assume a qualifying test profile. Only seven of
  fifteen holders of Zakuty W Stal had a defense with at least 10 protection.
  Three unresolved links on two cards remain outside the denominator.
- Thirty-three of 54 warrior cards have a W10 maneuver. A 32-seed comparison
  per card against a fixed opponent measures this scenario only. Changing
  an action changes later draws. Inspect the first divergent event before
  attributing a win to one rule. The separate [sweep calculator](warrior-tactics.md#check-one-shared-roll)
  still takes an entered shared roll.

## Replay compatibility

W10 introduced `duel-9`. [W11](warrior-rulings.md) introduced `duel-10`.
[W12](warrior-combinations.md) introduced `duel-11`.
[W13](warrior-modes.md) introduced `duel-12`.
[W14](warrior-decisions.md#replay-boundary) introduced `duel-13`.
[W16](warrior-rulings.md#w16-qualification) introduced `duel-14`.
[S1](warrior-stabilization.md) introduced `duel-15`.
[New runs](warrior-profile-study.md#storage-and-replay) use the current rules.
[Replay](../src/domain/combat-lab/persistence/reproduceFight.ts) accepts
compatible frozen `duel-6` through `duel-24` snapshots. It preserves their
previous interruption behavior and the pre-W10 shot strategy and incapacity
rules where applicable. W11 comparison and omission markers require at least
`duel-10`. Rebuild from the card to apply the new rules. Check the
[W11 cases](../src/domain/combat-lab/engine/__tests__/warriorW11.test.ts),
[engine cases](../src/domain/combat-lab/engine/__tests__/warriorW10.test.ts),
[replay tests](../src/domain/combat-lab/persistence/__tests__/warriorReplay.test.ts)
and [browser journey](../e2e/warrior-w10.spec.ts).
