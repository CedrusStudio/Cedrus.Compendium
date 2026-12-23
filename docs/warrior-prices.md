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

## Separate follow-up on competitive matchups

Defined on 23 December **after** the fixed panel and **before** the
additional runs. In 1,640 of 2,136 screening settings both options
always won by elimination or neither ever did. To test whether the
averages hide a material local difference, select the 14 pair–rival
combinations where neither card has unresolved direct links and the
balanced **neither** arm won 20–80% inclusive over the 256 screening
fights across seats. Use all such cases regardless of maneuver use or
observed contrast. This subset covers seven subjects. Treat it as a new
conditional comparison, separate from the 15 confirmations.

Use seeds 182001–182768, the original four policies, both seats and
three arms, with the original rival fixed. Stop at 258,048 fights.
Retain all outcomes. Evaluate the absolute mean gap within each
pair–rival setting against 10 points, report the seed-block diagnostic,
direction for each seat and strategy, gains over neither and the
inspection limits from the main panel. Check specifically whether
Piercing Strike II versus Guard II keeps opposite directions across
the two selected rivals for the same build. Repeat the calculation in
a separate directory, comparing the recorded numbers exactly.
This is a follow-up to a pattern seen in the screening data. Its
thresholds guide review and cannot establish general balance.

## Findings and recommendation

Keep the current purchase prices for this pass. Prioritize the decision
to spend Guard and the eight-round endpoint. The largest observed mean
difference was 4.20 points in screening and 2.51 points in the independent
15-case confirmation. No case passed the numerical price gate. This
does not establish equivalence.

The main run used commit `8ea7b24c347d712907c18843205f84e5d276b63d`
on Node 26.15.0 with `duel-14`. The two full runs produced identical
inputs, case results, guard checks and completion records. An independent
calculation checked denominators, assignment, paired estimates and
seed-block errors. Designer reproduced a balanced comparison against
the first rival for each confirmation. The follow-up also reproduced
all 14 balanced comparisons. These 29 JSON files represent one policy
and one rival each. The complete series cover more contexts.

| Pass | Design | Fights per run |
| --- | --- | ---: |
| Screen | 89 build-specific pairs × 24 settings × 3 arms × 128 seeds | 820,224 |
| Confirmation | 15 pairs × 24 settings × 3 arms × 512 seeds | 552,960 |
| Unarmed subject | 13 retained pairs × 2 seats × 3 arms × 128 seeds | 9,984 |
| Boxer Guard | 10 wearers × 2 rival profiles × 2 seats × 2 arms × 128 seeds | 10,240 |
| Separate competitive panel | 14 matchups × 8 settings × 3 arms × 768 seeds | 258,048 |

All 1,651,456 scheduled fights per run completed. The second run checks
reproduction and adds no independent observations. W17 cohort selection,
regression tests and receipt checks are outside that count. For the
follow-up, match the saved screening control against the selection rule
above, use the same [arm and estimate functions](../scripts/warrior-balance/measure.ts)
with four policies, the selected rival and 768 seeds. Both follow-up
runs produced identical assignment and result files.

### What constrains the result

- The 89 pairs represent 25 distinct name-and-grade pairings. W17 used
  the first pair on each of 40 fighters. The same fighter can appear
  repeatedly. In 39 of 89 panels, the subject or at least one of the
  three rivals had unresolved links. One shortlisted case acquired
  this limitation with the extra rivals. All 14 competitive matchups
  exclude broken direct links.
- The 54 stored profiles include 38 with protection but no linked armor,
  17 with positive block and only one linked shield in total. Seven
  profiles have a ranged hint and remain in the default melee scenario.
  Ten warrant explicit unarmed review. Eight have a defensive martial
  rank. Keep the entered parry and damage assumptions visible. Missing
  talent lists say nothing about actual talent ownership.
- Both options were declared in their own arms for 77 of 89 screens.
  Only 61 screens showed a confirmed effect for each. A change to a
  defense pool can matter without an attributable damage receipt. In
  806 of 2,136 settings both options always won by elimination. In
  another 834 neither won that way. A high or low ceiling on this
  endpoint hides differences in tempo, HP and late victories.
- Boxer Guard never triggered against the armed negative control.
  Against unarmed rivals the guard was used in 1,584 of 2,560 fights.
  Its inclusion gave 1,250 eliminations versus 1,271 without it.
  The two builds lost 58,236 and 58,968 total HP respectively. This
  diagnostic changes neither the rule nor any written bonus.

### Which choices to review first

The following contrasts are conditional on the selected matchup. Each
uses 6,144 fights per arm with 768 shared seed blocks. Positive numbers
favor the first move. Bands are descriptive Monte Carlo diagnostics.

| First move vs second | Gap in points | Two-error band | Gain over neither, first / second |
| --- | ---: | --- | ---: |
| Przebijające Uderzenie II vs Garda II, first rival | −1.22 | −3.73 to +1.29 | +1.63 / +2.85 |
| Same build and ranks, second rival | +13.54 | +11.13 to +15.95 | +13.54 / 0.00 |
| Przebijające Uderzenie III vs Garda II, another build | +10.11 | +7.63 to +12.59 | +2.77 / −7.34 |
| Zapał Wojownika I vs Dualny Cios I, second rival | +8.98 | +6.88 to +11.09 | +15.10 / +6.12 |

The first two estimates have opposite signs. The first band's inclusion
of zero makes the apparent reversal uncertain. In the second matchup
the strategy declined all 43,964 reaction decisions in the guard arm.
The reaction had no uses. Test the decision policy before inferring
a weak rank from its price ratio.

In the third matchup, Guard appeared in 4,625 fights. Versus neither,
the subject lost 49.02 instead of 50.54 HP per fight, dealt 58.28
instead of 60.55 HP loss and scored 2,634 instead of 3,085 eliminations.
It led on HP at timeout 1,557 instead of 1,150 times. The loss of 451
eliminations coincided with 407 additional leads at timeout. The
limit check below isolates one part of this question. The fourth
case warrants another comparable opponent. The
result falls below the review threshold and should not set a new price.

### Does the round limit change the comparison?

After inspecting the conditional panel, take **all six** matchups with
Garda in the second arm. Reuse the same 768 seeds, builds, controls,
policies and seats. Compare 12 and 16 rounds with the recorded eight.
Keep this diagnostic outside the original price gate. Its 221,184
additional fights bring the combined count to 1,872,640 per run. Both
runs matched byte for byte. Every earlier elimination win remained an
elimination win for the same seed, arm and setting as the limit grew.

| First move vs second | Eight rounds | Twelve | Sixteen | Two-error band at sixteen |
| --- | ---: | ---: | ---: | ---: |
| Przebijające Uderzenie II vs Garda II, second rival | +13.54 | +2.08 | +0.26 | −0.80 to +1.32 |
| Przebijające Uderzenie III vs Garda II | +10.11 | +1.95 | +0.28 | −2.00 to +2.56 |

All values are percentage points of elimination wins. At 16 rounds,
none of the six gaps exceeded 1.22 points in magnitude. In another
matchup, Przebijające Uderzenie III versus Garda III, the gap moved
from +0.41 to −0.10 to +0.33. Three of the six guard arms had zero
uses even at 16 rounds.

In the second row, Garda II versus neither moved from −7.34 through
−1.16 to +0.60 points. At 16 rounds its two-error band was −0.49
to +1.70. This is consistent with slower victories. A short encounter
can still reward speed. Report the victory condition and limit alongside
the price comparison. Keep a separate test of when the strategy spends
its reaction. These observations cannot select a universal round limit
or establish equal strength.

The [subsequent V3 trial](warrior-validation.md#guard-timing) tests
immediate and conditional guard use on fresh seeds.

See the [verification map](warrior-verification.md) for what can
already be checked across stages.
