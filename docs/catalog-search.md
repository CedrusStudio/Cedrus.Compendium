# Catalog name search and maneuver coverage

The perks, maneuvers, spells, stances and states catalogs accept `?search=<name>`.
Use an ordinary name search to match part of a name. In grouped view, **Zawęź do grupy**
adds `group=1` for an exact name match across ranks. A brief pause while typing
adds the new search to browser history. Clearing the field removes both parameters.
Reload and Back/Forward restore the search from the URL, starting at page one.
The URL retains unrelated parameters and fragments.

The **Załadowane manewry** selector applies to the maneuver records already loaded
for the current catalog search. **Bez zapisanych efektów** checks the stored effects
field. A built-in Combat Lab rule such as Przeszycie can qualify here and still
run in the Lab. **Wymaga ręcznego rozliczenia** shows excluded, rejected or unmapped
maneuvers using the duel classification behind the card preview. Rules that the
Lab can apply with a required profile stay out of this filter. Use **Wczytaj więcej
manewrów** to include another page in the active filter.

[Catalog browser checks](../e2e/catalog-search.spec.ts) exercise six deep links
across the five catalogs, browser history and the maneuver filters with mocked data.
