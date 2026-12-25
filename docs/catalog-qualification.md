# Catalog qualification for one-on-one play

The December 23, 2026 review starts with the [first rehearsal](catalog-rehearsal.md).
It compares that copy with a second local candidate built from the same
2,950 source documents across 22 collections. Production data remains
unchanged. [Migration and recovery](catalog-migration.md) require separate
review and owner authorization.

## Maneuver coverage

The decision file gives the ID, grade, reason, source and expected hashes
and proposed field changes for each of the 730 ranks in these two groups.

| Group | Complete mapping | Missing engine behavior | Outside scope | Rule needed | Other manual | Total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Withdrawn in the first rehearsal](catalog-withdrawals.md) | 13 | 19 | 26 | 0 | 0 | 58 |
| [Previously unassessed](catalog-triage.md) | 3 | 494 | 140 | 34 | 1 | 672 |
| Total | 16 | 513 | 166 | 34 | 1 | 730 |

Dzika Furia, Raptowna Napaść and Raptowny Głód pay the reduction cost at
declaration even if the melee damage addition fails. Wampirzy Instynkt
rolls dodge once. Both its bonuses protect against the triggering attack.
Popielny Dech allows a tie on the target's save and affects physical damage
and total reduction on failure. Zmysły Bazyliszka adds dodge for two rounds
including the current one. The linked reviews give the exact amounts,
expiry, trigger conditions and test boundaries.

This rehearsal kept Wężowy Ruch and Mocne Rozpostarcie Skrzydeł manual.
The [M1 review](catalog-m1.md) covers those ranks in new selections. Uskok Drapieżnika requires
the opponent's choice before rolling. Dzicza Szarża requires a charge.
An unresolved trigger or an excluded subsystem never grants a partial
automatic effect.

Of 993 maneuver ranks, 58 now have enabled stored effect lists (42 + 16),
219 have an explicit manual flag and 716 retain an unset flag. The last
group includes the 47 [separately recognized rules](catalog-rehearsal.md#results-on-december-23-2026)
(44 duel ranks and three shared-roll ranks) and 669 assessed ranks without
a mapping. The review file supplies reasons even when the database flag
stays unset. Runtime availability also depends on the selected profile,
equipment, actions, choices and opponent.

## Priority for warrior play

Intersect the decision IDs with direct maneuver assignments on the 54 cards
selected by the [warrior tags](../src/domain/ai-character-generation/powerTiers.ts).
Of the 34 ranks needing a ruling across 23 families, three ranks occur on
six warriors. The [profile follow-up](warrior-profile-study.md#attribute-and-defense-rules)
resolves Długi Naciąg (three cards), Napór (two) and Surowa Siła (one). Of the 513 ranks with missing engine
behavior, 100 occur on 37 warriors across 63 families. Use actual assignments
and compatible profiles to prioritize further work. An assignment alone
does not establish that the selected policy will use the maneuver.

## Perks and catalog totals

The [structural perk model](catalog-perk-effects.md) describes 248 ranks
completely and 22 in part. Another 282 have no qualified structural effect.
All 137 direct assignments on 218 cards resolved without duplicate IDs.
The report includes 93 unsupported components. It received no independent
baseline totals. Treat entered values as authoritative. A complete rule can
still require a player's choice, a manual calculation or a card audit.
The separate file adds no Prisma field and changes no character totals.

The candidate changes 1,491 catalog rows relative to the original, including
1,460 edited descriptions (787 maneuvers, 217 stances, 30 states, 426 perks).
The [mode review](catalog-modes.md) retains 59 stance and eight state
mappings. The [link plan](catalog-links.md) changes 486 records. The journal
covers 1,977 changes in total. The 16 newly qualified ranks are included in
these totals. Prices, requirements and scope of play are unchanged.

## Storage and replay

This rehearsal used `duel-17`. See the [warrior profile study](warrior-profile-study.md)
for current rules and the later pass over the 54 cards. Full Defense also blocks offensive actions
expressed as hostile stat penalties or suppression of critical hits,
including effects inside a save. Allowing an enemy debuff without direct
damage would otherwise let Popielny Dech bypass the stance. Defensive
reactions remain available. Compatible saved fights from `duel-6` through
`duel-16` retain their historical rules, subject to the [script cursor
limitation](warrior-decisions.md#replay-boundary). That version of Designer reads comparisons
from `duel-13` through `duel-17`.

## Verification and limits

Both arms below use the same engine, balanced policies and eight rounds.
The baseline is the first local rehearsal. Production may differ from both.

* [All 54 warriors](../scripts/catalog-local/checkWarriors.ts) in both seats
  against each other, distance ST 5, seeds 61001–61004, produced 11,448
  paired comparisons. Winner, end reason and round count stayed equal.
  There were 594 draws or timeouts. All new fights reproduced. Designer
  round-tripped 54 default profiles and ten unarmed alternatives.
* The 16 new mappings occur on 40 cards outside that cohort. Pairing every
  card with its successor in export order, wrapping at the end, ST 10 and
  seeds 20001–20006 gave 1,308 paired cases. In 62 the winner, reason or
  duration changed. Five changed winner. For example, Wygnijec beat
  Szachraj at seeds 20003 and 20005 after Raptowna Napaść II became
  available. Restoring that rank alone reproduced the former winner.
  These neighboring pairs provide regression cases, not a population sample.
* The earlier W6 and W7 controls matched byte for byte. W18 (1,393,408
  fights) and V3 (385,024) retained the earlier numerical results on
  their frozen inputs after excluding revision and rules metadata. All
  156 archived Designer comparisons replayed and exported consistently.

Do not infer overall balance. All 54 warrior cards lack a recorded balance
talent, so the fallback is k6 without a bonus. The review used the first
attack profile on 53 cards and the first defense profile on 53. Seven
ranged cards had a melee projection and eight profiles had no available
maneuver. The [next study](warrior-profile-study.md) revisits those choices.
Verify the [profile assumptions](warrior-profiles.md) and
manual perk totals before drawing conclusions about individual builds.

## Reproduce the private candidate

To reproduce the historical qualification required as M7 input, use a
clean checkout at `609c8cf022ec7bf4b5e4d0ec616bc8cf018926e4` with the
export revision available. Current tools preserve missing direct references
and generate different receipts. Keep the historical inputs. Set `$source` to
the original verified export, `$previous` to the first rehearsal directory
containing `complete.json` and `rehearsal/`, and `$w1` and `$w16` to the
historical exports in order. Choose a new private output directory outside
all input directories. Keep exports, evidence and journals out of Git.

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/catalog-local/qualify.ts --input "$source" --previous "$previous" --history "$w1" --history "$w16" --out "$output"
```

Check the final `complete.json` revision, input and output hashes under
`catalog/complete.json` and the five file hashes in `evidence`. Compare
`maneuvers.json`, `perk-effects.json`, `perk-cards.json`, `warriors.json`
and `migration.json`. Two runs at revision `609c8cf` produced 108 identical
files each. A new revision changes provenance. An incomplete directory
cannot serve as a candidate. The qualifier has no database write mode.
