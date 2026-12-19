# Plan: Rozbudowa systemu wzmocnień (Combat Lab)

Propozycja edytora wzmocnień na czas symulacji. Zakres i decyzję o wdrożeniu
prowadzi [roadmapa](../ROADMAP.md#otwarte-prace). Istniejący picker obsługuje
profile postaci i pojedyncze tymczasowe modyfikatory.

---

## 1. Realny stan

Combat Lab ma dziś **dwie** ścieżki wzmocnień (`builder/combatantSelection.ts` + `CombatantPicker.tsx`):

1. **Przełączanie profili postaci** — `activeBuffProfileIds` włącza/wyłącza istniejące `BuffProfile` postaci. To **ten sam** system co w Characters (te same profile), tylko wybór on/off.
2. **`createTempBuff`** — szybkie wzmocnienie ad-hoc na symulację, `TempBuffKind`: `damage / diceGrade / critPower / block / parry / dodge / protection / resistance / precision / reflex`. Wąski zestaw pól.

Snapshot (`toCombatantSnapshot`) przyjmuje `overrideActiveBuffProfileIds` **i** `extraBuffProfiles`, więc kanał wstrzykiwania profili **już istnieje** — brakuje tylko bogatszego kreatora po stronie UI.

---

## 2. Kluczowe ograniczenie: statystyki są PRE-BAKED

[Snapshot](../src/domain/combat-lab/engine/CombatantSnapshot.ts) nakłada
profile przed obliczeniem początkowych wartości ofensywy, obrony, HP i cech
testowych. Przechowuje też atrybuty i charakterystyki w `skills`. Test sporny
korzysta z [efektywnych umiejętności](../src/domain/combat-lab/engine/buffs.ts)
i aktywnych profili w chwili rzutu. Bonus do cechy może więc zmienić taki test.

W czasie walki nie ma ogólnego przeliczania pochodnych z karty. Sam wzrost siły
nie zastępuje efektu modyfikującego obrażenia. Przed wyborem drogi B sprawdź
osobno wpływ każdego pola na stan początkowy i na rozstrzygnięcie walki.

---

## 3. Trzy drogi

### Droga A — reużyć komponent edytora `BuffProfile` z Characters

Wstawić istniejący edytor profili (z zakładki Characters) do `CombatantPicker`. **Plusy:** spójny UX, pełny zestaw pól, zero nowego kodu edytora. **Minusy:** działanie części pól zależy od zastosowania i etapu walki (§2); trzeba je wyszarzyć/oznaczyć „nie wpływa na symulację".

### Droga B — rozbudować `createTempBuff` do pełnego, kategoryzowanego kreatora (REKOMENDACJA)

Rozszerzyć `TempBuffKind` i UI do wszystkich pól, które **realnie** wpływają na snapshot, pogrupowanych jak w Characters, z etykietą wpływu:
- **Ofensywa:** wszystkie komponenty broni (kości/rangi/bonus), krytyk (szansa i siła), obrażenia bezpośrednie/warunkowe.
- **Obrona:** wszystkie warstwy (blok/parowanie/unik/pancerz) + **odporność** + **niewrażliwość** (usuwanie kości!).
- **Zdrowie:** `maxHp`, `barrier`, przeżywalność/determinacja (`lethalHealth`/`lethalRounds`).
- **Statystyki testowe:** inicjatywa / precyzja / refleks.

**Plusy:** kreator pokazuje pola o potwierdzonym działaniu. Snapshot już przyjmuje wiele profili przez `extraBuffProfiles`. Dobór pól i możliwość zapisu pozostają propozycją. **Minusy:** własny UI (ale prosty, wzorzec `createTempBuff` już jest).

### Droga C — „prawdziwe" charakterystyki (FUTURE, duży zakres)

Przeliczać `offense`/`defense`/`maxHp` **ze statów** w czasie budowy snapshotu, wtedy buff charakterystyki miałby realny efekt. Wymaga wyciągnięcia **formuł pochodnych z karty postaci** do funkcji dzielonej z domeną combat-lab. Osobny, większy strumień — poza tym planem.

---

## 4. Rekomendacja

**Droga B** jako rdzeń: rozbudowany, kategoryzowany kreator tymczasowych profili z **jasną etykietą „wpływa na symulację"**, zapisywalny jako `BuffProfile` (kanał `extraBuffProfiles` już istnieje). Opcjonalnie **A** obok — przycisk „załaduj z profilu postaci" reużywający komponent z Characters do prepopulacji, z wyszarzeniem pól no-op. **C** świadomie odłożone (wymaga formuł karty).

Efekt uboczny: ten sam kreator posłuży edytorowi manewrów dla efektu `buff`/`debuff` („manewr nakłada taki buff") — patrz `combat-lab-maneuver-editor-plan.md` §5.

---

## 5. Etapy

1. **Inwentaryzacja pól `BuffProfile`** vs pola snapshotu, na które realnie działają `effective*` — mapa „pole → wpływa/no-op".
2. **Rozbudowa `createTempBuff` + `TempBuffKind`** o pełny zestaw pól z §3.B, pogrupowany.
3. **UI kreatora** w `CombatantPicker`: kategorie (Ofensywa / Obrona / Zdrowie / Statystyki), etykieta wpływu, podgląd w `CombatantStatsCard` (już pokazuje snapshot po buffach).
4. **Zapis/wczytanie profilu:** „zapisz jako profil postaci" + „załaduj z profilu" (droga A jako prepopulacja).
5. **(Future) Droga C:** przeliczanie pochodnych ze statów — osobny plan.

---

## 6. Otwarte pytania

1. **No-op pola** — wyszarzyć czy w ogóle ukryć w kontekście symulacji? (Rekomendacja: pokazać wyszarzone z tooltipem „pre-baked — wymaga przeliczania ze statów".)
2. **Zakres pól obrony** — czy odsłaniać `immunity` (usuwanie kości) i `resistance` osobno (mają różną semantykę: niewrażliwość = usuwa kości przed rzutem, odporność = odejmowana pierwsza)?
3. **Trwałość** — tymczasowy (tylko ten bieg) vs zapisany profil postaci (persystencja). Domyślnie tymczasowy; zapis na życzenie.
4. **Nakładanie wielu profili** — kolejność/kumulacja Δ przy kilku aktywnych profilach (dziś `effective*` sumuje) — potwierdzić, że suma jest pożądana, nie max.
