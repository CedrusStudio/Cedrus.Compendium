import type { ManeuverDefinition } from "../effects/ManeuverDefinition";
import { m10Description } from "../effects/m10Description";
import { hasReviewedRequirements, normalizeDescription, omitWarriorManeuver, type WarriorManeuverReview } from "./warriorManeuvers";

type Rank = Pick<WarriorManeuverReview, "name" | "grade" | "castTime" | "cooldown" | "structuredRequirements"> &
  { tags: readonly string[]; rule: BestiaryRule };

export const bestiaryRules = [
  "ferocity", "ambush", "adrenaline", "rend", "antiCleave", "devilPunishment", "impale", "bansheeCry", "foulBreath",
  "gloveGuard", "chessSwap", "gatherStrength", "perfection", "flash", "dissonanceShot",
] as const;
export type BestiaryRule = typeof bestiaryRules[number];

export function isBestiaryRule(value: unknown): value is BestiaryRule
{
  return bestiaryRules.some(rule => rule === value);
}

const standard = { castTime: "Standardowa", grade: 1, cooldown: 0 } as const;
const endurance = (value: number) => ({ kind: "ranked", group: "perks", targetKey: "Większa Wytrwałość", value } as const);

export const bestiaryRanks: readonly Rank[] = [
  ...[1, 2, 3].map(grade => ({
    ...standard, name: "Dzikość", grade, rule: "ferocity" as const, tags: ["zwierzęta", "potwory", "ofensywa", "siła"],
  })),
  { ...standard, name: "Zaczajenie", rule: "ambush", cooldown: 4, tags: ["potwory", "ofensywa", "zręczność"] },
  { ...standard, name: "Zryw Adrenaliny", rule: "adrenaline", tags: ["defensywa"], structuredRequirements: [endurance(5)] },
  { ...standard, name: "Roztarcie", rule: "rend", tags: ["prymitywni", "ofensywa"] },
  {
    name: "Antyrozpłatanie", grade: 1, castTime: "Natychmiastowa", cooldown: 6, rule: "antiCleave", tags: ["defensywa"],
    structuredRequirements: [
      { kind: "ranked", group: "maneuvers", targetKey: "Rozpłatanie", value: 1 }, endurance(6),
    ],
  },
  { ...standard, name: "Diabelska Kaźń", rule: "devilPunishment", tags: ["diabelskie", "ofensywa"] },
  { ...standard, name: "Przeszycie", rule: "impale", tags: ["włócznie", "ofensywa"] },
  {
    name: "Krzyk Banshiee", grade: 1, castTime: "Natychmiastowa", cooldown: 4, rule: "bansheeCry",
    tags: ["nieumarli", "eteryczni", "ofensywa"],
  },
  {
    ...standard, name: "Chwyt:Blokada", castTime: "Natychmiastowa", rule: "gloveGuard",
    tags: ["samotny-oręż", "defensywa", "siła", "zręczność"],
    structuredRequirements: [
      { kind: "ranked", group: "perks", targetKey: "Wyszkolenie w parowaniu", value: 2 },
      { kind: "rankless", text: "rękawica na drugiej ręce" },
    ],
  },
  {
    ...standard, name: "Szachowa Podmiana", rule: "chessSwap", tags: ["widmowy", "ofensywa"],
    structuredRequirements: [
      { kind: "anyOf", options: [
        { kind: "ranked", group: "attributes", targetKey: "fencing", value: 4 },
        { kind: "ranked", group: "attributes", targetKey: "artifice", value: 4 },
      ] },
      { kind: "ranked", group: "characteristics", targetKey: "mind", value: 2 },
    ],
  },
  {
    ...standard, name: "Zgromadzenie Siły", rule: "gatherStrength", tags: ["dwuręczny", "siła", "ofensywa"],
    structuredRequirements: [{ kind: "ranked", group: "characteristics", targetKey: "strength", value: 2 }],
  },
  ...[1, 2, 3, 4].map(grade => ({
    ...standard, name: "Plugawy Oddech", grade, cooldown: 8, rule: "foulBreath" as const, tags: ["demoniczne", "ofensywa"],
  })),
  ...[1, 2, 3].map((grade): Rank => ({
    ...standard, name: "Perfekcja", grade, cooldown: 6, rule: "perfection", tags: ["postawy"],
    structuredRequirements: [{ kind: "count", groups: ["stances"], value: grade + 3 }],
  })),
  {
    ...standard, name: "Przebłysk", castTime: "Natychmiastowa", cooldown: 5, rule: "flash", tags: ["postawy"],
    structuredRequirements: [{ kind: "ranked", group: "maneuvers", targetKey: "Perfekcja", value: 1 }],
  },
  {
    ...standard, name: "Strzał Dysonansu", cooldown: 5, rule: "dissonanceShot", tags: ["kusze", "łuki", "dystans"],
    structuredRequirements: [{ kind: "ranked", group: "maneuvers", targetKey: "Precyzyjny Strzał", value: 1 }],
  },
];

export function bestiaryDescription(name: string, grade: number)
{
  return name === "Perfekcja" && [1, 2, 3].includes(grade)
    ? "Możesz używać dwóch postaw naraz przez " + (grade + 1) + " tury." : m10Description(name, grade);
}

/** Only pin the reviewed, unassessed shape. Never combine authored effects with a built-in rule. */
export function prepareBestiaryManeuver(m: ManeuverDefinition): ManeuverDefinition | undefined
{
  const rank = bestiaryRanks.find(row => row.name === m.name && row.grade === m.grade);
  if (!rank && !bestiaryRanks.some(row => row.name === m.name)) return;
  if (m.simulatable === false) return m;
  const text = rank && bestiaryDescription(rank.name, rank.grade);
  if (!rank || !text || m.simulatable != null || m.unsupportedReason != null || m.effects.length ||
    (m.warrior !== undefined && m.warrior !== rank.rule) || m.castTime !== rank.castTime ||
    m.cooldown !== rank.cooldown || m.cost.castTime !== rank.castTime || m.cost.essence != null ||
    m.hardRequirements.length || m.replaces?.length || m.tags.length !== rank.tags.length ||
    !rank.tags.every(tag => m.tags.includes(tag)) || !hasReviewedRequirements(m, rank.structuredRequirements ?? []) ||
    normalizeDescription(m.description) !== normalizeDescription(text))
    return omitWarriorManeuver({ ...m, effects: [] });
  return { ...m, warrior: rank.rule };
}
