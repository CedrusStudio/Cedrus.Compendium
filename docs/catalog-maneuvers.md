# Local maneuver catalog review

The maneuver review reads one frozen full export. It compares all ranks by
exact family, rank and immutable record ID. Each proposal changes only
description and the three simulation fields. Tags, requirements, action
time, cooldown, price and membership stay with the source record. [Local catalog rehearsal](catalog-rehearsal.md).

Use plain Polish, consistent dice notation and complete sentences. Keep
the original trigger, cost, target, dice category, signs and duration.
Where the source leaves a rule open, retain its wording or make an
editorial change without adopting a mechanical interpretation. The
private output keeps the original text, proposal, status and reason for
each row. [Description terminology](warrior-description-standard.md).

## Rules applied in this rehearsal

| Rule | Catalog and duel treatment |
| --- | --- |
| Fixed self-defense modifier without a stated duration | Applies from use through the end of the current round, including the incoming hit if used as a reaction. The complete defense clause determines the affected pool. A limit, target restriction, die choice or other added condition requires separate review. |
| Eteryczność I–V | Resistance +1, +2, +3, +3 and +3 for 1, 1, 1, 2 and 3 rounds, counting the current round. Ranks share the refresh group. |
| Błyskawiczny I–III | Add 1, 2 or 3 points to the dodge pool from use through round end. |
| Raptowny Uskok I–III | Add 2, 3 or 4 points to the dodge pool and subtract 2 damage from each own successful physical attack through round end. |
| Wyostrzenie Zmysłów Zwierza I–III | Add 1, 2 or 3 points to the dodge pool for three rounds including the current one. Reapplication refreshes without stacking. |
| Recognized warrior ranks and Akumulacja Postaw | Keep the reviewed snapshot projection. The reviewed post-V2 wording is available for the 47 warrior ranks. Akumulacja Postaw uses the established rank effect beginning in the next round. |
| Chwytne Szpony | Store the reviewed profile dice addition in place of the old flat damage record. The selected melee profile needs the claws declaration. Fresh authored effects require the reviewed wording and equipment requirement. Older compatible snapshots keep their reviewed projection. |
| Legacy partial or unsafe mappings | Withdraw mappings with a demonstrable mismatch. Diabelska Egida still costs 10 Esencji and lasts one attack. Bariera Wampiryzmu still grants temporary points in the source rule. Generic effects do not resolve those conditions. [M1](catalog-m1.md) handles both with dedicated duel rules. |

The guarded change bundles remain pending until separate content and
application approval. Damage additions apply to the existing attack.
Each changed effect in this review passes the strict authoring parser, and
the offline receipt checks that none creates a separate damage source.
The original triage classifier is recorded for before-and-after review.
Its wording heuristics are not evidence of equivalent simulation. [One-hit rule](warrior-sources.md#how-to-check-a-hit).

## Reproduce the private review

From the Compendium worktree, use the complete export and a new private
output file outside it.

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/catalog-local/maneuvers-review.ts --from-backup "<complete export>" --out "<new private review JSON>"
```

The verifier checks the export manifest, unique identities, full before
hashes, unchanged context, idempotence, effect schema and unchanged duel
projection for description-only patches. It verifies both the declared and
undeclared claws paths. The detailed output contains record IDs and stays
private. Use the [focused regression tests](../src/__tests__/scripts/catalogManeuvers.test.ts)
for the round boundary, spell and physical hit, and historical replay cases.
