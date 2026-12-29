# W17 · Warrior assignments and combat evidence

Use this review before comparing real builds in [Designer](warrior-designer.md).
It extends [W16 qualification](warrior-qualification.md) without changing the
duel rules, saved run schema or comparison file format.

## Inspect a character

1. Open **Combat Lab** and pick the character. In **Przed walką**, check
   **Przypisania na karcie**. A rank counts once by its exact direct ID.
   Repeated references and unresolved IDs are shown separately. A missing
   reverse link does not cancel a valid assignment. A reverse link alone
   cannot give a fighter a maneuver or perk.
2. Check **Wybrane do tej walki** for the selected offense, defense,
   initial stance, state and subsequent stance options. The library can
   simulate another grade of a family assigned on the card. The picker
   marks a grade outside the card list as a scenario choice.
3. Open **Manewry i atuty widoczne w profilu** to check listed ranks.
   Expand **Zakres reguł** to inspect manual and partial entries. Verify
   shield, armor, unarmed choice, weapon bonuses and tactical conditions.
   A clean assignment list says nothing about whether the policy can or
   will use a rank against this opponent.
4. In Designer opened from a roster or matrix, expand **Sprawdź karty
   przed porównaniem**. Check both opponents for archetype and price
   comparisons. Counts refer to the cards at roster capture. Each arm
   has its own projected abilities.

Only the visible card's loaded rows contribute to the online check.
A partial projection or a cached edit may lack reverse evidence.
**Brak danych** means unknown. A live picker cannot discover every
orphan elsewhere in the catalog. For a full graph, use the
[offline review](../scripts/README.md#offline-relationship-review-w17).
Counts stay outside the combat snapshot and portable files.

## Inspect the result

[M14](combat-lab-m14.md) gives a worked example of a bonus that changes
a test while the target loses no HP. A decisive test has priority over
an ordinary use when choosing the single example for a series.

- For one live or saved duel, expand **Zdolności w tej walce** and a
  named ability. Choose a numbered entry to pause playback, leave the
  decisions filter and focus the original event. A related entry can
  lead back to the trigger or queued addition.
- For a comparison, open **Które zdolności zadziałały?**. Choose the
  baseline or variant, side and filter. Select a sample to reproduce the
  exact seed and event. This marker is independent of the first difference
  between arms. Identical runs can still have a sample.
- The [series](../src/domain/combat-lab/analysis/abilitySeries.ts) counts
  each observation category at most once per fight and ability. It counts
  all declarations and reactions separately. Categories overlap. The
  denominator is the original seat series for that arm. Neither the price
  control nor the seat swap adds to it. Files contain the existing
  comparison data. Import reconstructs this view from the frozen profiles
  and replayed events, including for supported older rules.

| Observation | Evidence and limits |
| --- | --- |
| Declaration or reaction | Exact maneuver ID and actor in the log. This alone cannot establish resolution. |
| Activation | Entry, rank change, trigger or successful setup. |
| Capacity or cost | A granted bonus, a defense pool, a change to critical parameters, added bleeding turns or an incurred cost. A pool can remain unspent. |
| Confirmed effect | A specific receipt or unambiguous linked sequence shows resolution, for example a bonus applied before defense. It need not change final HP or the winner. |
| Failure or interruption | A failed test or a recorded interruption during the relevant window. |
| Partial trace | Examples include queued rolls, consumption without a measurable result, a capped heal or a deferred change. |
| No trace | No qualifying receipt for that projected ability. Check fixed bonuses, unprojected ranks and older log limitations before concluding it was idle. |

The [reader](../src/domain/combat-lab/analysis/abilityEvidence.ts) separates
the two fighter slots even on a mirror match. It tracks maneuver IDs,
projected perk names and ranks, and modes by owner, slot and family.
A family can enter with different grades or variants. The event carries
the effective grade and choice when logged. Name-only ambiguous events
cannot resolve a particular rank. A source-less total cannot prove how
many HP one ability removed.

## Offline findings

The verified 23 December 2026 W16 export contains 2,950 records in 22
collections. The same 54 tag-selected warriors were inspected among
218 characters. The four catalogs cover maneuvers, stances, states and
perks. Counts below describe this copy only.

| Scope | Broken card links | Distinct missing IDs | Missing reverse links | Reverse links to absent cards |
| --- | ---: | ---: | ---: | ---: |
| All characters | 41 | 31 | 1,201 | 47 |
| Warrior cards | 28 | 20 | 614 | 0 |

Eleven warrior cards have unresolved links. Earlier catalogs establish
all 20 missing warrior IDs and 30 of the 31 overall. No direct or reverse
array repeats the same ID in this copy. Eighteen broken perk links on
nine warriors have a unique same-name, same-grade counterpart already
on that card. The old descriptions do not establish rule equivalence.
The remaining ten warrior links include a different assigned grade of
**Potężne Uderzenie**, two **Jeździectwo** ranks and seven references
related to necromancy. Preserve the current grades pending review.

The review-only preview groups 18 stale-link removal candidates and
1,201 reverse additions into 446 field changes. It grants no ability,
removes no orphaned reverse reference and makes no live change. Even
after this projection 23 broken links across all cards would remain.
Review any data correction separately from the simulator.

## Technical series

The default equipment selection passed the file schema for all 218
profiles. Each warrior faced the next warrior in export order, wrapping
at the end. Use the balanced policy on both sides, seeds 15001–15004,
normal distance and eight rounds. Compare +2 physical damage, +2
protection and the second following archetype. For price, take the
first eligible equal-price pair in the projected order on each card.
Of 89 possible price pairs on these profiles this samples 40.

All 202 comparisons reproduced their receipts and ability summaries.
Both moves were declared in their respective variants in 29 of the
40 trials. Eight trials declared only one move and three declared
neither. In 26 trials both moves had a confirmed effect. For example,
Echo can roll a second die without improving the first result. An
increase in available defense also needs separate interpretation.
Removing trials with a broken direct link on either card leaves 15
of those 26 for initial inspection. This selection favors observable
effects and cannot estimate the average value of a move.

## Inputs to W18

See [the W18 findings](warrior-prices.md#findings-and-recommendation).
Select fighter pairs with a documented equipment profile and reviewed
assignments. Separate uncertain builds. For price comparisons, verify
both maneuvers were declared, identify what the trace can establish,
then compare against neither, repeat with seats exchanged and vary the
opponent and strategy. Short technical series cannot settle balance.
