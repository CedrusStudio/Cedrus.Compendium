import { describe, expect, it } from "vitest";
import { toManeuverDefinition, type ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { comparisonManeuvers } from "../../analysis/designer/variants";
import { duelManeuver, maneuverOmission } from "../ruleCoverage";
import { restoredRanks } from "../restoredManeuvers";
import { makeSnapshot } from "./engineFixtures";

function original(rank: typeof restoredRanks[number]): ManeuverDefinition
{
  return toManeuverDefinition({
    id: rank.rule, name: rank.name, grade: rank.grade, cooldown: rank.cooldown, castTime: rank.castTime,
    tags: [...rank.tags], structuredRequirements: [...rank.structuredRequirements ?? []], price: 4,
    description: rank.original, effects: [rank.legacyEffect], simulatable: true,
  });
}

describe.each(restoredRanks)("M1: $name", rank =>
{
  it("projects exactly once, preserving the original and the frozen catalog path", () =>
  {
    const source = original(rank);
    const before = structuredClone(source);
    const current = duelManeuver(source);
    expect(current).toMatchObject({
      description: rank.proposal, effects: [], warrior: rank.rule, cost: { castTime: rank.castTime },
    });
    expect(current.cost.essence).toBe(rank.rule === "devilAegis" ? 10 : undefined);
    expect(duelManeuver(current)).toEqual(current);
    expect(duelManeuver({ ...source, effects: [], simulatable: undefined, description: rank.proposal })).toEqual(current);
    expect(duelManeuver(source, false, true)).toEqual(before);
    expect(source).toEqual(before);
  });

  it("keeps explicit exclusions and refuses unsupported mixtures or context drift", () =>
  {
    const source = original(rank);
    const manual = { ...source, effects: [], simulatable: false, unsupportedReason: "Obsługa ręczna" };
    expect(duelManeuver(manual)).toEqual(manual);
    for (const change of [
      { grade: 2 }, { cooldown: 7 }, { tags: ["obcy"] }, { replaces: ["other"] }, { castTime: "Pełnorundowa" },
      { description: rank.original + " Zmiana." }, { description: rank.proposal }, { unsupportedReason: "Do sprawdzenia" },
      { cost: { ...source.cost, essence: 5 } }, { hardRequirements: [{ kind: "shield" }] },
      { structuredRequirements: [{ kind: "rankless", text: "Nowy wymóg" }] },
      { effects: [] }, { effects: [rank.legacyEffect, rank.legacyEffect] },
      { effects: [{ ...rank.legacyEffect, duration: 2 }] }, { effects: [{ ...rank.legacyEffect, roundEnd: true }] },
    ] satisfies Partial<ManeuverDefinition>[])
    {
      const result = duelManeuver({ ...source, ...change });
      expect(result.simulatable).toBe(false);
      expect(result.warrior).toBeUndefined();
      expect(result.effects).toEqual([]);
      expect(maneuverOmission(result)).toBeTruthy();
    }
  });
});

it("only offers a price comparison when the Aegis cost can be met", () =>
{
  const rank = restoredRanks.find(r => r.rule === "devilAegis")!;
  const aegis = duelManeuver(original(rank));
  const card = makeSnapshot("A", { maneuvers: [aegis] });
  expect(comparisonManeuvers(card)).toEqual([]);
  expect(comparisonManeuvers({ ...card, startingResources: { essence: 9 } })).toEqual([]);
  expect(comparisonManeuvers({ ...card, startingResources: { essence: 10 } })).toEqual([aegis]);
  const grant: ManeuverDefinition = {
    ...aegis, id: "charge", name: "Charge", warrior: undefined, cost: { castTime: "Natychmiastowa" },
    effects: [{ type: "resource", resource: "essence", delta: 10 }],
  };
  expect(maneuverOmission(aegis, { ...card, maneuvers: [grant, aegis] })).toBeUndefined();
  expect(maneuverOmission(aegis, { ...card, maneuvers: [{ ...grant, simulatable: false }, aegis] })).toBeTruthy();
});
