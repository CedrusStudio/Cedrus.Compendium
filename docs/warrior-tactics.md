# W9 · Warrior tactics in Combat Lab

Open `/combat-lab`. Use a new simulation for the three duel maneuvers
below or the **Zamaszysty Cios** tab for one shared attack. The
[reviewed catalog](../src/domain/combat-lab/engine/warriorManeuvers.ts)
contains the original wording and a Polish proposal for each of ten ranks.
The [offline review](../scripts/README.md#warrior-tactics-review-w9) leaves
the catalog and existing characters unchanged.

## Check a duel

Select a participant who knows the maneuver. To isolate one choice,
use the scripted policy with its exact name and a basic attacker on the
other side. Run a fight and inspect the reaction or contest and the
following attack in replay. To compare several choices, use the value
policy. The two reactions below spend the same physical immediate action
in a round. Each has a separate once-per-fight limit.

| Maneuver | Conditions | What to check |
| --- | --- | --- |
| Nagła Zasłona I–III | Select **Używa tarczy**. A blockable attack, including a blockable magical attack, or a physical shot allows this reaction. Shield rank II/II/III is a learning requirement. | Until round end, add 1/2/3 to ordinary block and +1 to Reflex against physical shots. A shot still bypasses block. The test must beat the higher of distance and modified Reflex. |
| Tajna Garda I | React [even if parry is bypassed](warrior-rulings.md#m4-defensive-reactions). The exclusion of Garda Fechmistrza concerns learning. | Double current parry including bonuses until round end and preserve earlier spending. With 8 and 3 already spent, 13 remain. |
| Przebijające Uderzenie I–III | Add to a melee attack. Cooldown 5/4/3. Test Fechtunek +0/+1/+2 against Fechtunek. At II and III the defender may choose Fortel instead before either roll. | Add 1 to the blow per full 2 points won. A margin of 9 gives +4. A margin of 1, a tie or a loss gives zero. The ordinary attack still resolves with one reaction window and one defense source. |

The shot entry shows whether the increased threshold prevented a hit,
the roll would have given the same result, or distance kept the original
threshold. This uses the same Precision roll.

[The contest](../src/domain/combat-lab/engine/piercingStrike.ts) follows
the defensive reaction. If the attacker becomes staggered during the
reaction, the restricted weapon attack can remain legal while the
maneuver test is cancelled. Losing the defense with Fechtunek can record
[Riposta](warrior-round.md#complex-rules-and-coverage). Choosing Fortel
cannot trigger it. [W13](warrior-modes.md) applies the bonus on the next own turn.

The simulated defender maximizes total test value plus die grade, choosing
Fechtunek on a tie. The value policy estimates the offensive bonus from
pairs of die faces, sampling at most 32 positions per die. The original W9 policy scored Nagła
Zasłona by rank even where the distance threshold dominated Reflex.
[W10](warrior-equipment.md#simulator-choices-and-limits) checks if the
reaction can change the outcome of a physical shot before spending it.
These are simulation choices. A player can save a reaction for later.

## Check one shared roll

1. Open **Zamaszysty Cios**, select rank I, II or III and choose 2 to
   2/3/4 enemies in range, including the primary target.
2. Enter each rolled weapon and damage die once, with its own bonus,
   critical contribution and phantom flag. Enter the flat adjustment once.
3. Enter each target's current defense, earlier usage this round, barrier
   and HP. Use effective values after any relevant reactions.
4. Choose a seed and press **Rozlicz cios**. The seed orders eligible
   dice once. Each target removes a prefix of that order up to its immunity.
   A removed die loses its own bonuses and critical contribution. Phantom
   dice remain. Changing only target order preserves each target's result.
5. Check each [damage breakdown](../src/domain/combat-lab/engine/sweepingStrike.ts).
   Reduce retained critical damage, apply ordinary resistance and remaining
   defense, then spend the full barrier loss. Halve only the remaining HP
   loss, rounding down for every target.

For example, enter faces 6, 3, 4 and 2, bonuses 1, 1, 0 and 0, critical
contribution 3 on die 1, phantom die 3, flat +1 and seed 42. For two
targets with immunity 0 and 1, resistance 1, parry 2 and barrier 3 each,
leave other defenses and spending at zero. The first takes 21 before
defenses. The second discards die 2 and takes 17 before defenses.
Both lose 3 barrier, then 7 and 5 HP respectively. One ordinary hit on
the first would cost 15 HP and 3 barrier.

The calculator handles a single declared strike. Players choose targets,
check range and supply the roll and effective defenses. It does not model
movement, a whole group encounter, cooldown tracking or a saved duel.
In the duel view the maneuver stays explicitly manual.

## Coverage and limits

The W1 export contains 993 maneuver ranks. Of 54 warrior-tagged cards,
25 have at least one W9 family and 10 have all four. Nagła Zasłona appears
on 17 cards, each other family on 16. The three duel families cover
24 distinct cards. Przebijające Uderzenie I has no assignment in this sample.

| Common melee profile without a claw declaration | Duel-eligible assignments out of 598 | Cards with at least one eligible assignment |
| --- | ---: | ---: |
| [W8](warrior-maneuvers.md#coverage-and-limits) | 163 | 43 |
| W9 without a shield declaration | 195 | 43 |
| W9 with explicit shield use | 212 | 44 |

These are scenario bounds for the same matched assignments. Three
unmatched references remain outside the denominator. The 16 group
assignments are excluded from duel eligibility. Every card still has
at least one unsupported assignment. A positive block value alone cannot
establish shield use.

In a first-shot check on the 17 Nagła Zasłona cards, Reflex ranged from 1
to 4. At distance threshold 5 even +1 left the threshold unchanged.
At threshold 3, Precision 4 plus a d8 and 64 seeds per card (920001–920064),
22 of 1,088 incoming shots changed from hits to misses. Use the same
seed for comparison, then check the first divergent event. Different
actions can consume different later rolls. This sample cannot establish
a price change or a general win rate.

## Replay compatibility

W9 introduced `duel-8`. [W10](warrior-equipment.md#replay-compatibility)
introduced `duel-9`. [W11](warrior-rulings.md) introduced `duel-10`.
[W12](warrior-combinations.md) introduced `duel-11`.
[W13](warrior-modes.md) introduced `duel-12`.
[W14](warrior-decisions.md#replay-boundary) introduced `duel-13`.
[W16](warrior-rulings.md#w16-qualification) introduced `duel-14`.
[S1](warrior-stabilization.md) introduced `duel-15`.
[New runs](warrior-profile-study.md#storage-and-replay) use the current rules.
[Replay](../src/domain/combat-lab/persistence/reproduceFight.ts)
requires two distinct participants. A frozen `duel-6` snapshot accepts no
warrior markers. A `duel-7` snapshot can include the five W8 markers.
Neither accepts W9 markers. Older summaries remain readable. Start a new
selection to apply new rules. W6 and W7 studies retain their frozen inputs.

Check [duel tests](../src/domain/combat-lab/engine/__tests__/warriorW9.test.ts),
[shared roll tests](../src/domain/combat-lab/engine/__tests__/sweepingStrike.test.ts)
and the [browser scenarios](../e2e/warrior-w9.spec.ts).
