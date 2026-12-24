import type { Effect } from "../effects/Effect";
import type { ManeuverDefinition } from "../effects/ManeuverDefinition";
import { DEVIL_AEGIS_COST, type RestoredRule } from "./restoredRules";
import { hasReviewedRequirements, normalizeDescription, omitWarriorManeuver, type WarriorManeuverReview } from "./warriorManeuvers";

type RestoredRank = WarriorManeuverReview & {
  rule: RestoredRule;
  tags: readonly string[];
  legacyEffect: Extract<Effect, { type: "stat" }>;
};

const legacy = { type: "stat", mode: "self", duration: 1 } as const;

export const restoredRanks: readonly RestoredRank[] = [
  {
    name: "Wężowy Ruch", grade: 1, rule: "snakeMove", castTime: "Standardowa", cooldown: 0,
    tags: ["ofensywa", "krytyk"], legacyEffect: { ...legacy, critPower: 1 },
    structuredRequirements: [
      { kind: "ranked", group: "perks", targetKey: "Siła Krytyka", value: 2 },
      { kind: "ranked", group: "perks", targetKey: "Szansa Krytyka", value: 2 },
    ],
    original: "Zwiększa Siłę Krytyka o 1 oraz Szansę Krytyka o 1.",
    previousProposal: "W jednym ataku fizycznym, do którego dołączasz ten manewr, zwiększ siłę krytyka i szansę krytyka o 1 na kościach obu broni.",
    proposal: "Zwiększ szansę i siłę krytyka o 1.",
  },
  {
    name: "Mocne Rozpostarcie Skrzydeł", grade: 1, rule: "wingSpread", castTime: "Standardowa", cooldown: 3,
    tags: ["potwory", "zwierzęta", "defensywa"], legacyEffect: { ...legacy, resistance: 2 },
    original: "Dodaje 2 odporności ale -1 inicjatywy.",
    proposal: "Dodaj 2 do odporności do końca bieżącej rundy. Każde użycie odejmuje 1 od ustalonej Inicjatywy do końca walki, także po ponownym rzucie. Zmień kolejność od następnej rundy.",
  },
  {
    name: "Bariera Wampiryzmu", grade: 1, rule: "vampireBarrier", castTime: "Natychmiastowa", cooldown: 4,
    tags: ["defensywa", "mord"], legacyEffect: { ...legacy, barrier: 10 },
    original: "Dodaje 10 pwT.",
    previousProposal: "Od bieżącego ataku do końca rundy zyskaj 10 pwT. Zużyj je przed zwykłą barierą i PŻ. Obrażenia śmiertelne pomijają obie bariery. Niewykorzystane pwT przepadają.",
    proposal: "Od bieżącego ataku do końca rundy zyskaj 10 pwT. Zużyj je przed zwykłą barierą i PŻ. Niewykorzystane pwT przepadają.",
  },
  {
    name: "Diabelska Egida", grade: 1, rule: "devilAegis", castTime: "Natychmiastowa", cooldown: 1,
    tags: ["diabelskie", "defensywa"], legacyEffect: { ...legacy, immunity: 1 },
    original: "Dodaje 1 niewrażliwości na jeden atak. 10e.",
    proposal: "Zapłać 10 esencji ze wspólnej puli z czarami w chwili reakcji. Dodaj 1 do Niewrażliwości tylko przeciw temu atakowi. Chybienie nie zwraca kosztu.",
  },
];

function matchesLegacy(effects: Effect[], expected: RestoredRank["legacyEffect"]): boolean
{
  const [effect] = effects;
  return effects.length === 1 && effect?.type === "stat" && Object.keys(effect).length === Object.keys(expected).length &&
    Object.entries(expected).every(([key, value]) => Object.hasOwn(effect, key) && Reflect.get(effect, key) === value);
}

/** Match a known partial mapping or the reviewed, unassessed replacement. Never override an explicit exclusion. */
export function prepareRestoredManeuver(maneuver: ManeuverDefinition): ManeuverDefinition | undefined
{
  const review = restoredRanks.find(rank => rank.name === maneuver.name);
  if (!review || maneuver.simulatable === false) return;
  const text = normalizeDescription(maneuver.description);
  const old = maneuver.simulatable === true && text === normalizeDescription(review.original)
    && matchesLegacy(maneuver.effects, review.legacyEffect);
  const replacement = maneuver.simulatable == null && !maneuver.effects.length &&
    (text === normalizeDescription(review.proposal) ||
      (review.previousProposal !== undefined && text === normalizeDescription(review.previousProposal)));
  const projected = maneuver.warrior === review.rule && review.rule === "devilAegis" && replacement;
  if ((!old && !replacement) || maneuver.grade !== review.grade || maneuver.unsupportedReason != null ||
    maneuver.castTime !== review.castTime || maneuver.cost.castTime !== review.castTime || maneuver.cooldown !== review.cooldown ||
    (projected ? maneuver.cost.essence !== DEVIL_AEGIS_COST : maneuver.cost.essence != null) ||
    maneuver.hardRequirements.length || maneuver.replaces?.length ||
    review.tags.length !== maneuver.tags.length || !review.tags.every(tag => maneuver.tags.includes(tag)) ||
    !hasReviewedRequirements(maneuver, review.structuredRequirements ?? []))
    return omitWarriorManeuver({ ...maneuver, effects: [] });

  const result = { ...maneuver, warrior: review.rule, description: review.proposal, effects: [] };
  delete result.simulatable;
  delete result.unsupportedReason;
  if (review.rule === "devilAegis") result.cost = { ...maneuver.cost, essence: DEVIL_AEGIS_COST };
  return result;
}
