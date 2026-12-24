# Guarded warrior catalog review

The current command builds the M6 review copy. Use the [pinned M5 revision](catalog-m5.md) to reproduce the previous review.
For the corrected [M4 owner revision](catalog-m4.md) use `20c10b0`.
For the exact M2.1 wording use the [M3 commit](catalog-m3.md#what-was-tested).

The offline review carries the verified December 23 qualification forward. It
adds the 42 [profile study](warrior-profile-study.md) descriptions and four
priority descriptions for Nieuchwytność I and Instynktowny Atak I–III. In
each case the original export, qualified rehearsal and proposed text resolve
to the same current engine rule. Those 46 description patches preserve prices,
timing, requirements, existing effect lists and relationships. [M2](catalog-m2.md)
also carries four dedicated duel rules and three separate timing reviews.
The earlier 77-batch views from #147 and M2 remain historical evidence.

## Description cleanup

M2.1 shortens exactly 15 zero-cooldown descriptions. Four already belong
to the profile and priority changes above. Eleven earlier descriptions
change within their existing rows. The [rank-specific text](../src/domain/combat-lab/engine/warriorManeuverDescriptions.ts)
covers Nagła Zasłona I–III, Ustawiczne Ciosy I–III and rank I of Nieuchwytność,
Pewny Cios, Szczwany Ruch, Tajna Garda, Siłowa Parada, Rycerski Ruch,
Zakuty W Stal, Surowa Siła and Uderzenie Jastrzębia. The zero cooldown
continues to enforce one use per fight. The trigger, target and duration
remain part of the authored rule.

The old Wing Spread claim about a new Initiative roll was corrected in
M4. Keep that claim only in archived inputs. For unchanged mechanics,
earlier wording retains its original recognition checks. Shortened forms
require the same action, zero cooldown and reviewed context. Compare the
chosen rule, effects, action costs, availability and serialized replay before
accepting a new form. The 15-rank test includes a positive use of each rank.

The [shared detector](../src/domain/characters/catalogDescriptionMetadata.ts)
powers the editor and offline scan. It warns about a pasted header or direct
claims that repeat or contradict the price, action or cooldown. It never
edits the draft or blocks saving. The 2,213-record M2.1 scan has zero
recognized headers, direct repetitions or contradictions under that detector. The 33 broader
references include other abilities, timing of expenditure and variable
prices. Keep those rules. The scan does not prove semantic equivalence.

## M6 wording and compatibility

M6 is a local review of 30 records against the [M5 reference](catalog-m5.md).
Two full-round actions retain their M5 action type and gain clarified wording.
The other 28 corrections extend earlier patches in place. The
[review](../scripts/catalog-review/reviewM6Wording.ts) verifies one digest
over their sorted model, ID and original and qualified snapshot hashes.
Snapshots bind the text, effects and context including grade, price,
requirements, tags, cooldown and action. The 13 [manual clarifications](../scripts/catalog-review/m6Mappings.ts)
retain empty effects and disabled simulation. All 15 [editorial changes](../src/domain/characters/combat/m6EditorialWording.ts)
preserve the remaining fields.

Use the [ruling register](warrior-rulings.md#m6-weapon-pairs-and-catalog-rulings)
for the distinctions between the two wrist records, both types of Szpile,
the four stances, Wyrok and Jager. Czyrakownik counts the holder's own lost
health. For Skupienie na Broni and Defensywna walka wręcz keep the existing
[profile declarations](warrior-equipment.md). The guarded parry and pair
readers recognize the original, M5 and M6 wording. A different description
still requires review. The [version 1 sidecar](catalog-perk-effects.md) stays
outside this operation.

An exact historical pair of Masowe Cieniste Szpile text and manual reason
remains readable for archive verification and rollback. Applying it to a
source record is blocked. A mixed pair fails validation. The reviewed
current action patch still needs both approvals.

**Pending scope.** M6 keeps the full comparison set so differences from M5
can be counted. It does not clear the 19 editorial rows that overlap older
open rules or authorize removal of the 40 remaining historical references.
Resolve or isolate these before rebuilding the final plan. Keep the two
owner decisions on Pięściarz and Mumia separate from the other references
on those cards. See [open work](../ROADMAP.md#wojownicy-i-combat-lab).

## Rehearse from the verified exports

Run from the feature checkout using the installed dependencies and the
[qualification inputs](catalog-qualification.md#reproduce-the-private-candidate).
Set `$source` to the verified original export and `$qualified` to the
qualification root that contains `complete.json`, `maneuvers.json` and
`catalog/`. Set `$output` to an unused directory under a private, ignored
backup folder outside both inputs.

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/catalog-review/run.ts --source "$source" --qualified "$qualified" --out "$output"
if ($LASTEXITCODE) { throw 'Incomplete catalog review' }
```

Require `complete.json` at the output root. The command verifies collection and
evidence hashes, the earlier guarded batches and the link graph before and after
the previous link plan. It applies the new descriptions in memory, compares
all rows and verifies that the complete and delta journals restore their
respective inputs, including the original graph and relationship order.
The receipt records the commit, working-source checksum and Node version.
On input or source drift, use a fresh destination after resolving the difference.

- `diff.json` records each original, qualified and proposed description with
  the corresponding guarded content hashes and the recognized rule.
- `duel-rules.json` records four replacements for earlier withdrawals.
  `timing.json` records five action changes and one redundant action label.
  `wording.json` records the other 28 M6 corrections and their input and output hashes.
  `description-audit.json` compares metadata references and Lab coverage
  across both views. `warriors.json` holds the paired 54-card checks against
  the original export. The receipt binds each private file to its SHA-256.
- `triage.json` retains the 66 ranks from the previous review, ordered by
  distinct direct assignments on the 54-card warrior cohort. Each manual entry
  records the rule, model or scope question that still blocks it. The two
  priority ranks in the queue account for nine assignments and now resolve
  through the engine. The other Instynktowny Atak grades are included in the
  guarded candidate for consistency within that family. The 66 ranks account
  for 103 assignments on 30 cards, with 64 ranks still manual.
- `catalog/rehearsal/` holds the prospective read view. All collections except
  Maneuver, Stance and Perk retain the qualified file bytes. `catalog/pending/` holds batches
  based on the verified original export. A description already changed by an
  earlier batch is replaced within its existing rank patch after verifying the
  intermediate value. `migration.json` retains the earlier link plan and gives
  the consolidated content order and reverse rollback order.
- `delta/pending/` holds alternative batches for the exact qualified
  rehearsal. Its plan binds those batches to the qualified input hashes. Use
  one base for a rehearsal and honor its corresponding apply and rollback
  order. The consolidated and delta paths produce the same prospective view.

The verified rehearsal yields 77 consolidated batches with 1,494 content
rows and 486 existing link rows. The M2.1 delta has 64 rows in four batches,
including 63 changed descriptions, two action changes and four removals of
earlier exclusions. M4 changed 64 descriptions in 64 rows. M5 adds three
full-round corrections and three Podkulenie Ogona edits for 70 descriptions
in 70 rows, with five action changes in total. M6 revises two of those 70
rows and extends the delta to 98 rows in six batches. Only one delta or
consolidated path applies to a given input. These counts overlap. The [M4 owner review](catalog-m4.md#owner-review-of-the-corrected-pair)
covered the local examples. Both migration decisions remain pending. The
[controlled migration and recovery procedure](catalog-migration.md) governs
any later database operation and its authorization. Keep evidence, exports
and journals in private ignored storage. The [M3 report](catalog-m3.md)
records the database exercise, reversal, restore and remaining decisions.

## Checks

```powershell
node node_modules/vitest/vitest.mjs run src/__tests__/scripts/catalogReview.test.ts src/__tests__/scripts/catalogM2.test.ts src/__tests__/scripts/catalogM21.test.ts src/__tests__/scripts/catalogPerks.test.ts src/domain/combat-lab/engine/__tests__/followUpStrike.test.ts
```

The focused checks cover overlapping patch fields, exact source guards,
projection compatibility, both rollback bases and direct-assignment counting.
