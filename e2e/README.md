# Testy interfejsu w przeglądarce

Po instalacji zależności pobierz przeglądarki testowe:

```powershell
node node_modules/playwright/cli.js install chromium webkit firefox
```

Zatrzymaj wcześniej lokalne `npm run dev`: testy uruchamiają własny serwer na **http://localhost:3101**, ale oba serwery deweloperskie używają katalogu `.next`. Uruchomienie testów nie przejmuje istniejącego procesu ani bazy aplikacji.

```powershell
npm run test:e2e:mobile     # Chromium: 320 i 390 px; także tablet/poziomo
npm run test:e2e            # desktop Chromium
npm run test:visual:mobile  # strony i ich zrzuty przy 390 px
npm run test:e2e:report     # przegląd ostatniego raportu HTML
```

Własny wybór projektów i przypadków:

```powershell
node scripts/run-e2e.mjs --project=webkit
node scripts/run-e2e.mjs --project=firefox --grep layout
node scripts/run-e2e.mjs --project=phone-320 --grep "mobile search"
```

`run-e2e.mjs` normalizuje PATH wyłącznie procesu testowego na Windows, aby długi PATH nie psuł uruchamiania i zamykania serwera. Jeśli samo `npm run …` zgłasza brak `node`/`next`, a PowerShell widzi Node, użyj bezpośrednio powyższego polecenia `node scripts/run-e2e.mjs`.

## Co jest sprawdzane

- Reprezentant każdej strony z `src/app`; nowa strona bez wpisu w zestawie powoduje błąd kontroli pokrycia.
- Szerokość dokumentu, błędy wykonania, zrzuty stron i zakładek; szerokie tabele/grafy/A4 muszą mieć własny obszar przewijania. Otwarte dialogi, panele i popovery muszą mieścić się także w wysokości ekranu.
- Karta i wszystkie formularze edycji, zachowanie wartości po resize, wybór postaci i przypisanie/odpięcie atutu, tworzenie z propozycji AI.
- Zapis danych postaci i odczyt po odświeżeniu; ponowienie po błędzie przypisania, zachowanie wyboru postaci i filtra „Tylko posiadane” po odświeżeniu. Dane testowe spełniają reguły tagów formularza (małe litery, bez spacji).
- Filtry z szybkimi tagami: na telefonie po przewinięciu nagłówek znika z widoku. Dodatkowo popover kategorii i akcja „tylko” bez hover.
- [Kontrola profili S2](warrior-s2.spec.ts) sprawdza wybór strzału, tarczy i ciężkiej zbroi oraz przeniesienie deklaracji do Projektanta. [Przewodnik](../docs/warrior-profiles.md) opisuje znaczenie ostrzeżeń.
- Wszystkie dostępne widoki Combat Lab. Test po nawigacji czeka na wbudowane pozycje i otwiera każdą wykrytą pozycję. Osobne scenariusze obejmują prawdziwy worker symulacji, zapis wyniku i raport, a także panel długich wymagań, bitwę i preset.
- Mobilny podgląd A4 oraz PDF bez paska narzędzi. PDF jest sprawdzany w Chromium.

API w przeglądarce jest w całości zastępowane kontrolowanymi odpowiedziami, również przy zapisie. Serwer otrzymuje osobny, nieosiągalny adres bazy `cedrus_mobile_layout_test`, aby jego prefetch też nie odczytywał bazy użytkownika. Testy nie wymagają MongoDB i nie potwierdzają rzeczywistej persystencji. Jej istniejące testy integracyjne pozostają osobnym zestawem. AI otrzymuje gotową propozycję; nie są wywoływane płatne modele. Obliczenia symulacji i replay wykonuje rzeczywisty kod aplikacji.

Instrukcja oddzielnych testów rzeczywistego MongoDB z `MEMBERSHIP_TEST_DATABASE_URL`: [plan kontekstu postaci](../features-to-implement/compendium-character-scope-plan.md). W ponownym przebiegu opisanym w [planie z 18 października 2026](../features-to-implement/mobile-friendly-app-plan.md) zaliczono 10 takich testów na tymczasowej bazie i usunięto użyty kontener.

## Wyniki i odbiór

`playwright-report/` zawiera raport HTML, a `test-results/` zrzuty, PDF i trace błędów. Kolejny przebieg zastępuje te katalogi; potrzebne obrazy należy wcześniej zachować. Są ignorowane przez Git. `test:visual:mobile` generuje obrazy do obejrzenia; nie jest porównaniem pikselowym z zatwierdzonym baseline'em.

Do kontroli produkcyjnej najpierw zbuduj aplikację, następnie:

```powershell
npm run build
$env:E2E_PRODUCTION = '1'
node scripts/run-e2e.mjs --project=phone-320 --project=desktop --project=webkit
Remove-Item Env:E2E_PRODUCTION
```

Workflow `Mobile UI` wykonuje kontrolę typów, build i testy na PR-ach oraz udostępnia artefakty przez 14 dni. Nie zastępuje oględzin obrazów ani sprawdzenia prawdziwej klawiatury, pasków przeglądarki i gestów na iOS/Androidzie. Dodatkowe warianty języka aplikacji wymagają osobnego uruchomienia z `NEXT_LANGUAGE`; zmiana locale samej przeglądarki nie zmienia etykiet aplikacji. Testy korzystają domyślnie z etykiet PL. Kontrola innych wariantów jest opisana poniżej.


## WebKit timing and diagnostics

The mobile job allows 30 minutes for installation, the build, three browser
profiles and the report upload. The analyzer tour and the W4, W14 and W15
journeys use Playwright's slow-test allowance on WebKit only. All other
scenarios retain the one-minute limit. Assertions keep their own deadlines.
WebKit failure traces keep DOM snapshots without a continuous high-resolution
screencast. Explicit screenshots and failure screenshots remain enabled.

The character save test checks the PUT and the visible success message.
It waits for that message to clear before reloading and reading the new name.
The original page can already be idle while the save callback is still about
to refresh the route. An immediate reload can interrupt that refresh in WebKit.
The test still reports every page error.

## Mobile navigation and locale checks

`mobile-journey.spec.ts` covers the search-to-card round trip, character changes
during a pending read, form validation and retry, keyboard focus, list error
recovery, 200% root text size, and navigation to the local A4 preview. The main
phone journeys use 320 × 568 and 390 × 844 CSS px. The shorter form viewport
and larger root font are layout checks. Use physical devices for keyboard,
browser chrome, gesture, and system print acceptance.

Run the localized character selector checks with a separate server process for
each language. `NEXT_LANGUAGE` must be set before starting development or
building for production. The same two public language settings are used in
the server and browser bundles. Changing browser locale alone leaves the
configured app language in place.

```powershell
$env:NEXT_LANGUAGE = 'fr-FR'
node scripts/run-e2e.mjs mobile-language.spec.ts --project=phone-320
Remove-Item Env:NEXT_LANGUAGE
```

The smoke check verifies the selector, search and card actions after hydration.
Use `pl-PL`, `de-DE` and `fr-FR` for translated labels. The existing
`en-US`, `it-IT` and `es-ES` variants return translation keys where no
dictionary exists. Some older labels are authored directly in Polish. The
remaining E2E cases assume the default `pl-PL`.

## Effect authoring acceptance

`effect-authoring.spec.ts` uses the same mocked API boundary. It checks that malformed or
schema-invalid plugin JSON blocks a stale save, focuses the JSON field, suppresses its
preview, and preserves the draft when a destructive type change is cancelled. A repaired
value must produce the exact expected request payload. Run this on desktop and a narrow
viewport:

```powershell
node scripts/run-e2e.mjs effect-authoring.spec.ts --project=desktop --project=phone-320
```

The phone-320, desktop and WebKit runs passed in PR #127. See the evidence under COMP-Q5 in the
[quality follow-up plan](../features-to-implement/developer-quality-followup-plan.md#comp-q5---safe-effect-authoring-and-shared-write-validation).
