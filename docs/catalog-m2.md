# M2 catalog candidate and duplicate description review

December 24, 2026. **Pending review, offline only.** Reproduce with the
[guarded review command](catalog-review.md#rehearse-from-the-verified-exports).
Keep the original December 23 export, qualification, pre-M2 rehearsal and
all earlier journals. Do not select a generation by its batch count.

## What changes in a row

The list used to append a generated standalone sentence to the authored
description. It repeated the name, action and cooldown already available in
the row. It also read a legacy stat as the actual effect. For Bariera
Wampiryzmu I that produced an ordinary barrier instead of temporary points.
No generated header was present in either reviewed data set.

The title and price stay in their own fields. One badge announces the action
and cooldown, including a zero cooldown meaning once per fight. The number
4 on the barrier is its cooldown. The effect lasts through the end of the
current round. Keep that duration in the rule. When the [duel interpretation](catalog-m1.md)
differs from the description, expand **Działanie w Lab** to see it. An
identical interpretation is suppressed. An explicit exclusion stays visible.
Chwytne Szpony requires a declared profile. A stance or state preview must
never invent a standard action. The editor previews the effect independently
of its form fields. Designer keeps the price in each option.

## Offline data scope

| Base | Result |
| --- | --- |
| Original export | 486 link changes followed by 1,494 content rows in 77 batches |
| Qualified copy only | Alternative 53-row delta in three batches, including 52 changed descriptions |
| Previous consolidated view from #147 | Seven changed Maneuver records. All other collection files match byte for byte. |

Use exactly one input route. Both produce the same prospective catalog.
The generator verifies the original and intermediate values, applies the
plans in memory, reverses both journals and checks all collections. The
relationship plan is unchanged. The [Dualista proposal](warrior-data.md)
and perk sidecar are separate. No spell, card or relation changes are added
by M2.

- Four `duel-rule` rows replace withdrawals for Wężowy Ruch, Mocne
  Rozpostarcie Skrzydeł, Bariera Wampiryzmu and Diabelska Egida, all I.
  Each keeps a reviewed description with `effects: []`, `simulatable: null`
  and `unsupportedReason: null`. Wężowy Ruch already had that description
  in the qualified copy. Only a recognized rank is executable in a fresh
  duel. The other 41 withdrawn mappings stay excluded.
- Two `timing` rows change the action and description together. Błyskawiczny
  Chwyt Za Nadgarstki I and Błyskawiczna Dźwignia I spend the
  `Nadnatychmiastowa` slot. Keep the winning test, the four-point threshold
  for Dźwignia and cooldowns 6 and 4 respectively. These rules remain
  manually resolved. Neither rank is assigned on the 218 inspected cards.
- Diaboliczna Opoka II drops a trailing action label. Its action, essence
  formula and earlier simulation exclusion stay intact.

The [writer contract](../scripts/README.md#guarded-content-change-sets)
checks each new kind against the exact original or qualified fingerprint.
The guarded timing change hashes the new context and restores the old action
from its prior context. Neither special kind can be used to approve a
generic empty mapping or an arbitrary action change. All real proposals
retain pending content and application reviews.

## Description audit

The [scanner](../scripts/catalog-review/descriptionAudit.ts) records
review hints in private `description-audit.json`. It covers 2,213 records
per view. It checks generated headers, name prefixes, action substrings,
once-per-fight text and selected wording about actions, prices and cooldowns.
The reference columns include rules about other abilities. Counts overlap.

| Collection | Rows | Metadata references before | M2 | Name prefixes in M2 |
| --- | ---: | ---: | ---: | ---: |
| Maneuver | 993 | 18 | 34 | 0 |
| Spell | 421 | 3 | 3 | 7 |
| Stance | 217 | 3 | 4 | 0 |
| State | 30 | 0 | 0 | 0 |
| Perk | 552 | 7 | 7 | 0 |

All three original action substrings were reviewed individually. Two were
contradictions and one was redundant. None remain in M2. Seven spell
prefixes describe the geometry of Fala or Stożek. Preserve those, the
variable price formula for Zwiększenie Cechy, cooldown changes affecting
another ability and the consumption point for Precyzyjny Cios. Pattern
matching cannot establish semantic equality.

The old list could print a generated header for 84 original maneuvers
with nonempty effects. In M2, 58 such rows remain. Of these 57 have active
generic effects by default and one requires claws. Another 94 maneuvers
use dedicated rules. The old mode preview would also have assigned
a false standard action to 59 stances and eight states in M2.

## Next cleanup before a data window

1. Review the 15 zero-cooldown proposals that also say “raz na walkę”.
   These are Nagła Zasłona I–III, Ustawiczne Ciosy I–III, Nieuchwytność,
   Pewny Cios, Szczwany Ruch, Tajna Garda, Siłowa Parada, Rycerski Ruch,
   Zakuty W Stal, Surowa Siła and Uderzenie Jastrzębia, each remaining
   family at rank I. The original export had zero such matches. The Lab
   timing label already avoids repeating this phrase in inline text.
2. Prepare explicit shorter wording per rank. Preserve the old accepted
   forms, exact triggers, targets and durations. Both profile and warrior
   matchers use reviewed text as a guard. A bulk text replacement could
   silently disable those rules. Require identical rule projections,
   availability, action costs and replay results for both forms before
   replacing a pending description. Rerun the scan and regenerate all
   affected hashes, batches and inverses.
3. At authoring time warn about a copied header or a conflicting action.
   Keep the preview separate from the saved description. Review cases
   about another ability or variable cost by hand. Check the list,
   editor, character view and Designer on narrow and desktop screens.
4. **M3** rehearses the complete reviewed set on a disposable database.
   Check repeat application, conflicts, rollback, restore time, access,
   cards and duels. Require a fresh export, both reviews and separate
   owner authorization before any production operation. See
   [migration and recovery](catalog-migration.md).

## Verification

The 218-card check found all seven restored assignments with the same
duel definitions as M1 on the original export. No available maneuver
was lost. A targeted panel replayed 640 fights after serialization, plus
40 Designer comparisons. Diabelska Egida had zero declarations in 50
baseline fights at zero essence and 50 at ten essence.

The generator compares 54 warrior profiles across 2,862 ordered pairings
and four seeds each, with balanced policies and an eight-round limit.
Against the original export, 132 of 11,448 outcome summaries changed,
including 24 winner labels. All changes involved one of five cards gaining
Wyszkolenie Piechura or Błyskawiczny. There were 594 draws or timeouts.
Against the pre-M2 consolidated view, zero of the 11,448 outcomes changed.
These are regression checks. Four seeds do not establish balance.

The checks include synthetic application, repeat and reversal for a
dedicated rule and an action correction on an isolated loopback replica
set. The real candidate has only been reversed in memory. Browser checks
use fixtures, including old, proposed and manually disabled versions of
the barrier. Owner acceptance and a production window remain open.

The local build and type check passed. ESLint reported 46 existing warnings
outside the change and zero errors. Vitest passed 4,326 tests. Of 60 skips,
59 passed on the isolated replica set. The existing empty-offense case
remains skipped. Browser runs passed 197 checks with six project-specific
skips across Chromium, WebKit and Firefox, including a 320 px viewport and
the intermediate-width sweep. All 12 receipt evidence hashes, both plan
orders and every proposed row were checked against the prospective view.
