# M5 catalog review and release decision

**December 24, 2026. Historical review for #148. Production data remains on hold.**

The [M6 review](catalog-review.md#m6-wording-and-compatibility) supersedes this candidate for new work. The results and outstanding decisions below describe M5 at review time.

The tested code revision is `309087b8a136bef338b1b7910684453e7a7de804`.
Its private `final/complete.json` has SHA-256
`f64e645c65b746923139fd7583674446624b9027116118283bed7053fdf21d15`.
Keep the December 23 source, earlier candidates, the tested revision, its
dependencies, the M5 receipts and the isolated recovery evidence together.
The local review directory is `backup/m5-20261224-review`. It contains no
production approval. Never upload the exports, trial fixtures or journals.

## What changed after the owner walkthrough

The [M4 observations](catalog-m4.md#owner-review-of-the-corrected-pair)
apply to that pair of builds. A field comparison between its corrected B
and M5 found seven changed maneuver records across 22 application collections.

| Rank | M5 difference |
| --- | --- |
| Masowe Cieniste Szpile I–II and Szpon Cienia II | Full-round action field. Removed the conflicting action sentence. Updated the manual reason on Szpon Cienia II. |
| Błyskawiczny Chwyt Za Nadgarstki I | The phantom k6 requires the second win. |
| Podkulenie Ogona I–III | Removed the repeated action type. The shield, ordinary attack, duration and stacking rule remain. |

The owner resolved the [action and test rules](warrior-rulings.md#m5-action-fields-and-spell-estimates).
There was no additional human walkthrough of this build. The badge shows
the action on touch screens. The [scanner](../src/domain/characters/catalogDescriptionMetadata.ts)
now recognizes “całorundowa” and the explicit reference to this maneuver's
standard action. On M4 it finds three conflicts and three repeats. M5 has
zero recognized conflicts, repeats or copied headers in 2,213 descriptions.
There are 35 broader references. A reference can describe another ability.
The detector cannot establish that all descriptions are semantically correct.

New fights use `duel-22`. The value policy estimates Diabelska Egida
against the declared spell. [Designer](warrior-designer.md) excludes pairs
that remove its only source of essence. Archived fights and comparisons
retain the previous behavior for their recorded version.

## Evidence and limits

| Check | Result |
| --- | --- |
| Original export and review files | Verified source and proposed hashes, 12 receipt entries, ordered forward and reverse batches, identities and complete before/after fields. |
| [Consolidated plan](catalog-review.md) | 77 batches, 1,494 content rows (973 editorial, 512 mappings, 5 action corrections, 4 dedicated rules) and 486 link rows. The four alternative batches change 70 rows on the qualified copy only. Both paths yield the same catalog. |
| [Links](catalog-links.md) | 487 ordered fields, 1,202 inverse additions, 55 orphan inverse occurrences removed, no live direct membership lost. Two restricted cards retain membership and access. |
| Isolated MongoDB | Applied and reversed the full plan with technical fixtures. Verified 161 snapshots, repeated operations, 11 guard cases and 32 visibility checks. Both the logical rollback and independent restore of the 122-file cold copy match the local baseline across 22 collections and 2,950 records. |
| Recovery timing | 3.487 seconds in the local trial. Production volume, credentials, backup availability and recovery time remain unverified. |
| Warrior checks | 54 cards, 11,448 paired cases, 132 changed outcomes including 24 changed winners. Five cards gain usable maneuvers and none lose one. 594 proposed fights end in a draw or timeout. This measures the selected profiles and seeds only. |
| Application | 4,471 Vitest passes. Of the 60 skipped there, 59 passed separately on fresh local databases. One existing skipped case remains. TypeScript, lint on changed sources, Next build and 90 Playwright cases across five configurations passed. |

The local copies masked access values in 66 records across seven models.
The [full-export check](catalog-migration.md#compare-the-initial-export)
rejected this substitution even though the link graph matched. A successful
file comparison cannot establish that the operator selected the right database.

## Outstanding decisions

1. **Content review is pending.** No row has both approvals. All 521
   non-editorial rows require individual engine evidence. Review the 41
   remaining manual withdrawals. Of 34 earlier rule questions, later
   rulings covered Napór, Długi Naciąg and Surowa Siła. Keep the remaining
   31 inactive pending adjudication. The 64 manual ranks in the separate
   66-rank warrior queue have a different denominator.
2. **Check the wording against the sheet.** Skupienie na Broni I–III must
   not double an entered bonus. Check the [natural pair rule](warrior-round.md)
   for Cios za ciosem I–III and the owner's lost health for Czyrakownik I.
   Preserve the separate Nadgarstwek identity until reviewed. These points
   remain editorial review items. The perk sidecar and Dualista patch stay
   outside the migration.
3. **Review the 42 quarantined occurrences.** Eighteen duplicate a held
   family and rank. Their historical descriptions were blank. Pięściarz
   keeps II and Mumia receives the confirmed replacement. Twenty-two
   absent targets have no approved replacement, including one flat spell.
   Confirm each intended removal explicitly. Exclude unresolved rows and
   regenerate the scope before authorizing any subset.
4. **Application review is pending.** Review the changes since M4, run the
   accepted application against unchanged data, and verify restricted
   access and archived replays before scheduling a data operation.
5. **No production authorization.** Follow the [runbook](catalog-migration.md)
   with separately verified target identity, fresh exports, tested native
   recovery, a write freeze and explicit permission for the exact plan and
   window. Stop on drift. A code merge never applies the proposed rows.
