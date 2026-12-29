# W15 · Comparing warrior builds

In **Combat Lab → Projektant**, start with **Obrażenia** and select
**Porównaj warianty**. The three [example fighters](../src/domain/combat-lab/analysis/designer/examples.ts)
are synthetic. Use the same seeds to compare the original build with a
copy that adds two points to the selected physical attack.

## Loading a roster

For public cards without a key, Matchupy and Balans share the same visible
card queries as the picker. With a key, the roster uses the protected batch
endpoint. Changing access selects a separate cache. An inaccessible card
cannot supply a participant. Character write permissions stay unchanged.

Adding a caster carries the selected spell offense and the resolved power
specifications into the roster. Wait for spell data before adding the
character. Run the matrix, open a cell, and verify both participants in
the Designer. See the [five-card checks](warrior-data.md#before-integrating-the-code).

## Ability evidence in W17

Use [the ability review](warrior-ability-review.md) to check assignments
before starting. After a run, select **Które zdolności zadziałały?** to
inspect individual ranks or jump to their events. The price panel counts
declarations by fighter and maneuver ID. A strategy may avoid one move
entirely or spend its action without a confirmed effect.

For a worked comparison with one maneuver removed from a full profile,
see [the M14 loadout study](combat-lab-m14.md#reproduce-locally). A
decisive Fortel sample shows the test with the bonus removed at the
recorded rolls. The replay shows HP lost on the whole matching attack,
including a shared hit with Podstępne Kopnięcie or a Precyzyjny Cios
reroll. Any unrelated action breaks this link.

## Reading prices in W18

In **Cena manewrów**, check each move against the control without either
move. Read the gain and gain per listed price separately in A and B.
The control also changes seats. An offline comparison can omit the trial
price. In that case the panel displays the learning price from the frozen
profile. Downloading without editing preserves the absent trial price.
An explicit zero remains valid. A warning marks a reversal, a tie,
a disappearing benefit or insufficient use evidence. The trace in this
view covers seat A. A missing warning cannot establish a fair price.
The [offline price study](warrior-prices.md) checks both seats across
several strategies and rivals.

## Replay checks in W16

W16 added validation on import. [Profile review](warrior-profiles.md)
shows declarations and card warnings when working from a roster. Review
notes from the card stay in the application. The receipt carries the
effective combat profile.

[S1](warrior-stabilization.md) applies the import limits before running a
study, including the replacement profile. Designer imports frozen comparisons
from `duel-13` through [`duel-27`](warrior-profile-study.md#storage-and-replay). Both arms
must use the same rules. The reader validates the combatants, including
nested dice, defenses, skills, buffs and effects, before simulating.
It compares the recalculated results with the receipt before JSON can
turn an invalid number into null. Preserve the original file if import
fails. A matching result establishes repeatability for those inputs.

For new comparisons the [pair check](../src/domain/combat-lab/analysis/designer/variants.ts)
checks Diabelska Egida after removing the competing maneuver. With zero
starting essence, a pair that removes its only source of essence is unavailable
in either order. Starting with 10 essence or keeping another source allows the
pair. Having a source does not guarantee that the policy will use it in time.
Older receipts keep their original eligibility and spell estimate.
It cannot authenticate the file or validate the character sheet.

## Use your own characters

1. Under **Matchupy** or **Balans**, add the subject and a different
   opponent. For a second archetype, add a third character. Select equipment,
   profiles, modes and temporary buffs in the picker before adding each one.
   Select **Porównaj w Projektancie**. This starts a new paired study.
2. Alternatively, calculate the [matrix](../src/application/combat-lab/analysis/MatchupAnalyzer.tsx)
   and select a percentage. The row becomes the subject and the column becomes
   the opponent. This handoff uses the snapshots and policy from the calculation
   even if the form has since changed. It keeps seed zero and the 100-round limit.
   The paired view uses at most the first 1,000 seeds. The matrix includes
   victories on points. Compare it with the sum of elimination wins and leads
   at timeout for the same range.
3. Choose the [comparison](../src/domain/combat-lab/analysis/designer/variants.ts).
   **Obrażenia** adjusts the flat damage pool once per physical hit on the
   selected profile before other effects and mitigation. It leaves weapon dice,
   spells and separate maneuver damage intact. **Ochrona** changes the selected
   armor pool available each round. Resistance stays separate.
   **Archetypy** compares the entire replacement build against the same
   opponent. **Cena manewrów** compares two different moves already on the
   subject's card with equal listed prices. The other moves remain available.
4. Keep strategies, normal distance, opponent, seed range and round limit
   fixed while investigating a change. The two sides can use different
   [strategies](warrior-decisions.md). Use **Przerwij obliczenia** to cancel.
   The previous completed run stays visible after a cancellation or error.
5. Check the breakdown and click any nonempty bar. It opens a seed contributing
   to that bar, preferring a pair where the metric changed. The
   [replay](../src/application/combat-lab/analysis/designer/ComparisonReplay.tsx)
   shows the first differing event with context on both sides. Select any
   other seed to inspect it. Identical event streams have no difference.
6. Write a decision and its limitations. Use **Pobierz porównanie JSON** before
   starting another run, returning to the roster or leaving the view.
   **Odtwórz z pliku** recalculates the study and compares it with the file.
   It leaves the setup form and source cards untouched.

## Read the evidence

- The main comparison uses the subject in seat A. The additional check swaps
  seats and takes each policy along. It reports the subject's elimination wins
  in B separately. Initiative rolls are assigned in seat order. One seed can
  therefore give the same character a different first roll after a swap.
- A win by elimination is distinct from leading on HP when time runs out.
  Equal HP at the limit and mutual elimination each have a separate row.
  Round buckets include all fights. HP loss sums decreases, including damage
  below zero and damage later healed. Only turns skipped for control or
  standing up count as lost. Uses come from recorded maneuvers and reactions.
- The [event comparison](../src/domain/combat-lab/analysis/designer/pairedEvents.ts)
  ignores participant label changes at combat start and maps participant
  identifiers to seats. Initial HP differences count. A change to a declaration
  or a projected threat can precede a different roll. Diverging choices can
  consume random draws in different orders.
- The maneuver comparison includes a control without either move. The price
  metric divides the gain in elimination percentage points over this control
  by the listed learning price. At zero price the ratio is undefined. Editing
  the hypothetical second price changes only that calculation. Different action
  types, cooldowns and conditional requirements can still change actual use.
  Missing or unsupported moves, ambiguous names or IDs, unresolved plugins
  and movement effects are excluded from this selector. A zero-use move
  requires a check of the matchup, equipment, strategy and rule coverage.
- Results describe the chosen panel. They do not measure player preference,
  prove the price is fair or establish balance against other opponents.

## Reproduction boundary

The [worker](../src/application/combat-lab/worker/comparison.worker.ts)
calls the [paired study](../src/domain/combat-lab/analysis/designer/study.ts)
with the existing duel engine and built-in plugins. Each pair uses one
initial seed for both arms. No character or saved simulation is written.
The [local file](../src/domain/combat-lab/analysis/designer/receipt.ts) contains
the source snapshots, change, policies, current rules version, settings,
per-seed results, reverse-seat counts, assumptions, price scenario and note.
It contains private character data when using a roster. Keep it local and
only open your own files. Recalculation checks agreement with recorded
results. It cannot authenticate the file or an edited note. Files are limited
to 8 MiB and require compatible rules and analysis behavior.

See the [technical protocol](warrior-comparison-protocol.md),
[browser checks](../e2e/warrior-w15.spec.ts) and
[qualification plan](../features-to-implement/warriors-w11-w16.md#w16).

## Technical walkthrough

The fixed 128-pair example under `duel-21` gives the following elimination counts.
Use balanced policies, seeds 15001–15128 and an eight-round limit. Each
number in the last column belongs to the same focal character in seat B.
Counts for the two seats must not be added as independent samples.

| Comparison | Original seat, base → variant | Reversed seats, base → variant |
| --- | ---: | ---: |
| Runa → Sawa against Doran | 97 → 27 | 92 → 36 |
| Runa, +2 damage | 97 → 116 | 92 → 119 |
| Runa, +2 armor | 97 → 121 | 92 → 112 |
| Pchnięcie w lukę → Cięcie z rozmachu | 50 → 52 | 60 → 59 |

Keep the [original walkthrough](catalog-m4.md#first-owner-pass) for archived
`duel-20` comparisons. In that version the damage example gave 99 → 116
and 93 → 120. Reopening its file must retain those results. Fresh runs use
the revised tie-break, which can change subsequent die rolls at the same seed.

Runa had two available maneuvers and Sawa had none. Review their repertoires
before attributing the difference to armor. Both +2 changes passed the
10-point review threshold, but their ordering changed when seats switched.
In the original seat, damage reduced mean duration from 5.90 to 4.78 rounds.
Armor raised it to 6.13. Choose a pacing objective before testing other
opponents. For the two price-2 moves, the control had 12 elimination wins
in each seat. The difference between moves was below the threshold
in both seats and reversed sign after swapping seats. Retain the same example price pending other matchups.
These are technical findings from automated trials. A human design review
remains separate.
