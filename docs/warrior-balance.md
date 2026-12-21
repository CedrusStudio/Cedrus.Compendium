# W6 · a controlled comparison of rank III stances

**Recommendation.** Keep the price field at 7 for both stances in this first review.
The preferred option changes with protection, and Defensive III takes substantially
longer. This study leaves the live catalog and character sheets untouched.

## What was measured

W6-III-1 freezes the [duel-6](warrior-round.md) engine and one synthetic
[profile](../scripts/warrior-balance/scenario.ts). Seven warrior sheets in W1
had Defensive III, eight had Offensive III and four had both. The Defensive III
subset informed the 47 HP, 8 parry and 8 dodge values. This is a fixed matchup,
without population weights or an estimate of player preferences.

Both fighters act once per round with the basic melee policy. Initiative is k6+3,
rolled once with ties broken by rerolling. Each blow rolls two k12 weapon dice
(+3 per die, another +3 for each natural 11 or 12) and one k8+7. Mean raw damage
before stance modifiers is 31.5. The opponent has protection 5 and no stance.
Vary only the focal fighter's protection (2 or 6) and initial stance. These are
values of a single defense field. Equipping complete armor items could also
affect other statistics.

| Focal choice | Effect in this offline study |
| --- | --- |
| None | Same sheet, no stance effects |
| A · Postawa Defensywna III | +4 resistance, −3 damage once per physical hit |
| B · Postawa Ofensywna III | +4 damage once per physical hit, −3 total round reduction, floored at zero |

Both rank records had empty effects. A mirrors the W2 proposal. B is an explicit
experimental interpretation pending a ruling. The fixture injects both effects
into the simulation only. Passive modifiers apply before either combatant acts.
There are no maneuvers, spells, states, stance switches, shields, healing,
barriers or survival reserves. With just one damage source per round the study
cannot measure the additional value of resistance against multiple hits.

## Decision rule and execution

On 2026-12-21 the plan set the primary endpoint as B minus A in knockout wins
per **all starts**, equally weighting protection and input slots within a seed.
The practical margin is ±5 percentage points. For a general balance review,
both phase intervals must clear the same margin and the exact calculation
must agree. Require the same direction at both protection levels. A winning
choice adding over one mean round or two percentage points of timeouts in
either phase calls for a separate pace review. A reversal across protection
levels supports retaining situational choices. These are study thresholds,
independent of game rules. No automatic price change follows.

Screening used seeds 100001–106144 and confirmation 800001–806144. Each
Mulberry32 seed covers all 12 combinations of two roles, two protection values
and three stances, including control. Both phases ran to completion with
73,728 starts each. See the [reproduction commands](../scripts/README.md#warrior-stance-study-w6).
Replay preserves the same assignments and cannot increase sample size.

Count knockout victories on round 10 as eliminations. A timeout requires
both fighters to survive that round. Classify timeout points and ties separately.
The [observer](../scripts/warrior-balance/observe.ts) measures lost HP for
both fighters including defeats, caps losses at 47 and counts the final round.
Input position A/B and actual first/second turn are separate fields.

## Results

Each confirmation row covers 12,288 starts. HP columns give mean losses.

| Protection | Choice | Knockout wins | Knockout losses | Timeouts | Focal HP | Opponent HP | Rounds |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2 | None | 3,443 | 8,845 | 0 | 43.65 | 34.42 | 3.82 |
| 2 | Defensive | 3,965 | 8,320 | 3 | 42.73 | 34.87 | 5.08 |
| 2 | Offensive | 4,554 | 7,734 | 0 | 42.35 | 37.34 | 3.15 |
| 6 | None | 7,203 | 5,085 | 0 | 37.65 | 41.17 | 4.51 |
| 6 | Defensive | 8,437 | 3,741 | 110 | 34.01 | 42.76 | 6.17 |
| 6 | Offensive | 7,869 | 4,419 | 0 | 36.83 | 42.46 | 3.51 |

Timeouts at protection 2 split into two wins on points and a loss. At 6 they
split into 61 wins, 46 losses and three ties. Zero observed timeouts still allow
a nonzero probability. With 6,144 independent seeds and a fixed slot, zero
events gives a one-sided 95% upper bound of about 0.049%.

| B − A in percentage points | Protection 2 | Protection 6 | Equal mix | 95% interval for mix |
| --- | ---: | ---: | ---: | ---: |
| Screening | +5.06 | −5.29 | −0.11 | [−3.58, +3.35] |
| Confirmation | +4.79 | −4.62 | +0.09 | [−3.38, +3.55] |
| Independent fair-dice calculation | +5.34 | −4.93 | +0.20 | Deterministic |

The per-seed contrast is bounded by [−1, 1]. Each interval uses a two-sided
Hoeffding radius of `sqrt(2 ln(40) / 6144)` assuming independent seeds.
This is a conditional approximation for deterministic streams. The two
positions, armors and stances sharing a seed are dependent. The equal mix
is a design choice. It does not reflect the frequency of armor in play.

The Workbench paired analysis grouped every eight seeds into one unit to
fit the import size limit. Its estimate matched the raw calculation. Using
768 groups widens the confirmation interval to [−9.72, +9.89] percentage
points. Designer reopened both studies and reported **inconclusive** against
its one-sided +5 point review threshold. Its exported reports matched CLI
bytes. The two-sided decision above uses the original seed units. The 2×2
confirmation interaction was −1,157 knockout wins divided by 12,288 starts
per cell, or −9.42 percentage points. It is descriptive.

An independent check enumerated all 1,152 equiprobable die triples per blow,
convolved damage counts until the first elimination and accounted for initiative
and the round cap. The exact case with protection 6 puts Offensive ahead
when acting first (78.42% versus 74.81%) and Defensive ahead when acting
second (63.82% versus 50.35%). Initiative is a diagnostic split. These results
do not assume that a fighter can change stance after seeing initiative.

Do not extrapolate to other ranks, multi-source damage, magic, parties or human
play. [W7](warrior-sources.md) tests the number of sources at matched raw
damage and checks action costs, reactions and timing. It uses no Offensive
stance. Its two arms compare different delivery of the same damage.
