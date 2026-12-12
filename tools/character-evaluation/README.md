# Character-generation evaluation

Run from the Compendium root with the repository's Node.js 24 LTS and installed
application dependencies. These commands use the synthetic briefs and replay
files. The evaluation adapter and cost report read local inputs.

## Verify the controls

The self-check exercises all 12 briefs and verifies the expected outcomes for a
valid card, malformed JSON, invalid schema, unknown race, missing prerequisite,
single-die attack and an unrecognized entry removed by normalization, even
when the response already contains a full list of warnings.

```powershell
node --import ./scripts/ts-alias-hooks.mjs tools/character-evaluation/run.ts self-check
```

Install [Promptfoo](https://www.promptfoo.dev/docs/installation/) separately
using the upstream distribution. The suite was verified with Promptfoo
0.127.0. Record the CLI version with each run. Run its
controls using the same fixtures and assertion adapter.

```powershell
$env:PROMPTFOO_DISABLE_TELEMETRY = '1'
$env:PROMPTFOO_DISABLE_UPDATE = '1'
$env:PROMPTFOO_DISABLE_SHARE = '1'
Remove-Item Env:CEDRUS_CHARACTER_EVAL_CAPTURE -ErrorAction SilentlyContinue
Push-Location tools/character-evaluation
try { promptfoo eval -c promptfooconfig.mjs --no-cache } finally { Pop-Location }
```

A negative control passes when its intended check fails and the other checks
report their expected statuses. After a schema failure, the dependent checks
are skipped. The assertion reason displays the detected issue for a negative
control. Use an environment with network egress disabled when a run must have
no network traffic, including CLI telemetry. [Promptfoo telemetry settings](https://www.promptfoo.dev/docs/configuration/telemetry/)

## Compare prompt variants

Export the paired request plan to the ignored evaluation directory.

```powershell
New-Item -ItemType Directory -Force artifacts/character-evaluation | Out-Null
node --import ./scripts/ts-alias-hooks.mjs tools/character-evaluation/run.ts plan |
  Set-Content -Encoding utf8 artifacts/character-evaluation/plan.json
```

The baseline takes its instructions directly from the product. The candidate
adds [one amendment](candidate-amendment.txt) to test whether a smaller
supported build aligns better with the brief when the catalog is sparse. Each
pair shares its context and structured-output schema. The plan carries the
fixture hash, full SHA-256 prompt hashes and exact request hashes. Record the
source Git revision alongside the plan, since it also identifies the version
of the evaluator. Do not use the draft row's `character-draft-v1` to identify
either prompt. That label is shared by the current production flow.

When authorized to collect responses, use the same provider, model revision,
generation parameters, output schema and retry policy across both variants.
Capture the first raw text response per request, including a refusal or a
malformed response if returned. If a call produces no usable text, record the
failure with empty output and retain its status in the run notes. Do not apply
the product's second-pass repairs to the capture. Use the request's `input`
and the plan's common `responseFormat`. The shape follows the product's hosted
structured-output request. Other providers may wrap or enforce the schema
differently and should have their own paired run. Record any such difference.

Save one capture JSON under `artifacts/character-evaluation/`. Its fields are:

| Field | Value |
| --- | --- |
| `fixtureHash` | Exact value from the plan |
| `settings` | One object with `provider`, `model` and a JSON object `parameters` describing the shared settings |
| `responses` | One object per case and variant, with `caseId`, `variant` (`baseline` or `candidate`), `requestHash` from the plan and `output` as raw response text |

Replay rejects duplicate, missing, unexpected or changed request identities.
It verifies the capture against the plan. Provider settings describe how the
capture was collected and need their own run evidence.

```powershell
$env:CEDRUS_CHARACTER_EVAL_CAPTURE = (Resolve-Path artifacts/character-evaluation/capture.json).Path
Push-Location tools/character-evaluation
try {
  promptfoo eval -c promptfooconfig.mjs --no-cache -o ../../artifacts/character-evaluation/results.json
} finally {
  Pop-Location
  Remove-Item Env:CEDRUS_CHARACTER_EVAL_CAPTURE
}
```

Promptfoo labels the paired columns with the prompt hashes and reports named
checks. The adapter uses the provider's wire-null stripping, identifier
normalization and proposal schema, then uses the product's reference
acceptance, requirements and combat functions. A normalization warning about
a dropped or corrected entry is a failure for the evaluation. The adapter runs the same normalizer with an empty warning list to capture
its findings even when the model used every warning slot. Requirements and combat findings are review notes in the product.
The evaluation reports them independently and leaves disposition to the
reviewer. The synthetic catalog is intentionally small. Compare the candidate
and baseline within each brief before generalizing.

## Human review

Review both outputs for each brief with variant labels hidden. Score each
dimension from 0 to 2. Use 0 for a material mismatch or unusable result, 1
for a fixable gap and 2 when the card fulfills the criterion as written.

| Dimension | Evidence to record |
| --- | --- |
| Brief and language | Requested role, language, equipment or ability permissions, and any omitted explicit requirement |
| Rules and references | Catalog provenance, prerequisites, justified substitutions and meaningful use of reference characters |
| Playability | Combat sets, characteristic and skill priorities, and fit to the requested power tier |
| Review effort | Changes needed for a usable card and whether the explanation and warnings identify real decisions |

Record brief ID, variant, check results, each rubric score, evidence from
the card and an accept, revise or reject decision. Keep exceptions, ties and
failed outputs in the paired comparison. Report the per-dimension wins, ties
and losses with the number of comparable pairs. A rubric acceptance is a
review outcome. The cost report counts only cards accepted in the application.

## Cost per accepted unique card

The report reads the two AI collections from one explicitly selected
[backup snapshot](../../scripts/backup-mongodb.ts). It needs
`AiGenerationLedger.json`, `AiCharacterDraft.json` and `_manifest.json`.
It prints only aggregate data and rejects missing files, duplicate record IDs
or a manifest count mismatch. Use a protected, authorized snapshot. Run against
synthetic data for verification.

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/accepted-card-cost.ts --snapshot=tools/character-evaluation/cost-fixture --provider=fixture-provider --model=fixture-model --from-utc=2026-12-01T00:00:00Z --to-utc=2026-12-07T00:00:00Z --accept-hours=24
```

The example totals 18,000 recorded micro-USD for two unique cards, or 9,000
micro-USD per card. Three of seven drafts were accepted within the window,
including two that refer to the same card. The cohort has incomplete billing and linkage. A micro-USD
is one millionth of a US dollar.

- Select one literal provider and model with a half-open interval of UTC
  creation times. Ledger rows use reservation creation time and draft rows
  use draft creation time. The snapshot time comes from the manifest, written
  after the backup reads. A backup can span concurrent changes. Use a period
  that has settled before the export and check the coverage counters.
- Count a draft marked accepted when its acceptance timestamp is at or after
  creation and within the specified number of hours (inclusive). Deduplicate by
  `acceptedCharacterId`. A 24-hour window matches the default draft TTL.
  Wait one full window beyond the period end to compare mature cohorts. Missing
  acceptance details and late acceptances have their own counts. Draft
  acceptance fraction uses accepted drafts within the window divided by all
  drafts in the cohort, with `null` for an empty draft cohort.
- Sum only completed ledger `actualMicroUsd` values. Recorded successful
  repairs are already included in that amount. Draft `costMicroUsd`
  and reservation maxima are excluded. Report reserved, released and
  completed-but-unpriced rows separately. Released rows and failed repairs
  can hide provider-side charges. The rate covers known recorded spend, even
  when the sample is incomplete. A cohort with zero accepted cards or zero
  priced ledger rows produces `null`.
- Treat matching by provider, model and period as an aggregate estimate.
  The current generation route does not set the ledger's `draftId`. The
  report counts absent IDs, links outside the cohort and drafts without
  matching links. Separate timestamps also allow an attempt and its draft to
  fall into adjacent cohorts. A draft can be accepted by a later edit and the
  ledger includes paid attempts that never yielded a card. Draft prompt labels
  describe the sample and cannot attribute spend to an individual prompt
  variant. A cost comparison by prompt variant needs separate pilot evidence
  identifying the variant and tying its attempts to accepted card IDs.
