# Warrior verification V1–V4

## Review scope

Freeze the W1–W18 candidate at `77f6584`. Compare with the integration
branch at `71b2868` without rewriting either history. Use the
[verification map](warrior-verification.md) to trace the supported
rules. The target decision is whether to invest next in group combat,
change the duel simulator, review the data or change prices.

- **V1.** Review the diff by subsystem, the combat and replay boundaries,
  handbook, architecture and regression evidence. Challenge suspected
  defects with focused examples. Distinguish fresh tests from retained
  results on unchanged files.
- **V2.** Reconcile each of the 54 warrior profiles and all 47 pending
  descriptions against the frozen data, recorded rulings and supported
  effects. Record ambiguities and manual values. Keep all data changes
  pending. The [qualification record](warrior-qualification.md) owns
  the scope of any later data review.
- **V3.** Test the alternatives below with the existing engine.
- **V4.** Report decisions, counterexamples, missing evidence and the
  next check that could change each recommendation. No test approves
  prices, catalog or character writes, deployment or human acceptance.

## V3 protocol fixed before collection

Use the [W18 competitive selection](warrior-prices.md#separate-follow-up-on-competitive-matchups)
without another filter on effect or outcome. Take the 14 eligible
pair–rival cases, eight distinct ordered character matchups and six
Garda cases. Use the archived W18 inputs and screening results, checking
their byte digests first. The same card can recur. These are selected
cases, not a population sample. Retain the W18 default melee assumptions,
normal distance, manual bonuses and no inferred equipment. The rival's
policy is balanced except in the fixed-stance test.

Run `duel-14` with the engine's Mulberry32 stream. Use all 512 fresh
seeds 230001–230512, both seats, and caps of eight and sixteen rounds
in every cell. Each pair of alternatives starts on the same seed. A
different choice can change later roll consumption. The two limits
are dependent views of the same scenarios. Preserve outcomes per seed.
Never stop a comparison early or replace a missing fight.

1. For each of the six Garda cases keep the two [Designer](warrior-designer.md)
   choices and the control without either maneuver. In the Garda arm
   compare the native strategy with two experimental rules. Take that
   specific guard whenever legally offered, or reserve it until public
   expected damage is positive and reaches either a quarter of maximum
   HP or the remaining HP. In smaller windows remove only this choice,
   leaving the original policy to select another action or pass. No
   policy observes future rolls. Record actual uses, granted parry and
   the cost recorded on subsequent physical attacks. Compare each arm
   under balanced, aggressive, tactical defense and conserve.
2. On each distinct matchup retain both complete builds. Compare
   balanced with aggressive, tactical defense and conserve. Separately
   compare +2 flat physical damage with +2 armor protection and no
   change using balanced policies. The increments are sensitivity
   probes without an assumed exchange rate or price.
3. On those complete builds vary one declaration at a time for each
   participant. Test a shield for positive stored block, heavy armor
   for a profile with Zakuty W Stal and at least ten protection, and
   physical shooting for ranged hints. Keep the numbers on the card.
   A declaration can change legal actions. It cannot confirm ownership.
4. Cross the three synthetic [Designer examples](../src/domain/combat-lab/analysis/designer/examples.ts)
   pairwise with both policies balanced. Revisit the [W6 inputs](../scripts/warrior-balance/scenario.ts)
   with no stance, Defensive III and Offensive III at armor 2 and 6.
   Use basic attacks for both actors and current rules. Keep this
   separate from the historical W6 replay and the stored profiles.

## Interpretation

The primary comparison is the subject's percentage of elimination wins
over all scheduled fights. Track elimination losses, draws, leads and
losses on HP at timeout, unresolved outcomes, rounds and HP loss
separately. For a fixed matchup, average paired indicator differences
over seats and applicable strategies within seed before computing the
mean and sample standard error over seeds. Show plus or minus two such
errors as a Monte Carlo diagnostic. No joint inference over all these
contrasts or extrapolation to players is intended.

Prioritize a strategy for further review when it gains at least five
percentage points against the native policy at both caps with both
two-error bands above zero and agreement across seats. Inspect policy
reversals, losses, unused moves and costs before a recommendation.
Call out declaration sensitivities of ten points or more at either cap
for card review. Treat smaller changes and reversals as context. W18
owns the separate price criteria. Compare the output of a second full
run byte for byte and independently check the panel, denominators,
seed-level differences and a sample of saved Designer comparisons.
