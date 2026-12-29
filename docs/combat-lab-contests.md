# Combat Lab melee contests

Starting with `duel-26`, the seven families below join a standard melee attack
in a one-on-one fight. Their [catalog entries](../src/domain/combat-lab/engine/duelRules.ts)
define which ranks and wordings qualify. Atak Szubrawcy and Czinkciarz require
the opponent's selected profile to be unarmed.

The attacker declares and spends the maneuver. The defender can react before
either test die is rolled. The engine picks the defense with the highest
`test value + die grade`. In a tie between options it uses the option listed
first. A test value includes the stat's value, bonus and test-only bonus.
Each side rolls one die. For the two composite contests the die always comes
from Walka Wręcz, and both stats and the listed flat modifier contribute to
the total. A contest succeeds only when the attacker scores higher. A tie
or loss leaves the ordinary melee hit. A reaction that staggers the attacker
removes the pending addition. An interruption that prevents the attack also
prevents the contest.

| Maneuver | Attacker's pool | Defender's choices | Result on a win |
| --- | --- | --- | --- |
| Atak Szubrawcy I–III | Walka Wręcz + Fortel | Walka Wręcz + Fortel or Walka Wręcz + Siła | Add one phantom k4, k6 or k8 damage die for ranks I, II or III. |
| Czinkciarz I–III | Walka Wręcz + Fortel, with +0, +1 or +2 on ranks I, II or III | Walka Wręcz + Fortel or Walka Wręcz + Siła +2 | Add one damage per point of winning margin. |
| Niski Kopniak I | Fortel | Fortel or Siła | Add one ordinary k4 damage die with a −1 adjustment. Niewrażliwość can remove the die and its adjustment together. |
| Sztuka Zabijania I | Fortel | Fechtunek or Fortel | Add the attacker's authored Fortel value before active profiles and all bonuses. |
| Chwyt Szelmy I–III | Fortel | Siła with +3, +2 or +1 for ranks I, II or III | Add the target's current Siła value and its current bonus. The test-only bonus and the maneuver's test modifier apply only to the roll. |
| Rozprawa Fechmistrza I | Fechtunek | Fechtunek or Fortel | Add one phantom damage die with grade equal to the number of whole points in the margin, capped at grade 15 (k30). A margin below 1 grants no die. |
| Przełamanie Gardy I | Walka Wręcz −3 | Walka Wręcz, Fortel or Zręczność | Change the hit to direct damage. Resistance, armor, unique reduction and the barrier still apply. The defender retains unspent parry, dodge and block. |

The attack rolls the pending pools and applies defense once. The replay shows
the selected test pools and results. The hit shows the retained face of a
maneuver damage die or its removal by Niewrażliwość. Ability evidence links
the contest to the resolving hit, including an outcome where the barrier
absorbs the entire hit. [Contest regression cases](../src/domain/combat-lab/engine/__tests__/duelContests.test.ts)
cover the catalog ranks in both seats, as well as deterministic mitigation,
ties and interruptions.
