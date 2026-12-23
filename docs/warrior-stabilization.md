# Stabilizing warrior duels (S1–S4)

The current goal is a trustworthy one-on-one comparison on reviewed profiles.
Keep the existing shared-roll calculator separate. Group fights, movement,
range rules, expanded spell support and encounter calibration are outside
this scope. [V1–V4](warrior-validation.md) records the findings before these
changes. [The roadmap](../ROADMAP.md#otwarte-prace) tracks owner decisions.

## S1 · Fight and replay

New fights use `duel-15`. When choosing a reaction against an unarmed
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

Use the [profile panel](warrior-profiles.md) before comparing builds. Confirm how the selected profile attacks, which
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
