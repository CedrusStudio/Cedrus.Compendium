# Roadmapa Poprawek i Usprawnień — Cedrus Compendium

<a id="co-realnie-zostało-stan-2026-08-02"></a>

## Otwarte prace

Tabela zbiera otwarte prace produktowe i brakujące potwierdzenia odbioru.
Kolejność realizacji ustala właściciel produktu.

### Wojownicy i Combat Lab

[Mapa weryfikacji W1–W18](docs/warrior-verification.md) prowadzi od zasad
i normalizacji opisów przez silnik po narzędzia projektanta. Szczegóły
zawierają [rejestr rozstrzygnięć](docs/warrior-rulings.md), [plan W11–W16](features-to-implement/warriors-w11-w16.md)
i [status Combat Lab](features-to-implement/combat-lab-STATUS.md).

[M14.0–M14.1](docs/combat-lab-m14.md) rozdzielają przyznanie premii do
Fortelu, jej użycie i wpływ na test. W lokalnym badaniu Skrytobójcy
Cios W Słaby Punkt pomaga przeciw zwykłemu Tarczownikowi. Przy
Niewrażliwości 2 same dodatkowe kości nie wystarczyły do eliminacji.
Właściciel przyjął osiem lokalnych przykładów. Skrytobójca zachowuje
Cios W Słaby Punkt I w cenie 7. Przed rozbudową Projektanta sprawdź
samodzielne przygotowanie porównania z innym zestawem.

[M13.0–M13.3](docs/combat-lab-m13.md) rozszerzają pojedynki o Fortel,
krwawienie oraz wybór kości i krytyków. [Porównania manewrów](docs/warrior-maneuver-study.md)
pokazują osobno wpływ profilu, wyboru strategii i działania reguły.
Właściciel przyjął dziewięć lokalnych przykładów M13. Zakres odbioru
i późniejsze kontrole techniczne opisuje [raport M13](docs/combat-lab-m13.md).

[M12.0–M12.5](docs/combat-lab-m12.md) obejmują odsyłacze do wyszukiwania
w pięciu katalogach z rangami, rozróżnienie zapisanych efektów i reguł Lab
oraz 27 rang w pojedynkach. Wszystkie 12 list Kompendium ma wspólny pasek
wyszukiwania i filtrów. Zapisane wcześniej walki zachowują własne reguły.

- Na kopii po M10 z 40 ręcznych rang po M12 pozostało 26 rang i 28 przypisań
  na 14 kartach. Z 22 przypisań rozpoznanych w M13 w 19 widać skutek.
  W pozostałych trzech Podrzynanie wymaga widmowej kości obrażeń,
  której brakuje na profilach. Zachowujemy te karty bez zmian.
- Do 9 przypisań strzeleckich wróć przy konkretnym problemie projektowym.
  Błyskawiczny Strzał wymaga ustalenia Inicjatywy. Kolejnych 5 przypisań
  Dualisty wymaga potwierdzenia profilu obu rąk. Pozostałe 14 przypisań
  można ocenić według użycia. Osobne 36 rang wykracza poza zwykły pojedynek.
- Właściciel przyjął sześć przykładów funkcjonalnych M12, układ
  [wyszukiwarki i filtrów](docs/catalog-search.md) oraz odstępy po rozwinięciu
  panelu. Testy techniczne obejmują 12 list, ponowienie pobierania strony
  i ocenę dodatkowych kości przez strategie obrony. Kod nie wymaga migracji.
- Zachowujemy ceny i skupiamy się na pojedynkach. Walka grupowa, ruch,
  zasięg i kalibracja spotkań pozostają odłożone.

[Próba profili wojowników](docs/warrior-profile-study.md) obejmuje 54 karty,
42 dodatkowe rangi w silniku, 2862 ustawienia pojedynków i 221 par w tej samej cenie.
W wybranych profilach każda karta ma przynajmniej jeden dostępny manewr.
Przed oceną konkretnego pojedynku sprawdź [wybór profilu](docs/warrior-profiles.md)
oraz to, czy jego manewry faktycznie są używane.

[Weryfikacja V1–V4](docs/warrior-validation.md) objęła 54 karty, 47
propozycji opisów i porównania w symulatorze. Zachowaj ceny. W jednym
zestawieniu przełączenie ataku przeciwnika na strzał zmieniło odsetek
zwycięstw przez eliminację o 67,09 p.p. [W18](docs/warrior-prices.md)
pokazuje też wpływ limitu rund. Potwierdź wybrane profile i warunki
zwycięstwa przed dalszą oceną cen.

Decyzje o migracjach i wdrożeniach opisuje [historia katalogu](#historia-katalogu-i-symulacji).

### Pozostałe prace produktowe

| Pozycja | Gdzie | Skala |
|---|---|---|
| **COMP-Q4 - Simulation lifecycle and result provenance** (PR #110 integrated; saved-list follow-up open) | [Quality follow-up](features-to-implement/developer-quality-followup-plan.md#comp-q4---simulation-lifecycle-and-result-provenance) | Worker cancellation, restart and saving a completed result passed browser checks. Review the existing Saved Runs tab, including open/replay/report and deletion states, separately from the runner checks. |
| **COMP-Q5 - Safe effect authoring** (PR #112 integrated; accessibility and content follow-up open) | [Quality follow-up](features-to-implement/developer-quality-followup-plan.md#comp-q5---safe-effect-authoring-and-shared-write-validation) | Effect-draft validation and the repaired save payload passed browser checks. Broader accessibility and semantic content review remain open. |
| **COMP-Q6 - Guarded content changes** | [Procedure](scripts/README.md#guarded-content-change-sets), [MongoDB evidence](features-to-implement/developer-quality-followup-plan.md#native-mongodb-acceptance) | Atomic changes, journal recovery and rollback passed with synthetic data. Corpus review and approval of the 13 pilot rows remain open. |
| **COMP-Q7 - Pilot rules and acceptance** | [Owner decisions](features-to-implement/data-quality-pilot-decisions.md) | W2 covers round timing and physical attack modifiers. Verify the proposed ranks against the source before applying any mappings. Group effects (D5) remain open. |
| **Mapowanie efektów Combat Lab** | [Triaż manewrów](features-to-implement/combat-lab-maneuver-analysis-plan.md#5-workflow-analizy-batchami-półautomat--człowiek), [zapis partii](scripts/README.md#guarded-content-change-sets), COMP-Q6 | [Local candidate, December 23, 2026](docs/catalog-qualification.md) has 58/993 enabled maneuver mappings, 59/217 stances and 8/30 states. The 47 separately recognized ranks and [42 further projections](docs/warrior-profile-study.md) and [four priority ranks](docs/warrior-priority.md) run in memory. Production approval remains open. |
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

## Historia katalogu i symulacji

[Stabilizacja S1–S4](docs/warrior-stabilization.md) objęła rozliczanie
ciosu, powtórki, profile i rozpoznawanie opisów. Wyniki opisują
[kwalifikacja katalogu](docs/catalog-qualification.md), [efekty atutów](docs/catalog-perk-effects.md),
[powiązania kart](docs/catalog-links.md) oraz [dane Dualisty i warianty
Zachowania Równowagi](docs/warrior-data.md). [Pierwotna kolejka 66 rang](docs/catalog-review.md)
poprzedzała wdrożenie [Nieuchwytności i Instynktownego Ataku](docs/warrior-priority.md)
oraz rozszerzenia M12.

[Etap M1](docs/catalog-m1.md) przywrócił w walkach cztery manewry
z siedmiu kart. [Etap M2](docs/catalog-m2.md) przygotował zestaw
77 paczek, poprawił dwie akcje i rozdzielił opis od metadanych w widoku.
[M2.1](docs/catalog-review.md#description-cleanup) usuwa 15 powtórzeń
limitu użycia i ostrzega o sprzecznościach podczas edycji. [Próba M3](docs/catalog-m3.md)
potwierdziła zastosowanie i cofnięcie zmian oraz odtworzenie lokalnej kopii.
[Lokalny odbiór M4](docs/catalog-m4.md#owner-review-of-the-corrected-pair)
zakończono po korektach 44 opisów, Inicjatywy i czterech reakcji.
Właściciel potwierdził też powtórki pojedynku i odtworzenie starszego
pliku Projektanta. [Przegląd M5](docs/catalog-m5.md)
objął pięć korekt akcji, weryfikację powiązań i kolejne odtworzenie
lokalnej kopii. [M6](docs/catalog-review.md#m6-wording-and-compatibility)
uściśla 30 opisów i wprowadza wspólną regułę dubletów na karcie i w `duel-23`.

- **[M7](docs/catalog-review.md#m7-migration-scope)** — ówczesny pakiet zachowywał 40
  historycznych odsyłaczy na 24 kartach i pomijał 19 odłożonych korekt.
  [Próba techniczna](docs/catalog-migration.md#m7-recovery-and-owner-review)
  objęła 1 939 zmian, ich cofnięcie, odtworzenie odrębnej kopii, karty,
  uprawnienia, pojedynki i powtórki. Właściciel [przyjął lokalny odbiór](docs/catalog-migration.md#local-owner-decision-on-december-25)
  po poprawie trzech opisów Akumulacji Postaw i widoków aplikacji.
  W chwili odbioru M7 karta i Lab obsługiwały jedną aktywną postawę.
  [Końcowy przegląd 76 partii](docs/catalog-migration.md#final-batch-review)
  objął też ponowną próbę odtworzenia. Po odbiorze zmieniło się 50 opisów.
  Te korekty trafiły do ponownego odbioru w M8.
- **[M8.1–M8.3](docs/catalog-review.md#m8-technical-review)** — właściciel przyjął
  50 opisów i odnowienie 4 dla Kłów Jadowych I–III. Narzędzia zachowują
  pierwotną postać pól przy wycofaniu, budują nowy pakiet i sprawdzają
  521 wpisów w silniku. Decyzje o treści, zastosowaniu i powiązaniach
  pozostają oddzielne od odbioru opisów.
- **M8.4 i M9** — po próbie na kopii i weryfikacji wdrożenia właściciel
  zatwierdził trzy zakresy. [Migrację M9](docs/catalog-migration.md)
  zamknięto 28 grudnia 2026 r.
- **[M10](docs/catalog-m10.md)** zamknięto 29 grudnia 2026 r. Wycofano
  40 martwych powiązań na 24 kartach i poprawiono 19 opisów.
- **[M11.0–M11.5](docs/combat-lab-bestiary.md)** obejmują wszystkie 19 rang
  z M10 w nowych pojedynkach. [M11.5](docs/combat-lab-bestiary.md#m115-two-stances)
  dodaje Przebłysk, Strzał Dysonansu i trzy rangi Perfekcji. Lab rozlicza
  do dwóch różnych postaw i niezależny stan. Zmiana dotyczy symulacji.
  [Weryfikacja M11.6](docs/combat-lab-bestiary.md#m116-verification) obejmuje
  22 rangi, w tym 11 bez przypisań do kart.

Właściciel przyjął lokalny odbiór M11.6. Zakres włączono do main w PR #153.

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
