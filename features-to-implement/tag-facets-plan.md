# Kategorie tagów (Fala 10)

Bieżące działanie określają [model kategorii](../src/domain/tags/tagFacets.ts),
[definicje seed](../src/domain/tags/defaultTagFacets.ts), [schemat Prisma](../prisma/schema.prisma)
i [panel administracyjny](../src/application/admin/TagFacetsPanel.tsx).
[Instrukcja skryptów](../scripts/README.md#zasady) prowadzi bieżące operacje
na danych. [Pełny zapis Fali 10](https://github.com/CedrusStudio/Cedrus.Compendium/blob/d72b0dd5d1bbb3e60e5412df480604d4e0c5ae88/features-to-implement/tag-facets-plan.md)
zachowuje analizę, kolejność prac, wyniki i ograniczenia przebiegu.

## Przyjęte decyzje

- Wspólny rodzaj istoty obejmuje różne pisownie przez aliasy w obrębie list,
  bez zmiany nazw w danych. Przykłady to „demon” / „demoniczne” oraz „zwierzęta” /
  „natura” na Postaciach i Rasach. Płaski filtr tagów pozostaje dostępny,
  ponieważ aliasy celowo mogą zmienić odpowiedź.
- Jakość i rola mogą mieć wiele wartości. Ofensywa i defensywa mogą opisywać
  ten sam manewr. „Prymitywni” należy do pochodzenia.
- Pochodzenie Przedmiotów i Wierzchowców to osobne osie. „Krasnoludy” na
  Przedmiotach opisuje wyrób kulturowy. „Durski” na Wierzchowcach opisuje hodowlę.
  „Rdzeń” pozostaje przy Stylu, a na Zaklęciach jest dostępny jako pozostały tag.
- [Edycja kategorii i przypisań](../src/app/api/tag-facets/admin/route.ts)
  zmienia wyłącznie warstwę opisową. Tagi zapisane na encjach pozostają
  bez zmian. Zmiana nazw lub usuwanie tagów na encjach to osobna operacja.
- „Pozostałe” zachowują dostęp do tagów bez skutecznego przypisania. Raport
  dryfu wskazuje martwe przypisania, braki zakresu i puste kategorie. Pusta
  kategoria rodzaju broni była wcześniejszą pozostałością po scaleniu.
  Przed decyzją o jej usunięciu potwierdź jej bieżący stan w raporcie.

## Zostaje do decyzji Marka (raport pyta, nie zmienia)

Pytania i liczby pochodzą z przeglądu 10.8. Przed decyzją ponownie sprawdź
obecny raport pokrycia i ustalenia w [roadmapie](../ROADMAP.md#otwarte-prace).

| Co | Ile | Pytanie |
| --- | --- | --- |
| `natura` na Przedmiotach | 14 | Naturalny materiał (skorupa, chityna, pióra, porosty). Osobna oś „Materiał"? |
| `durski` na Wierzchowcach | 1 | Styl walki na 8 Manewrach, hodowla na Ogierze Durskim. Zostawić w „Pozostałych"? |
| „Źródło mocy" bez Postaci | 6 tagów | Decyzja z 10.7 — Postaci celowo wyłączone. Zamknąć temat czy objąć? |
| „Cecha" bez Postaw | 4 tagi | Postawy niosą `siła`, `zręczność`, `krytyk`, `inicjatywa`, a kategoria ich nie obejmuje. |
| „Styl" bez Stanów/Postaci/Mocy | 3 + 2 + 2 | To samo pytanie dla stylów walki. |

Wszystkie widoczne w panelu w sekcji „Kategoria nie obejmuje wszystkich list". Żadna nie psuje
dziś wyników — te tagi po prostu grupują się w „Pozostałych".
