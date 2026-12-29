import type { DuelRank } from "./duelRules";

// Match the published catalog wording, including its original spelling. Markers stay in the fight snapshot.
export const trickRuleNames = {
  cunningTurn: "Podstępny Zwrot",
  bleedingStrike: "Krwawiący Cios",
  falseFeint: "Fałszywy Zwód",
  throatCut: "Podrzynanie",
  assassinMove: "Ruch Skrytobójcy",
  deadlyPrecision: "Śmiartelna Precyzja",
  weakPoint: "Cios W Słaby Punkt",
  allIn: "Wszystko na Jedną Kartę",
  sixthSense: "Szósty Zmysł",
} as const;

export function isTrickRule(marker: unknown): marker is keyof typeof trickRuleNames
{
  return typeof marker === "string" && Object.hasOwn(trickRuleNames, marker);
}

export const trickRanks: readonly DuelRank[] = [
  ...[1, 2, 3].map((grade): DuelRank => ({
    rule: "cunningTurn", name: trickRuleNames.cunningTurn, grade, castTime: "Standardowa", cooldown: 4,
    tags: ["fortel"],
    structuredRequirements: [
      { kind: "ranked", group: "perks", targetKey: "Większy Fortel", value: grade + 2 },
    ],
    description: [
      "Wygrany test fortelu z fechtunkiem lub fortelem dodaje 3 fortelu w następnej turze.",
      "Wygrany test fortelu z fechtunkiem lub fortelem dodaje 4 fortelu w następnej turze.",
      "Wygrany test fortelu z fechtunkiem lub fortelem dodaje 5 fortelu w następnej turze.",
    ][grade - 1],
  })),
  ...[1, 2, 3].map((grade): DuelRank => ({
    rule: "bleedingStrike", name: trickRuleNames.bleedingStrike, grade, castTime: "Standardowa", cooldown: 4,
    tags: ["fortel", "ofensywa"],
    structuredRequirements: [
      { kind: "ranked", group: "perks", targetKey: "Większy Fortel", value: [3, 5, 7][grade - 1] },
    ],
    description: [
      "Test sporny fortelu z wytrwałością powoduje, że zadanie obrażeń tym atakiem w zdrowie przeciwnika skutkuje krwawieniem zadającym 1 śmiartelnych obrażeń na turę przez 1tura/ilość obrażeń zadanych w zdrowie przeciwnika (maks. 6 tur).",
      "Test sporny fortelu z wytrwałością powoduje, że zadanie obrażeń tym atakiem w zdrowie przeciwnika skutkuje krwawieniem zadającym 1 śmiartelnych obrażeń na turę przez 1tura/ilość obrażeń zadanych w zdrowie przeciwnika+2 (maks. 8 tur).",
      "Test sporny fortelu z wytrwałością powoduje, że zadanie obrażeń tym atakiem w zdrowie przeciwnika skutkuje krwawieniem zadającym 1 śmiartelnych obrażeń na turę przez 1tura/ilość obrażeń zadanych w zdrowie przeciwnika+4 (maks. 10 tur).",
    ][grade - 1],
  })),
  {
    rule: "falseFeint", name: trickRuleNames.falseFeint, grade: 1, castTime: "Natychmiastowa", cooldown: 0,
    tags: ["fortel", "defensywa"],
    structuredRequirements: [
      { kind: "ranked", group: "perks", targetKey: "Większy Fortel", value: 4 },
    ],
    description: "Test sporny fortelu z fortelem/fechtunku przeciwnika. Dodaje redukcję równą ilości wyrzuconych oczek na kości o randze równej 1 za każde oczko przewagi w teście.",
  },
  {
    rule: "throatCut", name: trickRuleNames.throatCut, grade: 1, castTime: "Standardowa", cooldown: 5,
    tags: ["ofensywa", "widmowy", "krytyk"],
    structuredRequirements: [
      { kind: "ranked", group: "characteristics", targetKey: "dexterity", value: 3 },
      { kind: "ranked", group: "equipment", targetKey: "weapon.krótkie", value: 1 },
    ],
    description: "Widmowa kość obrażeń zyskuje siłę i szansę krytyka jak kość broni.",
  },
  {
    rule: "assassinMove", name: trickRuleNames.assassinMove, grade: 1, castTime: "Standardowa", cooldown: 5,
    tags: ["ofensywa"],
    structuredRequirements: [
      { kind: "ranked", group: "perks", targetKey: "Większy Refleks", value: 4 },
      { kind: "ranked", group: "perks", targetKey: "Większy Fechtunek", value: 3 },
      { kind: "ranked", group: "perks", targetKey: "Większy Fortel", value: 5 },
    ],
    description: "Zamienia niewidmową kość obrażeń na kość broni.",
  },
  {
    rule: "deadlyPrecision", name: trickRuleNames.deadlyPrecision, grade: 1, castTime: "Standardowa", cooldown: 0,
    tags: ["fortel", "krytyk", "ofensywa"],
    structuredRequirements: [
      { kind: "ranked", group: "perks", targetKey: "Większy Fortel", value: 6 },
    ],
    description: "Test sporny fortelu +Zręczność z fortelem/fechtunkiem+siłą/zręcznością przeciwnika. Wygrany sprawia, że na ten atak siła krytyka zostaje zamieniona przez fortel.",
  },
  {
    rule: "weakPoint", name: trickRuleNames.weakPoint, grade: 1, castTime: "Standardowa", cooldown: 4,
    tags: ["samotny-oręż", "ofensywa", "widmowy", "fortel"],
    structuredRequirements: [
      { kind: "ranked", group: "perks", targetKey: "Większy Fortel", value: 5 },
    ],
    description: "Dodaj widmową kość obrażeń 1k4 za każdą redukcję kości wroga.",
  },
  ...[1, 2, 3].map((grade): DuelRank => ({
    rule: "allIn", name: trickRuleNames.allIn, grade, castTime: "Standardowa", cooldown: [4, 3, 3][grade - 1],
    tags: ["ofensywa", "krytyk", "fortel"],
    structuredRequirements: [
      { kind: "ranked", group: "perks", targetKey: "Większy Fortel", value: grade + 1 },
    ],
    description: [
      "Dodaj szansę krytyka+3 do siły krytyka. Ustawia szansę krytyka na 0.",
      "Dodaj szansę krytyka+5 do siły krytyka. Ustawia szansę krytyka na 0.",
      "Dodaj szansę krytyka+7 do siły krytyka. Ustawia szansę krytyka na 0.",
    ][grade - 1],
  })),
  {
    rule: "sixthSense", name: trickRuleNames.sixthSense, grade: 1, castTime: "Natychmiastowa", cooldown: 0,
    tags: ["defensywa", "zręczność"],
    structuredRequirements: [
      { kind: "ranked", group: "equipment", targetKey: "armor.lekka", value: 1 },
      { kind: "ranked", group: "maneuvers", targetKey: "Wyostrzenie Zmysłów", value: 2 },
      { kind: "ranked", group: "maneuvers", targetKey: "Świadomość Otoczenia", value: 2 },
    ],
    description: "Dodaj 1 kość do redukcji broni. Zwiększa o 2 rangi kość obrażeń przeciwnika.",
  },
];
