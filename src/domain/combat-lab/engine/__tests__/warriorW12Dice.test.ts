import { describe, expect, it, vi } from "vitest";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { scriptedPolicy } from "../ai/policy";
import { createRuntime } from "../CombatState";
import { createRoundDefense } from "../damage";
import { resolveAttack } from "../resolveAttack";
import { prepareRangedHitTest, rangedHitChance, resolveRangedAttack, type ShotManeuver } from "../resolveRangedAttack";
import { runCombat } from "../runCombat";
import { canChooseSureBlow, estimatedSureBlowGain } from "../sureBlow";
import { warriorScore } from "../warriorRuntime";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

function sequence(...draws: number[])
{
  return vi.fn(() =>
  {
    const draw = draws.shift();
    if (draw === undefined) throw new Error("Unexpected draw");
    return draw;
  });
}

const sureBlow = { sureBlow: true } as const;

function standardManeuver(warrior: "sureBlow" | ShotManeuver): ManeuverDefinition
{
  return {
    id: warrior, name: warrior, warrior, grade: 1, description: "", tags: [], price: 1, castTime: "Standardowa",
    cooldown: warrior === "sureBlow" ? 0 : 5, effects: [], hardRequirements: [], cost: { castTime: "Standardowa" },
  };
}

describe("Pewny Cios", () =>
{
  it("raises one surviving phantom weapon die after immunity and also works unarmed", () =>
  {
    const offense = makeOffense("fists", 1, 4);
    offense.secondaryWeapon = { ...offense.leadingWeapon, grade: 3, isPhantom: true };
    const attacker = { ...makeSnapshot("attacker", { offense }), unarmedOffenseId: offense.id };
    const defender = makeSnapshot("defender", { defense: makeDefense("guard", { immunity: 1 }) });
    const random = sequence(0);
    const result = resolveAttack(attacker, defender, random, { warriorDice: sureBlow });

    expect(result).toMatchObject({
      raw: 3,
      breakdown: { immunityDice: 1 },
      warriorDice: { sureBlow: { pool: "secondaryWeapon", index: 0, grade: 3, face: 1, kept: 3 } },
    });
    expect(random).toHaveBeenCalledTimes(1);
    expect(offense.leadingWeapon.amount).toBe(1);
  });

  it.each(["meleeDamage", "extraDie"] as const)("can choose the existing %s addition", modifier =>
  {
    const attacker = makeSnapshot("attacker", { offense: makeOffense("blade", 1, 2) });
    const defender = makeSnapshot("defender");
    const result = resolveAttack(attacker, defender, sequence(0, 0), {
      warriorDice: sureBlow, rollMods: [{ type: "roll", modifier, grade: 5 }],
    });

    expect(result.raw).toBe(6);
    expect(result.warriorDice?.sureBlow).toMatchObject({
      pool: modifier === "meleeDamage" ? "maneuverDamage" : "extraDie", face: 1, kept: 5,
    });
  });

  it.each([
    { draw: 0.375, face: 4, kept: 4, suppressed: true, raw: 10 },
    { draw: 0.5, face: 5, kept: 5, suppressed: false, raw: 13 },
  ])("checks critical eligibility on the selected natural $face and keeps the other die's critical", ({ draw, face, kept, suppressed, raw }) =>
  {
    const offense = makeOffense("blade", 2, 4);
    offense.leadingWeapon.critical = { power: 2, range: 4 };
    const attacker = makeSnapshot("attacker", { offense });
    const defender = makeSnapshot("defender");
    const result = resolveAttack(attacker, defender, sequence(draw, 0.375), { warriorDice: sureBlow });

    expect(result).toMatchObject({
      raw,
      critical: true,
      warriorDice: { sureBlow: { pool: "leadingWeapon", index: 0, face, kept, criticalSuppressed: suppressed } },
    });
  });

  it("applies the floor to the final reroll without turning it into a natural double", () =>
  {
    const offense = makeOffense("blade", 2, 4);
    offense.leadingWeapon.critical = { power: 2, range: 4 };
    const attacker = { ...makeSnapshot("attacker", { offense }), followUpStrike: 1 };
    const defender = makeSnapshot("defender");
    const random = sequence(0.125, 0.375, 0);
    const result = resolveAttack(attacker, defender, random, { warriorDice: { ...sureBlow, preciseStrike: 2 } });

    expect(result).toMatchObject({
      raw: 10,
      warriorDice: {
        sureBlow: { pool: "leadingWeapon", index: 0, face: 1, kept: 4, criticalSuppressed: true },
        preciseStrike: { rank: 2, rerolls: [{ pool: "leadingWeapon", index: 0, before: 2, after: 1, kept: 1 }] },
      },
    });
    expect(result).not.toHaveProperty("followUpStrike");
    expect(random).toHaveBeenCalledTimes(3);
  });

  it("still triggers an exact natural double when raising the selected face breaks the displayed pair", () =>
  {
    const offense = makeOffense("blade", 2, 4);
    const attacker = { ...makeSnapshot("attacker", { offense }), followUpStrike: 1 };
    const defender = makeSnapshot("defender");
    const random = sequence(0.125, 0.125, 0.75);
    const result = resolveAttack(attacker, defender, random, { warriorDice: sureBlow });

    expect(result).toMatchObject({ raw: 10, followUpStrike: { grade: 2, roll: 4 } });
    expect(random).toHaveBeenCalledTimes(3);
  });

  it("values the additional die when immunity removes the base weapon die", () =>
  {
    const self = createRuntime(makeSnapshot("attacker", { offense: makeOffense("blade", 1, 2) }));
    const opponent = createRuntime(makeSnapshot("defender", { defense: makeDefense("guard", { immunity: 1 }) }));
    const maneuver = standardManeuver("sureBlow");
    expect(warriorScore(self, opponent, maneuver, false)).toBe(0);
    self.rollMods.push({ type: "roll", modifier: "meleeDamage", grade: 5 });
    expect(warriorScore(self, opponent, maneuver, false)).toBe(1);
  });

  it("counts armed advantage against an unarmed opponent before applying known immunity", () =>
  {
    const self = createRuntime(makeSnapshot("attacker", { offense: makeOffense("blade", 1, 2) }));
    const defender = makeSnapshot("defender", { defense: makeDefense("guard", { immunity: 1 }) });
    const opponent = createRuntime(defender);
    const unarmed = createRuntime({ ...defender, unarmedOffenseId: defender.defaultOffenseId });

    expect(canChooseSureBlow(self, opponent)).toBe(false);
    expect(canChooseSureBlow(self, unarmed)).toBe(true);
    expect(estimatedSureBlowGain(self, unarmed)).toBe(0.25);
  });

  it("only declares Pewny Cios in a duel where a choice exists before the reaction", () =>
  {
    const maneuver = standardManeuver("sureBlow");
    const self = makeSnapshot("attacker", {
      offense: makeOffense("blade", 1, 2), initiativeValue: 20, maneuvers: [maneuver],
    });
    const defender = makeSnapshot("defender", { defense: makeDefense("guard", { immunity: 1 }) });
    const ordinary = runCombat(self, defender, { seed: 1, maxRounds: 1, policyA: scriptedPolicy([maneuver.name]) });
    const againstUnarmed = runCombat(self, { ...defender, unarmedOffenseId: defender.defaultOffenseId },
      { seed: 1, maxRounds: 1, policyA: scriptedPolicy([maneuver.name]) });

    expect(ordinary.events.some(event => event.kind === "maneuver")).toBe(false);
    expect(againstUnarmed.events.filter(event => event.kind === "maneuver")).toMatchObject([{ maneuverId: maneuver.id }]);
    expect(againstUnarmed.events.find(event => event.kind === "attack" && event.actorId === self.id)).toMatchObject({
      warriorDice: { sureBlow: { pool: "leadingWeapon", grade: 2 } },
    });
  });

  it.each([
    { draw: 0, raw: 1, critical: false },
    { draw: 0.5, raw: 8, critical: true },
  ])("allows the k2 choice with a negative expected gain and deals $raw on the selected face", ({ draw, raw, critical }) =>
  {
    const offense = makeOffense("blade", 1, 1);
    offense.leadingWeapon.critical = { power: 6, range: 1 };
    const attacker = makeSnapshot("attacker", { offense });
    const defender = makeSnapshot("defender");
    const self = createRuntime(attacker);
    const opponent = createRuntime(defender);

    expect(canChooseSureBlow(self, opponent)).toBe(true);
    expect(estimatedSureBlowGain(self, opponent)).toBe(-3);
    const result = resolveAttack(attacker, defender, sequence(draw), { warriorDice: sureBlow });
    expect(result).toMatchObject({ raw, critical, warriorDice: { sureBlow: { criticalSuppressed: !critical } } });
  });

  it("adds no result or random draw when all eligible dice are removed", () =>
  {
    const attacker = makeSnapshot("attacker", { offense: makeOffense("blade", 1, 4) });
    const defender = makeSnapshot("defender", { defense: makeDefense("guard", { immunity: 1 }) });
    const random = sequence();
    const result = resolveAttack(attacker, defender, random, { warriorDice: sureBlow });

    expect(result.raw).toBe(0);
    expect(result.warriorDice).toBeUndefined();
    expect(random).not.toHaveBeenCalled();
  });
});

describe("Pewny Strzał and Stabilny Strzał", () =>
{
  const offense = makeOffense("bow", 1, 4, 2);
  const archer = makeSnapshot("archer", { attackKind: "rangedPhysical", offense });
  const shotOptions = { category: "bezpośrednie", distanceST: 4 } as const;

  it("uses a smaller Precision die and adds one to the test without changing damage", () =>
  {
    const attacker = { ...archer, precision: { grade: 4, value: 1, bonus: 2, testBonus: 1 } };
    const defender = makeSnapshot("defender", { reflexValue: 10 });
    const random = sequence(0.99, 0.99);
    const result = resolveRangedAttack(attacker, defender, random, { ...shotOptions, shotManeuver: "sureShot" });

    expect(result).toMatchObject({
      hit: true, attackRoll: 11, st: 10, raw: 10,
      shotTest: { maneuver: "sureShot", precisionGrade: 3, precisionBonus: 5, rolls: [11] },
    });
    expect(random).toHaveBeenCalledTimes(2);
  });

  it("applies cover to one threshold after rounding the average of the two complete tests", () =>
  {
    const attacker = { ...archer, precision: { ...archer.precision, testBonus: 1 } };
    const defender = makeSnapshot("defender", { reflexValue: 4 });
    const defenseSpent = createRoundDefense();
    const random = sequence(0, 0.99, 0.99);
    const options = { ...shotOptions, shotManeuver: "steadyShot", defenseSpent } as const;
    const hit = resolveRangedAttack(attacker, defender, random, options);

    expect(hit).toMatchObject({
      hit: true, attackRoll: 5, raw: 10, st: 4,
      shotTest: { maneuver: "steadyShot", precisionGrade: 3, precisionBonus: 1, rolls: [2, 7] },
    });
    expect(random).toHaveBeenCalledTimes(3);
    expect(defenseSpent.sources).toBe(1);

    const missRandom = sequence(0, 0.99);
    const miss = resolveRangedAttack(attacker, defender, missRandom, { ...options, shotReflex: 1 });

    expect(miss).toMatchObject({ hit: false, attackRoll: 5, st: 5, stWithoutCover: 4, raw: 0, shotTest: hit.shotTest });
    expect(missRandom).toHaveBeenCalledTimes(2);
    expect(defenseSpent.sources).toBe(1);
    const prepared = prepareRangedHitTest(attacker, defender, { ...options, shotReflex: 1 });
    expect(rangedHitChance(prepared)).toBeCloseTo(10 / 36);
    expect(rangedHitChance(prepared, prepared.stWithoutCover)).toBeCloseTo(21 / 36);
  });

  it("disallows a Sure Shot on k2 and keeps the ordinary shot fields and draws", () =>
  {
    const attacker = { ...archer, precision: { ...archer.precision, grade: 1, value: 4 } };
    const defender = makeSnapshot("defender");
    const random = sequence(0.5, 0);
    const result = resolveRangedAttack(attacker, defender, random, { ...shotOptions, shotManeuver: "sureShot" });

    expect(result).toMatchObject({ hit: true, attackRoll: 6, raw: 3 });
    expect(result).not.toHaveProperty("shotTest");
    expect(random).toHaveBeenCalledTimes(2);
  });

  it.each(["sureShot", "steadyShot"] as const)("leaves magical accuracy and damage rolls ordinary with %s", shotManeuver =>
  {
    const defender = makeSnapshot("defender");
    for (const [attacker, offenseOverride] of [[{ ...archer, attackKind: "rangedMagic" }, undefined], [archer, offense]] as const)
    {
      const random = sequence(0.99, 0);
      const result = resolveRangedAttack(attacker, defender, random, {
        ...shotOptions, shotManeuver, offenseOverride, warriorDice: sureBlow,
      });

      expect(result).toMatchObject({ hit: true, attackRoll: 6, raw: 3 });
      expect(result).not.toHaveProperty("shotTest");
      expect(result.warriorDice).toBeUndefined();
      expect(random).toHaveBeenCalledTimes(2);
    }
  });

  it("leaves a melee-only Sure Blow off a physical shot", () =>
  {
    const random = sequence(0.99, 0);
    const result = resolveRangedAttack(archer, makeSnapshot("defender"), random, {
      ...shotOptions, warriorDice: sureBlow,
    });

    expect(result).toMatchObject({ hit: true, attackRoll: 6, raw: 3 });
    expect(result.warriorDice).toBeUndefined();
  });

  it.each([
    { warrior: "sureShot", rolls: 1 },
    { warrior: "steadyShot", rolls: 2 },
  ] as const)("logs %s on a miss and spends the cooldown on declaration", ({ warrior, rolls }) =>
  {
    const maneuver = standardManeuver(warrior);
    const attacker = { ...archer, maneuvers: [maneuver] };
    const defender = makeSnapshot("defender", { reflexValue: 20, offense: makeOffense("empty", 0, 1) });
    const log = runCombat(attacker, defender, { seed: 1, maxRounds: 2, policyA: scriptedPolicy([maneuver.name]) });
    const shots = log.events.filter(event => event.kind === "rangedAttack");

    expect(log.events.filter(event => event.kind === "maneuver")).toMatchObject([{ maneuverId: maneuver.id }]);
    expect(shots).toHaveLength(2);
    expect(shots[0]).toMatchObject({ hit: false, raw: 0, shotTest: { maneuver: warrior } });
    expect(shots[0]?.shotTest?.rolls).toHaveLength(rolls);
    expect(shots[1]).toMatchObject({ hit: false, raw: 0 });
    expect(shots[1]).not.toHaveProperty("shotTest");
  });

  it.each(["sureShot", "steadyShot"] as const)("values %s only when it increases the chance to hit", warrior =>
  {
    const maneuver = standardManeuver(warrior);
    const self = createRuntime(archer);
    const opponent = createRuntime(makeSnapshot("defender"));
    expect(warriorScore(self, opponent, maneuver, false, 2)).toBeGreaterThan(0);
    expect(warriorScore(self, opponent, maneuver, false, 5)).toBeLessThan(0);
  });
});
