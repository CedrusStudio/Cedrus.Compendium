# Warrior verification from W1 to W18

Use this map to close local verification of supported warrior duels. The
[roadmap](../ROADMAP.md#otwarte-prace) owns product status. The
[rulings](warrior-rulings.md) link the handbook, sheet behavior, simulation
boundaries and regression cases. Combat Lab can now take a reviewed warrior
profile through a [current fight](warrior-profile-study.md#storage-and-replay), explain an ability's contribution in replay
and reproduce a Designer comparison from frozen inputs.

| Work | What can close locally | Where to verify |
| --- | --- | --- |
| W1–W3 · Catalog and bonuses | Reproduce the offline inventory and proposal review. Check that the selected maneuver, stance and perk bonuses affect the intended die or defense at the right time. Catalog changes require their own review. | [W1 offline review](../scripts/README.md#offline-warrior-catalog-review-w1), [W2–W3 rulings](warrior-rulings.md#where-a-rule-applies) |
| W4–W5 · Rounds and rule coverage | Reconcile actions, reaction windows and defense on the sheet and in replay. Make partial and manual cases visible in the builder. | [Round contract and coverage](warrior-round.md) |
| W6–W7 · Controlled studies | Reproduce the stance comparison and the one-hit damage accounting. Record the protection and source assumptions with the outcome. | [Stances](warrior-balance.md), [Damage sources](warrior-sources.md) |
| W8–W10 · Physical profiles | Check reviewed ranks under legal and ineligible conditions, including a reaction, an equipment-dependent attack and a knockdown. Check one shared roll against independent defenses in the separate calculator. | [Maneuvers](warrior-maneuvers.md), [Tactics and shared roll](warrior-tactics.md), [Equipment](warrior-equipment.md) |
| W11–W14 · Timing and choices | Verify unarmed dice and interruption, combined maneuvers and physical shots, stance replacement and expiry, and how the strategy spends or holds a reaction. Reproduce earlier fights on their saved rules. | [W11–W14 exit criteria and results](../features-to-implement/warriors-w11-w16.md#w11), [Replay limits](warrior-decisions.md#replay-boundary) |
| W15–W17 · Designer and qualification | Compare copies and replay the first difference from a saved comparison. Identify which assignments are resolved and which are projected. Follow an ability to its event and distinguish declaration, cost, capacity and confirmed effect. | [Designer technical protocol](warrior-comparison-protocol.md#technical-acceptance), [W16 qualification](warrior-qualification.md), [W17 assignments and traces](warrior-ability-review.md) |
| W18 · Balance on reviewed pairs | Reproduce the frozen profiles and paired results under the recorded engine and policy. Read both seats, actual ability use and unresolved outcomes. Compare the original eight-round result with the [longer limits](warrior-prices.md#does-the-round-limit-change-the-comparison). | [Balance study protocol and results](warrior-prices.md) |

The [V1–V4 review](warrior-validation.md) applies these checks to the
W18 candidate and records a separate strategy and equipment study. Use the
[profile review panel](warrior-profiles.md) to check those assumptions when
preparing a new duel.

[S1–S4](warrior-stabilization.md) records the fixes, the repeated
measurements and the remaining conditions for deployment. The later
[profile study](warrior-profile-study.md) checks the selected attacks,
42 more ranks and 221 equal-price pairs on the local candidate.

## Checks for local closure

1. Use the [development checks](development.md#verification) for the changed
   code and the cases linked from the rulings. Check [new bestiary behavior](combat-lab-bestiary.md)
   and historical fixtures at their own engine versions. Keep the saved
   sequence limitation with any result it affects.
2. Walk through the [browser checks](../e2e/README.md#co-jest-sprawdzane) with
   controlled data. Select the equipment, run the worker, inspect an ability
   trace, and reproduce a Designer result. Check the narrow layout.
3. Use a verified export for the [offline relationship review](../scripts/README.md#offline-relationship-review-w17).
   Keep unresolved direct links, reverse drift and missing talent data visible.
   An empty talent list leaves the Balance roll uncertain. A default roll
   belongs in the scenario assumptions. Keep the correction preview separate.
4. Record the revision, inputs and outcome for each run. Historical evidence
   remains tied to its original inputs. W16 used frozen studies and synthetic
   older replays because the exports contained no saved simulations.

The recorded trials support local review of the described behavior. The owner
still reviews proposed wording, relationships and prices separately. Human
usability requires a human trial. Data application and deployment each have
their own acceptance. See the [W16 decisions](warrior-qualification.md#decisions-for-the-owner).

## Next acceptance gates

Use [S1–S4](warrior-stabilization.md) to verify supported duels and
compare reviewed profiles. Resolve card assumptions before interpreting a
price comparison. Group combat, movement, range and encounter extensions
are on hold. Human testing and deployment are separate decisions.
