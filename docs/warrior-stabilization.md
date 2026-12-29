# Stabilizing warrior duels (S1–S4)

The current goal is a trustworthy one-on-one comparison on reviewed profiles.
Keep the existing shared-roll calculator separate. Group fights, movement,
range rules, expanded spell support and encounter calibration are outside
this scope. [V1–V4](warrior-validation.md) records the findings before these
changes. [The roadmap](../ROADMAP.md#otwarte-prace) tracks owner decisions.

## S1 · Fight and replay

S1 introduced `duel-15`. [New fights](warrior-profile-study.md#storage-and-replay) use the current rules. When choosing a reaction against an unarmed
attacker, include the selected Walka Wręcz damage adjustment, including
active modifiers, only when that profile needs it. A spell between the
declaration and the physical hit must leave the hit's pending extra rolls
intact. Distinguish such a spell from interruption. Credit Rozpłatanie
from the actual bonus on the hit. A declaration alone proves no damage.
See [rulings](warrior-rulings.md) and [engine tests](../src/domain/combat-lab/engine/__tests__/warriorS1.test.ts).

Replay keeps the old reaction and roll behavior for compatible
`duel-6` through `duel-14` inputs. Respect the [script cursor
limit](warrior-decisions.md#replay-boundary). Display the saved summary
for unsupported configurations, including `duel-2`. A new fight from a
card answers a different question. The W1 and W16 copies contained no
saved simulations, so historical checks use fixtures and frozen comparisons.

[Designer](warrior-designer.md) checks both participants and any replacement,
including the result of changing protection or damage in a new study,
before starting a comparison. The same profile bounds protect receipt
imports. Correct the reported field in the source or change the selection.
Keep the original file if replay fails.

## S2 · Review the selected profile

Use the [profile panel](warrior-profiles.md) before comparing builds.
Confirm how the selected profile attacks, which
defenses and equipment it uses, and which bonuses the card total includes.
Treat missing data as an assumption. Inspect both participants, then check
the replacement if the comparison uses one. Preserve the entered totals
unless the reviewer explicitly requests an adjustment. A declaration can
change the result even when every number on the card stays fixed.

## S3 · Review the proposed wording

Compare each original record, its proposed description and its engine
mapping against the same frozen export. Review meaning independently of
recognition. A successful match says only that the reviewed projection
still applies. Keep new proposals distinct from the original pending
batches. No approval or write follows from a successful check.
See the [description standard](warrior-description-standard.md).

## S4 · Decide whether the build is ready

Check the regression suite, isolated integration tests, production build,
browser paths and old receipts. Repeat [W18](warrior-prices.md) and the
[V3 protocol](warrior-validation.md#v3-protocol-fixed-before-collection)
with fixed inputs, policy, seed, seat and round limits. Investigate any
change in the outcome series before reusing a conclusion. The [runner
instructions](../scripts/README.md) identify the archived inputs.

Local verification covers implementation and repeatability. Human review of
the profiles, text proposals and unresolved links remains separate. Prices,
data changes and deployment need their own decisions.

## S4 results · 23 December 2026

**Ready for a combined review of the code.** The local candidate
`024e91d` passed the checks below. Keep prices and ranks. No catalog
application is a prerequisite for using the duel improvements.

| Check | Evidence | Limit |
| --- | --- | --- |
| Rules | In the unarmed regression, predicted damage moved from 5 to 15. The defender used Garda and retained 5 HP. After the instant spell the hook delivered 7 damage instead of 5. The log credited the actual +1 from Rozpłatanie. | These are controlled examples. The earlier rules still reproduce the old fights. |
| Profiles | All 218 cards passed the read-only review. All 54 default warrior snapshots matched the W18 inputs. The panel flagged all seven ranged cases, ten unarmed cases and nineteen shield declarations identified in V2. | The panel gives hints. A shield in inventory or a high block value cannot establish what was used. Missing talents remain assumptions. |
| Wording | The four offline batches cover 47 ranks. All 24 substantive edits, 12 editorial revisions and 11 retained proposals preserved the prior mapping. The 44 conditional duel ranks and three separate calculator ranks stayed distinct. | No text was applied. Both review decisions remain pending on each row. The 28 unresolved direct links in the earlier audit are a separate issue. |
| Regression | 4,000 Vitest passes, 57 additional passes on an isolated local replica set and three Node study tests. TypeScript, production build and ESLint on all changed TypeScript files passed. | The existing empty-offense hook test remains skipped. The card tests cover its empty-state guard. Repository-wide lint reported 46 warnings and no errors. |
| Browser | All 90 warrior cases passed across five Playwright profiles. The additional layout and retry selection passed 39 cases with six profile-specific skips. The mobile save retry passed in all five profiles. | Browser emulation with fixture data. Physical devices and independent human review remain outside this check. |
| Replay | Reproduced and re-exported 12 W15, 29 W18 and 45 V4 files with equal JSON. The production UI also recalculated 45 historical and 45 new comparisons. | Reproduction verifies the inputs and results recorded in the files. It does not certify the game data. |

### What changed in balance

The two new complete runs produced byte-identical result files for the
same revision. Each run covered 1,393,408 W18 fights, 385,024 V3 fights
and the two V3 follow-ups of 110,592 and 8,192 fights. Repeat runs and
receipt imports add no independent observations. W18 and V3 outcomes
matched the archived results after separating revision and rules metadata.
The fixed samples do not cover every case corrected in S1.

The largest declaration contrast remains [the shot comparison](warrior-validation.md#v3-results).
For profile 03 against 02 the elimination count rose from 220 to 907 out of
1,024 at eight rounds across both seats. The attack choice changes hit tests,
available actions and defense. Confirm the intended profile before interpreting
a change of 67.09 percentage points. The experiment cannot isolate the value
of one weapon or identify a fair price.

### Before deployment

1. Compare the combined branch with integration again. At verification,
   `main` was `71b2868`. Its separate documentation change affects the
   setup order in the README and a diagnostics link. Preserve the setup
   instructions. The branch already has the corrected link.
2. Check saved version counts and backup integrity against the actual target
   before any deployment. Retain the original configurations and summaries.
   Rerun the release checks against the final integrated build.
3. Keep the [catalog review](warrior-description-standard.md) and
   [assignment review](warrior-ability-review.md) independent. No automated
   approval, data write or deployment is part of this verification.
