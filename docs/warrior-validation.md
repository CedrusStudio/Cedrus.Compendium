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

## V1 findings

The 20 commits beyond the common ancestor at W18 change 357 files,
including 108 test or spec files. Main already includes W1. The one main
commit outside the branch at review time changes documentation. The
review traced the rule, decision, log, replay, projection and data-write
boundaries. It sampled individual paths and does not establish coverage
of every combination in the branch.

A fresh regression run passed 1,210 tests in 97 Vitest files and
three Node study tests, including two for Guard timing. ESLint on
changed scripts and TypeScript passed. The runner rejected an incomplete
archive without creating a result. V1 verified the prior W16–W18
evidence including 23 source fingerprints and 419 W18 files. W18's
3,901 passing unit tests, 57 isolated database tests and 85 Playwright
cases are retained evidence on unchanged application, schema, lockfile
and browser tests. The earlier skipped empty-offense case remains
open. These totals overlap. Do not sum them.

The following synthetic counterexamples at seed 33 reproduced on the
W18 candidate. They remain open. The 54 stored profiles contain no
spells and use entered damage sums. The counterexamples do not change
the recorded W18 or V3 calculations.

| Priority | Observed behavior | Acceptance case for a correction |
| --- | --- | --- |
| P2 | After Prawy Sierpowy, an immediate spell deals 20 and the subsequent 5-point blow loses its +2. The [spell path](../src/domain/combat-lab/engine/runCombat.ts) clears pending roll modifiers. | Expect 20 and 7. Keep the parry cost and clear melee bonuses on their proper use, expiry or interruption. |
| P2 | An intervening spell closes a pending Rozpłatanie trace. The physical receipt shows +1 and the [evidence reader](../src/domain/combat-lab/analysis/abilityManeuverEvidence.ts) reports no confirmed effect. | Match the eligible physical event and count its effect once. Test spell-first, no spell and interruption. |
| P2 | With manual martial damage addition enabled, [declared threat](../src/domain/combat-lab/engine/ai/declaredThreat.ts) sees 5 where [resolution](../src/domain/combat-lab/engine/resolveAttack.ts) applies 5 + 10. Balanced declines a legal guard. The subject finishes on 0 HP versus 5 with the guard. | Include the public flat modifier once. Keep the default entered sum unchanged. Test both settings. |
| P3 | A +98 temporary change takes weapon grade 3 to 101. A study completes but [file validation](../src/domain/combat-lab/analysis/designer/receipt.ts) rejects the profile. | Apply the same profile bounds before work starts and on import. Explain the rejected field. |
| Conditional | Main writes `duel-2`. The branch's [replay boundary](warrior-decisions.md#replay-boundary) begins at compatible `duel-6` inputs. Historical aggregates can still display. | Inventory existing saves before release. Preserve their original version and summaries. Never reinterpret an old log under a newer ruleset. |

Use the same attack eligibility for consumption and trace completion.
Reuse the engine's public flat contribution in prediction without
exposing future rolls. Preserve the old replay path for any change to
results or the recorded choices. Avoid adding another independent
resolver to the UI. Keep [transactional catalog operations](../scripts/README.md#guarded-content-change-sets)
separate from the simulation.

## V2 findings

All 54 stored base profiles match the export numerically. A review
flag means a profile assumption can affect a decision. It does not
establish an incorrect card. Forty-four cards have a high-priority
question. The [W17 relationship counts](warrior-ability-review.md)
still apply. No direct or inverse relationship was changed.

| Inspect first | Evidence in this copy |
| --- | --- |
| Physical attack mode | Seven cards have ranged evidence. Ten have an unarmed alternative. One single-weapon profile has a maneuver referring to the second weapon. |
| Shield and armor | Nineteen cards have 42 assignments requiring a shield. Seventeen have positive block. The stored block does not declare shield use. Of 15 Zakuty W Stal wearers, eight start below the required ten protection. |
| Manual values | Eight parry totals match martial skill plus Defensive Martial Arts. Keep entered values. Seven cards have a separate undead critical reduction outside the projection. Six cards carry conditional text in nine profiles. |
| Modes and talents | The 83 stance links on 25 cards do not select a stance. All 54 talent lists are empty. Check assumptions before comparing actual knockdown or stance builds. |

The W16 [four draft batches](warrior-qualification.md) cover 47 ranks
in 22 families, with 317 direct warrior assignments. The review
recommends 24 substantive revisions, 12 optional clarifications and
11 unchanged drafts for owner review. Resolve Odwet consumption,
guard reaction windows, shot Reflex, eligible enemies for a shared
attack, the remaining target after a shield hit, reroll choice,
unarmed conditions and independent Finta and kick bonuses first.

All 47 original and W16 description pairs retained their projection.
All 36 proposed new wordings failed the current strict recognition
check, including three group ranks with a specific manual explanation.
Keep the current descriptions and all pending approvals. Add each
reviewed wording to the [rule matcher](../src/domain/combat-lab/engine/warriorManeuvers.ts)
alongside the previous one, test near misses, and verify identical
projection before preparing a replacement batch. Preserve requirements,
price, cooldown, action and existing assignments.

## V3 results

The [runner](../scripts/README.md#offline-warrior-validation-v3) used
`c969e92` and Node 26.15.0. The main panel comprised 245,760 guard,
120,832 build, 6,144 archetype and 12,288 stance fights. The two
385,024-fight runs had identical result bytes. An independent calculation
verified assignment, denominators, seed contrasts, standard errors and
preservation of earlier eliminations. The application imported all 44
balanced comparison files, covering the ordinary damage, protection and
maneuver arms. A separate 45th import compared the rival's melee and
shooting profiles from that rival's perspective and reproduced the
opposite elimination counts. Experimental policies remain outside Designer.

### Stored builds

- In the one ranged sensitivity, changing the rival's attack declaration
  from melee to physical shooting took subject elimination wins from
  804 to 117 of 1,024 at both limits. The difference was −67.09 points
  with a two-error band from −70.10 to −64.08. The switch changes
  legal actions and defense. Do not assign the whole gap to a single
  stat. This was the only declaration contrast over ten points.
- With all moves available, +2 damage beat +2 protection in five of
  eight matchups at eight rounds and three at sixteen. In one matchup
  the gap changed from +32.52 to −0.49 points. Another retained a damage
  advantage of +18.16 and +8.40 points respectively. These are matched
  increments. They supply no general price ratio.
- Aggressive gained 10.45 points over balanced in one eight-round
  matchup, then 0.39 at sixteen. Conserve lost 6.93 and 6.35 there.
  Tactical defense and balanced produced identical stored outcome
  sequences and tracked totals for these eight builds. This panel
  cannot establish that the policies are interchangeable.

### Guard timing

No experimental guard strategy passed the five-point rule. Against one
opponent, forcing the first legal guard cut eight-round eliminations
from 2,052 to 904 of 4,096 and reduced elimination losses from 40 to
zero. At sixteen rounds it scored 4,020 versus 3,980 eliminations.
The original reserve threshold produced exactly the same recorded
outcomes and totals as immediate use in all six matchups.

Two additional diagnostics were defined separately **after** observing
that tie. They were repeated byte for byte. They do not add independent
seeds to the original estimates.

1. With fresh seeds 231001–231384 compare native, earliest and a 50%
   threshold with the same remaining-HP exception. Use all six matchups,
   both limits, four strategies and two seats. In 110,592 fights the
   25% threshold would have admitted all 58,144 offered windows of the
   earliest arm. The 50% policy used the earliest choice in five
   matchups and never spent the guard in the sixth. Neither simple
   threshold demonstrates a benefit to waiting for a later blow.
2. Use the two one-round [W14 probes](../scripts/warrior-decisions/design.ts)
   with their exceptional independent opener and 35% stun chance.
   Replace the focal choices with Garda II at Fencing 8. Use 232001–232512,
   both initiative orders and both seats. Of 8,192 simulated fights,
   the seat copies matched. Count one seat and both orders. With a
   weak opener, immediate use yielded 872 survivors of 1,024 versus
   704 when reserving for the larger threat. Waiting missed 396 uses.
   With a strong opener, both policies reacted immediately and yielded
   1,022 survivors. This checks one-round survival. The attack cost can
   extend beyond the observation window.

### Synthetic benchmarks

| Subject and fixed rival | Eight-round KO wins | Sixteen-round KO wins |
| --- | ---: | ---: |
| Designer duelist vs spear | 76.95% | 77.64% |
| Designer duelist vs shield | 62.21% | 70.02% |
| Designer spear vs shield | 11.72% | 39.16% |
| W6 armor 2, no stance / defensive / offensive | 27.15 / 33.79 / 37.70% | 27.15 / 33.98 / 37.70% |
| W6 armor 6, no stance / defensive / offensive | 57.52 / 66.41 / 65.63% | 57.52 / 71.09 / 65.63% |

Each figure uses 1,024 fights. Offensive III at armor 6 scored 672
wins at both limits (65.625%, rounded up at the half). The examples
have different maneuver
kits. The stance rows hold the fighter and opponent fixed within the
row. Rank III Offensive led on light protection in these conditions.
Rank III Defensive led on the heavier profile after sixteen rounds.
Do not infer a class ranking from these examples.

### Evidence reconciliation

The main panel and two diagnostics together account for 503,808
simulations per run. Of these, 385,024 use the pinned V3 runner.
The two diagnostic scripts and results are retained with the private
study evidence. Comparison imports and the repeated execution check
reproduction and contribute no additional observations. The stored
outcome order is by seed, with the subject in metric slot A even after
the seat swap. In the shooting case, the reversed subject check yielded
220 melee and 907 ranged elimination wins for the opponent. Both sums
with their respective subject wins equal 1,024.

## V4 decision record

1. **Keep prices and ranks.** Confirm the intended attack type and
   actual equipment before any new pricing study. Show the explicit
   declaration beside the result. Reassess the flagged matchups on
   reviewed sheets, then use held-out opponents and both limits.
2. **Hold automatic catalog changes.** Compare each approved wording
   with its earlier mapping, keep manual rules visible and recheck
   the 28 unresolved direct links separately. The reviewer proposes
   changes. The owner approves wording and writes independently.
3. **Stabilize the duel before expanding it.** First reproduce and
   correct the P2 findings above with historical replay checks. Align
   export validation and decide the compatibility scope for existing
   saves. Repeat the affected studies on any changed engine.
4. **Next test a two-on-two encounter** with a shared clock, shared
   attack roll, separate defenses and per-target reaction windows.
   Continue with movement and range, actual monsters and encounter
   calibration. Keep expanded magic later. The [verification map](warrior-verification.md#next-acceptance-gates)
   lists the acceptance cases. Human adjudication and playtesting
   remain open. This review grants no deployment approval.
