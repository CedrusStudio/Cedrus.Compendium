import { describe, expect, it } from "vitest";
import { toManeuverDefinition, type ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { duelManeuver } from "../ruleCoverage";
import { revisedWarriorManeuverDescription } from "../warriorManeuverDescriptions";
import {
  warriorManeuverReviews, w9WarriorManeuverReviews, w10WarriorManeuverReviews, w12WarriorManeuverReviews,
} from "../warriorManeuvers";

const ranks = [
  ...warriorManeuverReviews, ...w9WarriorManeuverReviews, ...w10WarriorManeuverReviews, ...w12WarriorManeuverReviews,
];

type Rank = typeof ranks[number];

function definition(rank: Rank, description: string)
{
  return toManeuverDefinition({
    id: "fixture-" + rank.rule + "-" + rank.grade,
    name: rank.name, grade: rank.grade, description, tags: [], price: 2,
    castTime: rank.castTime, cooldown: rank.cooldown,
    structuredRequirements: [...(rank.revisedLearningRequirements ?? rank.structuredRequirements ?? [])],
  });
}

function revisedRank(rule: Rank["rule"], grade = 1)
{
  const rank = ranks.find(candidate => candidate.rule === rule && candidate.grade === grade)!;
  const description = revisedWarriorManeuverDescription(rule, grade)!;
  return definition(rank, description);
}

function expectOmitted(definition: ManeuverDefinition)
{
  const prepared = duelManeuver(definition);
  expect(prepared).not.toHaveProperty("warrior");
  expect(prepared).toMatchObject({ simulatable: false, unsupportedReason: expect.any(String) });
}

describe("post-V2 warrior maneuver wordings", () =>
{
  it("covers the 47 reviewed ranks with 36 revisions and 11 retained wordings", () =>
  {
    expect(ranks).toHaveLength(47);
    expect(ranks.filter(rank => revisedWarriorManeuverDescription(rank.rule, rank.grade))).toHaveLength(36);
  });

  it.each(ranks)("$name $grade keeps its duel projection across the recorded wordings", rank =>
  {
    const historical = duelManeuver(definition(rank, rank.original));
    expect(historical.warrior).toBe(rank.rule);
    expect(historical.description).toBe(rank.proposal);
    expect(duelManeuver(definition(rank, rank.proposal))).toEqual(historical);
    const description = revisedWarriorManeuverDescription(rank.rule, rank.grade) ?? rank.proposal;
    expect(duelManeuver(definition(rank, description))).toEqual({ ...historical, description });
    expect(historical.unsupportedReason).toBe(rank.duelOmissionReason);
  });

  it("recognizes decomposed Polish letters, wrapping and typographic minus on a known rank", () =>
  {
    const original = revisedRank("shieldAttack");
    const formatted = original.description.normalize("NFD").replace(/ /g, "\u00A0").replace("−1", "-1");
    expect(duelManeuver({ ...original, description: "\r\n" + formatted + "  " })).toEqual(duelManeuver(original));
  });

  it.each([
    { rule: "revenge", from: "odebrał ci PŻ", to: "odebrał ci barierę" },
    { rule: "guard", from: "który można parować", to: "którego nie można parować" },
    { rule: "echo", from: "wyższą liczbę oczek", to: "niższą liczbę oczek" },
    { rule: "preciseStrike", from: "przed rozliczeniem obrony", to: "po rozliczeniu obrony" },
    { rule: "suddenCover", from: "+1 do Refleksu", to: "−1 do Refleksu" },
    { rule: "secretGuard", from: "odejmij punkty", to: "dodaj punkty" },
    { rule: "sweepingStrike", from: "dwóch wrogów", to: "dwóch sojuszników" },
    { rule: "steelClad", from: "10 niewykorzystanych", to: "9 niewykorzystanych" },
    { rule: "shieldAttack", from: "karą −1", to: "premią +1" },
    { rule: "shieldAttack", from: "co najmniej 8", to: "więcej niż 8" },
    { rule: "sureBlow", from: "lub niższy", to: "lub wyższy" },
    { rule: "relentlessBlows", from: "trwa 2 rundy", to: "trwa 2 tury" },
    { rule: "feint", from: "całą przewagę", to: "połowę przewagi" },
    { rule: "trickKick", from: "tego samego ciosu", to: "następnego ciosu" },
  ] satisfies { rule: Rank["rule"]; from: string; to: string }[])("rejects $rule with '$to'", ({ rule, from, to }) =>
  {
    const input = revisedRank(rule);
    expect(input.description).toContain(from);
    expectOmitted({ ...input, description: input.description.replace(from, to) });
  });

  it.each([
    { grade: 2 },
    { cooldown: 0 },
    { castTime: "Natychmiastowa" },
    { cost: { castTime: "Natychmiastowa" } },
    { cost: { castTime: "Standardowa", essence: 0 } },
    { hardRequirements: [{ kind: "shield" }] },
    { structuredRequirements: [] },
  ] satisfies Partial<ManeuverDefinition>[])("rejects mismatched context %j for new W8 wording", patch =>
  {
    expectOmitted({ ...revisedRank("echo"), ...patch });
  });

  it("rejects a rank's description on a similar rank with a different value", () =>
  {
    expectOmitted({ ...revisedRank("suddenCover", 2), description: revisedRank("suddenCover").description });
  });

  it("uses family identity before checking the text", () =>
  {
    const renamed = { ...revisedRank("revenge"), name: "Odwet płomieni" };
    expect(duelManeuver(renamed)).toBe(renamed);
  });

  it("does not override authored effects or an explicit assessment", () =>
  {
    const newText = revisedRank("revenge");
    const mapped: ManeuverDefinition = { ...newText, effects: [{ type: "roll", modifier: "meleeDamage", bonus: 2 }] };
    const manual = { ...newText, simulatable: false, unsupportedReason: "Wymaga oceny." };
    expect(duelManeuver(mapped)).toBe(mapped);
    expect(duelManeuver(manual)).toBe(manual);
  });
});
