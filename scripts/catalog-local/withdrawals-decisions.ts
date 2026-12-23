import type { Effect } from "@/domain/combat-lab/effects/Effect";

type ManualCategory = "model-gap" | "scope-excluded";
type Decision =
  | { category: ManualCategory; reason: string; description?: string }
  | { category: "supported"; reason: string; description: string; effects: Effect[] };

type ReviewedRank = { grade: number; sourceHash: string; decision: Decision };

const roundEnd = { type: "stat", mode: "self", duration: 1, roundEnd: true } as const;

function manual(category: ManualCategory, reason: string, description?: string): Decision
{
  return { category, reason, description };
}

function attackTradeOff(bonus: number, reduction: number): Decision
{
  return {
    category: "supported",
    reason: `Stary zapis wydzielał ${bonus} obrażeń i pomijał koszt ${reduction} redukcji. Premia należy do jednego ciosu wręcz. Koszt obniża własną łączną redukcję od deklaracji do końca rundy nawet przy chybieniu.`,
    description: `Dodaj ${bonus} ${bonus <= 4 ? "obrażenia" : "obrażeń"} do najbliższego ciosu wręcz w tej turze. Od deklaracji do końca rundy odejmij ${reduction} od swojej łącznej redukcji, także przy chybieniu.`,
    effects: [{ ...roundEnd, reductionBonus: -reduction }, { type: "roll", modifier: "meleeDamage", bonus }],
  };
}

function bloodInstinct(): Decision
{
  return {
    category: "supported",
    reason: "Stary zapis zachował +1 niewrażliwości, lecz kierował 1k8 w zdrowie przeciwnika. Rzut zasila własną pulę uników. Obie premie obowiązują od ataku, na który reagujesz, do końca rundy.",
    description: "W reakcji rzuć raz 1k8. Od bieżącego ataku do końca rundy dodaj 1 do swojej niewrażliwości i wynik rzutu do swojej puli uników.",
    effects: [{ ...roundEnd, immunity: 1, dodgeDieGrade: 4 }],
  };
}

function missingPreviousHit(): Decision
{
  return manual("model-gap", "Stare +1 jako osobne obrażenie odpowiada tylko wartości przy 4–7 obrażeniach w zdrowie. Do jednego ciosu dodaj po 1 za każde pełne 4 obrażenia w zdrowie w poprzednim ataku. Potrzebny jest wynik poprzedniego ataku po obronie i barierze, z zerem po chybieniu.");
}

function noDispel(bonus: number): Decision
{
  return manual("scope-excluded", `1k6+${bonus} rozlicza rozproszenie mocy. Stary zapis zadawał ten wynik jako zwykłe obrażenia. Wymaga odrębnego rozliczenia rozproszenia i wskazania mocy.`);
}

function coldRock(damage: number, resistance: number): Decision
{
  return manual("scope-excluded", `Zapis natychmiast zadawał ${damage} nieuchronnych obrażeń jednemu celowi i przyznawał ${resistance} odporności. Obrażenia należą się każdemu atakującemu w odległości do 3 kroków w odpowiedzi na jego atak. Zachowaj oba składniki do ręcznego rozliczenia.`);
}

function fireAura(damage: string): Decision
{
  return manual("scope-excluded", `Dodaj ${damage} do istniejącej aury ognia. Stary zapis tworzył obrażenia bez aury. Potrzebna jest aktywna aura z własnym przebiegiem i celami.`);
}

function packHowl(reduction: number): Decision
{
  const bonus = reduction ? `+1 odporności i +${reduction} redukcji` : "+1 odporności";
  const old = reduction ? ` Rozliczenie pomijało też +${reduction} redukcji.` : "";
  return manual("scope-excluded", `Przyznaj ${bonus} każdemu członkowi stada po deklaracji samca alfa. Stary zapis przyznawał tylko własną odporność.${old} Wymagane są skład stada i wspólny limit jednego użycia na rundę.`);
}

function rally(bonus: number): Decision
{
  return manual("scope-excluded", `Przez 3 tury sojusznicy otrzymują +${bonus} do obrażeń szarży i +${bonus} do inicjatywy. Stary zapis zadawał ${bonus} obrażeń przeciwnikowi. Potrzebne są sojusznicy, zdarzenie szarży i czas działania premii.`);
}

function vendetta(faces: number): Decision
{
  return manual("scope-excluded", `W jednym ciosie podmiot zemsty otrzymuje dodatkowe 2k${faces}w. Utratę 1k${faces} PW ponosi wykonujący. Stary zapis oba rzuty kierował w przeciwnika. Wymagane są oznaczenie podmiotu zemsty i osobny koszt PW wykonującego.`);
}

function reverseCritical(power: number): Decision
{
  return manual("model-gap", `Źródło zamienia krytyczne pudło w trafienie krytyczne i dodaje ${power} siły krytyka. Stary zapis miał wyłącznie +${power} siły krytyka. Silnik nie wykonuje zamiany wyniku i bez niej premia jest niepełna.`);
}

// Protect each decision against changed wording, legacy payload or catalog context.
const reviewed = new Map<string, readonly ReviewedRank[]>([
  ["Bariera Wampiryzmu", [
    { grade: 1, sourceHash: "ed7e128cbc7cced44fd99c90b305bd8bb3f1ee3d79905b95414897f763a0f9c7",
      decision: manual("scope-excluded", "Źródło dodaje 10 tymczasowych PW. Stary profil statyczny nie zasila bieżącej puli. Potrzebne jest utworzenie 10 pwT przy reakcji, osobne zużycie oraz rozliczenie ich końca zgodnie z regułą bariery.") },
  ]],
  ["Błyskawiczny Cios Barkiem", [
    { grade: 1, sourceHash: "bfd5d9dcd70a1916ace30ea7749991bd04b7897dcf301ee9cbd1360023a61040",
      decision: manual("model-gap", "Stare +1 było osobnym obrażeniem. Dodaj je do jednego ciosu, a wytrącenie z postawy rozlicz dopiero gdy ten sam cios odejmie co najmniej 10 PW. Brakuje powiązania z utratą zdrowia i przerwania postawy po trafieniu.") },
  ]],
  ["Brak Litości", [
    { grade: 1, sourceHash: "9379ea741ce04e31af9f09858448bc584a4045f02957163aa5086541c75b28fc",
      decision: missingPreviousHit() },
  ]],
  ["Braklitości", [
    { grade: 1, sourceHash: "6f215cbac96337109a8bb79ebb72ab39736d21f42ad7564152ced8c64c1483fe",
      decision: missingPreviousHit() },
  ]],
  ["Diabelska Egida", [
    { grade: 1, sourceHash: "921419e3746441d9aecf85a5b531e3cb6f87cf1cb43d4491e260740660958323",
      decision: manual("scope-excluded", "Reakcja kosztuje 10 esencji i dodaje 1 niewrażliwości wyłącznie przeciw jednemu atakowi. Zapisany buff nie sprawdza kosztu i może chronić przed kolejnym atakiem. Potrzebne są wspólna kontrola zapłaty i zużycie na tym ataku.") },
  ]],
  ["Dzika Furia", [
    { grade: 1, sourceHash: "9246c00f73ecf550d5e7278faefd6ccc70b17f88aee7e77c243d670f692a942c",
      decision: attackTradeOff(2, 1) },
    { grade: 2, sourceHash: "6c4a5093c94d332c6186352dd5d7008f9b85aed7e4a589c3ab01638cb4c1842b",
      decision: attackTradeOff(3, 1) },
    { grade: 3, sourceHash: "9e4d8a99aeeee9547a0082de8c2c4011f68277d7fc83971177be37ffa5927c55",
      decision: attackTradeOff(4, 2) },
  ]],
  ["Elastyczne Ścięgna", [
    { grade: 1, sourceHash: "1a21510377f8f431f01c2b68e69b73643442ff16e5ee8fed0adc45738a145735",
      decision: manual("model-gap", "Premia +1 niewrażliwości dotyczy jednego wybranego przeciwnika. Stary buff obejmował wszystkie źródła. Potrzebna jest deklaracja przeciwnika i sprawdzenie źródła przy odjęciu kości.") },
  ]],
  ["Grobowy Dotyk", [
    { grade: 1, sourceHash: "ca7b3129cc20ec333c9500ac5cb800b7b4dc69f8d4f60b81368c2e9d7a36ce74",
      decision: manual("model-gap", "Do jednego ciosu dodaj 1k6w obrażeń od zimna. Stary zapis zachowywał kość widmową, lecz tworzył osobne obrażenia. Dostępny dodatek do ciosu nie zachowuje widmowości kości i jej ochrony przed niewrażliwością.") },
    { grade: 2, sourceHash: "59a415e496afee6e0e83c1fd9dac06330f5244b369a69254e74e2e0ff903dd0c",
      decision: manual("model-gap", "Do jednego ciosu dodaj 1k8w obrażeń od zimna. Stary zapis zachowywał kość widmową, lecz tworzył osobne obrażenia. Dostępny dodatek do ciosu nie zachowuje widmowości kości i jej ochrony przed niewrażliwością.") },
  ]],
  ["Jager", [
    { grade: 1, sourceHash: "32ce4b23b063783a6db60ca8d3c3b6c821e97d9169d8fe6cec08dab194144363",
      decision: manual("model-gap", "Dodaj wybraną widmową kość do tego samego strzału. Kara do jego testu trafienia to ranga wybranej kości minus 2, np. 3 dla k10. Stary efekt wybierał k10 z przykładu i tworzył osobne obrażenia. Potrzebny jest wybór kości i kara przypisana tylko do testu trafienia.") },
    { grade: 2, sourceHash: "d51db030ed99db653ae42f8a743139ea11d60e0f2438e3826f6ce915b271a338",
      decision: manual("model-gap", "Wybierz jedną kość o maksymalnym rozmiarze k20 i dodaj ją do tego samego strzału. Kara do testu trafienia to połowa maksymalnej wartości wybranej kości, np. 5 dla k10. Stary zapis rozliczał przykład k10 i ograniczenie k20 jako dwa osobne obrażenia. Potrzebny jest wybór oraz kara wyłącznie do trafienia.") },
    { grade: 3, sourceHash: "6076918d064dcb9d51de65f0a97dcd4a0cd88881c4cf187fc70d9213ec6e20ae",
      decision: manual("model-gap", "Wybierz jedną kość o maksymalnym rozmiarze k30 i dodaj ją do tego samego strzału. Kara do testu trafienia to połowa maksymalnej wartości wybranej kości, np. 5 dla k10. Stary zapis rozliczał przykład k10 i ograniczenie k30 jako dwa osobne obrażenia. Potrzebny jest wybór oraz kara wyłącznie do trafienia.") },
  ]],
  ["Manifestacja Hir'er'deno", [
    { grade: 1, sourceHash: "bfca8ff36e3db4e364d83e802bf9e5a0947850eb486cc850d16bd116f6d319d6",
      decision: manual("scope-excluded", "Aura zadaje 1k6 nieuchronnych obrażeń wszystkim w promieniu 6 kroków. Stary zapis zachowywał kość i kategorię, ale zadawał obrażenia jednemu rywalowi bez aury. Wymagane są położenie, zakres aury i ustalenie jej uczestników.") },
  ]],
  ["Mocne Rozpostarcie Skrzydeł", [
    { grade: 1, sourceHash: "d52df4912408140ab12ec204ec9d99ca474740cc0cb0b5162b499c8735e5a4f9",
      decision: manual("model-gap",
        "Stary efekt zawierał +2 odporności i pomijał −1 do ustalonej inicjatywy do końca walki. Pojedynek potrzebuje zmiany aktualnego wyniku i przeliczenia kolejności od następnej rundy.",
        "Od użycia do końca bieżącej rundy dodaj 2 do swojej odporności. Odejmij 1 od swojej ustalonej inicjatywy do końca walki. Ustal nową kolejność od następnej rundy.") },
  ]],
  ["Ogon Przyssawek", [
    { grade: 1, sourceHash: "5d499b0181b9745af43e23bd6b10b05e3286e5618dfa687e1e7b296de330f64d",
      decision: manual("scope-excluded", "Ten opis wprost ustanawia atak z Precyzją 6 i 1k4 permanentnych obrażeń. Stary zapis zadawał 1k4 zwykłych obrażeń bez testu. Potrzebne są dedykowany test trafienia i trwałe obrażenia.") },
  ]],
  ["Opoka Zimna", [
    { grade: 1, sourceHash: "f3ce2b99f33a335a9c050db09afd70347ed31fe022072e17549584ba5dafb0d2",
      decision: coldRock(1, 2) },
    { grade: 2, sourceHash: "1fea22044fa635495b792d2683813b3e3bdfb1cc67f14657de576a8c2654ad44",
      decision: coldRock(2, 3) },
    { grade: 3, sourceHash: "1b6386b6a2bb2b1ae74355bb295a03311a5b50bf7651100e083eff1bac1c21ce",
      decision: coldRock(3, 4) },
  ]],
  ["Pomniejszy Cienisty Vortex", [
    { grade: 1, sourceHash: "2243da8520e7bf5ff62a525250910f003ebd0c05273d08334622e1aba95f8500",
      decision: manual("scope-excluded", "Zapis zachowywał 6k6w+18, ale pomijał test dystansowy +4, zasięg 15 kroków i wybór dwu rund zamiast jednej w zamian za +2 rangi kości. Potrzebne są oba czasy użycia i rozliczenie ataku po teście.") },
  ]],
  ["Posnuwanie", [
    { grade: 1, sourceHash: "d263d6ab7f0751f7660e44c3570297b742572ad7fd4335c42cc55d127e3783b5",
      decision: manual("model-gap", "Wynik jednego rzutu 1k4 zasila własną odporność od reakcji do końca rundy. Stary zapis ranił przeciwnika. Stat przyjmuje losowe parowanie lub unik, a w odporności tylko stałą wartość.") },
  ]],
  ["Potok Cienia", [
    { grade: 1, sourceHash: "a296f51af39e4ff811ac2f3d4442c152b99543fc62100ec46148bb2576978ab8",
      decision: manual("scope-excluded", "Wymagany jest test dystansowy +2 i wybór do 3 celów. Stary zapis zadawał 1k20w jednemu przeciwnikowi bez testu. Zachowaj widmowe 1k20w w rozliczeniu kwalifikowanych trafień.") },
  ]],
  ["Pozbawienie Magii", [
    { grade: 1, sourceHash: "de65f44fe20f880505cdf63bc91bf589314ac9f35b88e4b3a6600064dc87b569",
      decision: noDispel(4) },
    { grade: 2, sourceHash: "6d2db68e415c353318e15bf9d8f2801262049529a711279622e5545116a22763",
      decision: noDispel(5) },
  ]],
  ["Poznanie Wzorca", [
    { grade: 1, sourceHash: "a4db191f3c4f8f625528aa97ae49a95dc81796a894b57cb3850db060f11dc017",
      decision: manual("model-gap", "Zlicz tylko obrażenia w zdrowie od wybranego celu w bieżącej rundzie. W następnej rundzie dodaj przeciw niemu tyle punktów uniku, najwyżej do podwojenia puli. Stare +1 nie śledziło celu, utraty PW, limitu ani przesunięcia czasu.") },
  ]],
  ["Predykcja Drapieżnika", [
    { grade: 1, sourceHash: "1cc24b15397e4811452998d1f2bde28444ad30480889eeb73b6d994ab7d28326",
      decision: manual("model-gap", "Jeden rzut 1k8 zwiększa własną redukcję, podczas gdy stary efekt ranił przeciwnika. Bieżący model pozwala na stałą modyfikację łącznej redukcji. Brakuje kości w tej puli.") },
  ]],
  ["Raptowna Napaść", [
    { grade: 1, sourceHash: "4d350f415d1a0e13585616a2fc80c13aea744f561292dbe614b41977699c3bbd",
      decision: attackTradeOff(2, 2) },
    { grade: 2, sourceHash: "f109c0eef0c4e70bc51d37e99363e9783bc6febf5548ceaa0a3ce273e6013334",
      decision: attackTradeOff(3, 3) },
    { grade: 3, sourceHash: "54a507f17829d0ab607d95a1e6b853c938b974edaec052a621d1d1939e83613c",
      decision: attackTradeOff(4, 4) },
    { grade: 4, sourceHash: "1dcb7c608553715d0f2d7fd03b78ad82211631729d04479bf9a1edb9f9fea075",
      decision: attackTradeOff(5, 5) },
    { grade: 5, sourceHash: "0fa40f3a4a79f5514acd793f3bd054d89cdfacd55385fdf8bc7083ba1549f615",
      decision: attackTradeOff(6, 6) },
  ]],
  ["Raptowny Głód", [
    { grade: 1, sourceHash: "ade23d0375e661abd140740208f3f8e3e9580b3b73b7d590e8924e3113f5287f",
      decision: attackTradeOff(2, 2) },
    { grade: 2, sourceHash: "aab0260113003b32265e86aef25fabc6a46b571fa98058b1bb370e8d7946552b",
      decision: attackTradeOff(3, 2) },
    { grade: 3, sourceHash: "8f567cabd565ba1461157f04b247db6e859e187f84774cef9eb967383ee998e6",
      decision: attackTradeOff(4, 2) },
    { grade: 4, sourceHash: "dd2176fe9280c553d12e24e7ec00f77140756a9e36eaceb272de19e6e185675b",
      decision: attackTradeOff(5, 2) },
  ]],
  ["Rozdrapanie", [
    { grade: 1, sourceHash: "3bcdb3965088739b574ed751b7ea329880d8561dab851a492bea0dad220c98a5",
      decision: manual("model-gap", "Dodaj 2 do jednego ciosu za każdy punkt niewrażliwości wroga. Stary zapis zadawał stałe 2 jako osobne obrażenie. Scale z opponentImmunity odczytuje bazowy profil przy deklaracji, więc nie uwzględnia bieżącej niewrażliwości po reakcji.") },
  ]],
  ["Rozgorzenie", [
    { grade: 1, sourceHash: "09d4f9d8f292d803fe8b035641d270e2c43c1044fbc15921a1b66c26df0ca1c6",
      decision: fireAura("1k4") },
    { grade: 2, sourceHash: "3034f6e7c4b1fb41465fe8e2e2237ef98bcd8983b0f80b083c3b81486e2aada3",
      decision: fireAura("1k4+1") },
    { grade: 3, sourceHash: "9c52e47a2cd3df1a5d595e882fe40eefb568ecaba1d2c5ae2218adc17e578ca7",
      decision: fireAura("1k4+2") },
  ]],
  ["Stadne Wycie", [
    { grade: 1, sourceHash: "5e4536058b490308e9f2795ea1231b8740f8a1b8b9e1edc381c67bc262043567",
      decision: packHowl(0) },
    { grade: 2, sourceHash: "0330af9825f5f67f54e78745f8efc27441bc3a0e0e1bcb2da5bde966e817e1c8",
      decision: packHowl(1) },
    { grade: 3, sourceHash: "9fa5158fa37f187aea6649d1fd6111b659e4d1924f00733c3b78286f1f1e52cb",
      decision: packHowl(2) },
  ]],
  ["Strzał Hazardzisty", [
    { grade: 1, sourceHash: "57b92f954aadaaee6f88992fd017c7055b64ebced2c6bad6eaf49caff45f57b8",
      decision: manual("model-gap", "Dodaj 3 obrażenia do jednego trafionego strzału i zastosuj −1 wyłącznie w jego teście trafienia. Stary zapis wydzielał obrażenia i pomijał karę. Pole stat.precision zmienia cechę w pozostałych testach, a meleeDamage nie obsługuje strzału.") },
  ]],
  ["Szpon Cienia", [
    { grade: 1, sourceHash: "891bff687776eee5ff427845b781f639609684a2e90d0c00002419f6607d20a9",
      decision: manual("scope-excluded", "Test dystansowy +4 na 13 kroków. Po trafieniu 1k20w obrażeń blokowalnych. Stary zapis pomijał test i zasięg oraz oznaczał obrażenia jako zwyczajne. Ranga I ma właściwy czas pełnorundowy w metadanych.") },
    { grade: 2, sourceHash: "eea4785d1d3b11feaffcbecacee1e45b5134d0d644304aeb220ec9eaef32b8ac",
      decision: manual("scope-excluded", "Test dystansowy +5 na 15 kroków. Po trafieniu 2k20w obrażeń blokowalnych. Stary zapis pomijał test i zasięg oraz oznaczał obrażenia jako zwyczajne. Opis wymaga pełnej rundy, a metadane wskazują akcję standardową.") },
  ]],
  ["Wampirzy Instynkt", [
    { grade: 1, sourceHash: "87e5b95a752cb12581ae64101d8e4b6c0e80d331e6e06f84f204820a21b0ebad",
      decision: bloodInstinct() },
  ]],
  ["Wejrzenie w Duszę", [
    { grade: 1, sourceHash: "30b624dc023fc8339ed4d1f14b08cb9165ae0168eb13e7ca88b69da19f72a3a6",
      decision: manual("scope-excluded", "Źródło ustanawia atak dystansowy z Precyzją 12. Trafienie zadaje 3k6 śmiertelnych obrażeń. Stary efekt zachowywał śmiertelną kategorię, lecz pomijał test dystansowy i warunek trafienia.") },
  ]],
  ["Wezwanie Do Natarcia", [
    { grade: 1, sourceHash: "9151347df657bd820d3e7e694a5d49c32252ef085d40ef4b133a4517d5f4205a",
      decision: rally(1) },
    { grade: 2, sourceHash: "7be02752f0fed1e7b6a433d0e963fe4e7b09b903ee049a5bbb9127045cee8896",
      decision: rally(2) },
    { grade: 3, sourceHash: "3b0c6050f9fcf0144581fb674b1f04f75ee43e40fcf4bf349985ab9214ba88a0",
      decision: rally(3) },
  ]],
  ["Wężowy Ruch", [
    { grade: 1, sourceHash: "ef74ab5ec022b4e070ab3b2acc79c585c25c20e5907e1661bde70f157d53a527",
      decision: manual("model-gap",
        "Stary zapis zawierał tylko +1 siły krytyka. Obie premie muszą objąć kości obu broni w jednym fizycznym ataku. Obecny buff modyfikuje broń główną przez czas działania i nie zużywa się na jednym ataku.",
        "W jednym ataku fizycznym, do którego dołączasz ten manewr, zwiększ siłę krytyka i szansę krytyka o 1 na kościach obu broni.") },
  ]],
  ["Widmo Pożaru", [
    { grade: 1, sourceHash: "3f6e43535e7e9500d5487b6da55df59ccb6f55aa803b227db9b61563c2879016",
      decision: manual("scope-excluded", "Aura ognia gaśnie w bieżącej rundzie i zadaje dodatkowe 1k8w dopiero w następnej. Stary zapis natychmiast zadawał tę kość jednemu przeciwnikowi. Potrzebne są aktywna aura, jej wyciszenie i przyszłe wznowienie.") },
  ]],
  ["Wieczny Gniew", [
    { grade: 1, sourceHash: "00f403a0c5c17cf9f4d05fd1ad5abbeea2c1b835c5d7c495d3f558a70297b871",
      decision: vendetta(6) },
    { grade: 2, sourceHash: "454e6eb964d8228ab064db3218aaec9bd42052d56d6865f27d6574ba29a29a46",
      decision: vendetta(8) },
  ]],
  ["Wirujące Cienie", [
    { grade: 1, sourceHash: "bd69686b02aec02000dd74481055a2501620211b798e3242632000d037212bb2",
      decision: manual("model-gap", "Suma dwóch rzutów k4 zasila własną odporność przy reakcji. Stary efekt kierował 2k4 w zdrowie przeciwnika. Model nie przyjmuje kości do odporności. Rozliczenie powinno wykonać oba rzuty raz przy deklaracji.") },
  ]],
  ["Wyrównanie", [
    { grade: 2, sourceHash: "0ed21b796132b34483db69c4ef029f14cea90dde58243a638e161753fa657a91",
      decision: reverseCritical(1) },
    { grade: 3, sourceHash: "b617c067204e1348580b1b2cb5aea154034c68366002a30495180287f5ff36df",
      decision: reverseCritical(2) },
  ]],
]);

export function withdrawalDecision(name: string, grade: number): ReviewedRank | undefined
{
  return reviewed.get(name)?.find(entry => entry.grade === grade);
}
