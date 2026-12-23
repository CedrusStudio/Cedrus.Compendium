# Review a profile in Combat Lab

Choose a character and open **Sprawdź profil do tej walki** in the picker.
Check the current attack, offense, defense and equipment declarations before
adding the fighter to the Matchups or Balance roster. The panel updates as you
choose a profile, declare equipment or change a simulation modifier.

- **Attack.** Check the shooting or unarmed cues from tags, linked weapons,
  named offenses and reviewed abilities. **Wybierz fizyczny strzał** and
  **Wybierz atak bez broni** apply a suggestion to the picker when it can identify
  an offense. The existing controls remain available for other variants. If a
  character has several unnamed alternatives, select the intended offense and
  attack kind yourself. When the selected physical offense carries a reviewed
  two-round crossbow description, the next own turn after each shot is spent
  without a physical shot, including after a miss. Defensive actions remain
  available.
- **Equipment.** Declare shield use when you know whether the fighter uses one
  in this duel. The defense keeps its entered block even when the shield is
  undeclared or explicitly absent. A defense named `Obrona z tarczą` and a
  linked shield with matching block support the shield declaration. For
  *Zakuty W Stal*, also declare heavy armor
  when worn and check the remaining armor protection. The panel flags an initial
  pool below the cost even after the armor declaration.
- **Numbers.** Expand **Sprzęt i zapisane premie** to check linked gear, differences
  between equipment and profile values, and bonuses entered on the sheet. Use
  the dedicated bonus controls only for amounts known to be missing. Resolve
  warnings about absent profiles, unidentified links or conditional descriptions
  against the source sheet before relying on the result.

After adding both fighters, open **Porównaj w Projektancie** and expand
**Sprawdź karty przed porównaniem**. It shows the captured declarations and card
review for the selected pair. A comparison from a matrix cell uses the profiles
captured with that matrix. The engine receives the chosen profiles and declarations
in the fight snapshot. The review and simulation choices leave the saved character sheet intact.

The [V2 card review and V4 decision](warrior-validation.md) describe the source
cases for these checks. A signal helps choose inputs for a duel. Confirm the
intended attack, equipment and source of entered bonuses with the source sheet.

## Qualified offline projection

For a new comparative run on an exported catalog, call
`loadBalanceProfiles(directory, expectedHashes, { projection: "qualified" })`
in the [offline loader](../scripts/warrior-balance/profiles.ts). The default
call reproduces the historical choices. The qualified snapshot uses the same
source cues as the picker. It records the offense ID and reason for each
physical shooting or unarmed choice. When the card supplies attack tags
and one generic offense, the study assumes that offense is the one the tags
describe. A named offense or an unambiguous linked ranged weapon pool can
also support a choice. Conflicting cues or a different stored default appear
in the projection audit for review. A maneuver that merely calls for a type
of attack is evidence to review the choice.

For the qualified 54-card export, the seven shooting cards have one generic
offense and explicit shooting tags. Ten cards have explicit unarmed tags
and a single offense without base bonus dice. Strażniczka Brodu MCP uses
the named shield defense with a matching linked shield. These choices keep
the damage and defense totals entered on the sheet. The study also records
conditional profile descriptions and missing off-hand pools. Dualista's
offense supplies one leading pool and the card has no linked weapon.
His off-hand pool needs source values before a comparison can use the
maneuvers that require it. Enter only known missing statistics and use a
separate simulation choice for other combat variants.
