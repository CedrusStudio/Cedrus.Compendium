import { describe, expect, it } from "vitest";
import { toManeuverDefinition, type ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { comparisonManeuvers } from "../../analysis/designer/variants";
import { duelManeuver, maneuverOmission } from "../ruleCoverage";
import { priorityRanks, profileRanks } from "../profileRanks";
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

describe("M4 attack defaults", () =>
{
  const profiles = [...priorityRanks, ...profileRanks].filter(rank => rank.previousProposal);

  it.each(profiles)("keeps $name $grade and the M3 wording on the same guarded projection", rank =>
  {
    const source = toManeuverDefinition({
      id: rank.rule, name: rank.name, grade: rank.grade, cooldown: rank.cooldown, castTime: rank.castTime,
      tags: [...rank.tags ?? []], structuredRequirements: [...rank.structuredRequirements ?? []], price: 4,
      description: rank.original, effects: [],
    });
    const earlier = { ...source, description: rank.previousProposal! };
    const current = duelManeuver({ ...source, description: rank.proposal });
    expect(current.warrior).toBe(rank.rule);
    expect(duelManeuver(source)).toEqual(current);
    expect(duelManeuver(earlier)).toEqual(current);
    expect(duelManeuver({ ...earlier, cooldown: 99 }).warrior).toBeUndefined();
    expect(duelManeuver({ ...earlier, description: earlier.description + " Drugi raz." }).warrior).toBeUndefined();
    expect(current.description).not.toMatch(/kości obu broni|w tym jednym fizycznym strzale|w jednym ataku fizycznym/iu);
  });

  it("recognizes the previous snake move without granting a partial mapping", () =>
  {
    const rank = restoredRanks.find(r => r.rule === "snakeMove")!;
    const source = original(rank);
    const previous = { ...source, effects: [], simulatable: undefined, description: "W jednym ataku fizycznym, do którego dołączasz ten manewr, zwiększ siłę krytyka i szansę krytyka o 1 na kościach obu broni." };
    const current = duelManeuver(source);
    expect(current.description).toBe("Zwiększ szansę i siłę krytyka o 1.");
    expect(duelManeuver(previous)).toEqual(current);
    expect(duelManeuver({ ...previous, effects: [rank.legacyEffect] }).warrior).toBeUndefined();
  });
});

it("keeps the M3 barrier readable without repeating the global lethal damage rule", () =>
{
  const rank = restoredRanks.find(r => r.rule === "vampireBarrier")!;
  const source = original(rank);
  const previous = { ...source, effects: [], simulatable: undefined, description: "Od bieżącego ataku do końca rundy zyskaj 10 pwT. Zużyj je przed zwykłą barierą i PŻ. Obrażenia śmiertelne pomijają obie bariery. Niewykorzystane pwT przepadają." };
  const expected = duelManeuver(source);
  expect(expected.description).toBe("Od bieżącego ataku do końca rundy zyskaj 10 pwT. Zużyj je przed zwykłą barierą i PŻ. Niewykorzystane pwT przepadają.");
  expect(duelManeuver(previous)).toEqual(expected);
  expect(duelManeuver(previous, false, true)).toEqual(previous);
  expect(duelManeuver({ ...previous, cooldown: 5 }).warrior).toBeUndefined();
  expect(duelManeuver({ ...previous, description: previous.description.replace("10 pwT", "20 pwT") }).warrior).toBeUndefined();
  expect(duelManeuver({ ...previous, simulatable: false }).warrior).toBeUndefined();
});

it("does not grant a new rule to the obsolete instruction to penalize a fresh initiative roll", () =>
{
  const rank = restoredRanks.find(r => r.rule === "wingSpread")!;
  const obsolete = { ...original(rank), description: "Dodaj 2 do odporności do końca bieżącej rundy. Każde użycie odejmuje 1 od ustalonej Inicjatywy do końca walki, także po ponownym rzucie. Zmień kolejność od następnej rundy.", effects: [], simulatable: undefined };
  expect(duelManeuver(obsolete).warrior).toBeUndefined();
  expect(duelManeuver(obsolete).simulatable).toBe(false);
  expect(duelManeuver(obsolete, false, true)).toEqual(obsolete);
});

it("keeps the previous Aegis wording and charges essence only once", () =>
{
  const rank = restoredRanks.find(r => r.rule === "devilAegis")!;
  const source = original(rank);
  const old = duelManeuver({ ...source, description: "Zapłać 10 esencji ze wspólnej puli z czarami w chwili reakcji. Dodaj 1 do Niewrażliwości tylko przeciw temu atakowi. Chybienie nie zwraca kosztu.", effects: [], simulatable: undefined });
  expect(old).toEqual(duelManeuver(source));
  expect(duelManeuver(old).cost.essence).toBe(10);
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
