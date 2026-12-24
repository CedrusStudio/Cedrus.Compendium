import type { Requirement } from "@/domain/requirements/Requirement";
import { profileRuleNames, type ProfileRule } from "./profileRules";
import type { WarriorManeuverReview } from "./warriorManeuvers";

/** Preserve both the source text and the previous editorial pass. Only exact reviewed
 * rank, cost, tags and learning conditions can acquire a marker on a new snapshot. */
function family(
  rule: ProfileRule, tags: string[], cooldowns: number[],
  text: (grade: number) => [original: string, editorial: string, proposal: string, previousProposal?: string],
  requirements: (grade: number) => Requirement[] = () => [],
): WarriorManeuverReview[]
{
  return cooldowns.map((cooldown, index) => {
    const grade = index + 1;
    const [original, editorial, proposal, previousProposal] = text(grade);
    return {
      name: profileRuleNames[rule], rule, grade, cooldown, tags, original, editorial, proposal, previousProposal,
      castTime: rule === "powerParry" || rule === "awareness" || rule === "elusiveness" ? "Natychmiastowa" : "Standardowa",
      structuredRequirements: requirements(grade),
    };
  });
}

function precision(value: number): Requirement[]
{
  return [{ kind: "ranked", group: "perks", targetKey: "Większa Precyzja", value }];
}

function strength(value: number): Requirement[]
{
  return [{ kind: "ranked", group: "characteristics", targetKey: "strength", value }];
}

const choice = "Przed rzutem obrońca wybiera";
const fallback = "Remis lub przegrana pozostawia zwykły cios.";
const weapons = "Dotyczy kości obu broni, także widmowych, bez kości obrażeń.";

// Preserve the reviewed M3 input separately from the shorter player-facing text.
function shot(effect: string, scope: "critical" | "hit" | "test"): [string, string]
{
  const current = scope === "hit" ? "Po trafieniu strzałem" : "Przy strzale";
  const previous = "W tym jednym fizycznym strzale" + (scope === "hit" ? " po trafieniu" : "");
  return [`${current} ${effect}`, `${previous} ${effect}${scope === "critical" ? " " + weapons : ""}`];
}

const ranks = (grade: number) => grade === 1 ? "rangę" : "rangi";
const signed = (n: number) => n > 0 ? "+" + n : n < 0 ? String(n) : "";

const instinctiveAttackText = (grade: number) => "Wybierz kość broni lub obrażeń. Stawiasz daną kość na wartości równej randze kości"
  + (grade > 1 ? "+" + (grade - 1) : "") + ". Tą kością nie można zadać obrażeń krytycznych.";

function instinctiveChoice(grade: number): [string, string]
{
  const outcome = "."
    + " Zamiast rzutu ustaw wynik równy randze kości" + (grade > 1 ? " + " + (grade - 1) : "")
    + ", najwyżej do maksymalnej liczby oczek. Wynik tej kości nie daje krytyka ani dubletu i nie podlega przerzutowi.";
  return [
    "Przed rzutem wybierz jedną kość broni lub obrażeń" + outcome,
    "W jednym ataku fizycznym po Niewrażliwości i przed rzutem wybierz jedną kość broni lub obrażeń, także dodatkową lub widmową" + outcome,
  ];
}

export const priorityRanks: readonly WarriorManeuverReview[] = [
  ...family("elusiveness", ["defensywa", "zręczność"], [0], () => [
    "Dodaje modyfikator ze zręczności do uników na 3 tury.",
    "Dodaj modyfikator ze zręczności do uników na 3 tury.",
    "Raz na walkę zareaguj na atak objęty unikiem. Dodaj aktualną Zręczność z premią, bez modyfikatora testowego, do puli uników. Premia działa od tego ataku do końca trzeciej własnej tury, licząc trwającą własną turę.",
  ], () => [
    { kind: "ranked", group: "perks", targetKey: "Większy Refleks", value: 5 },
    { kind: "ranked", group: "equipment", targetKey: "armor.lekka", value: 1 },
  ]),
  ...family("instinctiveAttack", ["ofensywa", "fechtunek"], [4, 4, 4], grade => [
    instinctiveAttackText(grade),
    instinctiveAttackText(grade),
    ...instinctiveChoice(grade),
  ], grade => [
    ...(grade > 1 ? [{ kind: "ranked", group: "maneuvers", targetKey: "Pewny Cios", value: 1 } as const] : []),
    { kind: "ranked", group: "perks", targetKey: "Większy Fechtunek", value: grade + 1 },
  ]),
];

export const profileRanks: readonly WarriorManeuverReview[] = [
  ...family("aimedShot", ["kusze", "łuki", "dystans", "ofensywa", "krytyk"], [4, 4], g => [
    `Dodaje +${g} do zasięgu trafienia krytycznego.`,
    `Dodaj +${g} do zasięgu trafienia krytycznego.`,
    ...shot(`zwiększ zasięg krytyka o ${g}.`, "critical"),
  ], g => precision(g + 3)),
  ...family("awareness", ["defensywa", "zręczność"], [7, 5, 3], () => [
    "Dodaje 1 kość redukcji.",
    "Dodaj 1 kość redukcji.",
    "Od ataku wywołującego reakcję do końca rundy dodaj 1 Niewrażliwości.",
  ], g => [
    { kind: "ranked", group: "characteristics", targetKey: "dexterity", value: g + 1 },
    { kind: "ranked", group: "equipment", targetKey: "armor.lekka", value: 1 },
  ]),
  ...family("barrage", ["walka-wręcz", "ofensywa"], [0, 0, 0], g => [
    `Test sporny Walki Wręcz${signed(g - 3)} vs walka wręcz/fortel/siła. Wygrany powoduje dodanie 1 kości broni.`,
    `Test sporny Walki Wręcz${signed(g - 3)} kontra walka wręcz/fortel/siła. Wygrany powoduje dodanie 1 kości broni.`,
    `Przy ciosie w zwarciu wykonaj test Walki Wręcz${signed(g - 3)}. ${choice} Walkę Wręcz, Fortel lub Siłę. Po wygranej dodaj jedną kość broni do tego ciosu przed Niewrażliwością. ${fallback}`,
  ]),
  ...family("criticalArrow", ["kusze", "łuki", "dystans", "krytyk", "ofensywa"], [5, 5, 5], g => [
    `Dodaje +${g} do siły krytyka.`,
    `Dodaj +${g} do siły krytyka.`,
    ...shot(`zwiększ siłę krytyka o ${g}.`, "critical"),
  ], g => precision(g + 2)),
  ...family("excellentShot", ["kusze", "łuki", "dystans", "ofensywa"], [5], () => [
    "Zwiększa o 1 rangę kości w teście precyzji.",
    "Zwiększ o 1 rangę kości w teście precyzji.",
    ...shot(`zwiększ rangę kości testu Precyzji o 1.`, "test"),
  ], () => precision(6)),
  ...family("furiousCharge", ["walka-wręcz", "siła", "ofensywa"], [4, 4, 4], g => [
    `Test sporny siły${signed(g - 2)} vs zręczność/siła. Wygrany powoduje dorzucenie dodatkowej kości broni i usuniecie jednej z najgorszym wynikiem.`,
    `Test sporny siły${signed(g - 2)} kontra Zręczność/siła. Wygrany powoduje dorzucenie dodatkowej kości broni i usuniecie jednej z najgorszym wynikiem.`,
    `Przy ciosie w zwarciu wykonaj test Siły${signed(g - 2)}. ${choice} Zręczność lub Siłę. Po wygranej dodaj kość wybranej broni przed Niewrażliwością. Odrzuć najniższy wynik z pozostałych kości tej broni wraz z jego premią i krytykiem. ${fallback}`,
  ]),
  ...family("hawkStrike", ["dwuręczny", "fechtunek", "ofensywa"], [0], () => [
    "Dodaje bazowy fechtunek do obrażeń.",
    "Dodaj bazowy fechtunek do obrażeń.",
    "Raz na walkę dodaj bazowy Fechtunek bez premii do obrażeń jednego ciosu wręcz.",
  ], () => [{ kind: "ranked", group: "perks", targetKey: "Większy Fechtunek", value: 5 }]),
  ...family("heavyBlow", ["walka-wręcz", "siła", "ofensywa"], [6, 6, 6], g => [
    `Test sporny siły${signed(g - 2)} vs siła/fortel-2. Za każde 2 oczka przewagi dodaje 3 obrażenia.`,
    `Test sporny siły${signed(g - 2)} kontra siła/fortel-2. Za każde 2 oczka przewagi dodaje 3 obrażenia.`,
    `Przy ciosie w zwarciu wykonaj test Siły${signed(g - 2)}. ${choice} Siłę lub Fortel. Od obu możliwych testów obrony odejmij 2. Za każde pełne 2 punkty przewagi dodaj 3 obrażenia do tego ciosu. ${fallback}`,
  ]),
  ...family("longDraw", ["łuki", "dystans", "zręczność", "ofensywa"], [6], () => [
    "Dodaje obrażenia równe połowie zręczności do obrażeń.",
    "Dodaj obrażenia równe połowie zręczności do obrażeń.",
    "Po trafieniu strzałem dodaj do obrażeń połowę Zręczności zaokrągloną w dół.",
    "W tym jednym fizycznym strzale po trafieniu dodaj do obrażeń połowę Zręczności z premią, bez modyfikatora testowego. Zaokrąglij w dół bez minimum.",
  ], () => precision(5)),
  ...family("piercingShot", ["kusze", "łuki", "dystans", "ofensywa"], [5, 5, 5], g => [
    `Dodajesz 1 dmg za każdy oczko przewagi w teście ataku dystansowego (max +${3 * g}).`,
    `Dodaj 1 obrażenie za każdy oczko przewagi w teście ataku dystansowego (maks. +${3 * g}).`,
    ...shot(`dodaj 1 obrażenie za każdy punkt powyżej końcowego ST. Maksymalna premia wynosi ${3 * g}.`, "hit"),
  ], g => precision(g + 3)),
  ...family("powerParry", ["dwuręczny", "siła", "defensywa"], [0], () => [
    "Dodaje modyfikator z siły do redukcji.",
    "Dodaj modyfikator z siły do redukcji.",
    "Raz na walkę w reakcji na atak objęty redukcją dodaj dodatnią Siłę z premią bez modyfikatora testowego do puli redukcji ogólnej od tego ataku do końca rundy.",
  ], () => strength(4)),
  ...family("preciseShot", ["kusze", "łuki", "dystans", "ofensywa"], [5], () => [
    "Dodaje +1 do precyzji.",
    "Dodaj +1 do precyzji.",
    ...shot(`dodaj +1 do testu trafienia z Precyzji.`, "test"),
  ], () => precision(4)),
  ...family("pressureBlow", ["ofensywa", "wytrwałość"], [6], () => [
    "Dodaje obrażenia równe Wytrwałości, ale odejmuje połowę tej redukcji (zaokrąglone w górę).",
    "Dodaj obrażenia równe Wytrwałości, ale odejmuje połowę tej redukcji (zaokrąglone w górę).",
    "Dodaj Wytrwałość do obrażeń ciosu wręcz. Od deklaracji do końca rundy zmniejsz własną łączną redukcję o połowę Wytrwałości zaokrągloną w górę, nawet przy chybieniu.",
    "Dodaj Wytrwałość z premią bez modyfikatora testowego do obrażeń jednego ciosu wręcz. Od deklaracji do końca rundy odejmij połowę tej kwoty zaokrągloną w górę od własnej łącznej redukcji, nawet przy chybieniu.",
  ], () => [{ kind: "ranked", group: "maneuvers", targetKey: "Odwet", value: 3 }]),
  ...family("professionalStrike", ["walka-wręcz", "ofensywa"], [4, 4, 4], g => [
    `Zwiększa o ${g} ${ranks(g)} kości broni walki wręcz.`,
    `Zwiększ o ${g} ${ranks(g)} kości broni walki wręcz.`,
    `Przy ciosie bez broni zwiększ rangę kości pięści o ${g}.`,
    `Przy jednym ciosie bez broni zwiększ rangę wszystkich kości pięści o ${g}.`,
  ]),
  ...family("rawStrength", ["dwuręczny", "siła", "ofensywa", "defensywa"], [0], () => [
    "Dodaje 1/3 mod siły do obrażeń i redukcji.",
    "Dodaj 1/3 mod siły do obrażeń i redukcji.",
    "Raz na walkę oblicz jedną trzecią Siły z premią, bez modyfikatora testowego. Zaokrąglij w dół bez minimum. Dodaj wynik do obrażeń jednego ciosu wręcz i do własnej puli redukcji od deklaracji do końca rundy.",
  ], () => strength(6)),
  ...family("scatterShot", ["kusze", "łuki", "dystans", "ofensywa"], [5], () => [
    "Zwiększa rangę ataku dystansowego o 2, ale zmniejsza precyzję o 2.",
    "Zwiększ rangę ataku dystansowego o 2, ale zmniejsza precyzję o 2.",
    ...shot(`zwiększ rangę kości testu Precyzji o 2 i odejmij 2 od wyniku testu.`, "test"),
  ], () => precision(4)),
  ...family("seasonedArcher", ["kusze", "dystans", "ofensywa", "krytyk"], [5, 4, 4, 4], g => [
    `Dodaje +${g >= 3 ? 2 : 1} siły krytyka i +${g === 4 ? 2 : 1} szansy krytyka.`,
    `Siła krytyka +${g >= 3 ? 2 : 1}. Szansa krytyka +${g === 4 ? 2 : 1}.`,
    ...shot(`zwiększ siłę krytyka o ${g >= 3 ? 2 : 1} i jego zasięg o ${g === 4 ? 2 : 1}.`, "critical"),
  ], g => precision(2 * g + 1)),
  ...family("shatter", ["ofensywa", "dwuręczny", "siła"], [4, 4, 4], g => [
    `Test siły${signed(g - 3)} vs siła/zręczność. Dodaje 1 obrażenie za każde oczko przewagi.`,
    `Test siły${signed(g - 3)} kontra siła/Zręczność. Dodaje 1 obrażenie za każde oczko przewagi.`,
    `Przy ciosie w zwarciu wykonaj test Siły${signed(g - 3)}. ${choice} Siłę lub Zręczność. Po wygranej dodaj całą przewagę do obrażeń tego ciosu. ${fallback}`,
  ], g => strength(g + 3)),
  ...family("splitStrike", ["ofensywa", "dwuręczny"], [6, 5, 4], g => [
    `Zwiększa o ${g} rangę kości broni.`,
    `Zwiększ o ${g} rangę kości broni.`,
    `W zwarciu zwiększ rangę kości broni o ${g}.`,
    `W jednym ciosie wręcz zwiększ o ${g} rangę wszystkich kości broni. ${weapons}`,
  ]),
  ...family("veteranShot", ["kusze", "łuki", "dystans", "ofensywa", "krytyk"], [0], () => [
    "Zwiększa rangę kości broni i zasięg trafienia krytycznego o 1.",
    "Zwiększ rangę kości broni i zasięg trafienia krytycznego o 1.",
    ...shot(`zwiększ rangę kości broni i zasięg krytyka o 1.`, "critical"),
  ], () => [{ kind: "ranked", group: "maneuvers", targetKey: "Krytyczna Strzała", value: 2 }]),
];
