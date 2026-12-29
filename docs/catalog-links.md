# Review and repair links in a local catalog copy

`linkPlan(directory, history)` in [links.ts](../scripts/catalog-local/links.ts)
reads an export and returns record patches and a serializable report. Give it
the verified [application export](../scripts/README.md#offline-relationship-review-w17)
and any older full exports used as evidence. It also reads the W17 history
from pinned local Git objects. Keep the report and the original export with
the local candidate so the affected fields can be restored.

For the 40 retained direct assignments after M9, use [M10](catalog-m10.md).
The original planner still preserves those cases for historical replay.

## Character assignments

The character's direct arrays determine its maneuver, stance, state and perk
assignments. The plan keeps valid direct links in order, collapses duplicate
links and fills the catalog's inverse `characterIds` from the valid assignments.
It removes inverse links to absent characters. A reverse-only link to a
character present in the export stays in place and is reported for review.

The guard checks both the original and proposed arrays before writing.
A repair may retain repeated reverse-only references in their existing
order. It cannot introduce or multiply a duplicate. Missing direct IDs
keep their original occurrences and relative order. Valid direct duplicates
collapse to the first occurrence. A direct array that would still contain a
duplicate cannot be written. Stop for review in that case. Rollback uses
the full original arrays.

The report quarantines each direct link whose target is absent. It records
the character, the absent ID, its occurrence count, the historical identity
when available, and candidates or conflicting ranks. Each finding records
its disposition. A missing target remains in the source array unless an
exact decision permits removal or replacement. The UI and Lab can only use
resolved targets. M7 retains 12 maneuver and 27 perk references this way.

The owner confirmed rank II of **Potężne Uderzenie** for **Pięściarz**. The
obsolete rank III is removed only for that card while II is assigned. The owner confirmed the current rank I
of **Czyrakownik** for **Mumia**, which gives +2 damage per 5 HP lost in its
current description. The planner checks that exact character, obsolete rank
ID, current rank ID, name and rank before replacing Mumia's obsolete link. It
adds Mumia to the current rank's inverse array.

## Other links

The separate report section checks equipment, races, magic projections and
profile selections. It removes inverse `characterIds` entries to absent
characters in equipment and magic catalogs. Missing direct targets are
reported and retained. The flat missing spell on **Mag Ognia** has no
embedded assignment and no target in the checked older exports. M7 retains
that link and the 24 spells assigned to the Ogień power.

Global power and spell lists can contain independent legacy links. A live
global link survives even when no embedded power uses it. See the
[power specification write](../src/persistence/characters/characterPowerRepository.ts)
and [spell assignments](../src/persistence/characters/characterPowerSpellRepository.ts).
Review mismatches involving embedded powers, races or profile IDs using the
findings in the report.

## Applying and restoring the local plan

Each `fields` entry records the model, row ID, field and complete ordered
`before` and `after` values. Before applying the plan to a copy, check that
the source hashes and `before` lists match. After applying it, rerun the
planner on that copy and require an empty patch list. To reverse it, check
the `after` lists and restore the corresponding `before` lists. For database
writes the [physical journal](catalog-migration.md#physical-recovery-evidence)
also distinguishes missing lists, explicit nulls and real empty arrays.
Keep writers paused throughout. A transaction checks the graph at one
snapshot and protects its write set against conflicts. Unrelated records
can still change outside that set. The outcomes
in the quarantine depend on this export and the cited history.
