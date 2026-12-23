# W16 warrior qualification

W16 qualifies the warrior work for owner review on the task branch.
The review covers the [duel rules](warrior-rulings.md#w16-qualification),
[Designer](warrior-designer.md) and four separate catalog drafts.
It grants no catalog, character, release or deployment approval.

The [V2 review](warrior-validation.md#v2-findings) identifies draft
wording that needs revision and compatibility checks. Keep the four
original draft batches unchanged as historical evidence.

## Decisions for the owner

| Decision | Recommendation | Keep separate |
| --- | --- | --- |
| Rules and code | Accept the scoped `duel-14` corrections for review. Keep older replay paths. | Manual rules and balance decisions require their own evidence. |
| Content | Review 47 maneuver descriptions in four batches. Keep every draft pending until the wording and application checks both pass. | Hold all mapping, perk and membership changes. Nothing in a duel requires importing these drafts. |
| Deployment | Hold deployment. Review the combined branch, compare it with the then-current integration branch and repeat the release checks against the intended build. | A code deployment and a catalog write are separate operations. Each needs its own authorization. |

Independent agent reviews covered the handbook, code and historical
reproduction. Technical trials do not establish human usability or owner acceptance.

## What the simulator covers

The complete December 23, 2026 Prisma export and the December 21 W1 export
had identical logical content in all 2,950 records across 22 models.
The comparison keyed each record by model and ID and hashed canonical
JSON, retaining array order. An export reads collections sequentially.
It cannot establish a single point in time for concurrent writes or
recover BSON field absence, indexes or database configuration.

The [qualification script](../scripts/README.md#offline-warrior-qualification-w16)
distinguishes all 1,792 catalog ranks from 724 resolved assignments on
54 warrior cards out of 218 characters. Each direct card-to-rank link
counts once. Reverse-only links and missing IDs confer no ability.

| Catalog | Automatic | Partial | Manual | Outside duel | Total |
| --- | ---: | ---: | ---: | ---: | ---: |
| Maneuvers | 46 | 31 | 905 | 11 | 993 |
| Stances | 20 | 10 | 187 | 0 | 217 |
| States | 8 | 0 | 22 | 0 | 30 |
| Perks | 6 | 22 | 524 | 0 | 552 |

| Warrior assignments | Automatic | Partial | Manual | Unresolved | All references |
| --- | ---: | ---: | ---: | ---: | ---: |
| Maneuvers | 296 | 42 | 260 | 3 | 601 |
| Stances | 61 | 10 | 12 | 0 | 83 |
| States | 0 | 0 | 0 | 0 | 0 |
| Perks | 0 | 17 | 26 | 25 | 68 |

Automatic means the reviewed rule can run in a supported duel with the
required selections. Check actual profiles, gear, ranks and triggers.
Partial includes conditional handling, entered bonuses and authored
effects whose structure alone cannot establish their meaning. Manual
requires a separate ruling or calculation. Outside-duel ranks depend on
unmodeled effects such as movement. See the [classifier](../scripts/warrior-review/qualification.ts)
and its [boundary tests](../src/__tests__/scripts/warriorQualification.test.ts).

* The 296 automatic maneuver assignments include Odwet, Zapał Wojownika
  and Echo Ciosu. Check Garda costs when a separate damage maneuver comes
  first, and combinations of Precyzyjny Cios with Cios za ciosem.
* Zamaszysty Cios has 16 assignments. Use its separate multi-target
  calculation. The duel lacks a group turn order. Check Jager manually.
* The 12 manual stance assignments involve Miecznik, Tygrys and Wąż.
  Pełna Defensywna blocks attacks but the duel has no rest action.
  A neutral fixture does not establish a selectable exit to neutral in
  the current repertoire. Check untagged debuffs and opaque plugins manually.
* The 17 partial perk assignments comprise nine Cios za ciosem and eight
  Defensywna walka wręcz. Check recorded parry values before adjusting
  the latter. No warrior card contains talent data. A default k6 for
  balance remains an assumption.

## Historical identities

The current catalog cannot resolve 20 distinct IDs on warrior cards.
Historical catalogs establish all 20 names and ranks by **exact ID**.
Inspect `git show 16e952e:formatted-data/perks.json` and
`git show 76c79e6:formatted-data/maneuvers.json` locally.
These historical entries have empty descriptions. No historical text
proves equivalence to a modern effect.

| Old references on warrior cards | Finding | Action |
| --- | --- | --- |
| 18 perks | After collapsing whitespace and ignoring case, the same card already carries a current perk of the same name and rank. These cover Defensywna walka wręcz, Potężne Uderzenie, Odpowiednia Dźwignia, Napiętnowane Mięśnie and Doświadczony Walczak. | Check for stale links. Never stack or silently delete them. |
| 1 perk | Historical Potężne Uderzenie III coexists with current II. | Check the intended build before any rank change. |
| 6 perks | Necromancy titles have no matching current name and rank. | Keep historical evidence. Do not invent replacements. |
| 3 maneuvers | Jeździectwo IV and VI, Nekromantyczny Promień I on two cards. | Do not infer Mistrzowskie Jeździectwo from the name. |

There are also 592 resolved maneuver and 22 resolved perk links with no
reverse entry for warriors. Review the relationship directions and the
original character sheet before any membership repair. The current content
change tool deliberately excludes character relationships.

## Rehearsal and rollback

1. Preserve both exports and the original review artifacts. W1 suggested
   62 text changes. A rerun now gives more precise wording for the three
   Skupienie na Broni ranks. No reviewed draft had reached its proposed
   after state in the December 23 export.
2. Keep the 13-row pilot separate from the 20-row W2 mapping draft.
   Ten rows overlap. Projecting W2 would move 14 ranks from reviewed
   projections to structurally checked authored effects. This calls for
   semantic checks. The W3 draft would lose automatic or partial recognition
   for all nine ranks of Riposta, Stalowy Opór and Cios za ciosem. Defer
   the 14-row batch until the exact wording and recognition tests agree.
3. Inspect the description-only batches in order. W8 contains 12 ranks,
   W9 contains 10, W10 contains 11 and W12 contains 14. Both wordings
   selected the same rule and the same classification. The full before
   hash includes the stored requirements, preserving null versus an empty
   list. Review every proposed sentence regardless of classification.
4. The local rehearsal loaded the full logical export into an isolated
   in-memory store and checked all records after readback. A disposable
   loopback MongoDB replica set received only the four catalogs with
   character links removed. The test rejected pending drafts, used
   test-only approvals in memory and verified stale-price rejection,
   transaction abort, four applies, idempotent repeats and reverse-order
   rollback against all 1,792 catalog rows. This tests the transaction
   path. It does not certify full production disaster recovery.
5. For any separately authorized operation, follow the
   [guarded procedure](../scripts/README.md#guarded-content-change-sets).
   Re-export and preflight each batch, capture the immutable approved file
   and journal, and stop on drift. Verify after hashes before proceeding.
   To undo, start with the latest applied batch. Take a fresh after-state
   backup, use its original apply journal, verify restored hashes and
   retain the evidence. Never overwrite an unexpected third state.

## Limits of the trials

No saved Simulation documents existed in either export. Historical
checks used frozen studies and synthetic standalone replays. The
[scripted batch caveat](warrior-decisions.md#replay-boundary) still applies.
Designer accepted the 218 projected profiles. It reproduced 202 technical
comparisons on 54 warrior snapshots with default selections and four seeds
per comparison. Only 29 of 40 equal-price comparisons used both moves
in their respective variants. Check actual uses, control and seat reversal
before making a price decision. Emulated phone checks and local process
timings do not measure physical device performance.

## Next investment

[W17](warrior-ability-review.md) checks broken and duplicate references
and connects the picker to combat evidence. Its correction preview
remains unapplied. [W18](warrior-prices.md) checks price comparisons on the same export.
The two large gaps narrowed under longer limits. Review the timing of
Guard and define the encounter objective before changing prices.
Next test a two-on-two scenario with one shared attack,
independent defense ledgers and a shared round clock. Add distance and
movement when a decision changes with the target's position. Choose
monster abilities from a real encounter once those dependencies work.
Calibrate encounter difficulty last against played encounters and held-out
groups. Keep expanded magic support behind those steps.
