# W18 · Testing equal-price warrior maneuvers

## Decision and protocol locked on 23 December 2026

The owner decides whether to review a rank's price, adjust a strategy,
verify a character sheet or keep the current design. The hypothesis is
that one option adds at least 10 percentage points more elimination wins
than the other in the same fixed panel and stays ahead across seats,
rivals and strategies. A second question is whether either option
actually improves on keeping neither. Price is a learning cost. The
duel spends action slots and cooldowns, never the listed price.

The source is the [W17 cohort](warrior-ability-review.md#technical-series)
at `fe0e00139bfb45c1b6ff7b103475aa95634462be`, using the full W16 export
with manifest SHA-256
`fa967b108ce61300c81cc365198d1ecc1a77a7ec4d219381f3cbc1b9b5d49c1f`.
Use the frozen default melee selections to reproduce W17. Audit active
profiles, manually entered bonuses and missing links before interpretation.
Keep any equipment alternatives as separately labelled sensitivities.
Missing information is not permission to change a character.

1. Reconstruct the W17 first eligible pair on each of 40 fighters. Select
   the 15 cases where both arms recorded an effect at least once on
   seeds 15001–15004 and neither card had broken direct links. Freeze
   this list before the new runs. This selection favors observable effects.
2. Run these 15 first. Also screen all remaining eligible pairs, including
   the price comparisons without use or effect in W17. The expected total
   is 89 pairs across 54 fighters. Keep separate results for any scenario
   with broken links. Record omitted fighters and equipment caveats.
3. For each pair, use opponents at offsets +1, +7 and +19 in W17 order,
   wrapping around the list. This includes the W17 rival. Hold the rival
   at balanced. Cross balanced, aggressive, tactical defense and conserve
   for the subject with each rival. Use normal distance, eight rounds,
   both seats and the same three builds from Designer. Keep one of the
   two ranks or neither. Preserve every other action. Do not force use.
4. Screen seeds 180001–180128. Independently of screening outcomes,
   repeat all 15 shortlisted pairs on 181001–181512. Use distinct seed
   ranges to avoid reusing W17 results as confirmation. For the
   profiles with Boxer Guard, explicitly declare unarmed combat as a
   sensitivity against the original rival on shared screening seeds
   with both policies balanced. Only compare pairs still eligible. Keep
   the recorded manual sums and exclude base extra damage dice per W11.
5. The primary endpoint is the percentage of all fights won by the
   subject through elimination. Record subject losses, HP-at-limit leads,
   draws, HP lost, rounds, lost turns and W17 trace categories separately.
   Compute within-seed differences in the elimination indicator, then
   average across the fixed contexts with equal weights. Retain the
   two seat results. Divide the gain over neither by positive price
   only. Never count HP leads as eliminations or pool repeated cards as
   independent observations.

## Clarifications before collection

Review on 23 December identified two separate unarmed questions. In
the original sensitivity, only the subject changes to unarmed melee,
and the W17 rival retains the default profile. This cannot test Boxer
Guard, whose window requires the incoming blow to be unarmed. Add a
separate diagnostic for each Boxer Guard wearer against the next such
wearer in circular order. Hold the subject unarmed. Compare the whole
build with the identical build missing that guard, first against the
default rival and then against the same rival declared unarmed. Use
both seats, balanced policies, the same screening seeds and eight rounds.
The default rival is a negative control for guard use. The extra budget
is 1,024 fights per wearer. Changing how the rival attacks can also
change other effects. Compare inclusion and removal within each setting.

The 10-point threshold applies to the estimate. The two-error band
checks direction only. In confirmation, require at least one declaration
or reaction per option and a strictly positive mean elimination gain
over neither for the leader. Use the full denominator regardless of
declaration. Agreement of marginal signs is weaker than agreement in
all 24 combinations. Record individual reversals too.

The numerical gates cover these measured conditions. A pass still requires
equipment and trace review. Keep an individual reversal visible even
when every marginal mean agrees.

## Interpretation and checks

Count the same seed across opponents, strategies and seats as one block.
Report the sample standard deviation of block differences divided by
the square root of the seed count in percentage points as a Monte Carlo
diagnostic. Show the mean plus or minus twice that error. This assumes
seed blocks behave independently. The interval gives no population or
simultaneous guarantee across ranks. A zero estimate with no variation
does not establish impossibility. For a single fixed scenario with zero
uses in 128 independent trials, the one-sided 95% upper reference is
`1 - 0.05^(1/128)`, about 2.31%.

Flag a price review only when the absolute mean gap reaches 10 points
in both passes with the same leader, the confirmation band excludes
zero, both seat means and each strategy and rival mean in confirmation
agree in sign,
both moves see use, and the leader beats neither. Treat missing links
or uncertain equipment as reasons to verify the build first. A large
gap that reverses direction, a defense-only trace, or an unused
maneuver calls for contextual review. A weak result is not proof of
equivalence. Do not automatically rewrite prices, rules or data.

Use all prescribed seeds with no interim stopping. The main panel
contains 1,373,184 fights. Cap the sensitivity at 89 pairs on one
rival and one strategy. Abort on missing seeds, invalid input or
incomplete logs. Preserve failed attempts separately. Recompute the
full run in a new directory and compare the scientific outputs byte
for byte. Independently match selected contexts against Designer and
its JSON replay. The evidence supports a simulator decision only.
Player choices, enjoyment and fairness need table observations.

See the [verification map](warrior-verification.md) for what can
already be checked across stages.
