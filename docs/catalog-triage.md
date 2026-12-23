# Local qualification of unassessed maneuver ranks

The frozen maneuver review identified 672 unassessed ranks in the
December 23, 2026 rehearsal. [Triage](../scripts/catalog-local/triage.ts)
qualifies those ranks from the derived Maneuver collection after the
[base catalog review](catalog-maneuvers.md). The same catalog contains
321 ranks that already received another assessment. The private report
joins the decisions to the export identities and records each original
value, reason and proposed change through the catalog review.

| Classification | Ranks |
| --- | ---: |
| Supported with the current duel effects | 3 |
| Current model lacks part of the rule | 494 |
| Group, positioning, charge or other excluded system | 140 |
| A ruling is required | 34 |
| Manual resolution combines several model limits | 1 |

A decision covers the complete description and catalog context for the
given rank. [The decision table](../scripts/catalog-local/triage-decisions.ts)
groups related rules using a frozen content hash, including requirements,
tags, cast time and cooldown. A change to the description or context
requires a new assessment. The six explicitly revised descriptions are also
recognized on a repeated pass. Existing mappings and explicit exclusions
take precedence.

| Maneuver | Treatment |
| --- | --- |
| Popielny Dech I–II | The target tests Refleks at difficulty 7 or 8. A tie succeeds. On failure it immediately loses 2 or 3 points of shared reduction and the same amount of damage from each landed physical attack through the end of the current round. |
| Zmysły Bazyliszka I | The reaction adds 4 to Dodge for the triggering attack and through the end of the following round. The existing cooldown field allows one activation in the same duel. |
| Dzicza Szarża I | The ordinary k12 damage die belongs to the charge strike. The clarified rule remains manual because charge positioning is outside this review. |
| Uskok Drapieżnika I–II | The opponent chooses Refleks, Fechtunek or Fortel before rolling the opposed test. A win grants 2 or 3 immunity from the triggering attack through round end. The general opposed test automatically selects a pool, so the clarified rule remains manual. |

Ordinary bonuses and bonus dice belong to the same blow. Widmowa damage
dice retain their defense exception, so a plain temporary die cannot
stand in for them. A modifier that spends on the next attack requires
that consumption window. Effects that require a distinct rolled die,
a completed test or the actual health loss need the corresponding event.
Test tie behavior and round expiry form part of a qualified mapping.
[One-hit rule](warrior-sources.md#how-to-check-a-hit).

From the existing worktree, run the focused declaration, tie, physical
hit, spell and round boundary tests.

```powershell
node node_modules/vitest/vitest.mjs run src/__tests__/scripts/catalogTriage.test.ts src/__tests__/scripts/catalogManeuvers.test.ts
```

The qualification produces only an offline patch for the guarded
catalog review. The private receipts retain the full slice and the
second-pass comparison. [Guarded content procedure](../scripts/README.md#guarded-content-change-sets).
