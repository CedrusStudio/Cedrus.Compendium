# Offline perk effect review

The [perk effect contract](../src/domain/characters/combat/perkEffects.ts)
describes the mechanics of individual catalog ranks in a private JSON document.
Compile it from the verified copy used for the [catalog rehearsal](catalog-rehearsal.md).
Each assessment carries the precise rank ID, name, grade and digest of its
description. The header records the digests of the export manifest and the
perk, character and maneuver collections. On read, supply the artifact digest
from its receipt. The verifier checks the bytes, validates version 1 and
reproduces the assessments from the bound export.

Version 1 has a strict application and rule kind for each effect.

| Application | Meaning on a card |
| --- | --- |
| Sheet contribution | The listed amount belongs to an entered statistic, pool or profile. The report shows observed fields for comparison. Their stored values are authoritative. |
| Static | The modifier has a fixed amount and a stated condition. For Defensywna walka wręcz, the report records the parry adjustment and its usual inclusion in an unarmed profile. |
| Event | A trigger determines scope and timing. Riposta tracks the initiating opponent and the next own turn. Stalowy Opór tracks the incoming attack and reduction order. Version 1 represents only the historical same-weapon pair for Cios za ciosem. See the compatibility boundary below. Czyrakownik gives the loss-based damage rule for manual resolution. |
| Choice | Specjalizacja w Manewrach needs one assigned maneuver. Skupienie na Broni normally comes from the entered value. An explicit declaration of an omitted bonus permits the per-die addition for a single armed profile. Both weapon pools count, including physical ranged and phantom dice. Fists, spells and additional damage dice are excluded. |
| Unsupported | The row includes a reason for review. A partial rank has supported effects and a remaining unresolved clause or case. |

The version 1 file remains reproducible for earlier exports. It cannot
encode the [M6 pair rule](warrior-rulings.md#m6-weapon-pairs-and-catalog-rulings).
The offline compiler marks the M6 description unsupported in this format.
The current sheet and Lab use the shared weapon rule directly. The sidecar
is outside the migration and must never override the runtime rule.

The checker resolves the direct perk assignments by exact ID and keeps the
highest assigned rank of each family. It reports repeated IDs, lower ranks
and unresolved references. For Wyszkolenie w unikaniu, ranks I–III give +1,
+2 and +3 respectively. Trwałość Więzi gives successive increases of 50
through 5. The contribution at rank X is the cumulative 275, even if the
card also lists a lower rank. Specjalizacja w Manewrach reduces the selected
maneuver's cooldown by one round, with uses at least four or three rounds
apart at ranks I and II respectively. The checker verifies the target against
the card's assigned maneuvers and the export's maneuver IDs. It reports the
rule and leaves the stored cooldown authoritative.

The verifier records stored values and nominal contributions side by side.
A profile or power field is a candidate until the reviewer confirms that the
rule applies to it. Harmony has no dedicated entered field in this export.
A trusted baseline lets the checker test an individual attribution by
comparing the stored value with the baseline plus the documented contribution.
The baseline is the value of the exact field with all other sources already
accounted for. With no baseline, the report makes no claim about how much of
a stored total came from the perk. The tool writes only new reports. The
database, card editor and combat simulation use their existing contracts.

## Compile and verify a local export

Run these commands from the Compendium worktree. Give both outputs fresh file
names in an existing private directory outside the export. Capture the
`sha256` printed by the first command in the receipt that references the
catalog document.

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/catalog-local/perkEffectsRun.ts --from-backup "<complete copy>" --out "<private catalog JSON>"
node --import ./scripts/ts-alias-hooks.mjs scripts/catalog-local/perkEffectsRun.ts --from-backup "<complete copy>" --verify "<private catalog JSON>" --sha256 "<receipt digest>" --cards-out "<private card report JSON>"
```

With explicit review evidence, pass `--choices "<private declarations JSON>"`
to the second command. The optional JSON array has one object per character.
Use `maneuverSpecialization` for one maneuver ID. For weapon focus, declare
each profile separately as `armedMelee`, `ranged`, `unarmed` or `spell` and
specify whether its entered bonus is `included` or `omitted`. The latter two
attack types are reported as ineligible. A baseline can reference an exact
field listed in a prior card report.

```json
[
  {
    "characterId": "example-card-id",
    "maneuverSpecialization": "known-maneuver-id",
    "weaponFocus": [
      { "profileId": "example-profile-id", "attack": "ranged", "entry": "omitted" }
    ],
    "sheetBaselines": [
      { "perkId": "example-perk-id", "field": "attributes.fencing.value", "valueWithoutPerk": 4 }
    ]
  }
]
```

The [focused tests](../src/__tests__/scripts/catalogPerkEffects.test.ts) cover
known and altered descriptions, cumulative ranks, profile declarations,
unassigned targets, preservation of entered values, and rejection of altered
or unrelated documents.
