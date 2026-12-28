# Local stance and state review

The local proposal covers all 217 stance ranks and 30 state ranks in the
December 23, 2026 export. [The mode patch builder](../scripts/catalog-local/modes.ts)
returns the changed catalog fields. The copy retains names, ranks, prices,
requirements, replacement links, and tags. Polish descriptions keep the stated
scope, timing, quantities, choices, exceptions, and bans. The detailed row
comparison and source identities belong with the private export.

| Collection | Descriptions revised | Complete effect mappings | Manual ranks | Existing dynamic ranks |
| --- | ---: | ---: | ---: | ---: |
| Stance | 217 | 59 | 153 | 5 |
| State | 30 | 8 | 22 | 0 |

The complete mappings retain the effects of 25 stance and eight state
ranks from the [W13 projection](warrior-modes.md#library-and-limits).
The other 34 apply existing passive stat modifiers. Effects require the
complete reviewed description. Existing authored effects and explicit
assessments take precedence. The five revised Postawa Wojmistrza descriptions
state each choice and its timing. [The variant selector](../src/domain/characters/combat/warlord.ts)
accepts exactly the earlier or revised forms and keeps the rank-dependent bonuses
and choice. Those five catalog proposals change the description alone.

An unqualified bonus to Fechtunek, Fortel, Refleks, or Wola changes the named
statistic. Defensywny Rytm uses the separate Fechtunek test field and keeps
the no-shield condition. Postawa Tura modifies only Siła tests. The generic
Siła effect changes the base statistic, so Postawa Tura remains manual.

Postawa Szulera II–IV adds 1, 2, or 3 damage once per landed physical attack.
The Fortel and Refleks modifiers apply while the stance is active. The damage
modifier is excluded from spells. Postawa Fortyfikacji requires the full
available reduction before entry. The required amount is 4, 8, 12, or 16
points depending on rank. It converts that reduction to resistance and retains the attack and rest
bans. The duel's stance selection has no entry check for the available
reduction pool, so it leaves the whole stance to manual play.

The manual assessment records a reason with an empty effect list. Typical
gaps are changes to initiative over time, critical effects across more than
the main weapon, alternate dice and repeated tests, defense only against
spells, Harmonia and PL, and interactions with allies or positioning.
The [M6 rulings](warrior-rulings.md#m6-weapon-pairs-and-catalog-rulings)
clarify the initiative cost of Postawa Alcanlorów, the cooldown floor of
Postawa Virtona Lenter and the phantom dice affected by Postawa Zondro.
Their revised descriptions retain manual resolution in the duel.

The [description standard](warrior-description-standard.md) governs the text.
Use the [guarded content procedure](../scripts/README.md#guarded-content-change-sets)
to review the proposed mappings against the export. The current proposals and
verification apply to an offline copy.
