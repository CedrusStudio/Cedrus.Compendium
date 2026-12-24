# M3 local catalog migration rehearsal

**December 24, 2026 — passed on an isolated copy.** No production data was
read or written during this run. Both content and application reviews are
pending. The result supports an owner preview on a disposable copy.

## What was tested

The [M2.1 review](catalog-review.md#description-cleanup) was generated from
the December 23 export at clean revision
`f888caa0fc745686d68d36da1be12d0958db4d7f`. The SHA-256 digest of
`final/complete.json` is
`79a7d60c82450384c5512625ddc82a272e8e7167d7c2e73cce0c4edc85686151`.
All 12 evidence hashes matched. Only the 15 reviewed descriptions changed
from [M2](catalog-m2.md). The consolidated and alternative delta routes
matched in memory. The database exercise used only the consolidated route.
It excluded the [Dualista proposal](warrior-data.md) and the separate perk
review file.

A dedicated loopback replica set used MongoDB 7.0.26, Prisma 6.17.1 and
Node 26.15.0. The seed covered all 2,950 documents across 22 application
collections. Test aliases replaced access identifiers while preserving
scope. The baseline is the local Prisma readback. A JSON export cannot
establish original production BSON fidelity, including missing versus null
fields.

The normal gate rejected all 77 pending batches and a missing link approval.
Separate synthetic IDs exercised the review schema in memory. The isolated
harness compared the resulting patches with the pending proposals and used
the actual Prisma transaction, membership, content and journal code on
the sanitized records. The test did not issue approval for any real row or
exercise an authorized production command.

## Results

| Check | Observation |
| --- | --- |
| Apply | 486 link changes first, then 1,494 content changes in 77 batches. All 1,980 operations matched the expected view. A document can appear in both steps. |
| Repeat | Repeating each forward and reverse step returned its completed status without further writes. |
| Relationships | 2,679 assignments agreed in both directions across perks, maneuvers, stances, states and spells for 218 cards. |
| Access | 32 Prisma visibility queries across baseline, applied, reversed and restored views. The 216 public and two restricted cards kept their scopes. |
| Reverse | Undoing content in reverse order and then the links restored all application values by ID. MongoDB collection hashes and index definitions matched the local seed. |
| Cold restore | The stopped seed supplied 122 hashed storage files. A separate empty directory received a verified copy. After restart, all 22 collection hashes, indexes and application values matched the seed. |
| Time | The exercise took 51.393 seconds including retries, verification and reversal. Copy, verification, restart and restore checks took 3.109 seconds on this machine. Production recovery time remains unknown. |

Eleven negative cases covered missing approval, failures after the first real
write in either transaction, missing, mixed or stale input, prior completion,
an incorrect rollback snapshot, a link retry during content changes and
both kinds of reapplication after rollback. Injected failures left no
partial transaction. An additional recovery test set aside the first
batch's state file. The journal used the completion receipt to rebuild
state without writing the data again. Conflicting history blocks further
writes.

An independent [export comparison](catalog-migration.md#compare-m3-phase-exports)
checked the four observed views and rejected a links-only view substituted
for the final candidate. The separate journal check covered 161 snapshots,
309 content completions including the recovery probe, and four link
completions. Content receipts hash the parsed manifest. Link receipts hash
the manifest file bytes. Both use the raw collection file digests.

## Combat and application checks

The database readback matched the candidate's duel results. The M2 and
M2.1 warrior reports were identical over 11,448 fights with 54 warriors,
2,862 ordered pairings, four seeds and an eight-round limit. Against the
original export, 132 summaries changed, including 24 winner labels involving
five cards with restored access to maneuvers. There were 594 draws or
timeouts. This sample checks regression and does not establish balance.
Each of the 15 shortened ranks was used in a focused test with the same
availability, action cost and serialized replay as its older wording.

Type checking and the production build passed. ESLint reported 46 existing
warnings and zero errors. Vitest passed 4,406 tests. Of 60 skipped cases,
59 passed on the isolated replica set. The existing empty-offense case
remains skipped. Browser runs passed 190 checks and a partially overlapping
21-check final-build run with five and four project-specific skips
respectively. These checks used fixtures across Chromium, WebKit and
Firefox, including phone widths. They do not constitute owner acceptance.

## Evidence and remaining decisions

Private evidence is under `backup/m3-20261224-1251` in the primary checkout.
Keep `final`, `verified.json`, the local harness and
`full-57f5a49092584a9fa851b973e1fd2891` together. The run directory holds
the receipt, snapshots, journal and cold copy. Treat the files as immutable.
Snapshot collection files share storage through hard links. Use the
[read-only comparison](catalog-migration.md#compare-m3-phase-exports) with
the recorded revision, the candidate directory and the run's snapshots.

1. **[M4 — owner preview](catalog-m4.md).** Compare original and proposed data on isolated
   copies with the same app version. Check the bestiary, restricted access,
   the 15 texts, the two timing corrections, the four restored rules,
   representative duels and saved replays. Record any unexpected difference
   and resolve it before approving a scope.
2. **M5 — separate decision.** Follow the [controlled procedure](catalog-migration.md).
   Require both reviews, fresh target preflight, a tested native recovery
   path and explicit permission for a defined write window. Regenerate and
   rehearse if the inputs or scope change. A code merge grants no data
   permission.
