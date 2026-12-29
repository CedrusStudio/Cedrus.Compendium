# Controlled catalog migration and recovery

**M9 closed on December 28, 2026.** For the subsequent local review, use
[M10](catalog-m10.md). The M9 window and approvals have expired.

## Historical M8 and M9 preparation

**M8.1–M8.3** prepared the [offline candidate](catalog-review.md#m8-technical-review).
The owner accepted the wording of 50 descriptions, including eight revised
entries and cooldown 4 on three ranks. The candidate required separate
content and application decisions, a decision on the link plan and a fresh
M8.4 rehearsal against the approved target before any M9 write window.
Running the generator, accepting the wording or merging the code grants no
write authority. Keep all pending originals and historical receipts.

**M7 on December 25, 2026** — the [final review candidate](#final-batch-review)
includes 50 revised descriptions since the [local owner decision](#local-owner-decision-on-december-25).
The [consolidated review](catalog-review.md#m7-migration-scope)
has 76 pending batches for 1,475 content changes plus 464 link changes.
Check the receipt even when a historical package has the same batch count.
Keep all earlier batches and deltas separate. The [Dualista patch](warrior-data.md)
is a separate offline proposal, outside both plans. No production
write, review sign-off or deployment is authorized by this document.
The sidecar perk file is private review evidence. Do not import it into Prisma.

**Production hold.** Keep the earlier bundles as historical evidence.
The [M2.1 candidate](catalog-review.md#description-cleanup) preserves the
four dedicated rules and two action corrections from M2. It also removes
15 repeated use limits. M2.1 through M6 used 77 consolidated bundles.
The [M3 rehearsal](catalog-m3.md) verified the M2.1 candidate, repeats,
rollback and native restore on a disposable copy. The [M4 owner preview](catalog-m4.md#owner-review-of-the-corrected-pair)
closed for the local examples after a repeat rehearsal of the revised
candidate. [M5](catalog-m5.md) corrects three more action fields, revises
seven descriptions and repeats recovery on the corrected candidate.
[M6](catalog-review.md#m6-wording-and-compatibility) changes the reviewed text and engine again.
M7 preserves unresolved assignments and excludes deferred descriptions.
The two approved card corrections do not constitute migration approval.
Both migration reviews and separate write authorization remain open.
Check the revision, evidence and file hashes before using a candidate. Repeat the rehearsal
when the scope, code or source changes.

## Code and data checkpoints

1. Review the branch against current main, run the app with the original
   data and replay archived fights. Deploying application code must leave
   the catalog and character records intact. A code rollback cannot undo a
   later database change.
2. On disposable copies compare the original and proposed views with the
   same code. Check character access, the bestiary, Dualista's two pools,
   the unchanged extra damage die, empty talents, maneuver descriptions,
   replay and Designer import. Keep the two restricted cards out of any
   preview without credentials. Block release on unexpected writes, lost
   identifiers, access differences or unexplained replay drift.
3. Before a separate data window, close stale Combat and Talents editors.
   They submit whole arrays. Verify native restore in isolation, record
   recovery time and require fresh preflight even after a successful local
   rehearsal. Reopen editors with fresh data after verification.
4. Any future Dualista change requires its own approved conditional update
   and inverse, checking the card, offense and both weapon pools. Apply it
   after the reviewed catalog and undo it before reversing the catalog.
   Stop if any intervening edit is found. The offline JSON patch provides
   evidence only. Keep the live card unchanged until that path is reviewed.

## Preflight

1. Preserve all prior exports, the original revision, the exact validating
   code and dependencies, the two historical snapshots, candidate, receipts
   and protected journal storage. Keep secrets and personal data private.
   Confirm that the target app can read the effects and replay rules before
   scheduling a separate data operation.
2. Review the [link repairs and quarantine](catalog-links.md) and each
   content diff against the owner rulings. Review the 41 remaining withdrawals,
   the four dedicated rules, the five timing corrections, the 16 mappings
   and the conditional card totals. Exclude unresolved
   material from approvals. A narrower scope needs a new reviewed plan,
   order, hashes and rehearsal. Keep unresolved effects inactive. The
   [original question counts](catalog-m5.md#outstanding-decisions) predate
   the [current rulings](warrior-rulings.md#m8-owner-rulings).
3. Match the private hashes, source identity and target configuration. Use
   the [initial comparison](#compare-the-initial-export) before the first
   link operation and a replica set with a tested recovery process. Reserve a window with other
   writers paused. Require a fresh, complete, verified export of the exact
   target before either direction, and a recoverable native backup. Prisma
   JSON cannot preserve all BSON details. Never replace whole collections
   with the derived view.
4. Set `$source`, `$w1` and `$w16` as in the
   [qualification procedure](catalog-qualification.md#reproduce-the-private-candidate).
   Use the intended environment for `DATABASE_CONNECTION_STRING`. The
   following command computes the plan and a credential-free target hash
   offline. It has no database connection in planning mode.

```powershell
node --env-file-if-exists=.env --import ./scripts/ts-alias-hooks.mjs scripts/catalog-local/migrate-links.ts --source="$source" --history="$w1" --history="$w16"
```

Compare `rows`, `planHash`, `before` and `after` to `changes`, `planHash`,
`before` and `after` in `migration.json`. Check the target hash independently.
A missing hash or stale input stops the operation. The graph covers ordered
assignments, embedded powers and identity fields including ranked descriptions
in eight collections. Inspect the remaining content and target data separately.
Regenerate and review a new candidate on drift.

## Compare the initial export

Use this offline check **before any changes**. Select the reviewed
`$candidate`, its separately retained root receipt SHA-256 (`$receipt`),
the pinned original export (`$source`) and a later independent export
(`$fresh`) taken from the verified target during the write freeze.
Do not derive the expected hash from the files under review. Retain the
M8 receipt digest separately. Earlier receipts apply only to their own packages.

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/catalog-review/preflight.ts --candidate "$candidate" --receipt "$receipt" --source "$source" --fresh "$fresh"
if ($LASTEXITCODE) { throw 'Stop and reconcile the exports before any operation.' }
```

The check verifies the pinned migration plan and proposal journal, the
reverse order, the exact set of pending files and each draft's hash and
row count. Keep the original drafts in place. Store reviewed copies
separately. The check binds both receipts to the source files and compares
every exported model by ID. Document order and object key order
are immaterial. Array order matters. Record the observed export hash and
counts privately. The comparison rejects older, equal-time or future
exports and reports changed counts without record data. A later timestamp
cannot establish recency within the window, origin or BSON fidelity.
Verify those separately. A mismatch, a stale backup or uncertainty about
the target requires a stop. Never edit a manifest to pass the check.

This is an operator step. The link runner checks the graph and a date floor
and cannot authenticate the database behind a backup. After the first
operation the original export is no longer the expected state. Use fresh,
independently verified backups for the current phase in either direction.

## Reviews and order

Use a private link approval file specific to the plan, target and direction.
The example deliberately fails validation. Both decisions must be
`approved`, each with a real reviewer and evidence. The software validates
fields and hashes. The operator must verify who approved them.

```json
{
  "planHash": "<reviewed plan SHA-256>",
  "targetHash": "<verified target SHA-256>",
  "direction": "apply",
  "content": { "decision": "pending", "reviewer": "", "evidence": "" },
  "application": { "decision": "pending", "reviewer": "", "evidence": "" }
}
```

Follow the [guarded content procedure](../scripts/README.md#guarded-content-change-sets)
for **each** content bundle. Keep the pending originals immutable. Compare
draft hashes and row counts with `contentOrder`, then record the final
reviewed bundle identities separately. Review metadata changes the hash.
Record rule references, review decisions and required fixtures. Inspect
each plan from backup and against the target before authorizing a write.
The catalog journal is a proposal record. The operation journal is created
by the write tools and must survive until recovery is complete.

1. **Links first.** Only after explicit authorization, use the planning
   command with the same inputs plus `--apply --approval="$approval" --backup="$backup" --journal="$journal"`.
   Use the fresh pre-operation target export for `$backup`. Keep the original
   planning export for `$source`. Check the resulting receipt and graph
   before proceeding. The [adapter](../scripts/catalog-local/membershipPrisma.ts)
   reads, updates and rereads the graph inside one transaction with a
   45-second timeout. Stop on conflict, timeout or partial state.
2. **Content second.** Use the approved bundles in `contentOrder`, one
   transaction at a time with the exact `--bundle`, `--backup`, `--journal`
   and `--apply` arguments in the linked procedure. Verify the fresh snapshot,
   receipt and affected fields at each step. Preserve the target, original
   reviewed files and journal root. The full sequence spans multiple
   transactions. Stop at the first discrepancy.
3. **Check before reopening.** Compare all intended content and links with
   the candidate, confirm untouched fields, inspect the quarantine, verify
   card loading and repeat the warrior checks on the final export. Record
   the exact completed operations and retain evidence of both directions.

The npm aliases are `catalog-links`, `catalog-links:apply` and
`catalog-links:rollback`. Use direct Node arguments in PowerShell.

## Physical recovery evidence

The December 28 rehearsal from a native dump exposed a gap hidden by
application-level comparisons. The former rollback materialized 1,384 nulls
and 302 empty lists across 760 documents. A Prisma export had normalized the
missing fields. Keep the native backup independent of the application export.

The [journal](../src/infrastructure/data-quality/fileChangeJournal.ts)
now binds `physical.json` to the target, batch and completion receipts.
It is captured under the transaction snapshot before the first database
write. Review the following invariants during recovery.

- Content writes omit unchanged normalized values. For each changed key,
  preserve absent fields, explicit nulls, ordered object entries, arrays,
  strings, booleans and supported numbers. The [MongoDB adapter](../src/persistence/data-quality/mongoContentFields.ts)
  records numeric types and rejects values it cannot safely round-trip,
  including unsafe integers and subnormal doubles. Never coerce unsupported
  BSON to make a review pass.
- The [link adapter](../scripts/catalog-local/membershipPrisma.ts) records
  actual list presence in plan order. A reversal restores the reviewed ID
  order, including duplicates, and unsets only originally absent lists.
  Both paths verify logical and physical postconditions before commit.
- Retain the protected directory on reliable storage. A flushed temporary
  file is renamed under the operation lock. Directory metadata is flushed
  on POSIX. Windows still requires independent protection against power loss.
  A local file and its hash cannot authenticate the operator or resist
  replacement of the whole journal.
- Stop if an intent, original field proof or matching apply receipt is
  absent or inconsistent during reversal. Never backfill from the current
  target. Older journals without this proof are incompatible. Preserve
  their original tools and use a separately reviewed recovery procedure.

## Recovery

Keep other writers paused. Preserve failed intents, locks and receipts.
Resolve uncertain commits by inspecting the target and journal before any
retry. The local lock cannot coordinate other machines. A matching completed
state permits an idempotent retry with the original evidence. Never retry
blindly or reset a journal to force a write. After a database failure an
uncertain retry can verify a completed change. If the original state still
holds, the journal blocks another write even after a confirmed abort. Retain
that journal and seek a separately reviewed recovery decision.

1. Obtain rollback authorization. Use `rollbackOrder` restricted to confirmed
   applied bundles. Follow the content procedure with the original reviewed
   files, same journal root, a fresh verified export of each required after
   state and `--rollback`. Check each restored value.
2. **Links last.** The graph hash includes the original descriptions. Once
   those are restored, verify the planned post-link graph. Create a fresh
   target export and a separate approval file with direction `rollback`.
   Append `--rollback --approval="$rollbackApproval" --backup="$backup" --journal="$journal"`
   to the original link planning command. Use the same source, history,
   target and journal. Verify the original graph and fields, including
   historical duplicate references when present.
3. Stop on drift or a mixed state. Preserve the failed state for diagnosis,
   reconcile with the reviewed plan and use the separately tested recovery
   process if necessary. A completed rollback requires a new review before
   reapplication.

## Compare M3 phase exports

Set `$candidate` to the clean review root for the exact run and `$snapshots` to the
private directory containing four independent observations from the same
isolated database. Keep any local access aliases stable. Run from the
candidate checkout with the installed dependencies.

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/catalog-review/verifyRehearsal.ts --candidate "$candidate" --baseline "$snapshots/baseline" --applied "$snapshots/candidate" --rollback "$snapshots/logical-rollback" --restored "$snapshots/native-restore"
if ($LASTEXITCODE) { throw 'Unexpected M3 observations' }
```

The verifier hashes the candidate journal against the root receipt and
reconstructs the expected applied view from the observed baseline. It
compares all application collections by immutable ID and preserves array
order. It checks both the logical rollback and the separately restored
export against the baseline. Verify the source, target ownership, actual
operation receipts and native storage independently. Comparing JSON
cannot establish these facts.

## M7 recovery and owner review

The initial December 25 local exercise used commit
`ca49352e8b4d8171edada520fad2df66530df5ce`. The SHA-256 of the private
`complete.json` is
`da3ebaa285b3324d07afc95ef45be7bc42e80e5d03bc031f2732c90a7382e893`.
The link plan hash is
`02ef3078f4bc5c4d0060a679f0772783e1b87cbdcbc73a230338eb5697ac0f37`.
Use this revision to reproduce the receipt. Later documentation edits have
their own revision. The candidate binds the original export and both
history inputs. This receipt identifies the original review pair. Use the
corrected receipt below for the owner decision.

- The original and M7 views each had 2,950 records across 22 collections.
  The file comparison against the December 24 export at 16:40:42 UTC found
  no differences. This observation does not verify a live target.
- MongoDB 7.0.26 ran on loopback with Prisma 6.17.1 and technical access
  aliases. Each of the 76 unapproved bundles failed the approval gate.
  Separate local fixtures exercised all 464 link and 1,475 content changes
  in both directions. Repeats, injected failures, stale inputs, wrong
  backups and recovery of a missing completion record were checked.
- The applied export matched the expected journal. The 2,679 resolved joins
  and 40 held occurrences matched the reviewed identities. All 32 visibility
  queries across four phases matched, including two restricted cards.
  Logical rollback restored all application data and matched native
  collection and index hashes. An independent cold copy of this local
  instance restored the same baseline. The measured 2.793 seconds covers
  local copy, election and verification only. The original source was a
  Prisma JSON export, so this cannot establish production restore time
  or fidelity of unexported BSON.
- On 54 warriors the historical selection and the qualified selection
  each covered 11,448 ordered cases. With the same `duel-23` engine, the
  qualified profiles matched M6. Compared with original data, 31 end
  states changed, including eight winners. Five cards gained usable
  maneuvers and none lost one. The historical selection separately changed
  132 end states including 24 winners. Keep these cohorts separate.
  Designer replayed three 128-pair files from `duel-20` through `duel-22`.
- Both local apps used the same compiled runtime from `bbd7ed56`.
  Runtime sources, schema and dependencies were unchanged. All 48 browser
  checks passed across two data versions and viewport widths 320 and 1280.
  They covered public and restricted access, owner lists, card details,
  action metadata, combat and replay. The browser intercepted simulation
  saves in memory. Database persistence of a new saved run and physical
  devices were outside the browser check.

### Local owner decision on December 25

The owner accepted the local M7 review in the scope checked. The corrected
private `complete.json` has SHA-256
`14ee644f0ed332b18702cd2eeb2c9c4cbccc10890e8ff22f1c4e1667f282d6e0`.
Use `4ed95e6ccf6c6b16afb9e86e1c5a4771ab5b2172` to reproduce this data receipt.
Against the initial M7 projection, the only field changes across 22 collections
were the three descriptions of Akumulacja Postaw. The owner confirmed that
every active stance gains a rank, including simultaneous stances. The
[card selector and Lab](warrior-rulings.md) still represent one at a time.

The owner checked Mumia, Pięściarz and the unchanged Dualista profile,
the five action corrections, four dedicated rule descriptions and M6 wording.
The owner accepted the withdrawal of 41 generic effects, preservation of 40
unresolved references and deferral of 19 descriptions. The three corrected
descriptions were checked separately. Both replay examples were accepted
with three fights and seeds 0 and 1. Technical comparison found identical
logs for Dualista against Wężolud. Raptowna Napaść II increased the first
hit by Mumia against Pięściarz by three in both replays.

The corrected package passed a new isolated forward, reverse and native
restore exercise for 1,939 changes on 2,950 records. All 76 unapproved
bundles remained blocked outside test fixtures. Independent checks verified
the ordered journals, preserved references and access results. The historical
file comparison cannot establish current production state.

Subsequent commits through `8fa8aa1f` changed layout and a browser test only.
The owner accepted the [combat view](warrior-round.md#running-a-fight) and
the maneuver card layout. The editor preview used test permissions. The final
build passed 70 browser scenarios plus 52 checks against the local A/B copies.
Vitest passed 4,516 tests with 60 skipped. These were browser profiles, with
no physical device testing or live saves.

**Production remains on hold.** The local decision leaves the content and application
reviews pending. It gives no authority for production writes. Keep both receipts
and repeat [preflight](#preflight) for the approved target and write window.

### Final batch review

The post-acceptance candidate was generated at
`3d7ed78f9621d7e820ef35b4be0f83cc05c88733` using Node 26.15.0. Its private
`complete.json` has SHA-256
`b0a6e41a9c0de791982b74974662c5fd963221fd8bace4886c3634e0e07fde38`.
This revision supersedes the earlier candidate for technical review.
Keep the accepted copy and its decision separately. The owner has ruled on
the two questions in [M7 review rulings](warrior-rulings.md#m7-review-rulings).
The subsequent package has no new owner sign-off.

| Collection | Batches | Content rows | Descriptions revised since acceptance |
| --- | ---: | ---: | ---: |
| Maneuver | 41 | 802 | 24 |
| Stance | 11 | 217 | 4 |
| State | 2 | 30 | 0 |
| Perk | 22 | 426 | 22 |
| Total | 76 | 1,475 | 50 |

The code and batch review compared every row with its original and proposed
values. The changes since the accepted copy affect 34 batches. All other
record fields, the 464 link rows, 19 exclusions and the warrior comparison
are unchanged. Both projection variants agreed for all 802 maneuver rows.
Technical coverage includes 54 warriors and 11,448 duel cases. The cards,
permissions and eight replay logs for seeds 0 and 1 matched the earlier
examples in the corresponding A or B view.

A fresh disposable MongoDB 7.0.26 replica rejected all 76 pending drafts.
Synthetic review fixtures exercised every batch forward and backward,
including repeat attempts and 11 failure or recovery cases. Checks covered
2,679 relationships and 32 visibility queries. Logical reversal and a
separate cold restore matched the baseline across 22 collections and
2,950 records. No BSON differences remained. The file preflight used the
retained December 24 export. It cannot confirm the live target.

The [M8 wording decision](warrior-rulings.md#m8-owner-rulings) supersedes
the last eight proposed texts. Use the [new technical review](catalog-review.md#m8-technical-review)
for the next decision. Publishing or merging this code never grants those approvals.

## Local evidence

See the [current review](catalog-review.md#m7-migration-scope), [M5 results](catalog-m5.md)
and [M3](catalog-m3.md) for the earlier recovery protocol.
The earlier consolidated rehearsal used disposable MongoDB data, applied the 486
link changes and 1,494 content changes, then tested the separate card
change. An injected error after the card write left the catalog intact and
the original pools in place. Reversing the card and the catalog restored
the original application values. This used technical fixtures without
owner sign-off. The JSON checks cannot establish BSON fidelity.

For the earlier qualification, an isolated loopback MongoDB test used 2,751 documents across 13 models
with character access keys removed. It rejected pending changes, forced a
failure during link updates and checked that the transaction left no partial
writes. Technical fixtures exercised the link and content paths, repeat
execution and reversal of 1,977 changes. Prisma read back the restored data.
File checks covered all 22 models. This verifies recovery mechanics on local
data. Review authenticity, production availability and live recovery time
remain untested.
