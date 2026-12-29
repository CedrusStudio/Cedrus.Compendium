# Guarded warrior catalog review

Use [M10](catalog-m10.md) for the local follow-up to the closed M9 migration.
The historical review command builds the [M8 candidate](#m8-technical-review).
Use `3d7ed78f` for the [final M7 batch review](catalog-migration.md#final-batch-review).
Use `bbd7ed56` for the M6 comparison and the [pinned M5 revision](catalog-m5.md) for M5.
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

## M7 migration scope

The [scope check](../scripts/catalog-review/m7Scope.ts) rebuilds the M6
comparison in memory. It verifies the [19 deferred descriptions](../scripts/catalog-review/m7Editorial.ts)
against the prior editorial proposals and omits those edits entirely. The
original wording survives. Inverse membership on the same record may still
need repair. The [link planner](catalog-links.md) keeps 40 missing references
on 24 cards while honoring two explicit decisions. The new journal contains
464 link rows and 1,475 content rows in 76 content batches. Of those content
rows, 954 are editorial, 512 cover mappings, five change action timing and
four implement reviewed duel rules. The [local owner decision](catalog-migration.md#local-owner-decision-on-december-25)
leaves the content and application reviews pending.

For the owner revision, project the [Akumulacja Postaw ruling](warrior-rulings.md)
onto the three retained ranks after reconstructing the pinned comparison.
All three descriptions cover simultaneous stances. Their existing single-slot
simulation limits still apply. The previous receipt remains historical evidence.

The [final batch review](catalog-migration.md#final-batch-review) changes only
descriptions in the projected data compared with the accepted copy. Of 50 edits,
34 clarify damage units, four follow the [new perk rulings](warrior-rulings.md#m7-review-rulings)
and twelve clarify Wyrok Dualisty activation, Jager hit penalties, phantom
die counts and Postawa Wojmistrza choices. The [final projection](../scripts/catalog-review/m7Wording.ts)
keeps the existing grades and the earlier effect decisions. The stance
reader recognizes the prior and revised wording so archived profiles keep
their choices. Keep the pending files separate from any reviewed copies.

The scope binds the ordered before and after arrays, the original content
hash and proposed fields of every retained content patch, and the tuples
of card, field and missing target. A change to any of these inputs stops
the review. Eleven warriors still have 27 unresolved references. They are
reported separately from usable abilities. The remaining missing references
belong to other cards. No additional abilities are inferred from names.

Use the original export as the only base. Earlier packages and their deltas
are historical evidence. Appending them would restore excluded operations.
See the [local rehearsal and owner checklist](catalog-migration.md#m7-recovery-and-owner-review) and the
[remaining decisions](../ROADMAP.md#wojownicy-i-combat-lab).

## M8 technical review

Reconstruct the pinned M7 scope first. The [M8 supplement](../scripts/catalog-review/m8Wording.ts)
updates exactly eight descriptions and the three Kły Jadowe cooldowns.
The [owner rulings](warrior-rulings.md#m8-owner-rulings) cover all 50 texts
revised since the accepted local M7 copy. M8 retains the 76 batches, 1,475
content targets, 464 link rows, 19 deferred descriptions and 40 held
references. Only the three pinned manual mappings may change cooldown.
Check the full regenerated scope and its new batch identities.

After [generating a new candidate](#rehearse-from-the-verified-exports),
set `$receipt` to its separately recorded SHA-256 of `complete.json`.
Use an unused private `$evidence` file outside the source and output trees.

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/catalog-review/engine.ts --source "$source" --candidate "$output" --receipt "$receipt" --out "$evidence"
if ($LASTEXITCODE) { throw 'Stop and inspect candidate and engine evidence.' }
```

1. Verify the clean checkout, matching revision and source hash, root
   receipt, ordered batches, original and projected exports. Keep the
   evidence file hash alongside the candidate receipt. An explicit
   `--preview` always produces non-qualifying development evidence.
2. Check 954 description-only patches against their source and projected
   values. The remaining 521 rows cover 512 mappings, five action changes
   and four dedicated duel rules in 53 batches. The three cooldown checks
   are part of those mappings. A successful exclusion check demonstrates
   why a manual rule stays out of the duel. It grants no automatic support.
3. Match each result to the original batch hash, review ID, row hash and
   before/after hashes. Review the expected and observed behavior, rule
   references and exclusions. These controlled fixtures cannot establish
   every interaction or the correctness of the authored rule itself.
4. Preserve pending drafts with their original `NOT_RUN` markers. Only in
   separate reviewed copies record the applicable evidence and actual
   decisions. Recheck the approved patch against the tested input. Changing
   mechanics, target or code requires new evidence. Keep the link review
   separate and follow [the recovery guide](catalog-migration.md#reviews-and-order).

## Rehearse from the verified exports

Run from the feature checkout using the installed dependencies and the
[qualification inputs](catalog-qualification.md#reproduce-the-private-candidate).
Set `$source` to the verified original export and `$qualified` to the
qualification root that contains `complete.json`, `maneuvers.json` and
`catalog/` from the exact pinned qualification. Use the same `$w1` and
`$w16` history exports in that order. Set `$output` to a new directory
under a private ignored backup folder outside every input.

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/catalog-review/run.ts --source "$source" --qualified "$qualified" --history "$w1" --history "$w16" --out "$output"
if ($LASTEXITCODE) { throw 'Incomplete catalog review' }
```

Require `complete.json` at the output root. The command verifies collection and
evidence hashes, the earlier guarded batches and the link graph before and after
the previous link plan. It then rebuilds the narrowed batches, compares
all rows, checks for a second link pass and reverses the M7 content and
link changes in memory, including the original relationship order.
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
- `catalog/rehearsal/` holds the prospective read view. Collections outside
  the journal retain their original bytes. `catalog/pending/` holds the
  consolidated batches. `catalog/relationships.json` records decisions on
  missing targets. `excluded.json` lists the deferred text targets.
- `migration.json` binds the link plan, content order and reverse order.
  The root receipt counts all changed descriptions against the original
  export. M8 emits a consolidated candidate without a separate delta.

The [M4 owner review](catalog-m4.md#owner-review-of-the-corrected-pair)
covered the local examples. Both migration decisions remain pending. The
[controlled migration and recovery procedure](catalog-migration.md) governs
any later database operation and its authorization. Keep evidence, exports
and journals in private ignored storage. The [M3 report](catalog-m3.md)
records the database exercise, reversal, restore and remaining decisions.

## Checks

```powershell
node node_modules/vitest/vitest.mjs run src/__tests__/scripts/catalogM7Scope.test.ts src/__tests__/scripts/catalogM7Editorial.test.ts src/__tests__/scripts/catalogLinks.test.ts src/__tests__/scripts/catalogMembership.test.ts src/__tests__/scripts/catalogReview.test.ts src/__tests__/scripts/catalogM2.test.ts src/__tests__/scripts/catalogM21.test.ts src/__tests__/scripts/catalogPerks.test.ts src/domain/combat-lab/engine/__tests__/followUpStrike.test.ts
```

The focused checks cover overlapping patch fields, exact source guards,
projection compatibility, both rollback bases and direct-assignment counting.
