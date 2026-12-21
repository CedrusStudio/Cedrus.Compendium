# Warrior description standard

Use plain Polish for player-facing descriptions of maneuvers, stances, states and perks. Put the trigger and timing first when the source provides them. Identify the target, then state the effect with its sign, amount and basis. Keep duration, consumption, limits, alternatives and exceptions explicit. Keep rank, purchase cost, activation time, cooldown, replacement and requirements in their own catalog fields. Preserve any special rule expressed in the description.

| Term | Editorial meaning |
| --- | --- |
| `obrażenia` | Use `zadaje obrażenia` for direct damage and `obrażenia +N` or `obrażenia −N` for a modifier. Retain the stated scope, such as a weapon die or a specific opponent. |
| `kość broni`, `kość obrażeń` | Keep weapon dice and damage dice distinct. Preserve a specified die size such as `k8`, its rank and any restriction on conversion. |
| `Siła`, `siła krytyka` | Preserve the difference between the characteristic and critical power. |
| `bazowy Fechtunek`, `testy Fechtunku` | Preserve whether a modifier changes the base statistic or tests using it. |
| `odporność`, `niewrażliwość`, `redukcja`, `pancerz` | Keep each defense term as stated. The inline stat effect fields `resistance`, `immunity` and `protection` correspond respectively to `odporność`, `niewrażliwość` and `pancerz`. |
| `blokowanie`, `parowanie`, `uniki` | Keep the defense methods distinct. If a bonus to dodges has an unclear unit, ask which value changes. |
| `tura`, `runda`, `czas odnowienia` | Preserve the timing unit. Ask whose turn applies when the source leaves it open. A use limit and a cooldown can both apply. |
| `możesz`, `lub`, `zamiast`, `tylko` | Preserve permission, alternatives, substitutions and exclusions. Ask who chooses if the source leaves the actor implicit. |

The W1 review uses complete wording patterns and preserves captured values. Proposals outside those patterns retain the source wording. The review records unresolved decisions separately from the description so that a phrasing change cannot settle the scope of damage, duration, target identity or timing by implication. Even an already standardized description can raise a review question.

Effect notes are prompts for review of stored mappings. They compare selected readable modifiers with top-level stat fields and flag specific targeting or test-stat differences. For mappings made entirely of flat stat and damage entries, the review also flags possible gaps in defensive dice, penalties, scaling, target restrictions, area, choices, costs and event timing. Check these against the rest of the catalog entry, which can record limits separately. Wrapped, custom and conditional effects require semantic review. A report without effect notes provides no evidence of mechanical equivalence. W1 generates editorial proposals for owner review and does not apply them.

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
