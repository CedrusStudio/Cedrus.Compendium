# Advanced shots in Combat Lab

Select **Dystans fizyczny (łuk/kusza)** and the offense for the shot. Use a
scripted policy with the maneuver's name to check one use. The maneuver uses
its catalog action and cooldown and resolves in the shot's usual reaction
window. Catalog weapon tags identify the reviewed ranks. A physical ranged
profile can use these rules without a separate weapon declaration.

| Maneuver | Resolution |
| --- | --- |
| Jager I | Choose one phantom die from k2 to k30 in steps of two faces. Subtract the die's grade minus 2, with a minimum of 0, from the hit test. |
| Jager II–III | Choose one phantom die from k2 to k20 for II or up to k30 for III. Subtract half the die's greatest face from the hit test. |
| Seryjny Strzał I–III | Choose k4 with a penalty of 1. Rank II also offers k6 with a penalty of 2. Rank III adds k8 with a penalty of 3. Add the chosen phantom die and apply its penalty to the hit test. |
| Rozsądny Strzał I | If the shot beats the final threshold by at least 5, set one surviving weapon die to its maximum before rolling damage. Keep the die's weapon bonus. The placed result cannot crit, trigger a double or be rerolled. |
| Mistrzowski Strzał I | On a hit, add one phantom damage die with a grade equal to the number of whole points over the final threshold, capped at grade 15 (k30). A margin below 1 grants no die. |

The final threshold is the higher of distance ST and current Reflex with any
cover. The hit test beats it only on a strict win. Phantom additions resolve
as damage dice of the same blow and survive ordinary Niewrażliwość. A miss
spends the declaration and skips the damage roll.

The builder records optional die choices by maneuver rank on the selected
offense. Jager defaults to k4 at rank I and k2 at II–III. Seryjny Strzał
defaults to k4. For Rozsądny Strzał with two weapon pools, select a preferred
pool or let the Lab choose the surviving weapon die with the largest expected
damage gain from placement. If the preferred pool has lost all its dice,
the Lab checks the other pool. Equal automatic estimates favor the main
weapon. The resolved snapshot stores these preferences for replay.

The replay shows the final margin, any hit penalty, the added die and its
retained face, or the placed weapon die. Ability evidence distinguishes a
miss, a hit below the placement threshold, a hit with all weapon dice removed,
and a resolved addition or placement. The value policy estimates accuracy and
damage with the configured die, and cover can reduce a margin-dependent
benefit even when the shot remains a hit.

[Advanced shot tests](../src/domain/combat-lab/engine/__tests__/advancedShots.test.ts)
exercise rank admission, selected hit penalties, final margins, immunity,
critical handling and replay receipts. See [shot maneuvers](warrior-shots.md)
for the earlier shot rules and [replay compatibility](../src/domain/combat-lab/persistence/reproduceFight.ts)
for the supported versions.
