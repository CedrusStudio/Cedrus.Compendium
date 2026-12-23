type Model = "Stance" | "State";

const stanceReasons = new Map([
  ["Dłoń Mistrza", "Brak zmiany inicjatywy po użyciu techniki Harmonii."],
  ["Poczucie Siły", "Brak przyznawania odporności przy użyciu manewru ofensywnego."],
  ["Postawa Alcanlorów", "Brak osobnej utraty inicjatywy przy ataku i zmiany powtarzanej co turę."],
  ["Postawa Antymagiczna", "Odporność w modelu nie rozróżnia zaklęć i pozostałych źródeł."],
  ["Postawa Asary Lu'dean", "Brak premii do kontrmanewru i pamięci udanych testów z limitem."],
  ["Postawa Balansu", "Brak obniżania kosztu manewrów Harmonii i sprawdzania ich minimum."],
  ["Postawa Bastionu", "Brak pełnego połączenia utraty kości broni i połowienia obrażeń przechodzących w zdrowie."],
  ["Postawa Cienistego Assasyna", "Brak widmowej kości obrażeń zależnej od zasięgu krytyka i limitu rangi."],
  ["Postawa Dartona", "Efekt zmiany rangi obejmuje tylko broń główną. Opis nie ogranicza zmiany do tego pola."],
  ["Postawa Dastana Aore", "Brak narastającej tarczy z limitem, usuwania jej przy wyjściu i dziennego limitu wejść."],
  ["Postawa Diany", "Brak początkowej i narastającej zmiany inicjatywy oraz pełnej zmiany krytyków."],
  ["Postawa Dowódcy", "Brak sojuszników pod dowództwem i testów Woli przeciw strachowi w tej postawie."],
  ["Postawa Dusta Le'grief", "Brak aktywnej premii do obrony obniżającej siłę wyłącznie nadchodzących krytyków."],
  ["Postawa Fortyfikacji", "Brak warunku wejścia uzależnionego od dostępnej puli redukcji i wymiany tej puli na odporność."],
  ["Postawa Gerneta", "Brak odrębnej modyfikacji zasięgu kości obrażeń."],
  ["Postawa Góry", "Brak zmiany Harmonii i pełnego zastosowania modyfikatora zasięgu kości."],
  ["Postawa Iris", "Brak początkowej i powtarzającej się co turę zmiany inicjatywy."],
  ["Postawa Irrna El'drima", "Brak premii do Refleksu wyłącznie przeciw atakom dystansowym, ponad jego ograniczenie."],
  ["Postawa Kaname", "Brak początkowej i narastającej zmiany inicjatywy razem z premiami do Fechtunku i Fortelu."],
  ["Postawa Kontrfechtunku", "Brak obniżenia Fechtunku wyłącznie atakującym przeciwnikom."],
  ["Postawa Kunsztownego Szermierza", "Brak premii do redukcji po wygranym teście Fechtunku lub Fortelu, ograniczonej do ataku właściwego przeciwnika."],
  ["Postawa Lotosu", "Korekta krytyka obejmuje tylko broń główną i może wpływać na profil magiczny."],
  ["Postawa Medytacij", "Harmonia nie jest statystyką obsługiwaną przez silnik."],
  ["Postawa Mędrca", "Premia do Harmonii wymaga osobnego rozliczenia razem z premią Woli."],
  ["Postawa Miecznika", "Brak zmiany inicjatywy przy działającej postawie podczas pojedynku."],
  ["Postawa Nemesis", "Brak pełnego zakresu modyfikatorów krytyka. Opis nie precyzuje, które obrażenia zyskują premię."],
  ["Postawa Ochronna", "Brak biernej obrony obniżającej zasięg krytyka wyłącznie w atakach na posiadacza postawy."],
  ["Postawa Pelgarda", "Brak ustawiania zasięgu krytyka na podaną wartość i dokładania widmowej kości tylko do jego siły."],
  ["Postawa Profesty", "Brak dodawania wskazanej liczby widmowych kości o własnej randze podczas działania postawy."],
  ["Postawa Rlin", "Brak odrębnej zmiany zasięgu kości broni i trafienia krytycznego wszystkich kwalifikujących się kości."],
  ["Postawa Rozdarcia", "Brak pełnego zakresu modyfikatorów krytyka połączonych z karą redukcji."],
  ["Postawa Sokoła", "Brak serii wymaganych zwycięstw i dodatkowej kości przeciw jednemu przeciwnikowi."],
  ["Postawa Sztukmistrza", "Brak premiowania Charyzmy na czas całego pojedynku niezależnie od pozostawania w postawie."],
  ["Postawa Tura", "Efekt Siły zmienia statystykę. Brak premii wyłącznie do testów siłowych."],
  ["Postawa Tygrysa", "Korekta siły krytyka obejmuje tylko broń główną i może wpływać na profil magiczny."],
  ["Postawa Virtona Lenter", "Brak zmiany odnowienia według ułamkowego minimum. Zapis 1//N wymaga ustalenia interpretacji."],
  ["Postawa Węża", "Korekta zasięgu krytyka obejmuje tylko broń główną. Opis nie ogranicza zmiany do tego pola."],
  ["Postawa Widma", "Brak dodawania oddzielnej widmowej kości o własnej randze podczas działania postawy."],
  ["Postawa Wirtuoza", "Brak wyboru i zamiany istniejącej widmowej kości obrażeń na kość broni."],
  ["Postawa Wodza", "Brak sojuszników pod dowództwem i zmiany ich inicjatywy przy tej postawie."],
  ["Postawa Wsparcia", "Brak transferu określonej puli parowania lub blokowania do towarzysza."],
  ["Postawa Wyrafinowanego Szermierza", "Brak naliczania redukcji przeciw jednemu przeciwnikowi po testach, jej limitu i utraty po wytrąceniu."],
  ["Postawa Zondro", "Brak oddzielnej redukcji opisanej widmową kością. Typ oraz ranga kości wymagają ustalenia."],
  ["Postawa Zwojów", "Brak zmiany czasu odnawiania manewrów Harmonii według typu manewru."],
  ["Przez Gniew", "Brak trwałej dodatkowej kości broni i mnożnika wszystkich otrzymywanych obrażeń dla jednej postawy."],
  ["Stabilna Siła", "Brak biernego przerzutu kości broni przy wskazanych niskich wynikach."],
  ["Stalowy Adwokat", "Brak przyznawania odporności przy użyciu manewru defensywnego."],
  ["Styl Grupowy", "Brak wyboru wielu celów według liczby bazowych kości broni."],
  ["Ściana z tarcz", "Brak lewej i prawej osłony, unieruchomienia oraz specjalnej obrony przeciw ostrzałowi."],
  ["Zasłona", "Brak zerowania Refleksu, limitowanej premii z tarczy przeciw ostrzałowi i zmiany prędkości."],
]);

const stateReasons = new Map([
  ["Amok", "Brak skalowania bieżącej premii do obrażeń od brakujących własnych PŻ."],
  ["Nieustanna Nawałnica Ciosów", "Brak kolejnych testów Wytrwałości z narastającym ST i przyznawania kości broni po sukcesie."],
  ["Precyzja Wnętrza", "Brak odrębnej modyfikacji zasięgu kości broni."],
  ["Rezonująca Sztuka", "Korekta krytyków w modelu obejmuje tylko broń główną. Opis nie ogranicza zmiany do tego pola."],
  ["Stan Pojedynku", "Brak biernej utraty kości broni przez obie strony i zakazu manewrów związanych z unikami."],
  ["Szał Bitewny", "Brak przyznawania punktu PL razem z modyfikatorami stanu i zakazami defensywy."],
  ["Szarża", "Brak pełnej sekwencji szarży, premii do testu obalenia i jej związku z atakiem."],
  ["Szarża Saofie", "Brak pełnej sekwencji szarży, premii do testu obalenia i wariantu skoku."],
  ["Umysł Przedłużeniem Ostrza", "Brak wyboru dwóch różnych kości broni do przeciwnych zmian rangi."],
  ["Widmowa Walka", "Brak wymuszenia przerzutu wybranej kości przeciwnika z limitem jednego celu na turę."],
  ["Zewnętrzny Młot", "Brak zamiany typu uzbrojenia na obuchowy w ramach pojedynczego stanu."],
  ["Żądza Krwi", "Brak skalowania bieżącej premii do obrażeń od brakujących PŻ przeciwnika."],
]);

export function unsupportedMode(model: Model, name: string, grade: number): string | undefined
{
  if (model === "State") return stateReasons.get(name);
  if (grade === 1 && name === "Postawa Mędrca") return;
  return stanceReasons.get(name);
}

type Substitution = readonly [pattern: RegExp, replacement: string];
const revisedStances = new Map<string, Substitution>([
  ["Dłoń Mistrza", [/^Każda technika Harmonii dodaje (\d+) Inicjatywy\.?$/u, "Każda technika Harmonii daje +$1 do Inicjatywy."]],
  ["Poczucie Siły", [/^Przy użyciu manewru ofensywnego dodaje (\d+) odporności\.?$/u,
    "Przy użyciu manewru ofensywnego zyskujesz +$1 odporności."]],
  ["Postawa Alcanlorów", [/^Atakujący przeciwnik traci (\d+) inicjatywy\. Co turę zmniejsza incjatywę o (\d+)\.?$/u,
    "Atakujący przeciwnik traci $1 inicjatywy. Postawa co turę zmniejsza inicjatywę o $2."]],
  ["Postawa Antymagiczna", [/^Odporność na zaklęcia (\d+)\.?$/u, "Odporność na zaklęcia +$1."]],
  ["Postawa Asary Lu'dean", [/^Używając kontrmanewru dodajesz dodatkowe \+(\d+) do testu\. Po udanym teście przeciw manewrowi przeciwnika dostaje \+(\d+) do kolejnych testów manewrów przeciwnika \(max \+(\d+)\)\.?$/u,
    "Test przy użyciu kontrmanewru +$1. Udany test przeciw manewrowi przeciwnika daje +$2 do kolejnych testów manewrów przeciwnika, maksymalnie +$3."]],
  ["Postawa Balansu", [/^Zmniejsza koszt manewrów Harmonii o (\d+) \(min (\d+)\)\.?$/u,
    "Koszt manewrów Harmonii −$1, do minimum $2."]],
  ["Postawa Bastionu", [/^Odejmuje kość broni\. Redukuje połowę obrażeń zadanych w zdrowie\.?$/u,
    "Tracisz jedną kość broni. Zmniejsz o połowę obrażenia zadane w zdrowie."]],
  ["Postawa Cienistego Assasyna", [/^Dodaje widmową kość obrażeń o randze równej zasięgowi trafienia krytycznego maks\. k(\d+)\.?$/u,
    "Dodaj jedną widmową kość obrażeń o randze równej zasięgowi trafienia krytycznego, najwyżej 1k$1."]],
  ["Postawa Dartona", [/^Zwiększa o (\d+) rangę kości broni\.?$/u, "Ranga kości broni +$1."]],
  ["Postawa Dastana Aore", [/^Dodaje (\d+)hp tarczy co ture \(max (\d+)\)\. Wyjście z postawy anuluje bonus\. W tą postawę można wejść raz dziennie\.?$/u,
    "Co turę dodaj $1 PŻ tarczy, do maksimum $2. Wyjście z postawy usuwa premię. Możesz wejść w tę postawę raz dziennie."]],
  ["Postawa Dowódcy", [/^Dodaje (\d+) woli przeciw testom strachu wszystkim sojusznikom pod dowództwem\.?$/u,
    "Sojusznicy pod twoim dowództwem zyskują +$1 do Woli przeciw testom strachu."]],
  ["Postawa Dusta Le'grief", [/^Siła uderzeń krytycznych ataków wymierzonych w postać zmniejsza się o (\d+)\.?$/u,
    "Siła trafień krytycznych przeciwnika −$1, gdy atakuje postać."]],
  ["Postawa Fortyfikacji", [/^Nie można atakować, zamienia (\d+) redukcji na \1 odporności\. Nie może być użyta do odpoczynku\.?$/u,
    "Wejdź w postawę tylko wtedy, gdy masz co najmniej $1 dostępnych punktów redukcji. Zamień $1 redukcji na $1 odporności. Zakaz atakowania i odpoczynku."]],
  ["Postawa Gerneta", [/^Zwiększa o (\d+) zasięg kości obrażeń\.?$/u, "Zasięg kości obrażeń +$1."]],
  ["Postawa Góry", [/^Zwiększa o (\d+) zasięg kości\. Dodaje (\d+) do Harmonii\.?$/u, "Zasięg kości +$1. Harmonia +$2."]],
  ["Postawa Iris", [/^Zmniejsza inicjatywe o (\d+), co turę zwiększa inicjatywę o (\d+)\.?$/u,
    "Inicjatywa −$1. Co turę zwiększ inicjatywę o $2."]],
  ["Postawa Irrna El'drima", [/^Dodaje \+(\d+) do refleksu przeciw atakom dystansowym \[może wykroczyć poza ograniczenia refleksu\]\.?$/u,
    "Refleks +$1 przeciw atakom dystansowym. Premia może przekroczyć ograniczenie Refleksu."]],
  ["Postawa Kontrfechtunku", [/^Zmniejsza fechtunek o (\d+) podmiotowi oraz wszystkim atakującym przeciwnikom\.?$/u,
    "Fechtunek −$1 dla użytkownika postawy oraz wszystkich atakujących przeciwników."]],
  ["Postawa Kunsztownego Szermierza", [/^Za wygrany test fechtunku lub fortelu bonus (\d+) redukcji na następny atak względem przeciwnika który przegrał test\.?$/u,
    "Wygrany test Fechtunku lub Fortelu daje +$1 redukcji na następny atak względem przeciwnika, który przegrał test."]],
  ["Postawa Lotosu", [/^Zmniejsza zasięg fizycznego trafienia krytycznego o (\d+), a zwiększa siłę fizycznego uderzenia krytycznego o (\d+)\.?$/u,
    "Zasięg fizycznego trafienia krytycznego −$1. Siła fizycznego trafienia krytycznego +$2."]],
  ["Postawa Medytacij", [/^Dodaje (\d+) do Harmonii\.?$/u, "Harmonia +$1."]],
  ["Postawa Mędrca", [/^Dodaje (\d+) do Harmonii, Zwiększa wole o (\d+)\.?$/u, "Harmonia +$1. Wola +$2."]],
  ["Postawa Miecznika", [/^Dodaje (\d+) obrażeń, odejmuje (\d+) inicjatywy\.?$/u, "Obrażenia +$1. Inicjatywa −$2."]],
  ["Postawa Nemesis", [/^Dodaje dmg \+(\d+), zasięg trafień krytycznych \+(\d+), siły uderzenia krytycznego \+(\d+), redukcji \+(\d+)\.?$/u,
    "Obrażenia +$1. Zasięg trafienia krytycznego +$2. Siła trafienia krytycznego +$3. Redukcja +$4."]],
  ["Postawa Ochronna", [/^Zasięg trafień krytycznych ataków wymierzonych w postać zmniejsza się o (\d+)\.?$/u,
    "Zasięg trafień krytycznych przeciwnika −$1, gdy atakuje postać."]],
  ["Postawa Pelgarda", [/^Zmniejsza zasięg trafienia krytycznego do (\d+), dodaje do siły trafienia krytycznego widmową kość obrażeń 1k(\d+)\.?$/u,
    "Zmniejsz zasięg trafienia krytycznego do $1. Do siły trafienia krytycznego dodaj widmową kość obrażeń 1k$2."]],
  ["Postawa Profesty", [/^Dodaje (widmową kość|dwie widmowe kości|trzy widmowe kości) obrażeń k(\d+), odejmuje (\d+) punkt(?:y)? uniku i (\d+) punkt(?:y)? parowania\.?$/u,
    "Dodaj $1 obrażeń k$2. Uniki −$3. Parowanie −$4."]],
  ["Postawa Rlin", [/^Zwiększa o (\d+) zasięg kości broni, zwiększa zasięg trafienia krytycznego o (\d+)\.?$/u,
    "Zasięg kości broni +$1. Zasięg trafienia krytycznego +$2."]],
  ["Postawa Rozdarcia", [/^Zwiększa siłę fizycznego uderzenia krytycznego o (\d+), zwiększa zasięg trafienia krytycznego o (\d+), zmniejsza redukcji o (\d+)\.?$/u,
    "Siła fizycznego trafienia krytycznego +$1. Zasięg trafienia krytycznego +$2. Redukcja −$3."]],
  ["Postawa Sokoła", [/^Wygranie (czterech|trzech|czterech lub trzech)(?: z rzędu)? testów spornych fechtunku lub fortelu(?: z rzędu)? z wybranym przeciwnikiem powoduje zwiększenie ilości kości broni o 1 przeciwko temu przeciwnikowi\.?$/u,
    "Po wygraniu $1 testów spornych Fechtunku lub Fortelu z rzędu z wybranym przeciwnikiem zyskujesz przeciw niemu dodatkową kość broni."]],
  ["Postawa Sztukmistrza", [/^Dodaje (\d+) Cha na czas pojedynku odbiera (\d+) odporności i (\d+)dmg\.?$/u,
    "Charyzma +$1 na czas pojedynku. Odporność −$2. Obrażenia −$3."]],
  ["Postawa Tura", [/^Dodaje (\d+) do testów siłowych\.?$/u, "Testy siłowe +$1."]],
  ["Postawa Tygrysa", [/^Zwiększa siłę fizycznego uderzenia krytycznego o (\d+)\.?$/u, "Siła fizycznego trafienia krytycznego +$1."]],
  ["Postawa Virtona Lenter", [/^Czas odnowienia się manewrów zmniejszony o (\d+) ture \(minimum (1\/\/\d+) lub poprzednia wartość\)\.?$/u,
    "Czas odnowienia manewrów skraca się o $1 turę. Minimum $2 lub poprzednia wartość."]],
  ["Postawa Węża", [/^Zwiększa zasięg trafienia krytycznego o (\d+)\.?$/u, "Zasięg trafienia krytycznego +$1."]],
  ["Postawa Widma", [/^Odejmuje (\d+) obrażeń, dodaje widmową kość obrażeń 1\s*k(\d+)\.?$/u,
    "Obrażenia −$1. Dodaj widmową kość obrażeń 1k$2."]],
  ["Postawa Wirtuoza", [/^Zamienia istniejącą widmową kość obrażeń na kość broni (o randze o \d+ mniejszej|o tej samej randze)\.?$/u,
    "Zamień istniejącą widmową kość obrażeń na kość broni $1."]],
  ["Postawa Wodza", [/^Dodaje (\d+) inicjatywy wszystkim sojusznikom pod dowództwem\.?$/u,
    "Sojusznicy pod twoim dowództwem zyskują +$1 do Inicjatywy."]],
  ["Postawa Wsparcia", [/^Oddaje towarzyszowi do (\d+) parowania\/blokowania\.?$/u, "Przekaż towarzyszowi do $1 punktów parowania lub blokowania."]],
  ["Postawa Wyrafinowanego Szermierza", [/^Za każdy wygrany test fechtunku lub fortelu bonus (\d+) redukcji na stałe względem 1 przeciwnika który przegrał test \(bonus maksymalnie względem jednego\) maks\. (\d+) redukcji\. Wytrącenie z postawy usuwa postęp\.?$/u,
    "Każdy wygrany test Fechtunku lub Fortelu daje +$1 redukcji względem przeciwnika, który przegrał test. Premia jest stała, dotyczy najwyżej jednego przeciwnika i wynosi maksymalnie +$2. Wytrącenie z postawy usuwa postęp."]],
  ["Postawa Zondro", [/^Dodaje redukcję (jednej widmowej kości|dwóch widmowych kości)\.?$/u, "Zyskujesz redukcję $1."]],
  ["Postawa Zwojów", [/^Zmniejsza czas odnawiania manewrów Harmonii o (\d+)\.?$/u, "Czas odnowienia manewrów Harmonii −$1."]],
  ["Przez Gniew", [/^Dodaje kość broni, wszystkie obrażenia które zostaną zadane użytkownikowi postawy mnożone są razy 1[.,]5\.?$/u,
    "Dodaj jedną kość broni. Wszystkie obrażenia zadawane użytkownikowi postawy pomnóż przez 1,5."]],
  ["Stalowy Adwokat", [/^Przy użyciu manewru defensywnego dodatkowo odporność (\d+)\.?$/u,
    "Przy użyciu manewru defensywnego zyskujesz +$1 odporności."]],
  ["Styl Grupowy", [/^Możesz atakować 1cel\/bazową kość broni \(max (\d+)\)\. Nie można używać manewrów i innych postaw\.?$/u,
    "Możesz zaatakować po jednym celu za każdą bazową kość broni, maksymalnie $1 celów. Nie możesz używać manewrów ani innych postaw."]],
  ["Ściana z tarcz", [/^Dodaje \+(\d+) (blokowania|redukcji) jeśli ma się osłonę z prawej i lewej strony\. Dodaje \+(\d+) blokowania jeśli ma się osłonę tylko z jednej strony\. Unieruchamia\. Zeruje refleks przeciwko testom strzeleckim, ale podwaja premię z tarczy przeciwko testom strzeleckim\+1 za osłonę z każdej ze stron\.?$/u,
    "Osłona z obu stron daje +$1 $2. Osłona tylko z jednej strony daje +$3 blokowania. Postawa unieruchamia i zeruje Refleks przeciw testom strzeleckim. Przeciw tym testom podwaja premię z tarczy, z +1 za osłonę z każdej strony."]],
  ["Zasłona", [/^Blokowanie \+(\d+)\. Zeruje refleks przeciwko testom strzeleckim, ale podwaja premię z tarczy przeciwko testom strzeleckim max (\d+)\. Połowa prędkości poruszania\.?$/u,
    "Blokowanie +$1. Postawa zeruje Refleks przeciw testom strzeleckim i podwaja premię z tarczy przeciw tym testom, do maksimum $2. Prędkość ruchu spada o połowę."]],
]);

const revisedStates = new Map<string, Substitution>([
  ["Amok", [/^Za każde (\d+) brakującego HP dodajesz 1 dmg do obrażeń\. Uniemożliwia defensywne postawy i manewry\.?$/u,
    "Obrażenia +1 za każde $1 brakujących własnych PŻ. Zakaz postaw i manewrów defensywnych."]],
  ["Nieustanna Nawałnica Ciosów", [/^Testy fechtunku i fortelu -3\. Co turę test wytrwałości o ST = 10 \+ 2x\(ilość poprzednich testów\)\. Zdany powoduje dodanie kości broni\.?$/u,
    "Testy Fechtunku i Fortelu −3. Co turę wykonaj test Wytrwałości z ST 10 + 2 × liczba poprzednich testów. Sukces daje jedną kość broni."]],
  ["Precyzja Wnętrza", [/^Zwiększa o (\d+) zasięg kości broni\.?$/u, "Zasięg kości broni +$1."]],
  ["Rezonująca Sztuka", [/^\+(\d+) do szansy trafienia krytycznego, -(\d+) do obrażeń krytycznych\.?$/u,
    "Szansa trafienia krytycznego +$1. Obrażenia krytyczne −$2."]],
  ["Stan Pojedynku", [/^Odbiera kość broni walczącemu i przeciwnikowi\. Uniemożliwia użytkownikowi manewry związane z unikami\.?$/u,
    "Użytkownik i przeciwnik tracą po jednej kości broni. Użytkownik nie może stosować manewrów związanych z unikami."]],
  ["Szał Bitewny", [/^Zwiększa siłę i budowę o (\d+), zmniejsza redukcję o (\d+), \+(\d+) Wola, \+(\d+) PL\. Uniemożliwia defensywne postawy i manewry\.?$/u,
    "Siła +$1. Budowa +$1. Redukcja −$2. Wola +$3. PL +$4. Zakaz postaw i manewrów defensywnych."]],
  ["Umysł Przedłużeniem Ostrza", [/^Zwiększa o (\d+) rangę jednej kości broni i zmniejsza o (\d+) rangę innej kości broni\.?$/u,
    "Ranga jednej kości broni +$1. Ranga innej kości broni −$2."]],
  ["Widmowa Walka", [/^Możesz kazać przerzucić jednemu \(na turę\) przeciwnikowi wybraną kość broni lub obrażeń\.?$/u,
    "Raz na turę możesz nakazać jednemu przeciwnikowi przerzut wybranej kości broni lub obrażeń."]],
  ["Zewnętrzny Młot", [/^Zamienia obrażenia na obuchowe\. Dodaje \+(\d+) do obrażeń\.?$/u,
    "Zamień obrażenia na obuchowe. Obrażenia +$1."]],
  ["Żądza Krwi", [/^Za każde (\d+) brakującego HP wroga dodajesz 1 dmg do obrażeń\. Uniemożliwia defensywne postawy i manewry\.?$/u,
    "Obrażenia +1 za każde $1 brakujących PŻ przeciwnika. Zakaz postaw i manewrów defensywnych."]],
]);

const damageWord = (digits: string) => digits === "1" ? "obrażenie" : /^[234]$/u.test(digits) ? "obrażenia" : "obrażeń";

export function modeEditorial(model: Model, name: string, grade: number, description: string): string
{
  const text = description.normalize("NFC").trim().replace(/\s+/gu, " ");
  const substitution = (model === "Stance" ? revisedStances : revisedStates).get(name);
  const prepared = substitution ? text.replace(...substitution) : text;
  const normalized = prepared
    .replace(/(\d+)\s*dmg\b/giu, (_matched, digits: string) => digits + " " + damageWord(digits))
    .replace(/\bHP\b/gu, "PŻ")
    .replace(/(\d+)\s+k\s*(\d+)/gu, "$1k$2")
    .replace(/(\d+)\s+-\s+(\d+)/gu, "$1–$2")
    .replace(/(^|[\s(])-(\d)/gu, "$1−$2")
    .replace(/(?<!\p{L})(?:incjatywę|inicjatywe)(?!\p{L})/gu, "inicjatywę")
    .replace(/\bco ture\b/gu, "co turę")
    .replace(/\bjedną ture\b/gu, "jedną turę")
    .replace(/\btą postawę\b/gu, "tę postawę")
    .replace(/\bmax[.]? (?=\d)/gu, "maks. ")
    .replace(/(?<=[\p{Ll}\d]) (?=\.)/gu, "");
  if (model === "Stance" && name === "Stabilna Siła" &&
    ((grade === 1 && /^Przy 1 na kości broni przerzut kości\.?$/u.test(normalized)) ||
     (grade > 1 && grade <= 3 && new RegExp("^Przy 1–" + grade + " na kości broni przerzut kości\\.?$", "u").test(normalized))))
    return grade === 1 ? "Przy wyniku 1 przerzuć kość broni." : "Przy wyniku 1–" + grade + " przerzuć kość broni.";
  return /[.?!]$/u.test(normalized) ? normalized : normalized + ".";
}
