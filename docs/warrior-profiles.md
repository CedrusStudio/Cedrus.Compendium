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
  attack kind yourself.
- **Equipment.** Declare shield use when you know whether the fighter uses one
  in this duel. The defense keeps its entered block even when the shield is
  undeclared or explicitly absent. For *Zakuty W Stal*, also declare heavy armor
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
in its existing snapshot. The card review stays in the UI and requires no card
updates or file-format changes.

The [V2 card review and V4 decision](warrior-validation.md) describe the source
cases for these checks. A signal helps choose inputs for a duel. Confirm the
intended attack, equipment and source of entered bonuses with the source sheet.
