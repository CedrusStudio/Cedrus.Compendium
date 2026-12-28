# Warrior description standard

Use plain Polish for player-facing descriptions of maneuvers, stances, states and perks. Put the trigger and timing first when the source provides them. Identify the target, then state the effect with its sign, amount and basis. Keep duration, consumption, limits, alternatives and exceptions explicit. Keep rank, purchase cost, activation time, cooldown, replacement and requirements in their own catalog fields. Preserve any special rule expressed in the description.

Use the cast-time and cooldown fields once per catalog row. A standalone
summary may include a header. An inline preview describes the effect only
and keeps its duration. A stance or state has no implied standard action.
Keep thresholds and changes to other abilities' cooldowns. Treat the
[description scan](catalog-review.md#description-cleanup) as a review queue. Changing recognized
wording requires a compatibility check on both the old and new inputs.

Leave general definitions in the rulebook. State a specific exception if the
ability changes the usual rule. For Bariera Wampiryzmu, keep the amount,
duration, spending order and expiry. The [lethal damage definition](../public/data/rulebook/podstawy.json)
already covers bypassing protection. The [maneuver defaults](../public/data/rulebook/system-walki.json)
cover the attached attack and all weapon dice for weapon rank and critical
modifiers. Keep narrower conditions such as a shot, an unarmed strike,
a chosen die, a different duration or an extra damage die.

The [M4 review](catalog-m4.md) keeps general rules about test modifiers,
available dice, critical bonuses, bypassed defenses and initiative order
in the handbook. Keep the actual restriction when a maneuver excludes
phantom dice, uses a base statistic, or requires a specific defense.
Distinguish a required trigger from a layer the incoming attack ignores.

| Term | Editorial meaning |
| --- | --- |
| `obrażenia` | Use `zadaje obrażenia` for an explicitly separate damage instance and `obrażenia +N` or `obrażenia −N` for a modifier. Retain the stated damage category, attack, die or opponent. Flag unclear cases for review. |
| `kość broni`, `kość obrażeń` | Keep weapon dice and damage dice distinct. Preserve a specified die size such as `k8`, its rank and any restriction on conversion. |
| `Siła`, `siła krytyka` | Preserve the difference between the characteristic and critical power. |
| `bazowy Fechtunek`, `testy Fechtunku` | Preserve whether a modifier changes the base statistic or tests using it. |
| `odporność`, `niewrażliwość`, `redukcja`, `pancerz` | Keep each defense term as stated. The inline stat effect fields `resistance`, `immunity` and `protection` correspond respectively to `odporność`, `niewrażliwość` and `pancerz`. |
| `blokowanie`, `parowanie`, `uniki` | Keep the defense methods distinct. If a bonus to dodges has an unclear unit, ask which value changes. |
| `tura`, `runda`, `czas odnowienia` | Preserve the timing unit. Ask whose turn applies when the source leaves it open. A use limit and a cooldown can both apply. |
| `możesz`, `lub`, `zamiast`, `tylko` | Preserve permission, alternatives, substitutions and exclusions. Ask who chooses if the source leaves the actor implicit. |

The [W7 decision](warrior-sources.md#how-to-check-a-hit) makes a supplement
part of its attack unless the rule specifies another attack. Preserve
the original text for review. In particular, the old *zadaje* wording on
Chwytne Szpony still refers to an addition. A possible editorial rendering
is “Do ciosu szponami dodaj po 1 obrażeniu za każdą kość broni i obrażeń
w aktualnych profilach obu stron. Policz kości pozostałe po oszołomieniu
i niewrażliwości. Uwzględnij kości widmowe. Pomiń kości dodane chwilowo.”
Review the mapping when changing this text.

[W8](warrior-maneuvers.md) applies this standard to 12 ranks. For a die
choice, state when the player chooses, which dice qualify and which result
stands. For a counterattack or defense, identify the opponent, the condition
that opens the opportunity and the event that consumes it. Keep the original
description and the proposed text side by side during review.

[W9](warrior-tactics.md) separates learning requirements from conditions
that must hold in a fight. For a shared attack specify the number of
targets, which rolls and choices are shared, what each target removes,
which defenses apply and when to round the loss of HP.

[W10](warrior-equipment.md) records equipment in use, the eligible die
pool, whether an existing total includes a bonus, and the order of the
hit, any later test and recovery. State explicitly whether equality succeeds.
For a reactive exchange specify the pool that pays, how much must remain
and when the benefit and cost expire.

The W1 review uses complete wording patterns and preserves captured values. Proposals outside those patterns retain the source wording. The review records unresolved decisions separately from the description so that a phrasing change cannot settle the scope of damage, duration, target identity or timing by implication. Even an already standardized description can raise a review question.

Effect notes are prompts for review of stored mappings. They compare selected readable modifiers with top-level stat fields and flag specific targeting or test-stat differences. For mappings made entirely of flat stat and damage entries, the review also flags possible gaps in defensive dice, penalties, scaling, target restrictions, area, choices, costs and event timing. Check these against the rest of the catalog entry, which can record limits separately. Wrapped, custom and conditional effects require semantic review. A report without effect notes provides no evidence of mechanical equivalence. W1 generates editorial proposals for owner review and does not apply them.

## Reviewed maneuver wording in Combat Lab

A fresh duel uses the [reviewed family and rank](../src/domain/combat-lab/engine/warriorManeuvers.ts)
and checks activation time, cooldown, action cost and applicable requirements before
projecting the rule. Authored effects and explicit assessments take precedence.
For the 15 revised zero-cooldown ranks the matcher also accepts the exact
M2.1 forms. The matcher accepts the original description, the W16 proposal and the
[post-V2 wording](../src/domain/combat-lab/engine/warriorManeuverDescriptions.ts)
for each revised rank. It normalizes Unicode composition, whitespace and the
typographic minus before a number. Other textual changes require another review.
The post-V2 W8 wordings also check the reviewed learning requirements. Original
and W16 W8 wordings retain their historical learning-context behavior.

A recognized new description stays with the fresh snapshot. Original and W16
inputs keep the existing W16 display wording. The rule, effects and coverage
are the same across the accepted descriptions. The three Zamaszysty Cios ranks
keep the specific group-calculator explanation in the duel. Catalog descriptions
and saved snapshots remain source records.

The [offline draft builder](../scripts/warrior-review/revise-drafts.ts) takes the
frozen export and the four qualified W16 bundles. It verifies the original row
hashes, compares duel projections and qualification, and writes four pending
description-only bundles to a new private directory. The 11 retained wordings
reuse the W16 proposals. Keep the four earlier bundles as evidence.

```powershell
node --import ./scripts/ts-alias-hooks.mjs scripts/warrior-review/revise-drafts.ts --from-backup "<original export>" --qualified "<qualified W16 directory>" --candidate-base "<full candidate base revision>" --out "<new private drafts directory>"
```

The two approvals remain pending in every row. Use the
[guarded change procedure](../scripts/README.md#guarded-content-change-sets)
for any later owner-authorized operation.


## Scope and interpretation

Use the tag list for the warrior category from [powerTiers.ts](../src/domain/ai-character-generation/powerTiers.ts).
Only an explicit tag counts. Generation may fall back to prose or a default class,
which would manufacture evidence for unclassified sheets. Count the forward
membership IDs on each character once per collection and rank. Compare reverse
membership separately. A broken reference contributes to the warnings and never
creates a synthetic catalog row. A reverse-only membership contributes no users.

A direct assignment to a warrior is either exclusive to warrior-tagged cards or
shared with additional cards. The scope filter also distinguishes other ranks of
these families, one-hop ranked prerequisites and replacements in either direction,
broad martial tag candidates and remaining entries. A ranked option in an
alternative identifies a possible connection. It does not imply ownership. The
relationship lookup uses the existing requirement normalizer. Ambiguous names
are left unresolved. Invalid legacy requirements are marked and excluded from
that row's requirement analysis. Exact model and name identify a comparison
family. Immutable model and ID identify a row. A family with nonconsecutive
ranks or changes in terms, values, activation, cooldown, tags or replacements
requires comparison before reusing wording. A difference may be intentional.

The review never writes the roster or a patch. An empty suggestion means the
source itself was empty. Unmatched text remains unchanged for manual review.
The number of change proposals measures editorial coverage only. Review stored
effects with the authoring schema, followed by examples of each effect firing
and failing to fire. Perks have no standalone Combat Lab effects field. Check
whether a perk is already represented by effective character statistics before
proposing any additional calculation.

## W3 perk review

The offline catalog marks the point at which to check each rank. `sheet` means
check an entered statistic, `profile` means inspect an attack or defense setup,
and `event` means the rule depends on an outcome or timing in combat. Use
`manual` for mixed cases and unreviewed names or ranks. These labels help route
a review. Only the two families below have W3 behavior in the application.

| Held perk | Owner ruling and check |
| --- | --- |
| Większy Fechtunek I–XII | The base Fechtunek on the sheet already includes this perk. With rank VIII, a base of 8 and a separate +1 produce a test modifier of 9. Leave the entered parry value intact. |
| Skupienie na Broni I–III | Players enter total weapon bonuses. By default the displayed share is assumed to be included. If the chosen physical profile omits the perk, explicitly add the rank once to each rolled weapon die. Count both weapons, including phantom and ranged dice. Exclude ordinary damage pools, spells and [declared unarmed attacks](warrior-equipment.md#check-the-selected-profiles). For fists keep the entered total and attribute no share to this perk. |

Use the highest valid rank held on the character for each exact family name.
The application cannot tell which bonuses went into a manual total. Only enable
the comparison for a profile missing the entire perk. On the character card open *Rozbicie obrażeń* beside *Ofensywa*
to enable the optional comparison. Combat Lab has a separate temporary choice. Switching attack profiles
clears the choice. A missing or ambiguous profile cannot receive the extra
bonus. The stored character and the printed profile keep the entered values.

For two main-hand dice and one off-hand die, rank II represents +6 in the full
profile. If a defense removes one of those dice, the contribution becomes +4
before final damage mitigation. A miss earns no damage. The attack log uses
the actual weapon dice. A weapon written as `2(k8+3)` receives +3 twice,
while the damage pool `2k8+3` receives +3 once.

Combat Lab saves the effective snapshot with its choice. Replay uses this
snapshot when the saved rules version is supported. W3 introduced `duel-4` to
account for expected weapon damage in AI decisions. [W4](warrior-round.md)
introduced `duel-5` and considers per-die bonuses when choosing dice to remove.
Earlier summaries remain readable.
Re-run earlier configurations under current rules to obtain a new result.

See the [offline catalog review](../scripts/README.md#offline-warrior-catalog-review-w1)
and [sheet-to-duel checks](../src/domain/combat-lab/engine/__tests__/warriorPerks.test.ts).
[W5](warrior-round.md#complex-rules-and-coverage) adds partial event handling in
`duel-6`. [W13](warrior-modes.md) resolves both forced-test perks and traces
mode contributions. For the reviewed event perks and Postawa Wojmistrza, changing the
wording can disable the current mapping. Verify the effect against the edited
rank before adopting the change.
