import { describe, expect, it } from "vitest";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { canReplay, reproduceFight } from "../../persistence/reproduceFight";
import { COMBAT_RULES_VERSION, type SavedSimulationConfiguration } from "../../persistence/SavedSimulation";
import { actionCost, availableProactiveManeuvers, availableReactiveManeuvers } from "../actionEconomy";
import { createRuntime } from "../CombatState";
import { priorityRanks, profileRanks } from "../profileRanks";
import { duelManeuver } from "../ruleCoverage";
import { previousShortDescription, revisedWarriorManeuverDescription, shortOncePerFightDescription } from "../warriorManeuverDescriptions";
import { w9WarriorManeuverReviews, w10WarriorManeuverReviews, w12WarriorManeuverReviews, type WarriorManeuverReview } from "../warriorManeuvers";
import { makeDefense, makeSnapshot } from "./engineFixtures";

const reviews = [...w9WarriorManeuverReviews, ...w10WarriorManeuverReviews, ...w12WarriorManeuverReviews, ...profileRanks, ...priorityRanks];
const ranks = reviews.filter(rank => shortOncePerFightDescription(rank.rule, rank.grade) !== undefined);

function catalog(rank: WarriorManeuverReview, description: string)
{
  return toManeuverDefinition({
    id: rank.rule, name: rank.name, grade: rank.grade, description, price: 2,
    tags: [...(rank.tags ?? [])], castTime: rank.castTime, cooldown: rank.cooldown,
    structuredRequirements: [...(rank.structuredRequirements ?? [])],
  });
}

function configuration(rank: WarriorManeuverReview, description: string): SavedSimulationConfiguration
{
  const stat = { value: 8, grade: 4, bonus: 2, testBonus: 0 };
  const maneuver = duelManeuver(catalog(rank, description));
  const owner = makeSnapshot("owner", {
    maxHp: 120, initiativeValue: 30, maneuvers: [maneuver],
    defense: makeDefense("guard", { protection: 12, parry: 2, block: 2, dodge: 2 }),
    attributes: { artifice: stat, fencing: stat, martialArt: stat },
    characteristics: { dexterity: stat, strength: stat },
  });
  const opponent = makeSnapshot("opponent", { maxHp: 120 });
  owner.usesShield = true;
  owner.usesHeavyArmor = true;
  if (rank.rule === "relentlessBlows")
  {
    owner.unarmedOffenseId = owner.defaultOffenseId;
    opponent.unarmedOffenseId = opponent.defaultOffenseId;
  }
  return {
    rulesVersion: COMBAT_RULES_VERSION, a: owner, b: opponent,
    count: 1, seedStart: 42, maxRounds: 5, policyA: { name: "scripted", sequence: [maneuver.name] },
  };
}

describe("once-per-fight catalog wording", () =>
{
  it("covers the reviewed 15 ranks only", () =>
  {
    expect(ranks.map(rank => rank.rule + ":" + rank.grade).sort()).toEqual([
      "cunningMove:1", "elusiveness:1", "hawkStrike:1", "knightlyMove:1", "powerParry:1", "rawStrength:1",
      "relentlessBlows:1", "relentlessBlows:2", "relentlessBlows:3", "secretGuard:1", "steelClad:1",
      "suddenCover:1", "suddenCover:2", "suddenCover:3", "sureBlow:1",
    ]);
  });

  it.each(ranks)("$name $grade preserves projection, availability, slot costs and saved fights", rank =>
  {
    const short = shortOncePerFightDescription(rank.rule, rank.grade)!;
    const m2 = revisedWarriorManeuverDescription(rank.rule, rank.grade) ?? rank.proposal;
    expect(short).not.toMatch(/raz na walkę|modyfikatora testowego|premii do testu|po oszołomieniu|widmow|atak objęty|test precyzji|zasadami krytyka/i);
    expect(short.length).toBeLessThan(m2.length);

    const proposed = configuration(rank, short);
    const maneuver = proposed.a.maneuvers[0]!;
    expect(maneuver).toMatchObject({ warrior: rank.rule, description: short });
    const runtime = createRuntime(proposed.a);
    const eligible = rank.castTime === "Standardowa"
      ? availableProactiveManeuvers(runtime, createRuntime(proposed.b))
      : availableReactiveManeuvers(runtime, "zwyczajne");
    expect(eligible).toEqual([{ kind: "maneuver", maneuver }]);
    expect(actionCost(runtime, { kind: "maneuver", maneuver })).toEqual({
      kind: "maneuver", id: maneuver.id, castTime: rank.castTime, cooldown: 0,
    });
    const restored: SavedSimulationConfiguration = JSON.parse(JSON.stringify(proposed));
    expect(canReplay(restored)).toBe(true);
    const replay = reproduceFight(restored, restored.seedStart);
    const declarations = replay.events.filter(event => (event.kind === "maneuver" || event.kind === "reaction") &&
      event.maneuverId === maneuver.id);
    expect(declarations).toHaveLength(1);
    expect(declarations[0]).toMatchObject({ castTime: rank.castTime, cooldown: 0 });

    for (const oldText of new Set([rank.original, rank.editorial ?? rank.proposal, rank.proposal, m2, previousShortDescription(rank.rule, rank.grade) ?? short]))
    {
      const earlier = configuration(rank, oldText);
      const oldManeuver = earlier.a.maneuvers[0]!;
      expect({ ...oldManeuver, description: short }).toEqual(maneuver);
      const earlierRuntime = createRuntime(earlier.a);
      const earlierEligible = rank.castTime === "Standardowa"
        ? availableProactiveManeuvers(earlierRuntime, createRuntime(earlier.b))
        : availableReactiveManeuvers(earlierRuntime, "zwyczajne");
      expect(earlierEligible).toEqual([{ kind: "maneuver", maneuver: oldManeuver }]);
      const earlierRestored: SavedSimulationConfiguration = JSON.parse(JSON.stringify(earlier));
      expect(canReplay(earlierRestored)).toBe(true);
      expect(reproduceFight(earlierRestored, restored.seedStart)).toEqual(replay);
    }
  });

  it.each(ranks)("$name $grade guards the new wording and keeps explicit exclusions", rank =>
  {
    const short = shortOncePerFightDescription(rank.rule, rank.grade)!;
    const input = catalog(rank, short);
    const castTime = rank.castTime === "Standardowa" ? "Natychmiastowa" : "Standardowa";
    const invalid = [
      { ...input, description: short + " Działa dłużej." },
      { ...input, grade: rank.grade + 1 },
      { ...input, cooldown: 1 },
      { ...input, castTime },
      { ...input, cost: { castTime: input.castTime, essence: 0 } },
      { ...input, hardRequirements: [{ kind: "shield" as const }] },
      { ...input, structuredRequirements: [{ kind: "rankless" as const, text: "inny warunek" }] },
      ...(rank.tags ? [{ ...input, tags: [...input.tags, "test"] }] : []),
    ] satisfies (typeof input)[];
    for (const changed of invalid)
    {
      expect(duelManeuver(changed)).not.toHaveProperty("warrior");
      expect(duelManeuver(changed).simulatable).toBe(false);
    }
    const excluded = { ...input, simulatable: false, unsupportedReason: "Wymaga oceny." };
    expect(duelManeuver(excluded)).toEqual(excluded);
  });
});
