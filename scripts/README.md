# Skrypty

Narzędzia jednorazowe: migracje danych, diagnostyka, raporty. Uruchamiane przez `npm run <nazwa>`.

## Zasady

1. **Przed każdym skryptem zapisującym przygotuj kopię danych, których dotyczy zmiana.** `npm run backup-mongodb` zapisuje eksport JSON modeli Prisma. [Instrukcja zmian schematu](#database-schema-changes) wyjaśnia jego zakres i ograniczenia odtwarzania.
2. **Skrypty zapisujące domyślnie są dry runem.** Zapis wymaga osobnego wariantu `:apply`.
3. **Nie używaj `npm run <skrypt> -- --apply` w PowerShellu.** PowerShell zjada separator `--`, flaga nie dociera do skryptu i przebieg po cichu zostaje dry runem — zdarzyło się to już raz przy migracji wymagań. Zawsze wariant `:apply`.
4. Skrypty czytające pola **usunięte ze `schema.prisma`** (np. dawne `requirements`, `cost`) muszą używać `findRaw` / `$runCommandRaw` — wygenerowany klient Prismy takiego pola nie zna.

## Database schema changes

Use the reviewed [Prisma schema](../prisma/schema.prisma) for the intended
MongoDB change. `prisma generate` regenerates the local client. Applying the
schema is a separate operation against a database.

1. Confirm the host and database name selected by `DATABASE_CONNECTION_STRING`
   for both the backup and Prisma CLI. Keep the connection string out of logs.
   Review the exact schema diff and rehearse it against an isolated copy before
   applying it to the working database.
2. Before applying the schema, run `npm run backup-mongodb` against that same
   database with the Prisma client for its pre-change schema. Check the successful
   exit and the collection files and `_manifest.json` in the resulting backup.
   Confirm that the retained backup covers the affected data. The JSON export
   covers Prisma models and does not provide a BSON-level restore. For changes
   that risk data loss, confirm a suitable recoverable snapshot before proceeding.
3. Only for the approved target and schema change, run `npx prisma db push`.
   Stop and review any data-loss prompt or unexpected change. After applying,
   generate the client for the updated schema and verify the affected reads,
   writes and constraints. Run any data migration as a separate reviewed step.

For bulk changes to Combat Lab content, follow the
[guarded content change procedure](#guarded-content-change-sets).

## MongoDB backups

Run `npm run backup-mongodb` from the repository root. Node loads an optional
`.env` for the backup process. An existing `DATABASE_CONNECTION_STRING` in
the environment takes precedence. The export writes a new timestamped directory
under the Git-ignored `backup/` directory and publishes `_manifest.json` after
writing all model files. If the run fails, keep or discard the incomplete
directory separately and run the export again to create a fresh directory.

The exporter accepts either `--out=<directory>` or `--out <directory>` once.
Use the direct Node commands for paths, including in PowerShell.

```powershell
node --env-file-if-exists=.env --import tsx scripts/backup-mongodb.ts '--out=backup/custom exports'
node --import tsx scripts/verify-mongodb-backup.ts 'backup/<timestamp>'
```

The verifier reads only files in the selected export and uses the generated
Prisma client metadata to identify the expected models (currently 22).
Use the client generated from the same model set as the snapshot. It requires
the complete manifest and model files, verifies each collection count and the
total, and exits with code 1 on failure. The reported counts cover Prisma-visible
documents. The exporter reads collections sequentially, so writes during the
export can leave collections reflecting different points in time. Verification
checks structure and counts. A changed record with the same count can still pass.
See [database schema changes](#database-schema-changes) for restore limitations.

## Diagnostyka

| Komenda | Co robi |
|---|---|
| `diag-requirements` | Stan wymagań w bazie: liczniki per kolekcja, docelowa baza, podgląd rekordu, `process.argv` (weryfikacja, czy flagi doszły). |
| `diag-apikeys` | Rozkład `apiKeys` na postaciach — kto co widzi. |
| `diag-duplicate-shortnames` | Kolizje `shortName` postaci. |
| `maneuver-coverage` | Raport pokrycia efektów: ile manewrów jest ZMAPOWANYCH, ile w KOLEJCE, ile NIESYMULOWALNYCH — per rekord i per unikalna nazwa. Tylko odczyt. |
| `verify-sheet-model` | Karta postaci do druku na realnych danych z `backup/`: składa `CharacterWithRelations`, przepuszcza przez `buildSheetModel` i liczy budżet stron. Bez argumentów — największa i typowa postać; `--all` — sweep po wszystkich z listą przekroczeń limitu 2 stron; fragment nazwy — konkretna postać. Nie dotyka bazy. |

## Generowanie postaci przez AI

| Komenda | Co robi |
|---|---|
| `dump-ai-context` | Zrzuca do `ai-workspace/context/` wszystko, czego potrzeba do przygotowania draftu poza aplikacją: reguły promptu, pełne kompendium, schemat propozycji, profile balansu, skale mocy i podręcznik. Bez bazy: `--from-backup=backup/<znacznik>`. |
| `verify-ai-draft` | Sprawdza `ai-workspace/drafts/draft.json` tymi samymi walidatorami, których użyje serwer — kontrakt Zod, walidacja akceptacji, wymagania, mechanika walki, odchylenie od profilu. Uwagi nie blokują, kod wyjścia 1 tylko gdy draft w ogóle się nie wczyta. |

Oba tylko do odczytu. Szczegóły przepływu: `ai-workspace/README.md`.

## Podręcznik

| Komenda | Co robi |
|---|---|
| `sync-rulebook` | Skleja `public/data/rulebook/rulebook-complete.json` z pięciu plików kategorii. **Uruchamiaj po każdej edycji kategorii** — pliku zbiorczego nie edytuje się ręcznie. Skrypt nie modyfikuje plików źródłowych. |

## Wymagania (Fale 5–8)

| Komenda | Co robi |
|---|---|
| `audit-legacy-requirements` | Tylko odczyt. Klasyfikuje teksty legacy na: osierocone / częściowe / zduplikowane / czyste. Bramka przed czyszczeniem. |
| `backfill-requirements` / `:apply` | Dopisuje `rankless` dla każdego niepokrytego tekstu legacy. Idempotentny, nie nadpisuje istniejących wpisów. |
| `auto-map-requirements` / `:apply` | Proponuje strukturę dla tekstów `rankless` (statystyka, encja, sprzęt…). Czyta wyłącznie `structuredRequirements`. |
| `clear-legacy-requirements` / `:apply` | Usuwa pole `requirements` z Mongo (`$unset`) — **tylko** dla rekordów w pełni pokrytych. Nieodwracalne. Wykonane 2026-08-02. |
| `extract-replaces` / `:apply` | Przenosi „Zastępuje X" z wymagań do pola `replaces`. Wykonane; reguła parsowania mieszka w `src/domain/characters/replaces.ts`. |
| `fix-mismapped-strength` / `:apply` | Usuwa dwa błędne wpisy `siła` (`Pogromienie`, `Napór Włóczniarza`), które zostały po ręcznej poprawce w panelu. Nie rusza rekordu, gdy siła jest tam jedynym wymaganiem. |
| `backfill-power-types` | Uzupełnia typy Mocy na postaciach. |
| `backfill-spell-costs` | Rozbija tekstowy koszt zaklęcia na pola strukturalne (`costBase`, `costScalingMode`…). |
| `backfill-character-api-keys` | Uzupełnia `apiKeys` na starych postaciach (puste = publiczna). |

## Combat Lab — autorstwo efektów

Current write path: prepare a review bundle → review each ID/rank → run an offline/live plan → take a complete backup → explicit guarded apply → retain the journal. Legacy CSV and cross-grade tools are previews; their `--apply` modes refuse writes.

| Komenda | Co robi |
|---|---|
| `classify-maneuvers` | Tylko odczyt, offline (czyta `backup/<timestamp>/Maneuver.json`). Klasyfikuje manewry na poziomy symulowalności i eksportuje CSV do przeglądu przez człowieka. Analogiczne CSV dla postaw i stanów. |
| `import-maneuver-effects` | Inspect CSV maneuver proposals using strict validation. Legacy `:apply`/`--apply` is refused; use the guarded review tool below. |
| `import-mode-effects` | Inspect stance/state CSV proposals. Positional arguments remain supported; `--apply` is refused. |
| `copy-effects-across-grades` | Preview per-rank drafts only. No automatic publication; `:apply`/`--apply` is refused. |
| `extract-contested-pools` | Tylko odczyt, offline. Wyciąga nazwy pul z manewrów na testy sporne, żeby potwierdzić mapowanie PL → pole postaci i wyłapać nazwy spoza tabeli. |
| `backfill-mana-to-essence` / `:apply` | Przepisuje zaszłość `resource: "mana"` w zapisanych efektach na `"essence"`. System zna wyłącznie Esencję. |


The tracked review CSVs live in [tools/data-review/](../tools/data-review/). The
legacy maneuver preview uses [maneuver-classification.csv](../tools/data-review/maneuver-classification.csv)
by default and still accepts a positional path. The stance/state preview continues
to require an explicit path.

The offline generators default to that same directory and refuse to overwrite
existing output, including companion stance/state CSVs. To generate a fresh
review, select a backup and pass unused output paths.

```powershell
$backup = 'backup/<snapshot>/Maneuver.json'
$out = New-Item -ItemType Directory artifacts/maneuver-review-draft
npm run classify-maneuvers -- $backup (Join-Path $out.FullName maneuver-classification.csv)
npm run extract-contested-pools -- $backup (Join-Path $out.FullName contested-pools-review.csv)
```

Run the offline CSV regression checks with `node --test scripts/tests/data-review.test.mjs`.

## Local catalog rehearsal

After the first rehearsal, [qualify the catalog](../docs/catalog-qualification.md#reproduce-the-private-candidate)
and review the [link and content migration sequence](../docs/catalog-migration.md)
before any write. The qualifier has no database write mode.

Use the [local rehearsal guide](../docs/catalog-rehearsal.md) for the scope
and rulings. Start from a clean code revision. Verify the complete export,
provide older export directories as history and choose a new private path
with an existing parent outside all source directories.

```powershell
node --import tsx scripts/verify-mongodb-backup.ts "$inputFolder"
if ($LASTEXITCODE) { throw 'Incomplete source export' }
node --import ./scripts/ts-alias-hooks.mjs scripts/catalog-local/run.ts --input "$inputFolder" --history "$w1" --history "$w16" --source "$exportRevision" --out "$output"
if ($LASTEXITCODE) { throw 'Incomplete rehearsal' }
node --import tsx scripts/verify-mongodb-backup.ts (Join-Path $output 'rehearsal')
```

These commands read files only from the selected inputs and never apply a
change to a database. Keep the original and derived collections separate.

## Offline warrior catalog review (W1)

Start with a completed `backup-mongodb` export. Keep the export and review output
under the ignored `backup/` tree or in a private local folder. Verify the complete
export before preparing a working copy. For a smaller working copy, copy the original
`_manifest.json`, `Character.json`, `Maneuver.json`, `Stance.json`, `State.json`
and `Perk.json` unchanged into a separate directory. Keep both copies private.
Use the revision of the application at export time, even when running a newer
review tool. The example assumes that revision is the current checkout.

```powershell
$revision = git rev-parse HEAD
$inputFolder = 'backup/<snapshot>'
$outFolder = 'backup/w1-review-new'
node --import ./scripts/ts-alias-hooks.mjs scripts/review-warriors.ts --from-backup=$inputFolder --source-revision=$revision --out=$outFolder
```

The same entry point is available as `npm run review-warriors --` with these three
options. Output must be a new directory outside the selected input with an existing
parent. No database URL, account, model provider or application server is needed.
The command only reads the six named files. It checks manifest totals and individual
counts for the selected collections, rejects duplicate IDs within one collection
and refuses symlink inputs. This projection does not verify unrelated collections.
Use the full backup verification procedure for those.

Open `index.html` locally. Select all entries on warrior sheets, then filter for
effect notes or proposed wording and sort by the highest warrior count on a
matching rank. The detail pane keeps every rank in view and marks ranks outside
the filters. A sheet assignment measures membership, not observed use in combat.
A populated effect can still be wrong. See the [description standard](../docs/warrior-description-standard.md).

For [W5](../docs/warrior-round.md#complex-rules-and-coverage), combine
**Obszar złożonej reguły** with **Ocena obsługi reguły**. Both must match the
same rule on one rank. Inspect the reason and impact before comparing characters.
**Kandydat z opisu** flags wording for inspection only. A rank can have several
areas, so count unique ranks when reporting coverage. The offline view covers
the catalog. The duel report also checks the actual opponent and selected variant.

- `review.json` retains catalog IDs, exact source wording, suggested text, questions,
  effect notes, raw stored effects, family observations and source file digests.
- `review.csv` quotes spreadsheet cells and prefixes formula-like text with an
  apostrophe. Use the JSON for exact source values. Neither file is an import batch.
- `receipt.json` is written last. It records SHA-256 digests of inputs and outputs,
  counts and the supplied source revision. Discard an incomplete attempt from
  consideration and use a new output directory. Review data includes catalog
  content and is local. Character names, IDs, key fields and personal notes are
  excluded from the generated view and exports.

This command has no write or approval mode. Confirm live identity and content
before using the [guarded change procedure](#guarded-content-change-sets) on
supported collections. Extending bulk editing to perks remains separate.

## Warrior stance study (W6)

Run from the repository root with installed local dependencies. Use a new
directory under the ignored `backup/` tree. It needs no database, saved cards
or Workbench installation. First run the [semantics checks](../src/domain/combat-lab/engine/__tests__/warriorBalanceSemantics.test.ts).

```powershell
node node_modules/vitest/vitest.mjs run src/domain/combat-lab/engine/__tests__/warriorBalanceSemantics.test.ts src/__tests__/scripts/warriorBalance.test.ts
if ($LASTEXITCODE) { throw 'Check the study assumptions' }
node --import ./scripts/ts-alias-hooks.mjs scripts/study-warriors.ts --out=backup/w6-run-01
```

The [collector](warrior-balance/collect.ts) refuses an existing output
directory. Require a final `receipt.json` with both phases. Each contains
`outcomes.csv`, first-seed traces and three Workbench inputs. Within each
seed, `role` is the focal slot and `first` is the actual initiative indicator.
Use `win` for elimination only. The three limit results are `pointsWin`,
`pointsLoss` and `draw`. The two HP columns measure losses.

For either phase, run an installed Workbench CLI with
`analysis experiment --scenario <file>` on `paired.json` (knockouts),
`limits.json` (timeouts) and `factorial.json` (interaction in knockout counts).
In Designer import `paired.json` in **Plan a study**, set 5 percentage points,
run and reopen the saved study. Keep phase outputs separate. See the
[decision and limitations](../docs/warrior-balance.md).

## Warrior damage sources (W7)

Run from the repository root with installed dependencies. Use a fresh folder.
The collector requires no database, service or Workbench installation.

```powershell
node node_modules/vitest/vitest.mjs run src/domain/combat-lab/engine/__tests__/warriorSourceSemantics.test.ts src/domain/combat-lab/engine/__tests__/graspingClaws.test.ts src/domain/combat-lab/engine/__tests__/legacyManeuverDamage.test.ts src/__tests__/scripts/warriorSources.test.ts
if ($LASTEXITCODE) { throw 'Check the source semantics first' }
New-Item -ItemType Directory -Force backup | Out-Null
node --import ./scripts/ts-alias-hooks.mjs scripts/study-warrior-sources.ts --out=backup/w7-run-01
if ($LASTEXITCODE) { throw 'Incomplete W7 run' }
```

The [collector](warrior-sources/collect.ts) produces a receipt after all four
sets finish. Expect 98,304 starts per set and 81 files in total. The suffix
is the cooldown, 1 or 3. Each folder contains first-seed traces, raw outcomes
and three Workbench inputs. The CSV records HP **lost**, capped at 47, and
incoming totals for resistance and spent reduction. Keep both A/B positions
within each seed. Do not treat positions or repeated runs as independent.

The three exports use Defensive III only. A combines the bonus with the hit.
B splits it into a separate hit. Open `paired.json` in Designer with a +5
percentage point threshold. With the CLI, run `cedrus.workbench analysis
experiment --scenario <file>` on that input, `limits.json` and `factorial.json`.
For the interaction divide the reported count by 12,288. Compare the
[design, results and bounds](../docs/warrior-sources.md) before interpreting
any rate. For an exact replay keep the same engine revision, dependencies
and seeds. Compare SHA-256 by relative path across two fresh output trees.
These commands regenerate the engine inputs, traces and raw observations.
The separate reference enumeration, grouped summaries and the audit of the
private W1 export belong to the local evidence bundle. Its review script
pins the source revision and verifies input hashes before replay.

## Warrior maneuver review (W8)

Use an existing verified W1 export. Supply the original catalog revision
from its receipt and an unused output path under an existing directory
outside the export. Record the current generator revision separately.

```powershell
git rev-parse HEAD
node --import ./scripts/ts-alias-hooks.mjs scripts/review-warrior-maneuvers.ts --from-backup=backup/<snapshot> --source-revision=<40-hex-catalog-revision> --out=backup/w8-review-01.json
if ($LASTEXITCODE) { throw 'Incomplete W8 review' }
node node_modules/vitest/vitest.mjs run src/__tests__/scripts/warriorManeuverReview.test.ts src/domain/combat-lab/engine/__tests__/warriorRoster.test.ts src/domain/combat-lab/engine/__tests__/warriorRuntime.test.ts src/domain/combat-lab/engine/__tests__/warriorDice.test.ts src/domain/combat-lab/persistence/__tests__/warriorReplay.test.ts
```

[The offline tool](review-warrior-maneuvers.ts) reads only `Maneuver.json`.
It rejects changed inventories, duplicate identities, unexpected descriptions
or timing and populated effect definitions. Compare the original `description`
with `proposal` for all 12 ranks and check the input hash, price, requirements,
replacement and cooldown. Keep the draft private. It has no database write
operation. See [W8 decisions and replay](../docs/warrior-maneuvers.md) for
coverage and the difference between selecting and using a maneuver.

## Warrior tactics review (W9)

Use the [W8 input precautions](#warrior-maneuver-review-w8) with a fresh
destination. The `--w9` option selects ten ranks across four families.
Omitting both version flags reproduces the W8 draft.

```powershell
git rev-parse HEAD
node --import ./scripts/ts-alias-hooks.mjs scripts/review-warrior-maneuvers.ts --w9 --from-backup=backup/<snapshot> --source-revision=<40-hex-catalog-revision> --out=backup/w9-review-01.json
if ($LASTEXITCODE) { throw 'Incomplete W9 review' }
node node_modules/vitest/vitest.mjs run src/__tests__/scripts/warriorManeuverReview.test.ts src/domain/combat-lab/engine/__tests__/warriorManeuvers.test.ts src/domain/combat-lab/engine/__tests__/warriorW9.test.ts src/domain/combat-lab/engine/__tests__/sweepingStrike.test.ts src/domain/combat-lab/persistence/__tests__/warriorReplay.test.ts
```

Check the export hash, source revision, `databaseWrites` of zero, original
fields and proposals. Only the three Zamaszysty Cios ranks should have a
`duelOmissionReason`. Follow [W9](../docs/warrior-tactics.md) to check the
seven duel ranks and the separate calculator. Keep all drafts local.

## Equipment review (W10)

Use the [W8 input precautions](#warrior-maneuver-review-w8) with an unused
destination. Select exactly one batch. The `--w10` option reviews eleven
ranks across five families. Do not combine it with `--w9`.

```powershell
git rev-parse HEAD
node --import ./scripts/ts-alias-hooks.mjs scripts/review-warrior-maneuvers.ts --w10 --from-backup=backup/<snapshot> --source-revision=<40-hex-catalog-revision> --out=backup/w10-review-01.json
if ($LASTEXITCODE) { throw 'Incomplete W10 review' }
node node_modules/vitest/vitest.mjs run src/__tests__/scripts/warriorManeuverReview.test.ts src/domain/combat-lab/engine/__tests__/warriorManeuvers.test.ts src/domain/combat-lab/engine/__tests__/warriorW10.test.ts src/domain/combat-lab/engine/__tests__/shieldAttack.test.ts src/domain/combat-lab/engine/__tests__/suddenCoverPolicy.test.ts src/domain/combat-lab/persistence/__tests__/warriorReplay.test.ts
```

Check the export hash, revision, original fields and `databaseWrites` of zero.
The [W10 guide](../docs/warrior-equipment.md) distinguishes learning conditions,
combat declarations and current resource checks. Keep the draft local.

## Additional warrior maneuver review (W12)

Use the [W8 input precautions](#warrior-maneuver-review-w8) with an unused
destination. The `--w12` option compares the original wording and draft wording
for fourteen ranks across eight families. Use one batch flag per command.

```powershell
git rev-parse HEAD
node --import ./scripts/ts-alias-hooks.mjs scripts/review-warrior-maneuvers.ts --w12 --from-backup=backup/<snapshot> --source-revision=<40-hex-catalog-revision> --out=backup/w12-review-01.json
if ($LASTEXITCODE) { throw 'Incomplete W12 review' }
node node_modules/vitest/vitest.mjs run src/__tests__/scripts/warriorManeuverReview.test.ts src/domain/combat-lab/engine/__tests__/warriorManeuvers.test.ts
```

Check the export hash, source revision, original fields and `databaseWrites`
of zero. Review the proposals against the [W12 plan](../features-to-implement/warriors-w11-w16.md#w12).
Keep the draft local.

## Warrior decisions

Run the [W14 protocol](warrior-decisions/protocol.md) from the Compendium
worktree with installed dependencies. Use a new directory under ignored
`backup/` each time. This command uses synthetic profiles and the local
combat engine. It does not open a database or call an external service.

```powershell
node --import ./scripts/ts-alias-hooks.mjs --test scripts/warrior-decisions/design.test.ts
if ($LASTEXITCODE) { throw 'Unexpected damage ranges' }
node --import ./scripts/ts-alias-hooks.mjs scripts/study-warrior-decisions.ts --out=backup/w14-study-01
if ($LASTEXITCODE) { throw 'Incomplete W14 comparison' }
```

Open `summary.json` for policy and seat comparisons. `runs.json` keeps the
configurations and per-seed observations. `traces.json` contains sample logs.
`timing.json` isolates the timing of the same round-long protection. Compare
all four files on a second run with the same Node and engine versions.
See the [interpretation and limits](../docs/warrior-decisions.md).

## Effect authoring validation

New effect writes from the compendium editor, its maneuver/stance/state APIs and the
reviewed change-set tool use `effectsAuthoringSchema`. CSV previews use the same parser. It rejects unknown fields recursively,
including nested effects, test pools and plugin data. Custom effects require an available
plugin validation schema. Legacy `mana` aliases remain readable but must be written as
`essence`. The guarded tool persists parsed output, including plugin defaults. A supported
mapping explicitly sets `simulatable: true` and clears `unsupportedReason`.

Audit an existing `backup-mongodb` export without connecting to MongoDB:

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/audit-effect-authoring.ts backup/2026-11-15T18-38-21-763Z
```

The JSON report contains collection counts and zero-based record indexes/issue paths.
It reads `Maneuver.json`, `Stance.json` and `State.json`, changes no files and returns
exit code 1 if validation fails. It checks structure, not agreement with prose or combat
balance. Use a fresh snapshot when assessing current database content.

## Offline warrior qualification (W16)

Run from a clean Compendium task checkout. Use the complete original W1
export, a separate verified full export and a new private directory under
an existing ignored backup folder. Keep the two exports immutable.

```powershell
$revision = git rev-parse HEAD
npm run qualify-warriors -- "--baseline=$w1" "--current=$current" "--source-revision=$revision" "--out=$output"
```

The [offline entry point](qualify-warriors.ts) has no database connection.
It verifies the complete file set and compares canonical record content
by immutable ID. The SHA argument records the operator's stated revision.
Verify it against the checkout separately. Keep the report and drafts
private. Use a new directory after an interrupted run.

* Inspect `audit.json` for model counts, both sets of file hashes, rank
  classifications and unresolved catalog IDs. The text comparison reruns
  today's suggestions on W1. Retain the original W1 review for comparison.
* Compare `batches` by ID, expected hash and proposed hash. A match on
  text alone cannot qualify a record. Status transitions indicate a change
  in recognition or evidence. They cannot establish semantic equivalence.
* Only unchanged W8, W9, W10 and W12 maneuver families with stable
  classification can yield separate draft files. Confirm the full inventory
  and check every before/after pair. The historical pilot overlaps W2.
  Keep W2 effect changes and W3 perks separate. Never concatenate batches.
* Both reviews remain pending. See the [W16 decision record](../docs/warrior-qualification.md)
  before starting the [guarded change procedure](#guarded-content-change-sets).

## Warrior catalog and card review

Use the [M7 review](../docs/catalog-review.md#m7-migration-scope) on the original
export, the pinned qualification and both historical exports. Then run the [card rehearsal](../docs/warrior-data.md)
on the resulting catalog copy. Both commands write private files only.
The [recovery procedure](../docs/catalog-migration.md) separates the card
proposal, catalog changes and code deployment.

## Warrior profile study

Use the [qualified rehearsal](../docs/catalog-qualification.md#reproduce-the-private-candidate)
as `$inputFolder` (its `catalog/rehearsal` directory). Choose a fresh
private `$output` outside the input. Run from a committed worktree.

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/warrior-balance/runQualified.ts --input "$inputFolder" --out "$output"
```

The [runner](warrior-balance/runQualified.ts) checks the exact source digest
and the archived input rules, creates 54 Designer comparisons under the pinned
`duel-20` rules, checks replay and writes
the ordered matrix, screening panel, shortlist and confirmations.
Validate all five SHA-256 digests in `complete.json`. Treat a partial output
directory as incomplete. The [profile study](../docs/warrior-profile-study.md)
defines the variants and the limits on interpreting prices. Keep all sheets,
receipts and raw outcomes private. The runner reads local files only.

## Offline warrior validation (V3)

Run the [V3 protocol](../docs/warrior-validation.md#v3-protocol-fixed-before-collection)
from a clean commit. Point the archive at the W18 primary directory
containing the original `inputs.json`, `shortlist.json` and
`remaining.json` from the archived `duel-14` study. All three digests
must match. [S4](../docs/warrior-stabilization.md) reruns the same design
under `duel-15`. The [local catalog review](../docs/catalog-rehearsal.md)
repeated it under `duel-16` and the [qualification](../docs/catalog-qualification.md)
under `duel-17`. This historical runner retains `duel-20` rules for comparison. The [M4 review](../docs/catalog-m4.md)
used `duel-21` for fresh fights. [M5](../docs/catalog-m5.md) used `duel-22`.
[M6](../docs/catalog-review.md#m6-wording-and-compatibility) introduced `duel-23`. [New fights](../docs/warrior-profile-study.md#storage-and-replay) use the current engine.
The output distinguishes source and execution rules.
Keep the archive unchanged even after repeating the price study. Select a fresh private
destination outside the input directory. No database or API is used.

```powershell
node --import ./scripts/ts-alias-hooks.mjs --test scripts/warrior-balance/guardTiming.test.ts
if ($LASTEXITCODE) { throw 'Guard policy tests failed' }
npm run study-warrior-validation -- --archive "$archive" --out "$output"
if ($LASTEXITCODE) { throw 'Incomplete V3 study' }
Get-FileHash (Join-Path $output 'results.json')
```

The [runner](warrior-balance/runValidation.ts) records the source commit,
runtime, rule version, seed range, outcome codes and expected count in
`plan.json`. Only a successful run produces `results.json`. Keep both
files private. In each row, character zero of `outcomes` corresponds to
the first seed. Outcomes and HP lost refer to the subject regardless
of seat. Use the same revision and Node version in a second directory
for a byte comparison. The [guard options](warrior-balance/guardTiming.ts)
are study interventions and are not saved application strategies.

## Offline warrior price study (W18)

Use the [fixed protocol and findings](../docs/warrior-prices.md). This
runner requires the verified W16 reference export, the original Node
toolchain and a clean, committed checkout of the study code. Run from
the Compendium worktree with a new private destination outside the
export. Use a second fresh directory to check reproduction.

```powershell
$revision = git rev-parse HEAD
npm run study-warrior-prices -- --current "$current" --out "$output"
if ($LASTEXITCODE) { throw 'Incomplete W18 study' }
$run = Get-Content -Raw (Join-Path $output 'inputs.json') | ConvertFrom-Json -Depth 100
if ($run.commit -ne $revision) { throw 'Study revision differs' }
Get-Content (Join-Path $output 'completed.json')
```

The [runner](warrior-balance/runPrices.ts) checks fingerprints for all
23 input files, reconstructs the W17 selection, and schedules up to
four local workers. It opens no database connection. Preserve partial
runs as failed attempts. Only a run with `completed.json` is complete.
The command covers the main panel and both unarmed checks. The separate
competitive follow-up and [round limit check](../docs/warrior-prices.md#does-the-round-limit-change-the-comparison)
use the selection and seeds in the protocol.

Keep `inputs.json` and every result private. They contain frozen combat
profiles, names or local identifiers. `shortlist.json` contains both
passes for the 15 selected cases. `remaining.json` contains the other
74 screens. `guards.json` covers the separate guard check. File order
is deterministic. Compare SHA-256 values across runs of the same
revision and runtime. In each context the first bit of `winsBySeed`
corresponds to the first seed. Only a subject elimination win is 1.
The numerical gates omit data-quality and trigger review. Check
`affected`, profile flags, costs and use counts separately.

## Offline relationship review (W17)

Use a checkout containing the [pinned catalog revisions](warrior-review/relationship-history.ts)
and a complete local export as in W16. Set `$output` to a new private
directory outside the export. Verify that the checkout matches the
recorded source revision. Both commands work offline.

```powershell
$revision = git rev-parse HEAD
npm run qualify-warriors -- --relationships --current "$current" --source-revision "$revision" --out "$output"
if ($LASTEXITCODE) { throw 'Relationship review failed' }
$preview = Join-Path $output 'relationship-preview.json'
npm run qualify-warriors -- --check-relationship-preview "$preview" --current "$current" --source-revision "$revision"
if ($LASTEXITCODE) { throw 'Review a new preview before proceeding' }
```

- `relationship-summary.json` contains totals and input fingerprints.
- `relationship-details.json` contains private reference IDs and
  historical rank evidence. It does not contain whole character records.
- `relationship-preview.json` groups proposed ordered ID arrays by field
  and record, including preconditions and counterpart fingerprints.
  Recompute it after any change. An obsolete ID must still be absent and
  its current same-name, same-grade counterpart must still be unique and
  already assigned. Row hashes alone cannot establish those conditions.

The check regenerates the entire preview in memory. An unavailable
history revision, mismatched input or modified proposal blocks review.
A successful check covers the supplied export only. See [the findings
and scope](../docs/warrior-ability-review.md#offline-findings).
These files cannot be applied through the content change sets below.
No command here writes character data or opens a database connection.

## Guarded content change sets

Run the [offline initial comparison](../docs/catalog-migration.md#compare-the-initial-export)
before the first link operation. Never use a matching graph as evidence
that the full export came from the intended target.

The maintained write path covers `description`, `effects`, `simulatable` and
`unsupportedReason` on Maneuver, Stance and State. Perk accepts only editorial
patches to `description`. The five [reviewed action corrections](../docs/catalog-m5.md)
also allow `castTime` on their exact Maneuver inputs only. The three
[Kły Jadowe corrections](../src/domain/data-quality/venomFangChange.ts) allow
`cooldown` from 0 to 4 only for the pinned Maneuver IDs and before/after
snapshots. The mapping remains explicitly unsupported for duels. Each bundle is one atomic batch of
1–20 reviewed records, capped at 1 MiB. These are initial operating limits, not a measured
throughput guarantee. No automatic splitting or retries occur. Larger work uses separate
reviewed batches and journals; there is no cross-batch transaction.

The versioned contract lives in `src/domain/data-quality/dataChangeSet.ts`. Targets use
immutable IDs; name/rank are assertions. The canonical old-content hash also includes
price, tags, requirements, replacements and cast/cooldown context. Character relations
are excluded. Object key order is irrelevant; array order and null remain significant.
Missing optional Prisma fields normalize to null in review hashes.
The [physical journal](../docs/catalog-migration.md#physical-recovery-evidence)
preserves field presence and supported BSON types separately.

Prepare the 13-row pilot from a complete existing export; the command refuses to overwrite
an output file. Supply the exact code revision corresponding to the source review:

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/prepare-data-review.ts --from-backup=backup/<snapshot> --source-revision=<40-character-SHA> --out=backup/review/pilot.json
```

For the [W2 warrior review](../features-to-implement/data-quality-pilot-decisions.md#warrior-review),
put `--warriors` first. Use the exact revision of the generator and engine you are
verifying. The export timestamp and each original content hash identify the data.
Keep this draft separate from the original pilot because their targets overlap.

```powershell
$revision = git rev-parse HEAD
node --import ./scripts/ts-alias-hooks.mjs scripts/prepare-data-review.ts --warriors --from-backup=backup/<snapshot> --source-revision=$revision --out=backup/review/warriors.json
```

This selection generates twenty effect proposals, including explicit unsupported
candidates for Jager. Nothing runs against the database. The review must retain
both pending decisions until the exact rows and verification evidence are assessed.
The W1 editorial comparison remains a separate document. A changed source
description, effect, rank inventory or activation context may require new review.

For the [W3 perk review](../docs/warrior-description-standard.md#w3-perk-review),
run the offline catalog command above to inspect ownership and review stages.
Prepare the editorial proposal separately with `--perks` first.

```powershell
$revision = git rev-parse HEAD
node --import ./scripts/ts-alias-hooks.mjs scripts/prepare-data-review.ts --perks --from-backup=backup/<snapshot> --source-revision=$revision --out=backup/review/perks.json
```

This draft covers fourteen ranks across Cios za ciosem, Riposta, Skupienie
na Broni, Specjalizacja w Manewrach and Stalowy Opór. The generator checks
the original wording and rank inventory for each family. Changed sources
require review. Większy Fechtunek keeps its existing description. Both
approval decisions remain pending, including for ranks with settled mechanics.
Keep the draft private and expect validation to block unapproved rows.

The pilot covers all reviewed ranks of Koci Instynkt, Stadne Wycie, Postawa Defensywna and
Ostrość Umysłu. It preserves source prose and before values, nonlinear rank numbers and
explicit rule questions. No row is approved automatically. Content/application approvals,
an accepted rule reference, resolved blockers and passing checks are required. Mapping
also requires an engine fixture. Keep unresolved rows in the draft and move independently
reviewed ready rows into a separate batch. Review metadata records evidence; the tool cannot prove
that a human review occurred or execute those fixtures on the reviewer's behalf.

For a supported mapping, propose the complete effects, `simulatable: true` and
`unsupportedReason: null`. An approved unsupported withdrawal explicitly proposes empty
effects, `simulatable: false` and a precise reason. Editorial rows may change description
only. Never mark a partial self-only approximation as a complete group effect.

Two narrowly checked M2 cases also require ready state, both approvals and
passing engine and schema evidence. For `duel-rule`, only four reviewed
Maneuver snapshots or their qualified withdrawals accept the corresponding
canonical description, empty effects, null assessment and null reason.
For `timing`, the [five reviewed Maneuver inputs](../src/domain/data-quality/timingChange.ts)
or their exact qualified forms require the approved text and action together.
The two over-immediate ranks require `ready`. The three full-round ranks
require `unsupported`, the exact reason, disabled simulation and empty
effects. The after hash includes the new action or cooldown. The plan
shows the original value alongside each proposed context change.
The generic mapping and editorial rules still apply
to all other rows.

Default mode is plan. Use an offline export first; unresolved review questions fail before
any database access. Once the entire bundle is ready, the report shows exact before/after
values and hashes:

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/data-change-set.ts --bundle=backup/review/pilot.json --from-backup=backup/<snapshot>
node --env-file-if-exists=.env --import ./scripts/ts-alias-hooks.mjs scripts/data-change-set.ts --bundle=backup/review/pilot.json
```

The second command reads the configured database. Load only the intended local environment;
connection strings are not command arguments or report fields. New npm aliases are
`prepare-data-review`, `data-change-set`, `data-change-set:apply` and
`data-change-set:rollback`. For path options in PowerShell, use the direct Node commands
here to avoid npm argument forwarding differences.

Before **either write direction**, run the required backup-mongodb export. The tool checks
the manifest, every current Prisma collection/file/count, its total, and every affected row's
required before/after values. A backup is not a substitute for a transaction-time live check.
Apply requires a reviewed immutable bundle and explicit `--apply`:

```powershell
node --env-file-if-exists=.env --import ./scripts/ts-alias-hooks.mjs scripts/data-change-set.ts --bundle=backup/review/pilot.json --apply --backup=backup/<fresh-before-snapshot> --journal=backup/data-change-journals
```

All rows are rechecked before any write within a Prisma 6 MongoDB interactive transaction.
Unknown IDs, stale context, failed assertions and mixed before/after states abort the batch.
Stored values are re-read and hashed before commit. MongoDB write conflicts propagate; the
tool never retries automatically. Transactions require a compatible replica set. The boundary follows the installed
[Prisma 6 transaction contract](https://www.prisma.io/docs/orm/v6/prisma-client/queries/transactions)
and [MongoDB write-conflict semantics](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/); those references do not replace execution evidence.

The credential-free database identity and reviewed/parsed bundle hash select a journal
directory. A flushed intent contains the original bundle and parsed after values **before**
the transaction starts. Attempts, failures and completion receipts are retained; state-file
replacement follows commit. The journal checks paired starts and completion receipts,
including the ordered before and after fingerprints. A missing or outdated state file
cannot cancel a valid completion. An unresolved database outcome allows verification
of the same direction only, without another write. If commit or receipt outcome is uncertain, preserve everything
and re-run a plan. A retry against matching after values returns `already_applied` without
another write. A completed journal cannot silently reapply after its result has changed.

Preserve the same journal root, connection target and immutable bundle across retries and
rollback. Journals are local evidence, not server-wide idempotency across independent machines
or deleted/copied journal roots. `operation.lock` prevents overlapping operations on a local
journal. A crashed process leaves that lock: check that it has ended before manually removing
only that journal's lock file. Retain its intent, `physical.json`, receipts and backup.
For older journals follow the [recovery boundary](../docs/catalog-migration.md#physical-recovery-evidence).

Rollback uses the original apply journal and a fresh snapshot of the after state:

```powershell
node --env-file-if-exists=.env --import ./scripts/ts-alias-hooks.mjs scripts/data-change-set.ts --bundle=backup/review/pilot.json --rollback --backup=backup/<fresh-after-snapshot> --journal=backup/data-change-journals
```

It restores only changed fields, atomically, when every current hash still matches this
batch's after state. Later edits cause a conflict. After rollback, this journal refuses a
new apply; prepare a new reviewed identity if needed. Keep the compatible reviewed schema/
engine source available for recovery. A backup directory alone is not a tested restore.

Real-database acceptance is opt-in and separate from memory-store tests. Use only a local
replica set on localhost or 127.0.0.1 with a generated `cedrus_data_change_test_`
database name followed by 32 lowercase hex digits. The link test uses a
second random database on the same disposable process so its full graph
stays isolated. Set `DATA_CHANGE_TEST_DATABASE_URL` for the first database.

```powershell
node node_modules/vitest/vitest.mjs run src/persistence/data-quality/__tests__/dataChangeSet.integration.test.ts src/persistence/data-quality/__tests__/catalogMembership.integration.test.ts
```

The tests exercise journal recovery after a lost confirmation, restoration of
absent fields, explicit null, empty lists and nested numeric types, whole-batch
rollback and rejection of a concurrent edit.
Use a fresh loopback-only process and database with no application data. Before
schema setup or a test connection, confirm the listener belongs to that
disposable process. Pass the connection variables only to the selected test
process. Retain all executed outcomes and the shutdown result. A skipped case
cannot satisfy acceptance.

The [10.9 MongoDB receipt](../features-to-implement/developer-quality-followup-plan.md#native-mongodb-acceptance)
records a successful native Windows run. The pilot batch still requires owner
approval. The [character access tests](../features-to-implement/compendium-character-scope-plan.md#wynik-implementacji)
and MCP suite use their own test database variables and distinct data.

### Disposable MongoDB acceptance

With dependencies installed and a local Linux-container Docker engine available, run:

```powershell
npm run test:data-change-integration
# Optional alternate loopback port:
node scripts/run-data-change-integration.mjs --port=27028
```

This launcher creates its own UUID-named container and `cedrus_data_change_test_...`
database. It overrides inherited application/test connection URLs for the child commands,
does not modify `.env`, initializes a single-node replica set and runs Prisma schema setup
only against that generated database. The image is `mongo:7.0`; its actual image ID is
recorded. A remote Docker context is refused; the published test port is loopback-only.

A pass requires every real test to execute successfully; a skipped suite is a failure of
acceptance. Receipts and the Vitest JSON report are kept under
`backup/data-change-acceptance/<run-id>/`. Cleanup checks the exact container ID and owner
label, then removes only that test container and its volumes. The downloaded image remains
for reuse. On a forced process kill, inspect the saved receipt before manually cleaning up
its container. There is no global Docker prune, production URL option or production apply.

The [pilot owner-decision worksheet](../features-to-implement/data-quality-pilot-decisions.md)
records timing and damage-scope questions found by engine characterization and
the subsequent W2 rulings. Passing tests establish current behavior. Each row
still needs explicit review of its mapping and semantic evidence.
