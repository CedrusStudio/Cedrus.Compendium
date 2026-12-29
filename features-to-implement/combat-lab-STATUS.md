# Combat Lab — STATUS implementacji

Aktualne prace i brakujące potwierdzenia odbioru są na
[roadmapie Compendium](../ROADMAP.md#otwarte-prace). Do nowej symulacji,
analizatorów i zapisanych biegów prowadzi `/combat-lab`.

- [Plan W11–W16](warriors-w11-w16.md) określa kolejne prace.
  [Rejestr rozstrzygnięć W1–W13](../docs/warrior-rulings.md) prowadzi od reguły
  do jej źródła, ograniczeń i testów. W razie zmiany zasad zacznij od rejestru.
- [Domena Combat Lab](../src/domain/combat-lab/) zawiera deterministyczny silnik,
  model efektów, replay i analizy. Korzysta z domeny postaci.
- [Widoki](../src/application/combat-lab/runner/CombatLabTabs.tsx) definiują
  wbudowane zakładki, a [rejestr](../src/application/combat-lab/plugins/analyzerRegistry.ts)
  dostarcza widoki rozszerzeń. Kod wykonywany poza głównym wątkiem znajduje się
  w katalogu [workerów](../src/application/combat-lab/worker/).
- [API symulacji](../src/app/api/combat-lab/simulations/) i
  [warstwa zapisu](../src/persistence/combat-lab/) obsługują zapisane biegi.
- [Runda wojownika](../docs/warrior-round.md) opisuje obsługę akcji i obrony,
  odtwarzanie wyników oraz [zakres symulacji](../docs/warrior-round.md#complex-rules-and-coverage).
  [Przegląd katalogu offline](../scripts/README.md#offline-warrior-catalog-review-w1)
  służy do sprawdzania opisów i efektów każdej rangi.
- [Porównanie postaw III rangi](../docs/warrior-balance.md) przedstawia wyniki
  pojedynku W6 przy dwóch wartościach pancerza i granice wnioskowania.
- [Obrażenia z manewru](../docs/warrior-sources.md) pokazują, kiedy premia
  wchodzi do ciosu, jak zadeklarować użycie szponów i jak podział trafienia
  zmienia skuteczność obrony.
- [Manewry W8](../docs/warrior-maneuvers.md) obejmują Odwet, Gardę, Zapał
  Wojownika, Echo Ciosu i Precyzyjny Cios.
  [Porównanie opisów](../scripts/README.md#warrior-maneuver-review-w8)
  tworzy propozycje offline. Katalog zachowuje pierwotne dane.
- [Manewry W9](../docs/warrior-tactics.md) obejmują Nagłą Zasłonę, Tajną
  Gardę i Przebijające Uderzenie w pojedynku. Zamaszysty Cios ma osobną
  zakładkę do rozliczenia jednego rzutu na 2–4 cele. W9 wprowadził `duel-8`.
  [Przegląd W9](../scripts/README.md#warrior-tactics-review-w9) wymaga opcji `--w9`.
- [Manewry W10](../docs/warrior-equipment.md) obejmują Rycerski Ruch,
  Zakutego W Stal, Atak Tarczą, Podkulenie Ogona i Gardę Pięściarza.
  Lab zachowuje wpisane premie Walki Wręcz. Sprawdź deklaracje profili
  i warunki Defensywnej Walki Wręcz. W10 wprowadził `duel-9`.
  [Przegląd W10](../scripts/README.md#equipment-review-w10) wymaga opcji `--w10`.
- [W11](../docs/warrior-rulings.md) wprowadza `duel-10` i odtwarza zgodne
  zapisy od `duel-6` do `duel-9`. Po oszołomieniu przez reakcję przepada
  nierozliczona część manewru. Profil pięści zachowuje wpisane premie,
  pomija bazowe kości obrażeń i wyłącza doliczanie Skupienia na Broni.
  Gdy brakuje Zachowania Równowagi, w obronie można porównać założone
  k6 bez premii z trzema wariantami. Wybór pozostaje w zapisanej walce.
- [W12](../docs/warrior-combinations.md) dodaje 14 rang w ośmiu rodzinach.
  Wybierz strategię skryptowaną i wpisz `Finta, Podstępne Kopnięcie` dla
  postaci znającej oba manewry. Sprawdź dwa testy i jeden cios w powtórce.
  Przy fizycznym strzale porównaj skuteczność obu manewrów celowania
  przy różnych ST. [Przegląd opisów W12](../scripts/README.md#additional-warrior-maneuver-review-w12)
  tworzy propozycje offline.
- [W13](../docs/warrior-modes.md) rozdziela wpisane sumy, profile i efekty wybrane
  w symulacji. Sprawdź zmianę postawy, niezależny stan i wygaśnięcie premii
  w powtórce. Riposta i Stalowy Opór wymagają wyniku właściwego testu przeciw
  konkretnemu przeciwnikowi. Na karcie gracz rozlicza atuty warunkowe ręcznie.
- [W14](../docs/warrior-decisions.md) dodaje pięć strategii taktycznych i krok
  „Wstrzymaj reakcję” w sekwencji prowadzącego. W dzienniku wybierz „Tylko
  decyzje”, aby odróżnić rezygnację od braku legalnej reakcji. Raport pokazuje
  strategie i przykładowe decyzje. Profil „Defensywna (plugin)” zachowuje
  dotychczasowe działanie.
  [Lokalna próba katalogu](../docs/catalog-rehearsal.md) obejmuje manewry, postawy, stany, atuty i powiązania kart.
  [Druga próba](../docs/catalog-qualification.md) dodaje 16 mapowań manewrów i osobny opis efektów atutów.
  [Zapis do bazy](../docs/catalog-migration.md) nadal wymaga decyzji właściciela.
  [Próba 54 profili](../docs/warrior-profile-study.md) obejmuje 42 dodatkowe rangi,
  przeładowanie kuszy i wybór rodzaju ataku. Zapisane wartości kart pozostają bez zmian.
  [Nieuchwytność i Instynktowny Atak](../docs/warrior-priority.md) działają w nowych walkach.
  [Podział kości Dualisty](../docs/warrior-data.md) pozostaje w kopii do przeglądu.
  [Próba M2](../docs/catalog-m2.md) obejmuje reguły czterech manewrów,
  dwie korekty typu akcji i przegląd powtórzeń w opisach. W katalogu
  osobno widać status Lab. Szczegóły odmienne od opisu można rozwinąć.
  [M2.1](../docs/catalog-review.md#description-cleanup) zachowuje starsze
  wersje 15 opisów i skraca nowe. Formularz ostrzega o powielaniu danych
  i rozbieżnościach bez zmiany wpisanego tekstu.
  [Próba M3](../docs/catalog-m3.md) potwierdziła zgodność wyników 11 448
  walk z M2 oraz cofnięcie zmian i odtworzenie bazy w izolacji. Lokalny
  [odbiór M4](../docs/catalog-m4.md#owner-review-of-the-corrected-pair)
  zakończono po sprawdzeniu skróconych opisów, powtórek i importu
  starszego pliku Projektanta. Nowe walki uwzględniają
  [cztery reakcje](../docs/warrior-rulings.md#m4-defensive-reactions)
  i zachowują kolejność przypisań z karty.
  [Manewry bestiariusza M11](../docs/combat-lab-bestiary.md) działają
  w nowych walkach dla 19 rang z M10. [M11.5](../docs/combat-lab-bestiary.md#m115-two-stances)
  dodaje też Perfekcję I–III. Wybierz dwie różne postawy, sprawdź ich rangi
  po Przebłysku i zobacz, kiedy wracają po Strzale Dysonansu.
  [Kontrola M11.6](../docs/combat-lab-bestiary.md#m116-verification) rozróżnia
  deklarację, efekt i dodatkową pulę obrony. Usunięcie wyboru drugiej postawy
  z porównania zachowuje tę postawę w repertuarze, jeśli była tam dostępna.
  Starsze powtórki zachowują reguły z chwili zapisu.
  [M12](../docs/combat-lab-m12.md) dodaje 27 rang, wybory kości przy profilu
  oraz [dwa osobne kryteria oceny manewrów](../docs/catalog-search.md).
  [M14](../docs/combat-lab-m14.md) rozróżnia przyznanie i użycie premii
  do Fortelu. W powtórce pokazuje, kiedy premia rozstrzyga test.
  Badanie Ciosu W Słaby Punkt korzysta z kopii kart i reguł `duel-27`.
  [M13](../docs/combat-lab-m13.md) dodaje dziewięć rodzin manewrów.
  [Badanie przypisań](../docs/warrior-maneuver-study.md) rozróżnia możliwość
  użycia, wybór i faktyczne działanie. Dla Podrzynania sprawdź, czy wybrany
  profil ma widmową kość obrażeń.
  [Cztery manewry M1](../docs/catalog-m1.md) działają w nowych walkach `duel-27`
  z [korektą Inicjatywy](../docs/warrior-rulings.md#m4-initiative) i [oceną Egidy wobec zadeklarowanego czaru](../docs/warrior-rulings.md#m5-action-fields-and-spell-estimates). Lab odtwarza zgodne zapisy od `duel-6` do
  `duel-27`. Od [M6](../docs/warrior-rulings.md#m6-weapon-pairs-and-catalog-rulings) para między broniami, trójka lub kilka par daje jedną kość Ciosu za ciosem. W seriach skryptowanych do `duel-12` nie zapisano pozycji sekwencji
  dla poszczególnych walk. Ograniczenia opisuje [zgodność zapisów](../docs/warrior-decisions.md#replay-boundary).
- [Projektant W15](../docs/warrior-designer.md) otwiera przykłady, kopie postaci
  z widoków Matchupy i Balans oraz parę z obliczonej macierzy. Porównaj archetypy,
  obrażenia, ochronę lub dwa manewry o tej samej cenie. Wybierz słupek, aby znaleźć
  pierwszą różnicę w walce. Pobierz lokalny plik z notatką przed zmianą widoku.
  „Odtwórz z pliku” przelicza wyniki bez zapisywania postaci i symulacji w bazie.
  [Panel](../src/application/combat-lab/analysis/designer/DesignerPanel.tsx)
  przekazuje obliczenia do [workera](../src/application/combat-lab/worker/comparison.worker.ts).
  [Porównanie](../src/domain/combat-lab/analysis/designer/study.ts) używa
  obecnej wersji walki bez zmiany struktury zapisanych biegów.
- [Kwalifikacja W16](../docs/warrior-qualification.md) oddziela reguły
  automatyczne od częściowych i ręcznych. Projektant sprawdza kompletność
  profili i odtwarza porównania od `duel-13` do `duel-27` według zapisanej wersji.
  Próba zmiany i wycofania opisów odbyła się wyłącznie w izolacji.
- [Przegląd W17](../docs/warrior-ability-review.md) obejmuje przypisania,
  pominięte reguły i przejście ze zdolności do zdarzenia w walce.
  Projektant osobno liczy deklaracje, przyznane premie, koszt i efekt.
  Podgląd korekt powiązań działa na lokalnym eksporcie.
- [W18](../docs/warrior-prices.md) porównuje dostępność dwóch manewrów
  z walką bez obu. Projektant pokazuje zysk i wynik po zamianie miejsc.
  [Mapa weryfikacji W1–W18](../docs/warrior-verification.md) oddziela
  kontrolę pojedynków od decyzji o danych, cenach i wdrożeniu.
- [Przegląd V1–V4](../docs/warrior-validation.md) obejmuje reguły, dane,
  opisy i porównania strategii. [Stabilizacja S1–S4](../docs/warrior-stabilization.md)
  odpowiada na jego ustalenia w granicach pojedynku. Walka grupowa, ruch
  i zasięg pozostają poza obecnym zakresem.
- [Kontrole deweloperskie](../docs/development.md#verification) opisują dobór
  testów. [Testy przeglądarkowe](../e2e/README.md) obejmują analizatory po
  nawigacji i rzeczywisty worker z kontrolowanym API.

## Pierwsze wydanie v0.1–v1.0

Poniższa tabela, inwentarz i notatka weryfikacyjna opisują stan wprowadzony
26 lipca 2026 w [PR #90](https://github.com/CedrusStudio/Cedrus.Compendium/pull/90).
Szczegóły decyzji zachowano w [planie implementacji](combat-simulator-implementation-plan.md),
[projekcie źródłowym](combat-simulator.md) i
[planie pluginów](done/combat-lab-plugin-system-plan.md).

---

## Roadmapa — status

| Wersja | Moduł | Status |
|---|---|---|
| v0.1 | Combat Engine (silnik walki, deterministyczny) | ✅ |
| v0.1 | Simulation Engine (tysiące walk, worker) | ✅ |
| v0.1 | Character Builder / CombatantPicker (+ wzmocnienia per symulacja) | ✅ |
| v0.1 | Combat Replay (odtwarzanie tura-po-turze) | ✅ |
| v0.1 | Persystencja `Simulation` + zapisane biegi | ✅ |
| v0.2 | Balance Analyzer (radar + ranking) | ✅ |
| v0.2 | Matchup Analyzer (heatmapa N×N) | ✅ |
| v0.2 | Statistics (histogramy, recharts) | ✅ |
| v0.3 | Combo Analyzer (graf, React Flow) | ✅ |
| v0.3 | Synergy Analyzer (ablacja manewrów) | ✅ |
| v0.3 | Probability Explorer (kalkulator wymiany) | ✅ |
| v0.4 | Scenario Builder (presety środowisk) | ✅ |
| v0.4 | Rules Validator (statyczna walidacja manewrów) | ✅ |
| v0.4 | Parameter Tuning (globalne Δ + porównanie) | ✅ |
| v1.0 | Meta Analyzer (round-robin, ranking buildów) | ✅ |
| v1.0 | Eksport CSV | ✅ |
| v1.0 | Raporty + eksport PDF (print-to-PDF) | ✅ |
| v1.0 | Plugin System (statyczne rejestry, MVP) | ✅ |

---

## Inwentarz plików

**Domena** (`src/domain/combat-lab/`, ~64 pliki, 20 z testami):
- `rng/` — seedowalny RNG (mulberry32).
- `effects/` — model efektów (`Effect` z `CustomEffect`), schemat Zod, `describeManeuver`, `ManeuverDefinition`.
- `engine/` — `CombatantSnapshot`, `rollOffense`, `damage`, `resolveAttack`, `resolveRangedAttack`, `applyEffect`, `actionEconomy`, `buffs`, `CombatState`, `runCombat`, `CombatLog`, `ai/` (polityki + wycena + oczekiwane obrażenia).
- `simulation/` — `runSimulation`, `summarizeCombat`, `aggregateResults`, `RawResult`.
- `replay/` — `buildReplayFrames`, `describeEvent`.
- `analysis/` — `matchup`, `balance`, `distributions`, `combo`, `synergy`, `probability`, `meta`.
- `scenario/`, `tuning/`, `validation/`, `export/`, `i18n/`, `persistence/` (`SavedSimulation`, `reproduceFight`), `plugins/` (rejestr + typy + loadPlugins + plugin referencyjny).

**Warstwa aplikacji** (`src/application/combat-lab/`, ~50 plików):
- 7 workerów: `simulation`, `matchup`, `synergy`, `combo`, `tuning`, `scenario`, `meta`.
- 10 hooków: `useSimulation`, `useMatchup`, `useSynergy`, `useCombo`, `useMeta`, `useScenario`, `useTuning`, `useCharacterById`, `useCharactersByIds`, `useSavedSimulations`.
- Panele: builder (picker), runner, replay, analysis (7), scenario, tuning, validation, report, plugins (rejestr analizatorów), export.

**Trasy / API / persystencja:**
- `src/app/(combat-lab)/combat-lab/` — `page.tsx` (11 zakładek), `replay/`, `report/[id]/`.
- `src/app/api/combat-lab/simulations/` — `route.ts` + `[id]`.
- `src/persistence/combat-lab/` — repozytorium + mapping + errors (model Prisma `Simulation`).
- Nawigacja: karta „Combat Lab" na stronie głównej (`src/app/page.tsx`).

**Zależności dodane:** `recharts` (wykresy/radar/histogramy), `@xyflow/react` (graf combo). Reszta reużywa istniejącego stacku.

---

## Świadome ograniczenia (future, nie bugi)

- **Silnik 1v1** — walka grupowa / NvN (Scenario „Oblężenie") przybliżona parametrami; pełne NvN wymaga silnika wielopostaciowego.
- **Obrona w rundzie** — redukcja zużywa się do końca rundy. Odporność działa na pierwszych sześć kwalifikujących się źródeł, także w pojedynku.
- **Test trafienia** modelowany dla dystansu; zwarcie bez testu (zgodnie z podręcznikiem).
- **Statystyki per-event** (krytyki/uniki/armor efficiency) wymagają wzbogacenia `RawResult` o liczniki.
- **Reguły dynamiczne** w Rules Validator (nieskończone combo z tras) — na razie tylko statyczne.
- **Plugin System (MVP)** — statyczne rejestry w repo; dynamiczne/zewnętrzne pluginy (sandboxing) oraz rozszerzalne kategorie obrażeń/statusy poza MVP.
- **Kategorie obrażeń i statusy** — zamknięty zestaw. Redukcja obrażeń krytycznych pomniejsza wyłącznie premię z krytyka.

---

## Jak zweryfikować

Poniżej zachowano polecenia i ograniczenia pierwszego wydania. Bieżące
polecenia są w [instrukcji weryfikacji](../docs/development.md#verification).

```
npm test -- src/domain/combat-lab      # testy jednostkowe (deterministyczne)
npm run build                          # pełny typecheck + build Next
npm run dev                            # → /combat-lab (11 zakładek), /combat-lab/replay
```

Testy `vitest` są napisane dla całej domeny; nie były uruchamiane w środowisku roboczym (niezgodność binariów rollup/esbuild Windows/Linux) — uruchom lokalnie. Typecheck przechodził na czysto dla wszystkich modułów.
