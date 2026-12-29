# Catalog search and maneuver coverage

All twelve Compendium lists use [CatalogListHeader](../src/application/compendium/CatalogListHeader.tsx).
The name field, **Filtry** button (sliders on phones) and add button stay
visible when the panel is closed. Select a character to use **Tylko posiadane**.
Open the panel for tags, quick tags and categories where available.

| Catalogs | Additional controls |
| --- | --- |
| Perks, stances and states | Rank next to the name, grouping by name and requirements |
| Maneuvers and spells | The same controls plus action types. Maneuvers also offer **Załadowane manewry** |
| Weapons | **Styl broni** narrows the search by weapon style |
| Armor, shields, mounts, inventory, powers and races | Name, tags and character scope suffice for these lists |

The toolbar uses equal side insets, 12 px on phones and 16 px from the small
layout breakpoint. On very narrow screens the actions wrap below the fields.
The two category landing pages link to lists and have no search controls.
Character pickers and edit dialogs retain their own controls.

Close the panel to see a removable summary of the active criteria. The count
matches the summary buttons. Each value in a category has its own button,
including **— brak —**. Removing one keeps the other values in that category.
**Wyczyść filtry** resets the panel choices and keeps the name, rank, grouping
and character selection. The cross in the name field clears the name and any
exact group. Neither rank nor panel choices are part of the search link.

## Links to ranked entries

The perks, maneuvers, spells, stances and states catalogs accept `?search=<name>`.
Use an ordinary name search to match part of a name. In grouped view, **Zawęź do grupy**
adds `group=1` for an exact name match across ranks. A brief pause while typing
adds the new search to browser history. Clearing the field removes both parameters.
Reload and Back/Forward restore the search from the URL, starting at page one.
The URL retains unrelated parameters and fragments. Changing rank restarts
pagination at page one after the typing pause. Scoping an exact group
keeps its ranks expanded while the narrowed results load.

## Maneuver coverage

The **Załadowane manewry** selector applies to the maneuver records already loaded
for the current catalog search. **Bez zapisanych efektów** checks the stored effects
field. A built-in Combat Lab rule such as Przeszycie can qualify here and still
run in the Lab. **Wymaga ręcznego rozliczenia** shows excluded, rejected or unmapped
maneuvers using the duel classification behind the card preview. Rules that the
Lab can apply with a required profile stay out of this filter. Use **Wczytaj więcej
manewrów** to include another page in the active filter. While loading, the
button stays in place. If the request fails, **Spróbuj ponownie** retries
the same page and keeps previously loaded matches.

[Catalog browser checks](../e2e/catalog-search.spec.ts) cover alignment,
opening and closing filters in all twelve lists, individual removal, weapon
style, six deep links across the five ranked catalogs, browser history and
the maneuver filters with mocked data.
