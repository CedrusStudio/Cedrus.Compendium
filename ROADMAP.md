# Roadmapa Poprawek i Usprawnień — Cedrus Compendium

<a id="co-realnie-zostało-stan-2026-08-02"></a>

## Otwarte prace

Tabela zbiera otwarte prace produktowe i brakujące potwierdzenia odbioru.
Kolejność realizacji ustala właściciel produktu.

### Wojownicy i Combat Lab

[Plan W11–W16](features-to-implement/warriors-w11-w16.md) ustala kolejność prac,
pytania projektowe i warunki zakończenia. [Rejestr rozstrzygnięć](docs/warrior-rulings.md)
łączy podręcznik z kartą, symulacją i kontrolami. [Status Combat Lab](features-to-implement/combat-lab-STATUS.md)
prowadzi do funkcji i procedur ich sprawdzania.

Po manewrach i postawach W2
[etap W3](docs/warrior-description-standard.md#w3-perk-review) obejmuje rozliczanie
Większego Fechtunku i Skupienia na Broni. Propozycje zmian opisów atutów czekają
na osobne zatwierdzenie. [Etap W4](docs/warrior-round.md) ujednolica rozliczanie
rundy i obrony na karcie oraz w Combat Lab. [Etap W5](docs/warrior-round.md#complex-rules-and-coverage)
pokazuje zakres symulacji złożonych zasad. Ręcznego rozliczenia nadal wymagają
m.in. premie po testach wymuszonych przez przeciwnika, osłony i efekty grupowe.
[W6](docs/warrior-balance.md) porównuje postawy III rangi przy ochronie 2 i 6.
Przewaga zmienia stronę wraz z ochroną. Rekomendacja dla tej próby to utrzymanie
obu cen. [W7](docs/warrior-sources.md) pokazuje, jak błędne podzielenie ciosu
zawyża skuteczność obrony. Dla nowych pojedynków Lab poprawia lub pomija
sprawdzone stare efekty. [W8](docs/warrior-maneuvers.md) dodaje 12 rang
pięciu manewrów. [W9](docs/warrior-tactics.md) dodaje siedem rang do pojedynków
oraz osobny kalkulator Zamaszystego Ciosu dla 2–4 celów. [W10](docs/warrior-equipment.md)
dodaje 11 rang związanych z wyposażeniem i walką bez broni oraz obsługę
obalenia. Na wspólnym profilu wręcz bez szponów Lab obsługuje 210 z 598
przypisań z kopii W1, z tarczą 252. Przy ciężkiej zbroi z 10 punktami
ochrony, tarczy i przeciwniku bez broni kwalifikuje się 277 przypisań.
Dwa arkusze mają łącznie trzy odwołania do brakujących manewrów.
W11 porządkuje rozliczanie walki bez broni, puli akcji i obalenia.
Kontrola kopii W1 wykazała, że wszystkie 54 karty wojowników mają puste listy
talentów. Przed oceną siły Ataku Tarczą sprawdź wariant z talentem i bez niego.
Brakujące odwołania wymagają ustalenia źródeł. Zmiany w katalogu, odbiór
na sesji z graczami i wdrożenie pozostają otwarte.

[W12](docs/warrior-combinations.md) dodaje 14 rang w ośmiu rodzinach,
w tym łączenie Finty z Podstępnym Kopnięciem oraz dwa sposoby celowania.
Na tym samym profilu co w W10 liczba kwalifikujących się przypisań
wzrosła z 210 do 240 bez tarczy, a z 277 do 307 przy obu deklaracjach
wyposażenia i przeciwniku bez broni.

[W13](docs/warrior-modes.md) rozdziela wpisane wartości i efekty postaw,
stanów oraz atutów warunkowych. Na kopii W1 odwzorowuje 71 z 83 przypisań
postaw wojowników. [W14](docs/warrior-decisions.md) pozwala prześledzić wybór
i koszt reakcji w powtórce. Porównanie sześciu strategii uwzględnia zamianę
stron i obie kolejności inicjatywy. [Projektant W15](docs/warrior-designer.md)
pozwala porównać kopie postaci, dojść od wykresu do różnicy w dziennikach
i odtworzyć wynik z pliku. Zakończono lokalną próbę techniczną.
[Kwalifikacja W16](features-to-implement/warriors-w11-w16.md#w16)
obejmuje audyt aktualnej kopii, testy reguł `duel-14` i próbę wycofania 47 opisów.
[Osobne decyzje o zasadach, danych i wdrożeniu](docs/warrior-qualification.md)
pozostają po stronie właściciela.

[W17](docs/warrior-ability-review.md) pokazuje braki na kartach oraz ślady
użycia zdolności w powtórce i Projektancie. Podgląd korekt pozostaje lokalny.
W18 ma sprawdzić balans na zweryfikowanych parach wojowników.

### Pozostałe prace produktowe

| Pozycja | Gdzie | Skala |
|---|---|---|
| **COMP-Q4 - Simulation lifecycle and result provenance** (PR #110 integrated; saved-list follow-up open) | [Quality follow-up](features-to-implement/developer-quality-followup-plan.md#comp-q4---simulation-lifecycle-and-result-provenance) | Worker cancellation, restart and saving a completed result passed browser checks. Review the existing Saved Runs tab, including open/replay/report and deletion states, separately from the runner checks. |
| **COMP-Q5 - Safe effect authoring** (PR #112 integrated; accessibility and content follow-up open) | [Quality follow-up](features-to-implement/developer-quality-followup-plan.md#comp-q5---safe-effect-authoring-and-shared-write-validation) | Effect-draft validation and the repaired save payload passed browser checks. Broader accessibility and semantic content review remain open. |
| **COMP-Q6 - Guarded content changes** | [Procedure](scripts/README.md#guarded-content-change-sets), [MongoDB evidence](features-to-implement/developer-quality-followup-plan.md#native-mongodb-acceptance) | Atomic changes, journal recovery and rollback passed with synthetic data. Corpus review and approval of the 13 pilot rows remain open. |
| **COMP-Q7 - Pilot rules and acceptance** | [Owner decisions](features-to-implement/data-quality-pilot-decisions.md) | W2 covers round timing and physical attack modifiers. Verify the proposed ranks against the source before applying any mappings. Group effects (D5) remain open. |
| **Mapowanie efektów Combat Lab** | [Triaż manewrów](features-to-implement/combat-lab-maneuver-analysis-plan.md#5-workflow-analizy-batchami-półautomat--człowiek), [zapis partii](scripts/README.md#guarded-content-change-sets), COMP-Q6 | Snapshot 2026-11-15: 84/993 maneuvers with effects, 908 unassessed and 1 unsupported; 0/217 stances and 0/30 states mapped. Semantic review remains open. Spell has no equivalent effects field in the current model. |
| **Autorowanie efektów Postaw/Stanów** | [Arkusz rodzin](features-to-implement/postawy-autorowanie.md), [decyzje pilotażu](features-to-implement/data-quality-pilot-decisions.md), COMP-Q6 | W Fazie 9.4–9.6 pozostają przygotowanie propozycji grup A/B i zakazów z C, decyzja o wyłączeniu D/E oraz rozpoznawanie zakazów przez klasyfikator. Właściciel zasad rozstrzyga też widmową kość i ocenia każdą rangę przed zatwierdzeniem partii. |
| **Rozbudowa wzmocnień w symulacji** | [Plan kreatora](features-to-implement/combat-lab-buff-expansion-plan.md) | Właściciel mechanik ustala obsługiwane pola po sprawdzeniu ich wpływu na snapshot i rozstrzygnięcie walki. |
| **Pozostałe propozycje Combat Lab** | [Dawny plan silnika](features-to-implement/combat-simulator-implementation-plan.md), [luki modelu](features-to-implement/combat-lab-engine-model-gaps-plan.md) | Wymagania użycia manewru, ruch i walka grupowa oraz efekty zależne od historii przeciwnika pozostają opcjonalnymi decyzjami właściciela zasad. |
| **Kontekst postaci — rozszerzenia akcji** | [Aktualny kontrakt](docs/development.md#character-relationships), [pierwsze wydanie](features-to-implement/compendium-character-scope-plan.md) | Akcje dostępne w 12 kategoriach. Po zapisie w pełnym edytorze listy właścicieli odświeżają się od razu lub przy ponownym otwarciu. Do odbioru pozostają testy sprzętowe i osobna ocena niespójnych danych historycznych. Usuwanie mocy z zaklęciami pozostaje zablokowane w kompendium. |
| **Odbiór mobilny** | [Plan M0–M6](features-to-implement/mobile-friendly-app-plan.md), [audyt](features-to-implement/mobile-audit.md), [kontrole E2E](e2e/README.md) | Pierwszy przebieg responsywności wdrożono w październiku 2026. Właściciel produktu potwierdza fizyczne urządzenia i pełną macierz języków. |
| **4.1 Prywatne encje Kompendium** | [Plan wykonawczy](features-to-implement/private-compendium-entities-implementation-plan.md) | `apiKeys` istnieje wyłącznie na `Character`. Właściciel produktu rozstrzyga kolizje unikalności. Przed implementacją trzeba sprawdzić uprawnienia, cache i zachowanie danych starszych wersji. |
| **4.2 Widoczność encji tworzonych przez AI** | [Kontrakt generacji](docs/development.md#runtime-ai-boundary) | Opcja po 4.1. Zgody na własny sprzęt i zdolności są domyślnie wyłączone. Właściciel produktu ustala, czy nowe wpisy mają pozostać publiczne lub powstawać z kluczem wywołującego i jak pokazać wybór przy generacji. |
| **Ocena balansu postaci z AI** | [Metoda pomiaru](features-to-implement/ai-character-balance-verification-plan.md), [ocena promptów](tools/character-evaluation/README.md) | Właściciel zasad ustala progi i zakres porównania zaakceptowanych kart kilku archetypów z rozkładami profili. |
| **Zakres kategorii tagów** | [Pytania z Fali 10.8](features-to-implement/tag-facets-plan.md#zostaje-do-decyzji-marka-raport-pyta-nie-zmienia) | Właściciel taksonomii ponownie ocenia raport dryfu dla materiału, hodowli i pokrycia list. Stare liczby pozostają punktem odniesienia do przeliczenia. |
| **2.6 Reszta redesignu zakładki Walka** | [Decyzja o makiecie](https://github.com/CedrusStudio/Cedrus.Compendium/blob/d72b0dd5d1bbb3e60e5412df480604d4e0c5ae88/ROADMAP.md#L154-L161) | Właściciel produktu akceptuje makietę hierarchii ofensywy, manewrów i mocy przed przebudową. |
| **Animacja rzutu kośćmi** | [Propozycja](features-to-implement/dice-roller-panel-plan.md#później) | Opcjonalna decyzja produktowa. Animacja ma jedynie odsłaniać wyliczony wynik i zachować historię. |
| **Słownik wymagań** | [Typy wymagań](src/domain/requirements/Requirement.ts), [Decyzja 7.8](https://github.com/CedrusStudio/Cedrus.Compendium/blob/d72b0dd5d1bbb3e60e5412df480604d4e0c5ae88/ROADMAP.md#L506-L509) | Opcjonalny dług nazewniczy 7.8: osobna zmiana dla SKILLS → STATISTICS. |
| **Uzupełnienie tagów w wymaganiach** | [Audyt wymagań i tagów](https://github.com/CedrusStudio/Cedrus.Compendium/blob/d72b0dd5d1bbb3e60e5412df480604d4e0c5ae88/ROADMAP.md#L558-L785) | Właściciel taksonomii sprawdza aktualny stan tagów „fizyczne” dla postaw/manewrów, „wojmistrz” dla manewrów i „krótkodystansowe” dla broni. Starszy raport odnotował brak tych przypisań. |
| **Dwa błędne mapowania wymagań** | dane | `Pogromienie` (rangi 1–3) i `Napór Włóczniarza` (rangi 1–2) mają nadmiarowe `siła ≥ N` obok poprawnego wpisu — 5 rekordów do wyczyszczenia w `/admin/requirements`. |

Domknięte kontrole COMP-Q1 (typowanie) i COMP-Q2 (progi pokrycia) mają dowody w
[planie jakości](features-to-implement/developer-quality-followup-plan.md).
[Odbiór MongoDB 10.9](features-to-implement/developer-quality-followup-plan.md#native-mongodb-acceptance)
zamyka techniczną weryfikację COMP-Q3 oraz transakcji i odtwarzania COMP-Q6–Q7
w izolowanej replice testowej. Decyzje o treści pilotażu pozostają w tabeli.

## Trwałe decyzje

- [Silnik wymagań](src/domain/requirements/checkRequirement.ts) informuje MG,
  który może nadać wpis niezależnie od spełnienia warunku. Lista wymagań jest
  koniunkcją. „Siła Krytyka” jako wymaganie sprawdza posiadanie Atutu, a
  wartość bojowa krytyka jest osobną mechaniką.
- „Zastępuje X” to relacja wyświetlana osobno. Warunki dotyczące klasy, statusu,
  sceny, przeciwnika lub negacji mogą pozostać tekstem po decyzji właściciela
  zasad. Szczegóły mapowania i wyniki audytu zachowuje Fala 8.
- Siła w autorskich obrażeniach pozostaje decyzją autora. Podniesienie obrażeń
  przez Postawę, Stan lub Wzmocnienie autoruje się wprost na Obrażeniach. Zobacz
  [testy profilu wzmocnienia](src/domain/characters/buffs/__tests__/applyBuffProfile.test.ts).
- [Decyzje o kategoriach tagów](features-to-implement/tag-facets-plan.md)
  zachowują aliasy, płaski filtr i osobne osie pochodzenia.

## Zapisy wdrożeń

Pełny [zapis fal, pierwotnych planów i wykonanych kontroli](https://github.com/CedrusStudio/Cedrus.Compendium/blob/d72b0dd5d1bbb3e60e5412df480604d4e0c5ae88/ROADMAP.md)
zachowuje poprzednią roadmapę z odnośnikami i danymi z epoki. Wyniki z
2026-08-02 obejmują usunięcie legacy requirements we wszystkich pięciu
kolekcjach, wyczyszczenie legacy cost w zaklęciach i ujednolicenie sześciu
nazw relacji zastąpienia. W kodzie zakończono wtedy 8.10. Zapis Fali P0 jest
w [raporcie z 24 lipca](features-to-implement/done/priority-fixes-2026-07-24.md).

- [Fale 4–8](https://github.com/CedrusStudio/Cedrus.Compendium/blob/d72b0dd5d1bbb3e60e5412df480604d4e0c5ae88/ROADMAP.md#L187-L785)
  obejmują projekt prywatnej widoczności i migracje wymagań. Przy nowych zapisach
  danych obowiązuje [instrukcja skryptów](scripts/README.md#zasady).
- [Fala 9](features-to-implement/samodzielna-roadmapa.md) zachowuje rolę zakazów
  i żywych statystyk. [Fala 10](features-to-implement/tag-facets-plan.md) omawia
  kategorie. [Fale 11–12](https://github.com/CedrusStudio/Cedrus.Compendium/blob/d72b0dd5d1bbb3e60e5412df480604d4e0c5ae88/ROADMAP.md#L958-L1046)
  zachowują kryteria silnika postaw i filtrowania.
- [Kontekst postaci](features-to-implement/compendium-character-scope-plan.md)
  zachowuje decyzje i testy pierwszego wydania z 18 października: zapis
  czterech kategorii w transakcji, konflikt równoległego zapisu i filtr
  posiadania na dwunastu listach.
- [Próby mobilne 11.7](features-to-implement/mobile-audit.md#117-mobile-acceptance-follow-up)
  obejmują powrót z karty, błąd wyszukiwania, duży tekst, obsługę klawiaturą
  i ochronę przed powtórnym zapisem. Do odbioru na urządzeniach pozostają
  iOS Safari i Android Chrome. Próby językowe dotyczą wybranych ekranów.
- [Kontrole deweloperskie](docs/development.md#verification) prowadzą bieżącą
  weryfikację, a [testy E2E](e2e/README.md) prowadzą odbiór przeglądarkowy.
