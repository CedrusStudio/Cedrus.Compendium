# Local catalog rehearsal

The owner requested a fresh export, consistent rank descriptions, complete
effect mappings where supported, repaired character references and local
verification. Keep the results private. The source database, its access
rules and all earlier exports stay unchanged. A future data application
requires a separate decision and the [guarded change procedure](../scripts/README.md#guarded-content-change-sets).

## What the copy contains

The [runner](../scripts/catalog-local/run.ts) works from verified JSON model
exports. It has no database connection or apply switch. It takes the source
revision used for export and derives the engine revision from a clean checkout.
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

New snapshots use `duel-16`. A stat effect with `roundsIncludingCurrent`
uses a positive number of shared rounds, including the activation round.
The old `roundEnd` override still expires after the current round even
when a larger raw duration is present. The two options cannot be set together.
The previous [replay boundary](warrior-decisions.md#replay-boundary) remains
in force. The new clock cannot be backdated into an earlier saved ruleset.
