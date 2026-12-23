# Local catalog rehearsal

This is the first local candidate. See the [follow-up qualification](catalog-qualification.md)
for current counts, the perk model and replay rules, and the [migration guide](catalog-migration.md)
for review and rollback. Preserve this baseline for comparison.

The owner requested a fresh export, consistent rank descriptions, complete
effect mappings where supported, repaired character references and local
verification. Keep the results private. The source database, its access
rules and all earlier exports stay unchanged. A future data application
requires a separate decision and the [guarded change procedure](../scripts/README.md#guarded-content-change-sets).

## What the copy contains

The [runner](../scripts/catalog-local/run.ts) works from verified JSON model
exports. It has no database connection or apply switch. It takes the source
revision used for export. The source revision identifies the export only.
Both verification revisions identify the clean checkout that runs the
schema validator and engine.
The export preserves Prisma values, including ISO-formatted dates. It cannot
replace a BSON-level backup.

- `rehearsal/` holds all collections. The manifest retains the source export
  timestamp and counts. Use `complete.json` in the parent directory to
  distinguish the derived copy from the original and compare their hashes.
- `pending/` contains content proposals in batches of at most 20. Both reviews
  remain pending. A format check does not adjudicate every mechanic.
- `relationships.json` records [relationship repairs](catalog-links.md),
  historical evidence and unresolved targets removed from the active arrays.
- `journal.json` preserves previous and proposed field values. Restore by
  discarding the derived view and using the original. The runner also reverses
  the journal in memory and compares every model with the source.
- Only a successful run produces `complete.json`. An interrupted directory
  stays available for diagnosis. Select a fresh output directory for a retry.

## Rulings for this copy

| Source | Decision |
| --- | --- |
| Wyszkolenie w unikaniu I–III | Add 1, 2 or 3 points to the dodge pool. Rank III previously said 2. |
| Trwałość Więzi I–X | Add the ten successive increments of 50 down to 5 essence. Show each increment and its cumulative total, reaching 275 at rank X. |
| Specjalizacja w Manewrach I–II | Reduce the selected maneuver's cooldown by one round. The resulting use limit is once every four or three rounds respectively. The perk has no stored choice of maneuver. |
| Defensive maneuvers | An unqualified flat modifier to the user's defense applies immediately, including the triggering attack, until round end. This covers reactions and own actions. |
| Eteryczność IV–V | +3 resistance for two or three rounds including the current one. Refresh without stacking. |
| Błyskawiczny, Raptowny Uskok, Wyostrzenie Zmysłów Zwierza | Increase the dodge pool. The last lasts three rounds including the current round and refreshes without stacking. Raptowny Uskok also subtracts 2 damage from each successful physical attack by the user until round end. |
| Postawa Szulera and Postawa Fortyfikacji | Apply the former's damage once per successful physical attack. The latter requires the full cost to enter the selected rank. See [mode review](catalog-modes.md). |
| Pięściarz and Mumia | Retain Potężne Uderzenie II on the first card. Grant the current Czyrakownik I to the second. The approved membership does not automate its damage. |

## Storage and replay

Perks in the Prisma schema have descriptions and requirements but no
`effects` column. The [perk editor](../scripts/catalog-local/perks.ts)
therefore proposes only text. It never writes an assumed bonus into a
character's totals. Both historical and reviewed versions of the four
text-sensitive perk families use the same [closed list](../src/domain/characters/combat/perkWording.ts).
An altered trigger cannot acquire a bonus by name alone.

This rehearsal introduced `duel-16`. A stat effect with `roundsIncludingCurrent`
uses a positive number of shared rounds, including the activation round.
The old `roundEnd` override still expires after the current round even
when a larger raw duration is present. The two options cannot be set together.
The previous [replay boundary](warrior-decisions.md#replay-boundary) remains
in force. The new clock and the authored Chwytne Szpony effect cannot be
backdated into an earlier saved ruleset. Replay still accepts the original
reviewed W7 projection. See the [maneuver checks](catalog-maneuvers.md).

## Results on December 23, 2026

The original and derived exports each passed strict verification of 2,950
documents in 22 collections. Only the four catalogs and four relationship
owners changed. The table counts ranks once within each column. A rank may
have both a wording change and a mapping change.

| Catalog | Examined | Changed content | Changed descriptions | Stored effect lists enabled | Explicitly manual |
| --- | ---: | ---: | ---: | ---: | ---: |
| Maneuvers | 993 | 818 | 787 | 42 | 232 |
| Stances | 217 | 217 | 217 | 59 | 153 |
| States | 30 | 30 | 30 | 8 | 22 |
| Perks | 552 | 426 | 426 | — | — |

The 42 maneuver mappings include 26 revised existing mappings and 16
previously unmarked ranks. Of the 84 previously enabled records, 58 had
incomplete or conflicting effects and now carry a manual reason. For example,
the sample die in Jager does not specify a second attack. An empty list
paired with a manual reason records an exclusion. Do not count it as a new
mechanic. Review these withdrawals first.

Separately, 47 maneuver ranks retain their exact S3 proposal and rule
recognition. Of those, 44 can participate in a compatible duel and three
belong to the separate shared-roll calculator. Five Wojmistrz ranks require
a variant. The remaining 672 maneuver ranks have no qualified mapping.
They may have edited descriptions. Missing effects cannot be counted as
evidence of weak maneuvers.

The 76 content batches and the relationship plan are independent. In the
latter, 486 records change across 487 fields. The plan retains the original
42 dangling assignments on 24 characters in its quarantine, fills 1,202
inverse links and removes 55 links to absent characters. It preserves 31
global power specification links without a matching embedded assignment.
No price, purchase requirement or entered profile total changes.

A second pass produced zero changes. A temporary loopback MongoDB test
loaded 2,751 documents across 13 models with character access keys omitted.
It applied and reversed all 1,977 journal entries, checked all 218
characters and verified the restored data. The file-level reversal covers
all 22 collections. Neither test qualifies a production import.

For a reproducibility check, pair each character with the next in export
order, wrapping at the end. Use default selections, balanced policies,
eight rounds, distance threshold 10 and seeds 20001 through 20006. Of
1,308 paired cases, 37 differed in winner, end reason or duration. Nine
changed winner. In each of the nine cases, reverting an individual
defense maneuver restored the prior winner. This is a sensitivity check
on these particular inputs. It cannot measure game balance. All 54
warrior comparisons with a hypothetical +2 damage change also survived
export and replay. The archived studies use the original inputs and must
be reported separately from this rehearsal.
