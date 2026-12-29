import type { ManeuverDefinition } from "../effects/ManeuverDefinition";
import { hasReviewedRequirements, normalizeDescription, omitWarriorManeuver, type WarriorManeuverReview } from "./warriorManeuvers";
import { trickRanks, trickRuleNames } from "./trickRules";

export const duelRuleNames = {
  ...trickRuleNames,
  rogueAttack: "Atak Szubrawcy",
  moneyChanger: "Czinkciarz",
  lowKick: "Niski Kopniak",
  killingArt: "Sztuka Zabijania",
  nimbleFeint: "Zwinny Zwod",
  survivalInstinct: "Instynkt Przetrwania",
  strikeDeflection: "Zbicie Ciosu",
  antiZeal: "Antyzapał",
  jager: "Jager",
  serialShot: "Seryjny Strzał",
  sensibleShot: "Rozsądny Strzał",
  masterShot: "Mistrzowski Strzał",
  rogueGrip: "Chwyt Szelmy",
  fencerDuel: "Rozprawa Fechmistrza",
  guardBreak: "Przełamanie Gardy",
} as const;

export type DuelRule = keyof typeof duelRuleNames;
export const duelRules = Object.keys(duelRuleNames) as DuelRule[];

export function isDuelRule(value: unknown): value is DuelRule
{
  return typeof value === "string" && Object.hasOwn(duelRuleNames, value);
}

export type DuelRank = Pick<WarriorManeuverReview, "grade" | "castTime" | "cooldown" | "structuredRequirements"> & {
  rule: DuelRule;
  name: string;
  tags: readonly string[];
  description: string;
  historicalReason?: string;
};

// The only older editorial hold superseded here is the exact reviewed Jager entry.
export const duelRanks: readonly DuelRank[] = [
  ...trickRanks,
  ...[1, 2, 3].map((grade): DuelRank => ({
    rule: "rogueAttack", name: duelRuleNames.rogueAttack, grade, castTime: "Standardowa", cooldown: 5,
    tags: ["walka-wręcz", "fortel", "widmowy", "ofensywa"],
    description: [
      "Test sporny walki wręcz+fortelu kontra walka wręcz+fortel/walka wręcz+siła. Zadaje 1k4w obrażeń. Tylko przeciw walce wręcz.",
      "Test sporny walki wręcz+fortelu kontra walka wręcz+fortel/walka wręcz+siła. Zadaje 1k6w obrażeń. Tylko przeciw walce wręcz.",
      "Test sporny walki wręcz+fortelu kontra walka wręcz+fortel/walka wręcz+siła. Zadaje 1k8w obrażeń. Tylko przeciw walce wręcz.",
    ][grade - 1],
  })),
  ...[1, 2, 3].map((grade): DuelRank => ({
    rule: "moneyChanger", name: duelRuleNames.moneyChanger, grade, castTime: "Standardowa", cooldown: 4,
    tags: ["walka-wręcz", "fortel", "ofensywa"],
    description: [
      "Test sporny walki wręcz+fortelu kontra walka wręcz+fortel/walka wręcz+siła+2. Za każde oczko przewagi dodaje 1 obrażenie. Tylko przeciw walce wręcz.",
      "Test sporny walki wręcz+fortelu +1 kontra walka wręcz+fortel/walka wręcz+siła+2. Za każde oczko przewagi dodaje 1 obrażenie. Tylko przeciw walce wręcz.",
      "Test sporny walki wręcz+fortelu +2 kontra walka wręcz+fortel/walka wręcz+siła+2. Za każde oczko przewagi dodaje 1 obrażenie. Tylko przeciw walce wręcz.",
    ][grade - 1],
  })),
  {
    rule: "lowKick", name: duelRuleNames.lowKick, grade: 1, castTime: "Standardowa", cooldown: 6,
    tags: ["walka-wręcz", "fortel", "ofensywa"],
    description: "Test fortelu kontra fortel/siła. Udany dodaje 1k4-1 obrażeń.",
  },
  {
    rule: "killingArt", name: duelRuleNames.killingArt, grade: 1, castTime: "Standardowa", cooldown: 6,
    tags: ["samotny-oręż", "fortel", "ofensywa"],
    structuredRequirements: [
      { kind: "ranked", group: "perks", targetKey: "Większy Fortel", value: 5 },
    ],
    description: "Wygrany test fortelu z fechtunkiem/fortelem powoduje dodanie bazowego fortelu do obrażeń.",
  },
  ...[1, 2, 3].map((grade): DuelRank => ({
    rule: "nimbleFeint", name: duelRuleNames.nimbleFeint, grade, castTime: "Natychmiastowa", cooldown: 0,
    tags: ["walka-wręcz", "defensywa", "zręczność"],
    description: [
      "Dodaj 1 redukcji do uników. Tylko przeciw walce wręcz.",
      "Dodaj 2 redukcji do uników. Tylko przeciw walce wręcz.",
      "Dodaj 3 redukcji do uników. Tylko przeciw walce wręcz.",
    ][grade - 1],
  })),
  {
    rule: "survivalInstinct", name: duelRuleNames.survivalInstinct, grade: 1, castTime: "Natychmiastowa", cooldown: 0,
    tags: ["defensywa", "zręczność"],
    structuredRequirements: [
      { kind: "ranked", group: "perks", targetKey: "Większy Refleks", value: 5 },
      { kind: "ranked", group: "equipment", targetKey: "armor.lekka", value: 1 },
    ],
    description: "Podwaja premie z uników.",
  },
  {
    rule: "strikeDeflection", name: duelRuleNames.strikeDeflection, grade: 1, castTime: "Natychmiastowa", cooldown: 6,
    tags: ["fortel", "defensywa"],
    structuredRequirements: [
      { kind: "ranked", group: "perks", targetKey: "Większy Fortel", value: 6 },
    ],
    description: "Udany test sporny fortelu kontra Fechtunek/Fortel/Siły powoduje, że przeciwnik traci kość broni na najbliższy atak.",
  },
  {
    rule: "antiZeal", name: duelRuleNames.antiZeal, grade: 1, castTime: "Natychmiastowa", cooldown: 6,
    tags: ["defensywa"],
    structuredRequirements: [
      { kind: "ranked", group: "maneuvers", targetKey: "Zapał Wojownika", value: 1 },
      { kind: "ranked", group: "perks", targetKey: "Większa Wytrwałość", value: 4 },
    ],
    description: "Dodaj 1 redukcji za każdą kość broni i obrażeń skierowaną przeciwko tobie.",
  },
  ...[1, 2, 3].map((grade): DuelRank => ({
    rule: "jager", name: duelRuleNames.jager, grade, castTime: "Standardowa", cooldown: 6 - grade,
    tags: ["kusze", "dystans", "ofensywa", "widmowy"],
    structuredRequirements: grade === 1 ? [
      { kind: "ranked", group: "perks", targetKey: "Większa Precyzja", value: 3 },
    ] : [],
    description: [
      "Dodaj do strzału wybraną widmową kość obrażeń od k2 do k30. Od wyniku testu trafienia odejmij rangę tej kości pomniejszoną o 2, minimum 0.",
      "Dodaj do strzału wybraną kość obrażeń, maksymalnie k20. Od wyniku testu trafienia odejmij połowę maksymalnej wartości tej kości. Dla k10 kara wynosi 5.",
      "Dodaj do strzału wybraną kość obrażeń, maksymalnie k30. Od wyniku testu trafienia odejmij połowę maksymalnej wartości tej kości. Dla k10 kara wynosi 5.",
    ][grade - 1],
    historicalReason: [
      "Lab nie rozlicza wyboru widmowej kości od k2 do k30 dołączanej do tego samego strzału ani kary wyłącznie do testu trafienia. Kara to ranga kości pomniejszona o 2, z minimum 0.",
      "Wybierz jedną kość o maksymalnym rozmiarze k20 i dodaj ją do tego samego strzału. Kara do testu trafienia to połowa maksymalnej wartości wybranej kości, np. 5 dla k10. Stary zapis rozliczał przykład k10 i ograniczenie k20 jako dwa osobne obrażenia. Potrzebny jest wybór oraz kara wyłącznie do trafienia.",
      "Wybierz jedną kość o maksymalnym rozmiarze k30 i dodaj ją do tego samego strzału. Kara do testu trafienia to połowa maksymalnej wartości wybranej kości, np. 5 dla k10. Stary zapis rozliczał przykład k10 i ograniczenie k30 jako dwa osobne obrażenia. Potrzebny jest wybór oraz kara wyłącznie do trafienia.",
    ][grade - 1],
  })),
  ...[1, 2, 3].map((grade): DuelRank => ({
    rule: "serialShot", name: duelRuleNames.serialShot, grade, castTime: "Standardowa", cooldown: 7 - grade,
    tags: ["łuki", "dystans", "widmowy", "ofensywa"],
    structuredRequirements: [
      { kind: "ranked", group: "perks", targetKey: "Większa Precyzja", value: grade + 2 },
    ],
    description: [
      "Dodaj widmową kość obrażeń 1k4, ale zmniejsza precyzję o 1.",
      "Dodaj widmową kość obrażeń 1k4 /1k6, ale zmniejsza precyzję o 1 / 2.",
      "Dodaj widmową kość obrażeń 1k4 /1k6 /1k8, ale zmniejsza precyzję o 1 / 2 / 3.",
    ][grade - 1],
  })),
  {
    rule: "sensibleShot", name: duelRuleNames.sensibleShot, grade: 1, castTime: "Standardowa", cooldown: 6,
    tags: ["kusze", "łuki", "dystans", "ofensywa"],
    structuredRequirements: [
      { kind: "ranked", group: "perks", targetKey: "Większa Precyzja", value: 6 },
    ],
    description: "Jeśli w teście ataku dystansowego wygrasz o co najmniej 5 oczek, to stawiasz jedną kość broni na maksymalnej wartości, ale nie zadajesz z tej kości obrażeń krytycznych.",
  },
  {
    rule: "masterShot", name: duelRuleNames.masterShot, grade: 1, castTime: "Standardowa", cooldown: 0,
    tags: ["kusze", "łuki", "dystans", "widmowy", "ofensywa"],
    structuredRequirements: [
      { kind: "ranked", group: "maneuvers", targetKey: "Przeszywający Strzał", value: 3 },
    ],
    description: "Dodaj widmową kość obrażeń o randze równej ilości przewadze w teście ataku dystansowego.",
  },
  ...[1, 2, 3].map((grade): DuelRank => ({
    rule: "rogueGrip", name: duelRuleNames.rogueGrip, grade, castTime: "Standardowa", cooldown: 5,
    tags: ["walka-wręcz", "fortel", "ofensywa"],
    description: [
      "Test sporny fortelu kontra siła+3. Wygrany powoduje obrażenia równie sile przeciwnika.",
      "Test sporny fortelu kontra siła+2. Wygrany powoduje obrażenia równie sile przeciwnika.",
      "Test sporny fortelu kontra siła+1. Wygrany powoduje obrażenia równie sile przeciwnika.",
    ][grade - 1],
  })),
  {
    rule: "fencerDuel", name: duelRuleNames.fencerDuel, grade: 1, castTime: "Standardowa", cooldown: 0,
    tags: ["fechtunek", "widmowy", "ofensywa"],
    structuredRequirements: [
      { kind: "ranked", group: "maneuvers", targetKey: "Przebijające Uderzenie", value: 3 },
      { kind: "ranked", group: "perks", targetKey: "Większy Fechtunek", value: 6 },
    ],
    description: "Wygrany test sporny fechtunku kontra fechtunek lub fortel dodaje widmową kość obrażeń o randze równej 1 za każde oczko różnicy w teście.",
  },
  {
    rule: "guardBreak", name: duelRuleNames.guardBreak, grade: 1, castTime: "Standardowa", cooldown: 0,
    tags: ["walka-wręcz", "ofensywa"],
    description: "Test sporny Walki Wręcz-3 kontra walka wręcz/fortel/Zręczność Wygrany powoduje zadanie bezpośrednich obrażeń.",
  },
];

export function matchesDuelRank(m: ManeuverDefinition, rank: DuelRank): boolean
{
  return m.name === rank.name && m.grade === rank.grade && typeof m.description === "string" &&
    normalizeDescription(m.description) === normalizeDescription(rank.description) &&
    m.castTime === rank.castTime && m.cooldown === rank.cooldown && m.cost?.castTime === rank.castTime &&
    m.cost.essence == null && Array.isArray(m.hardRequirements) && !m.hardRequirements.length &&
    Array.isArray(m.effects) && !m.effects.length && !m.replaces?.length &&
    Array.isArray(m.tags) && m.tags.length === rank.tags.length && rank.tags.every(tag => m.tags.includes(tag)) &&
    (m.structuredRequirements == null || (Array.isArray(m.structuredRequirements) &&
      m.structuredRequirements.every(requirement => requirement?.kind === "ranked"))) &&
    hasReviewedRequirements(m, rank.structuredRequirements ?? []);
}

export function prepareDuelManeuver(m: ManeuverDefinition): ManeuverDefinition | undefined
{
  if (!duelRanks.some(row => row.name === m.name)) return;
  const rank = duelRanks.find(row => row.name === m.name && row.grade === m.grade);
  const projected = isDuelRule(m.warrior) && m.warrior === rank?.rule;
  const blocked = m.simulatable === false;
  const approvedHold = blocked && rank?.historicalReason && m.unsupportedReason === rank.historicalReason;
  if (blocked && !approvedHold) return omitWarriorManeuver({ ...m, effects: [] });
  if (!rank || !matchesDuelRank(m, rank) ||
    (m.warrior !== undefined && !projected) || (!approvedHold && (m.simulatable != null || m.unsupportedReason != null ||
      (rank.historicalReason && !projected))))
    return omitWarriorManeuver({ ...m, effects: [] });
  const result = { ...m, warrior: rank.rule };
  delete result.simulatable;
  delete result.unsupportedReason;
  return result;
}
