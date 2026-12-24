# M1 review before data migration

The [M2 candidate](catalog-m2.md) implements the follow-up review below.
Use the earlier bundles only to reproduce the comparison on this page.

M1 changes the duel snapshot created from a fresh selection. The database,
generic editor, earlier [withdrawal review](catalog-withdrawals.md) and
[77 consolidated batches](catalog-migration.md) remain unchanged. The old
batches would disable four rules. Do not apply them as an M1 migration.

## Rules in duel-20

These are historical replay rules. For new selections see the
[M4 initiative correction](warrior-rulings.md#m4-initiative).

| Rank I | Rule | Example or limit |
| --- | --- | --- |
| Wężowy Ruch | Add 1 to critical range and power on both weapons for the attached physical attack. | Include phantom weapon dice, exclude damage dice and spells. A miss consumes the declaration. |
| Mocne Rozpostarcie Skrzydeł | Add 2 resistance through round end. Each use subtracts 1 initiative until combat ends. | Change order next round. Subtract the cumulative penalty once from any new roll after standing. |
| Bariera Wampiryzmu | Add 10 temporary points for the triggering attack and the rest of the round. | Spend these before ordinary barrier and HP. Lethal damage bypasses both. Discard only unused temporary points at round end. |
| Diabelska Egida | Pay 10 essence on declaration for 1 immunity against the triggering attack only. | Spells spend the same pool. Set it in the picker. It defaults to zero. A miss still costs 10. |

The [reviewed ranks](../src/domain/combat-lab/engine/restoredManeuvers.ts)
match the known source wording and partial effect or an exact reviewed
replacement with no stored effect and an unset support flag. Check the
rank, cast time, cooldown, costs, tags and learning requirements. A manual
flag stays manual. Unexpected content requires review. The projected rule
replaces the partial effect for this duel only.

Older saves retain their own version and effects. A receipt can document
a cost or available defense without establishing an avoided loss of HP.
Use the replay for the actual roll, absorption and remaining pools.

## Local reproduction on December 24, 2026

Use the original December 23 export and the consolidated 77-batch
rehearsal from the review of #147. Keep both directories private. The
[read-only comparison](../scripts/catalog-local/m1-review.ts) checks the
manifests, all collection fingerprints, both stages of the withdrawal
review and the direct assignments on each card. It prints aggregate counts
and both input digests. It cannot apply a change.

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/catalog-local/m1-review.ts --original "<original export>" --rehearsal "<consolidated rehearsal>"
```

All 993 maneuver identities matched. Of the 45 withdrawals, 41 ranks
were already unavailable in the old duel projection. Their 42 direct
assignments remain manual. The four remaining ranks account for seven
assignments. Together the 49 assignments touch 41 distinct cards.

For the prospective view, replace only the four verified withdrawals in
memory with the reviewed descriptions, empty effects, unset support flag
and no exclusion reason. On all 218 cards the preview retained every
maneuver available on the original data under the same new engine and
starting resources. Each of the seven assignments produced the same
projected rule on both inputs. A stored exclusion in the old rehearsal
still disables its maneuver when loaded without this explicit preview.

## Paired checks

For each affected card use the default melee selection against five fixed
rivals, both seats and seeds 0–127, with the value policy and a 100-round
cap. The two fist profiles are explicitly unarmed. No spells are selected.
The first two arms use the **same original cards**. The first preserves
the incomplete stat in duel-19. The second uses the new rule in duel-20.
The third uses the full proposed view for both sides in duel-20. Each
case includes one fight per arm. Replay the first seed of every series
from serialized settings and compare all events.

| Rule and starting essence where relevant | Cases | Fights using the rule before → after | Wins before → after | Winner changed | Duration changed |
| --- | ---: | ---: | ---: | ---: | ---: |
| Wężowy Ruch | 3,840 | 3,111 → 3,245 | 1,461 → 1,484 | 65 | 514 |
| Mocne Rozpostarcie Skrzydeł | 2,560 | 2,347 → 2,347 | 1,048 → 1,007 | 95 | 486 |
| Bariera Wampiryzmu | 1,280 | 0 → 1,081 | 1,024 → 1,024 | 0 | 280 |
| Diabelska Egida, 0 | 1,280 | 0 → 0 | 0 → 0 | 0 | 0 |
| Diabelska Egida, 10 | 1,280 | 0 → 1,280 | 0 → 0 | 0 | 382 |

Wins count the engine's recorded winner, including a lead at the cap.
A change between a draw and a winner also counts. The default panel has
8,960 cases. Adding 1,280 funded Egida cases gives 10,240 cases and
30,720 fights before replay checks. The funded arm is a scenario choice.
It makes no claim about the character's actual starting essence.

When both sides switch from original data to the full preview on duel-20,
55 winner fields change (47 in the wing panel and 8 in the critical panel).
That comparison also changes other catalog content. Treat these numbers
as regression evidence for this panel. They cannot establish fair prices,
general win rates or the optimal timing of a maneuver. The value policy
uses a fixed defense estimate for the wings and may accept a permanent
initiative cost late in a round. Check shots, spells and expiry separately
in the [strike](../src/domain/combat-lab/engine/__tests__/snakeMove.test.ts),
[initiative](../src/domain/combat-lab/engine/__tests__/wingSpread.test.ts)
and [reaction](../src/domain/combat-lab/engine/__tests__/restoredReactions.test.ts)
tests. The [browser case](../e2e/warrior-m1.spec.ts) checks the starting
pool warning and one paid reaction.

## Regression scope

- The separate [warrior cohort](../scripts/catalog-local/checkWarriors.ts)
  check compared original and consolidated rehearsal data using the
  historical card projection, with four seeds for each ordered pair of
  54 warriors. Across 11,448 cases, 132 outcomes changed, including 24
  winner changes. Five cards gained available ranks and none lost one.
  There were 594 timeouts or draws. The check reproduced 54 Designer
  studies and 10 unarmed variants.
- On the pinned W18 price and qualified study exports, no selected
  warrior carries an M1 marker. Replaying all 2,862 ordered matchups at
  seed 7 with balanced policies and an eight-round limit gave identical
  event logs on duel-19 and duel-20 for each of three selections (W18
  default, qualified export default and qualified profiles). This supports
  using the new runner version on those inputs. The earlier published
  figures retain their original versions and selection rules.
- Running the 10,240 old-rule cases against the merged #147 revision
  (`12b8b34`) and again through the M1 duel-19 adapter produced identical
  SHA-256 digests of the serialized event logs. These are reconstructed
  local scenarios. No production fight history was required.
- Forty new Designer comparisons on the seven cards and five rivals,
  including both Egida budgets, survived export, import and repeat export.
  Each comparison varied damage by +2 using seeds 7–16 with the value
  policy and a 20-round limit. Egida was declared in zero baseline fights
  at zero essence and in all 50 at ten essence.
- The 214 archived Designer comparisons from duel-13 through duel-19
  reproduced their original serialized data. The [replay boundary](warrior-decisions.md#replay-boundary)
  for older scripted batches still applies.

## Technical verification

The local build and type check passed. ESLint reported 46 warnings in
unchanged files and no errors. Vitest passed 4,294 tests. Of 58 skips,
57 integration cases passed separately on a fresh loopback replica set
(48 membership, 6 MCP, 3 guarded data changes). The existing empty-offense
case remains skipped. The test server was shut down after the run.

Desktop Chromium, 320 px Chromium and mobile WebKit passed 340 browser
checks with eight project-specific skips. Three additional checks passed
on 390 px Chromium and desktop Firefox, including the intermediate width
sweep. These tests use fixtures. They do not represent owner acceptance.

## Data decision

Keep all historical bundles and exports. For the next rehearsal rebuild
from a verified source, carry forward only the reviewed fields and check
the four replacements explicitly. The existing generic writer requires
a complete effect list for a supported mapping. The snapshot-only rules
here are not approved writer inputs. Review an explicit representation
and its inverse, regenerate hashes and order, then test apply, repeat and
rollback in isolation. Keep the [Dualista change](warrior-data.md)
separate. Follow the [migration and recovery checks](catalog-migration.md)
before requesting an owner decision. No live write or release was tested.
