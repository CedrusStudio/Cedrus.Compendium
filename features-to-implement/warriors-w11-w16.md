# Wojownicy w Compendium · plan W11–W16

[Roadmapa](../ROADMAP.md#otwarte-prace) prowadzi do otwartych prac produktu.
Tutaj opisujemy zakres i warunki zakończenia kolejnych etapów dotyczących wojowników.
[Rejestr rozstrzygnięć](../docs/warrior-rulings.md) prowadzi do reguł gry, wyjątków
i ograniczeń symulacji. [Status Combat Lab](combat-lab-STATUS.md) opisuje dostępne funkcje.

| Etap | Stan | Pytanie do rozstrzygnięcia |
| --- | --- | --- |
| [W11](#w11) | Zrealizowany lokalnie | Czy podręcznik, karta i Lab tak samo rozliczają uzgodnione sytuacje? |
| [W12](#w12) | Zrealizowany lokalnie | Które kolejne manewry poszerzą zbiór porównywalnych postaci? |
| [W13](#w13) | Zrealizowany lokalnie | Z czego pochodzi każdy punkt i kiedy wygasa? |
| [W14](#w14) | Zrealizowany lokalnie | Czy wynik zależy od postaci czy od wyboru strategii? |
| [W15](#w15) | Zrealizowany lokalnie · próba techniczna | Czy projektant potrafi samodzielnie porównać zmiany i uzasadnić decyzję? |
| [W16](#w16) | Kwalifikacja lokalna zakończona · decyzje otwarte | Co można bezpiecznie przyjąć i przygotować do wdrożenia? |

Właściciel zasad rozstrzyga sporne interpretacje i zatwierdza zmiany katalogu.
Zespół Compendium przygotowuje implementację, kontrolę techniczną i odtwarzalne
porównania. Próby agentów oznaczamy osobno od pracy człowieka i odbioru właścicielskiego.
Wyniki odnosimy do konkretnej wersji reguł, kopii danych i wariantu wyposażenia.

<a id="w11"></a>
## W11 · Zgodność zasad i audyt

- Uzupełnić rozdziały podręcznika i rejestr decyzji W1–W10. Rozróżnić zasady przy
  stole, ręczne rozliczenie na karcie, automatyzację Lab i wybory strategii.
- Sprawdzić deklarację walki bez broni, wpisane premie, kości obrażeń, koszt
  reakcji, test równowagi i zmianę inicjatywy po wstaniu. Zachować stare powtórki.
- Sprawdzić odwołania do manewrów i talenty całej kopii W1. Ustalić zasięg
  problemów wśród wojowników. Nie zgadywać nazw na podstawie podobieństwa.
- Zmierzyć osobno prawdopodobieństwo przewagi, upadku i utraty tury.
  Porównać identyczne warunki bez manewru, z samą premią do ciosu i z obaleniem.

**Warunek zakończenia** — znane rozbieżności mają poprawkę z testem lub jawny
zakres ręczny. Można wskazać źródło ustaleń, odtworzyć audyt z kopii i oddzielić
wnioski o danych od wniosków o sile manewru. Brakujące rekordy wymagają źródła
przed ewentualną naprawą. Dane postaci i propozycje katalogowe pozostają oddzielne.

**Wynik lokalny** — [rejestr W11](../docs/warrior-rulings.md#w11-decisions)
opisuje reguły `duel-10` i ograniczenia karty. Spośród 601 odwołań wojowników
do manewrów 598 ma dopasowanie, a 3 na dwóch kartach nie występują w aktualnym katalogu.
W16 odnalazł ich dawne nazwy i rangi w historii Git.
Wszystkie 54 karty wojowników mają puste listy talentów. Dla Ataku Tarczą III
przy Sile 11 + k8 przeciw 6 + k6 ryzyko upadku na jedno użycie wynosi 43,75%
przy założonym k6 bez premii i 32,64% przy k6 + 5. Ten przykład zakłada, że
obrońca pozostał w walce po ciosie. Zmiana ceny wymaga rzeczywistych danych
o talentach i obronie. Katalog i baza postaci pozostały bez zmian.

<a id="w12"></a>
## W12 · Kolejne rodziny manewrów

Na kopii W1 zacząć od **Pewnego Ciosu** (9 kart), **Ustawicznych Ciosów** (9)
i **Szczwanego Ruchu** (8). Te trzy grupy obejmują 26 różnych wojowników.
**Finta** i **Podstępne Kopnięcie** występują na tych samych 7 kartach ze
Szczwanym Ruchem. **Pewny Strzał** i **Stabilny Strzał** dotyczą tych samych
7 kolejnych kart. **Rozpłatanie** poszerza łączny zbiór o 3. Wszystkie osiem
rodzin obejmuje 36 z 54 wojowników. Dalszą kolejność ustalić po porównaniu
zasięgu, kosztu wdrożenia i zależności.

Przed wdrożeniem każdej rangi ustalić wybór kości, moment testu,
warunki celu, czas działania, koszt i sposób odświeżenia. Sprawdzić m.in.
działanie minimalnego wyniku po przerzucie, ponowienie premii w kolejnej turze
i warstwę obrony zwiększaną przez Fortel.

**Warunek zakończenia** — dla każdej wybranej rangi istnieje porównanie starego
i proponowanego opisu, przykład legalny, odmowa przy braku warunku i powtórka
z wynikiem. Niepełne reguły są widocznie pominięte. Raport pokazuje zmianę
pokrycia na tych samych profilach oraz liczbę różnych kart korzystających ze zmiany.

**Wynik lokalny** — [W12](../docs/warrior-combinations.md) obsługuje
14 rang wszystkich ośmiu rodzin. W kopii W1 odpowiada to 61 przypisaniom
na 36 kartach. Na porównywalnym profilu walki wręcz bez tarczy liczba
kwalifikujących się przypisań wzrosła z 210 do 240 na 598. Warianty strzału
i walki bez broni mają własne warunki. W czterech scenariuszach strategia
użyła nowego manewru na 31 z 36 kart. Ceny i dane w bazie pozostały bez zmian.

<a id="w13"></a>
## W13 · Postawy, stany i atuty

Zinwentaryzować rangi postaw oraz zasady wejścia, zastępowania i wykluczania.
Sprawdzić niezależne stany, premie warunkowe, skutki testów wymuszonych,
kumulację i kolizje z wartościami wpisanymi przez gracza. Priorytet mają
Postawa Wojmistrza, Riposta i Stalowy Opór. Powiązać każdą premię z jej źródłem,
momentem aktywacji i wygaśnięcia. Dla sum ręcznych pokazywać przyjęte założenie.

**Warunek zakończenia** — projektant może odtworzyć obrażenia, parowanie i
odporność z rozbicia na karcie i w powtórce. Testy obejmują zmianę postawy,
utratę jej korzyści, trwanie stanu, brak aktywacji i ponowne użycie bez podwojenia.

**Wynik lokalny** — [rozbicie W13](../docs/warrior-modes.md) i
[rozstrzygnięcia](../docs/warrior-rulings.md#w13-decisions) obejmują zmianę
postawy i rangi, niezależny stan, wykluczenia, Ripostę i Stalowy Opór.
Lab rozpoznaje 30 rang postaw i 8 rang stanów z W1. Obsługuje 71 z 83
przypisań postaw na 25 kartach wojowników. Pozostałe 12 wymaga kontroli
wpływu inicjatywy lub krytyków. Spośród 68 odwołań wojowników do atutów
25 nie ma źródła w kopii. W16 zidentyfikował wszystkie 17 historycznych
identyfikatorów na 10 kartach. Ocena balansu wymaga sprawdzenia powiązań. Żaden potwierdzony wpis wojownika nie daje
Riposty ani Stalowego Oporu. Atuty sprawdzono w kontrolowanych pojedynkach.

<a id="w14"></a>
## W14 · Decyzje przeciwników

Porównać strategie agresywną, defensywną, zrównoważoną, kontroli przeciwnika,
oszczędzania reakcji i sekwencję ustaloną przez prowadzącego. Uwzględnić PŻ,
pozostałe akcje i koszt utraty tury. Najpierw zbadać dwie groźby w jednej rundzie,
w tym mało skuteczny pierwszy atak oraz możliwość utraty reakcji przed drugim.

**Warunek zakończenia** — dziennik uzasadnia wybór i rezygnację, strategia zna
tylko informacje dostępne przed decyzją, a ten sam zapis i ziarno odtwarzają walkę.
Dla każdej strategii porównać wyniki po zamianie stron i przy obu kolejnościach tur.

**Wynik lokalny** — [przewodnik W14](../docs/warrior-decisions.md)
opisuje pięć strategii taktycznych i sekwencję prowadzącego. Dziennik
rozróżnia rezygnację i niedostępną reakcję. W [badaniu](../scripts/warrior-decisions/protocol.md)
każdy z 72 wariantów obejmuje 64 ziarna. Porównano powtórki, zamianę stron
i obie kolejności inicjatywy. Dodatkowa próba izoluje moment użycia Osłony.
Przy słabym otwarciu z szansą ogłuszenia 35% przeżyły 114 ze 128 postaci
chronionych od razu i 95 ze 128 przy opóźnieniu. To scenariusz syntetyczny.

<a id="w15"></a>
## W15 · Narzędzie dla projektanta

Rozwinąć istniejące analizatory i macierz pojedynków. Porównywać kopie wariantów
bez zapisywania zmian na kartach, mierzyć wrażliwość na koszt, obrażenia i ochronę,
pokazać rozkład czasu walki, utratę PŻ i tur, częstość użycia oraz przypadki bez
rozstrzygnięcia. Z wykresu przechodzić do pierwszego zdarzenia różniącego warianty.
Reguły Compendium pozostają w tej aplikacji. Workbench i Designer dostarczają
wzorców porównania i odtwarzania badań.

**Warunek zakończenia** — z poziomu aplikacji można przeprowadzić trzy próby
od pytania do decyzji o zmianie. Porównać dwa archetypy, premię +2 obrażeń
i dwie zdolności o tym samym koszcie. Zachować założenia, ograniczenia i dane
do odtworzenia. Przy braku uczestników próba zastępcza pozostaje techniczna.

**Wynik lokalny** — [Projektant](../docs/warrior-designer.md) porównuje
przykłady albo kopie z Balansu i macierzy. Słupek wykresu prowadzi do pierwszej
różnicy w konkretnej parze walk. Zapis JSON obejmuje parametry, wyniki i decyzję.
Po zamianie miejsc pokazujemy eliminacje oddzielnie. W [próbie technicznej](../docs/warrior-comparison-protocol.md)
kolejność korzyści z +2 obrażeń i +2 ochrony zależała od miejsca wojownika.
Próba nie rozstrzyga o zmianie zasad ani o wygodzie obsługi przez człowieka.

<a id="w16"></a>
## W16 · Kwalifikacja i przygotowanie wdrożenia

**Wynik lokalny** — [raport i granice odbioru](../docs/warrior-qualification.md)
obejmują kontrolę 2950 dokumentów w 22 kolekcjach, porównanie W1 z nowym
eksportem i wcześniejszymi propozycjami oraz przegląd kodu i reguł przez
agentów. Wszystkie rekordy są zgodne z W1. Na 54 kartach wojowników
odnaleziono 724 poprawne odwołania do rang. Automatycznie można rozliczyć
357, częściowo 69, ręcznie 298. Dalsze 28 odwołań nie ma odpowiednika
pod tym samym identyfikatorem w obecnym katalogu. Znamy już ich historyczne
nazwy i rangi. Nie zmieniono kart.

Nowe walki używają `duel-14`. [Rozstrzygnięcia](../docs/warrior-rulings.md#w16-qualification)
dotyczą dodatkowej kości, Chwytnych Szponów i Postawy Pełnej Defensywnej.
Odtworzenie wcześniejszych wersji sprawdzono na zachowanych badaniach
i przypadkach kontrolnych. Próby mobilne prowadzono w emulatorach.
Wynik techniczny nie obejmuje oceny wygody przez człowieka.

**Decyzje właściciela** pozostają oddzielne.

1. Przyjąć do przeglądu poprawki zasad pojedynku. Zachować listę wyjątków.
2. Przejrzeć 47 opisów W8, W9, W10 i W12 w czterech partiach. Próbna
   migracja i wycofanie przeszły w izolacji. Odroczyć W2, W3 i zmiany powiązań.
3. Wstrzymać wdrożenie do osobnej decyzji po przeglądzie wspólnej gałęzi.

Po W16 najpierw sprawdzić przypisania i pokazać, które zdolności zadziałały.
Następnie sprawdzić walkę dwóch na dwóch, ruch i zasięg, a potem zdolności
potworów. Ocenę trudności spotkania kalibrować dopiero na rozegranych
starciach. Rozbudowa magii pozostaje dalszym priorytetem.
