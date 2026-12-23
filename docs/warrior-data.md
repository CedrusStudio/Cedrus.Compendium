# Warrior data audit and local rehearsal

Use the verified offline export that will supply the duel study. The rehearsal
allocates Dualista's existing three k6 per the owner's decision. Two dice stay in
the leading pool and one goes in the secondary pool. Each die keeps its +2
damage bonus, critical power 2, critical range 1 and non-phantom status. The
ordinary hit keeps three weapon dice, its other damage pools and its defense.
The secondary pool belongs to the selected offense. The rehearsal creates no
weapon catalog record or equipment relation.

## Before integrating the code

Run the same build against two disposable databases. Seed one with the
original export and one with the [reviewed proposal](catalog-review.md)
including the separate card patch. Exclude restricted cards and their
inverse references from a credential-free preview. Keep the original export
intact. The [recovery procedure](catalog-migration.md) applies separately.

Inspect these five public profiles and run the ten pairs in both seat
orders. Use the same seeds and policy in both copies. Keep the attack,
armor and critical reduction choices visible with each result.

| Profile | Check |
| --- | --- |
| Dualista | Confirm three weapon dice in total, their distribution above and the unchanged k8 +7 damage pool. |
| Pięściarz | Declare unarmed. Keep +13 damage and parry 8. The conditional parry rank II leaves 6 against an armed attacker. Confirm Potężne Uderzenie II. |
| Szachraj | Declare unarmed. Keep +7 damage and parry 7. The conditional parry rank I leaves 6 against an armed attacker. |
| Mumia | Check the proposed Czyrakownik I link. The preview warns that loss-based damage remains manual. Compare the default critical reduction with 3 from Nieumarły. |
| Konny Rycerz Białej Iglicy | Check the remaining direct links and compare critical reduction with 4 from Nieumarły. The duel uses the foot profile. Test shield and heavy armor only as explicit scenario choices. |

The old and proposed matrices isolate data changes on the new engine. They
cannot establish equivalence with a deployed build or human acceptance.

## Evidence and Balance sensitivity

The qualified export and the earlier catalog export contain 54 warriors with
empty talents. The historical search covered twelve Character files, including
the partial W1 review input. It found the same Dualista offense in each file,
with one leading pool and an empty secondary pool. The bestiary reads the
same Character records. Neither a forward nor a reverse weapon relation links
Dualista to a catalog item. Podwójne Uderzenie III and Dwie Trajektorie I refer
to weapons in different hands. Their descriptions establish the need for the
second pool. The owner supplied its distribution.

The three recorded Balance rolls belong to other character categories. They
are k6 +1, +3 and +5. The guide defines an empty list as missing data and
permits the simulation's k6 +0 fallback. The owner selected comparison at
k6 +0, +1, +3 and +5. The rehearsal leaves the talent lists intact. These
variants measure only the Balance save after a qualifying shield hit. The
defender must survive the hit and roll strictly above the winning margin.
[Balance and equipment rules](warrior-equipment.md#resolve-the-attack).

| Save ST | k6 +0 | k6 +1 | k6 +3 | k6 +5 |
| --- | ---: | ---: | ---: | ---: |
| 8 | 0/6 | 0/6 | 1/6 | 3/6 |
| 9 | 0/6 | 0/6 | 0/6 | 2/6 |
| 10 | 0/6 | 0/6 | 0/6 | 1/6 |
| 11 or higher | 0/6 | 0/6 | 0/6 | 0/6 |

## Run the offline rehearsal

Run from the repository root with a complete verified source export, and
choose a fresh private output directory outside every input. An optional
`--history <directory>` can be repeated for other complete offline exports.

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/warrior-data/run.ts --input <catalog-rehearsal> --out <new-private-directory>
```

`rehearsal/` contains the candidate export. `audit.json` records the sources,
card-level Balance inventory and conditional save chances. `patch.json` and
`inverse.json` contain the exact before and after weapon pools, the character
and offense IDs, and the canonical hashes of the Character collection on both
sides. `complete.json` records file hashes for the input and candidate and
confirms the inverse restored every Character value. The other model files
and manifest retain their original bytes.

The app supports both embedded fields. The Combat editor replaces the offense
array under its membership guard. The Talents editor replaces the talent list
after checking access. Stale editor submissions can replace updated embedded
values. This rehearsal works on private export copies and uses no app save
route or database connection.
