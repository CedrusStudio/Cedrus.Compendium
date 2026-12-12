---
name: compendium-character-evaluation
description: Evaluate a Cedrus Compendium character-generation prompt or draft batch with fixed briefs, product validation, a human rubric and accepted-card cost. Use for prompt comparisons and evaluation evidence.
---

# Evaluate Compendium character generation

Use [the evaluation guide](../../../tools/character-evaluation/README.md) from
the Compendium checkout. Run the synthetic controls before interpreting a
candidate. Generate the paired plan and retain its fixture, prompt and request
hashes with the Git revision and Promptfoo version.

Review the same briefs and settings for both prompt variants. Use the replay
runner to score captured responses through the application validators. Review
schema and acceptance failures first, then requirements, combat findings,
normalization and the human rubric. Keep missing or failed cases visible.
When a request is borderline, write down the specific evidence and the
reviewer's disposition. If there are only synthetic controls, record harness
verification and leave model-quality conclusions open.

For cost, use the same provider, model, UTC cohort and acceptance window when
comparing reports. Count accepted character IDs once. Record incomplete
billing, maturity and attribution limits alongside the rate. Keep inputs,
outputs and judging notes in the ignored evaluation directory.
