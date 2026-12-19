# Compendium developer quality follow-ups

The [roadmap](../ROADMAP.md#otwarte-prace) tracks current quality gates.
This page records what each check exercised and which boundaries remain unverified.

## COMP-Q1 — Restore scoped TypeScript verification

[PR #108](https://github.com/CedrusStudio/Cedrus.Compendium/pull/108) integrated the fix
in `e21d73a`. The [scoped configuration](../tsconfig.scoped.json) includes the existing Vitest
setup and its testing-library matcher declarations. On 2026-11-05 the repair check reproduced
67 diagnostics before the change, then passed `npm run typecheck:scoped` and `npm run typecheck`
with the original test files included. The [M5b receipt](../docs/history/m5b-guidance-20261103.md)
preserves the earlier baseline.

## COMP-Q2 — Meet the existing coverage thresholds

The [unit and coverage run](https://github.com/CedrusStudio/Cedrus.Compendium/actions/runs/46130475203)
on 2026-11-28 passed on `main` at `05c2f6f`. Its `npm run test:coverage` step reported
87.47% statements, 80.23% branches, 85.95% functions and 89.43% lines. All four met the
[configured thresholds](../vitest.config.ts). The coverage configuration, including exclusions,
matches the [M5b baseline](https://github.com/CedrusStudio/Cedrus.Compendium/actions/runs/41640046578).

The run passed 2,862 tests and skipped 31. The character membership (21), MCP (6) and
guarded data change (3) integration tests require dedicated MongoDB configuration.
One combat-roll test explicitly skips the empty-offenses case. MongoDB acceptance remains separate from this coverage result.

## COMP-Q3 - Character access boundaries

[PR #109](https://github.com/CedrusStudio/Cedrus.Compendium/pull/109) landed in `656f6b3`. The results below belong to the original candidate. The [native MongoDB run](#native-mongodb-acceptance) records the later membership acceptance.

Batch reads now use the existing database visibility predicate. Statistics, talents,
equipment, buffs and deletion require a validated API key and perform their access read
and write in the same transaction. Details/combat repository methods require their
existing access/membership guard; the unguarded fallback is removed. Public and legacy
public characters retain the existing visibility policy. Hidden and missing characters
produce the same 404; transaction conflicts remain 409. Submitted keys are not echoed
in validation messages.

The batch route validates nonempty string IDs and accepts at most 200 IDs per request.
Legacy imported identifiers remain supported. Existing clients deduplicate and split
larger selections into consecutive requests; a failed later batch rejects the entire
client operation. The endpoint returns domain Characters, so its Combat Lab consumer
no longer applies a second persistence mapping. Character creation uses the existing
header schema before persistence. Existing successful response envelopes are preserved.

Verification in the isolated task worktree uses existing installed dependencies and no
application secrets. The selected 15-file suite passed 196 tests; 21 integration cases
were skipped without a configured dedicated database. Full and scoped TypeScript checks
pass. The integration suite includes four new cases for cross-key access, allowed writes,
rollback and concurrent access revocation. It requires the isolated database described
in [the character-scope plan](compendium-character-scope-plan.md); Docker access was denied
in this environment, so those scenarios are NOT_RUN. Unit mocks do not prove MongoDB
transaction behavior. The merge left real-database acceptance open at that checkpoint.

The membership suite later ran on a disposable replica set as part of the
[native MongoDB acceptance](#native-mongodb-acceptance).

## COMP-Q4 - Simulation lifecycle and result provenance

[PR #110](https://github.com/CedrusStudio/Cedrus.Compendium/pull/110) landed in `53d8614`, covering CODE-04, UI-06 and the runner portion of UI-05.
The existing [Saved Runs tab](../src/application/combat-lab/runner/SavedRunsList.tsx)
opens and removes stored runs. Review its list states and transitions to replay or
report separately from cancellation and saving in the runner.

Each simulation invocation owns a separate worker. Cancellation, supersession and
unmount terminate the worker and settle the returned Promise with `AbortError`; late
callbacks cannot overwrite or terminate a newer run. Startup, execution and response
decoding failures settle as explicit failures. The internal hook now resolves an outcome
containing both summary and raw results, so the caller captures one completed result.

The pure simulation loop emits progress after the actual completed fights, preserving
seed order and aggregation. Counts, progress intervals and seed ranges reject invalid
integer values before execution. Empty pure-domain runs remain supported.

The runner captures names, complete configuration, collection option and results for
the completed invocation. Editing the next setup cannot rename or alter that result,
save payload or replay range. The UI exposes cancellation and durable failure/retry
states, and explains that switching tabs cancels active work. A new invocation clears
the previous result; setup/result persistence across analyzer navigation is not added.

Saving has an immediate in-flight guard, pending/error/success state and explicit retry
after failure. After success the default save action is disabled for that result; a new
run permits a new save. Cache-refresh failure cannot invite a duplicate write. This is
a UI guarantee, not server idempotency. New controls/statuses use the existing PL/DE/FR
translation tables and associated labels. The saved simulation JSON contract is unchanged.

Verification: 86 tests passed across 14 selected files covering lifecycle, runner,
worker transport using the real engine, deterministic simulation/analysis and existing
translation helpers. Full and scoped TypeScript checks passed in the task worktree;
23 new translation keys are present in PL/DE/FR. The mobile suite now checks cancellation
and restart, retained result counts after editing setup, and the exact saved payload.
The [Mobile UI job for PR #127](https://github.com/CedrusStudio/Cedrus.Compendium/actions/runs/46129019974/job/140929888320) on 2026-11-28 passed the real-worker scenarios in `mobile.spec.ts` on phone-320, desktop and WebKit. They exercised cancellation, restart, the retained result count after changing the setup, and the saved request payload. The API was mocked.

## COMP-Q5 - Safe effect authoring and shared write validation

[PR #112](https://github.com/CedrusStudio/Cedrus.Compendium/pull/112) landed in `36797f4`, covering the authoring portion of CODE-03 and UI-07/UI-08. Broader effect-editor accessibility and semantic content review remain open. COMP-Q6 owns bulk writes.

`effectAuthoringSchema` adds strict write checks to the canonical compatibility parser:
unknown fields are rejected recursively, legacy resource aliases require an explicit
`essence` value and custom effects require a plugin schema. Registered plugins and built-in
schemas work in the editor, API and CSV previews. Persistence uses parsed output,
including plugin defaults/transforms. Current bulk writes and reason coherence use COMP-Q6;
legacy CSV apply is now refused.
The existing permissive read schema and stored effect contract remain available.

Raw JSON fields preserve the visible draft and distinguish syntax from schema errors.
Malformed text is represented as an invalid form value, preventing a resolver from
submitting the last good payload. Valid edits work without blur. Field-array identity and
record/reset handling keep drafts with the correct effect. Labels, associated errors,
invalid state and focus support correction. Changing a type that contains fields requires
confirmation, with cancellation focused by default. New strings use PL/DE/FR tables.

The description preview distinguishes empty, invalid and unsupported effects and updates
on changes to the effects, simulation status and maneuver metadata. Invalid drafts cannot
produce a preview of a previously valid payload.

The offline `scripts/audit-effect-authoring.ts` command checks a local MongoDB backup
without importing Prisma or writing data. The 2026-11-15T18-38-21-763Z snapshot contained
993 maneuvers (84 with 92 top-level effects), 217 stances and 30 states (neither with effects).
All 92 effects pass the new write validation. This is structural evidence; the previously
identified description/mechanics discrepancies still require reviewed content changes.

Verification: 276 tests passed across 11 selected files on Node 22.15.1 / Vitest 4.0.15,
covering recursive validation, plugins, API create/update boundaries, JSON draft handling,
importer dry-run/mock-apply and the offline audit. Full and scoped TypeScript checks passed.
The existing numeric-route fixtures now supply the API key required by the accepted character
access boundary; production access checks were not changed. No real importer apply ran.

The [Mobile UI job for PR #127](https://github.com/CedrusStudio/Cedrus.Compendium/actions/runs/46129019974/job/140929888320) passed `effect-authoring.spec.ts` on phone-320, desktop and WebKit. The scenario covers invalid JSON, focus, cancelling a destructive type change and the repaired save payload.

## COMP-Q6 - Guarded data review batches and local recovery journals

[PR #114](https://github.com/CedrusStudio/Cedrus.Compendium/pull/114) landed in `70932e9`. The [native MongoDB run](#native-mongodb-acceptance) covers guarded changes. Semantic corpus review remains open.

The [script guide](../scripts/README.md#guarded-content-change-sets) owns commands and the
operating procedure. A versioned review bundle targets immutable IDs on Maneuver, Stance
and State; editorial changes are separate from mappings. Before-content hashes also guard
name/rank, price, tags, requirements, replacements and cast/cooldown context. Private character
relations are excluded. Review approvals, evidence, resolved questions and passing checks
are required; a generator cannot approve its own drafts automatically.

A batch contains 1–20 records and at most 1 MiB. Planning is the default and can operate
entirely from a complete local backup. Explicit apply/rollback requires a complete backup
manifest/files/counts and matching affected values. Every row is rechecked before the first
write in a Prisma 6 MongoDB transaction; stored values are verified before commit. A mixed
before/after state, unknown ID, stale context or write conflict aborts the batch. No automatic
retry, splitting or cross-batch atomicity is claimed.

A flushed local intent precedes the transaction. It retains the immutable reviewed bundle,
before/parsed-after values and hashes, bound to a credential-free database identity. Attempts,
failures and completion receipts remain available. Retries recover uncertain completion by
checking current hashes and return `already_applied` without another write. Rollback restores
only changed fields when every live after hash matches. Later edits block rollback. A rolled
back journal refuses reapplication, and a completed operation cannot silently repeat after
its result has changed. Preserve the same journal/bundle for recovery; this is local journal
idempotency, not a server-wide service across independent machines or deleted journals.

Legacy CSV import and cross-grade copying scripts retain read-only previews but refuse
`--apply` before file/database reads. Their direct update code was removed. This prevents
those bulk paths from bypassing the review and hash gates. Explicit legacy-resource migration
and other unrelated maintenance tools are not migrated by this stage.

The offline pilot generated 13 unapproved rows from the 2026-11-15T18-38-21-763Z complete
21-collection export: Koci Instynkt (3), Stadne Wycie (3), Postawa Defensywna (6), Ostrość
Umysłu (1). It retains all original owned values and nonlinear stance numbers. Six rows
require named rule/withdrawal decisions; all thirteen require content/application approval
and an applicable engine fixture. The actual pilot plan returned `blocked` before database
access. Export-derived IDs and payloads remain ignored local artifacts, not versioned fixtures.

Verification: 100 tests passed in 10 selected files; 3 real MongoDB tests were skipped because
`DATA_CHANGE_TEST_DATABASE_URL` was not configured. Coverage includes whole-batch preflight,
mode/approval/schema coherence, parsed plugin defaults, local journal retry/recovery, guarded
rollback, CLI backup/argument boundaries and refusal of legacy writes. Memory-store tests do
not establish MongoDB transaction correctness. The opt-in real suite covers nullable JSON
restoration, whole-batch rollback and an external edit between transaction read/write.
Full and scoped TypeScript checks passed; scoped coverage now includes all data-quality modules.
No build, browser rerun, live import/apply or deployment ran for this boundary.

## COMP-Q7 - Pilot engine characterization and owner decisions

[PR #116](https://github.com/CedrusStudio/Cedrus.Compendium/pull/116) landed in `b93986c`. The [owner-decision worksheet](data-quality-pilot-decisions.md) records five family-level choices and the technical acceptance still required.

Ten new characterization tests exercise the generated mode candidates against the real
engine. They preserve the six nonlinear defensive ranks and state +2 damage, show no
per-turn accumulation, verify independent slots and immutable snapshots, and expose timing,
stance-exit and direct-damage scope differences. The rulebook says round-start activation;
the existing simulator plan/engine uses pre/post-attack stance changes and own-turn mode
refresh. Deciding the current rule belongs to the game owner. These tests describe current
behavior and do not establish semantic acceptance or authorize a backfill.

Pilot generation now records unresolved decisions on all thirteen rows, rather than only
the previous six maneuver rows. It leaves content/application approval pending and semantic
engine verification `NOT_RUN`. The original COMP-Q6 counts/results above remain historical
evidence for that implementation; they are not new runs of this stage.

The disposable MongoDB launcher creates a uniquely named local replica-set container,
overrides inherited database URLs, rejects remote contexts and skipped test runs, and
checks ownership before cleanup. Seven orchestration tests cover successful routing,
test failure, skipped tests, Docker denial, remote engines and foreign ownership. The launcher does not
run the separate character-membership suite or modify application data.

The original local run stopped before Docker created a container, and Chromium could not reach its loopback server. Later browser evidence is recorded under COMP-Q4 and COMP-Q5. That environment could not establish MongoDB acceptance. The [native run](#native-mongodb-acceptance) provides the later result.

Verification on Node 22.15.1 / Vitest 4.0.15: 84 tests passed in 11 selected files and
3 real MongoDB tests were skipped without a configured isolated database. The selected
suite covers the data-quality domain/application/persistence/infrastructure, new launcher
and existing stance/stance-change tests. Full and scoped TypeScript checks passed;
`node --check scripts/run-data-change-integration.mjs` and `git diff --check` passed.
No full application build, coverage run, live apply or deployment was performed. These results belong to the original candidate and its installed dependencies.

### MongoDB null-restore regression found during owner acceptance

The maintainer executed the real suite on candidate
`da8a2a0ffbda1be40eed7879ba5a698fa9b0279f`, run
`4ffd9a47-a334-4c27-bddf-e77e8622056e`: two cases passed and the nullable-effects
rollback case failed. The receipt confirms its container was cleaned up. This run reached the database and exposed the adapter defect.

The adapter translated literal `null` into `Prisma.DbNull` and hid the incompatible value
behind a type assertion. MongoDB rejects that SQL null sentinel. The corrected adapter
passes the reviewed JSON patch directly, with a checked Prisma input type and no assertion.
See the [Prisma 6 JSON null contract](https://www.prisma.io/docs/orm/v6/prisma-client/special-fields-and-types/working-with-json-fields#using-null-values).
Restoring null, writing empty effects and omitting effects remain distinct operations.

The transaction-adapter regression now checks those three cases for Maneuver, Stance and
State. It failed against the former adapter before the fix. After the fix, the selected
suite again passed 84 tests (three real MongoDB cases skipped in this environment), and
full/scoped TypeScript checks passed. A local Docker attempt was denied before
creation. The earlier real-database result remains a failed acceptance at its
original revision.

### Native MongoDB acceptance

On 19 December 2026, the baseline `816ce5ba919ad42bb2cfd130d8ed60f82aed06a9`
passed all 30 cases in run `d1e502480afb4384b4db4ce3ed12628c`. Run
`7fd4c891e4c14f9a863d2755195423f5` reran the same suites with the strengthened
[journal and null regression](../src/persistence/data-quality/__tests__/dataChangeSet.integration.test.ts)
and unchanged application code. Both used Node.js 26.15.0, Prisma 6.17.1 and a
Windows MongoDB Community 7.0.26 replica set in an isolated loopback process.
The vendor SHA-256 and detached release signature matched the selected archive.
Each run prepared fresh synthetic databases, executed every selected case and
confirmed clean server shutdown. The run IDs identify the retained local
receipts, Vitest reports and server logs.

| Integration suite | Passed | What it exercised |
| --- | ---: | --- |
| Character access and membership | 21/21 | Scoped reads and writes, cross-key rejection, rollback, concurrent key revocation and membership changes. |
| Guarded data changes | 3/3 | Recovery of a committed review after a lost confirmation without a second write, direct BSON verification of restored null fields, rollback after a later row fails, and refusal of a conflicting external edit. |
| MCP character lifecycle | 6/6 | Synthetic create/edit, visibility, stale-edit retries and linked writes through the application with generation disabled. |

These are technical results for the tested transaction paths. No pilot content,
production environment, browser session or deployment was exercised. The
[pilot owner decisions](data-quality-pilot-decisions.md) and exact batch
approval remain open. Follow the [script guide](../scripts/README.md#guarded-content-change-sets)
to verify a later candidate.
