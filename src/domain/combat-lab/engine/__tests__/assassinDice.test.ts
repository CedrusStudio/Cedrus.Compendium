import { describe, expect, it } from "vitest";
import { availableProactiveManeuvers } from "../actionEconomy";
import { createRuntime } from "../CombatState";
import { expectedAssassinHitDelta } from "../ai/assassinValue";
import { declaredThreat } from "../ai/declaredThreat";
import { expectedPreparedDamage } from "../ai/expectedDamage";
import { scriptedPolicy } from "../ai/policy";
import { reactionProjection } from "../ai/reactionProjection";
import { resolveAttack } from "../resolveAttack";
import { resolveRangedAttack } from "../resolveRangedAttack";
import { prepareDamageDice } from "../rollOffense";
import { runCombat } from "../runCombat";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

function twoWeapons()
{
  const offense = makeOffense("two-weapons", 1, 3, 2);
  offense.leadingWeapon.critical = { power: 3, range: 2 };
  offense.secondaryWeapon = { amount: 1, grade: 4, bonus: 1, isPhantom: true, critical: { power: 4, range: 1 } };
  return offense;
}

function maneuver(marker: NonNullable<ManeuverDefinition["warrior"]>, grade = 1): ManeuverDefinition
{
  const castTime = marker === "sixthSense" ? "Natychmiastowa" : "Standardowa";
  return {
    id: marker, name: marker, warrior: marker, castTime, effects: [], cooldown: 0,
    cost: { castTime }, grade, tags: [], hardRequirements: [], description: "", price: 1,
  };
}

describe("assassin dice rules", () =>
{
  it("does not value Deadly Precision when the critical reduction absorbs all its damage", () =>
  {
    const offense = makeOffense("k2", 1, 1);
    offense.leadingWeapon.critical = { power: 1, range: 1 };
    const attacker = createRuntime(makeSnapshot("a", {
      offense, attributes: { artifice: { grade: 1, value: 20, bonus: 0, testBonus: 0 } },
    }));
    const defender = createRuntime({ ...makeSnapshot("b"), criticalReduction: 30 });
    expect(expectedAssassinHitDelta(attacker, defender, maneuver("deadlyPrecision"), offense)).toBe(0);
    for (const face of [0, 0.99])
    {
      const normal = resolveAttack(attacker.snapshot, defender.snapshot, () => face);
      const changed = resolveAttack(attacker.snapshot, defender.snapshot, () => face, { assassinDice: { criticalPowerOverride: 20 } });
      expect(changed.dealt).toBe(normal.dealt);
    }
  });

  it("shares the critical reduction across both weapons and the phantom die from Throat Cut", () =>
  {
    const offense = makeOffense("k2", 1, 1);
    offense.leadingWeapon.critical = { power: 6, range: 0 };
    offense.secondaryWeapon = { ...offense.leadingWeapon };
    offense.damageBonus = { amount: 1, grade: 1, bonus: 0, isPhantom: true };
    const attacker = createRuntime(makeSnapshot("a", { offense }));
    const defender = createRuntime({ ...makeSnapshot("b"), criticalReduction: 10 });
    let totalGain = 0;
    const faces = [0, 0.99];
    for (const primary of faces)
      for (const secondary of faces)
        for (const phantom of faces)
        {
          const rolls = () => [primary, secondary, phantom].values();
          const base = rolls();
          const modified = rolls();
          const normal = resolveAttack(attacker.snapshot, defender.snapshot, () => base.next().value!);
          const cut = resolveAttack(attacker.snapshot, defender.snapshot, () => modified.next().value!, { assassinDice: { throatCut: {} } });
          totalGain += cut.dealt - normal.dealt;
        }
    expect(totalGain / 8).toBe(1.25);
    expect(expectedAssassinHitDelta(attacker, defender, maneuver("throatCut"), offense)).toBe(totalGain / 8);
  });

  it.each([
    { defenderArtifice: 120, suppressed: false, chance: 0, prevention: 0 },
    { defenderArtifice: 20, suppressed: false, chance: 0.25, prevention: 0.5 },
    { defenderArtifice: 0, suppressed: false, chance: 1, prevention: 3.5 },
    { defenderArtifice: 0, suppressed: true, chance: undefined, prevention: 0 },
  ])("forecasts Sixth Sense against precision with contest chance $chance and suppressed criticals $suppressed", (
    { defenderArtifice, suppressed, chance, prevention },
  ) =>
  {
    const offense = makeOffense("k2", 1, 1);
    offense.leadingWeapon.critical.range = 1;
    offense.damageBonus = { amount: 1, grade: 3, bonus: 0, isPhantom: false };
    const attacker = createRuntime(makeSnapshot("a", {
      offense, attributes: { artifice: { grade: 1, value: 20, bonus: 0, testBonus: 0 } },
    }));
    if (suppressed) attacker.critSuppressedRemaining = 1;
    const defender = createRuntime(makeSnapshot("d", {
      attributes: { artifice: { grade: 1, value: defenderArtifice, bonus: 0, testBonus: 0 } },
    }));
    const threat = declaredThreat(attacker, defender, "zwyczajne", {
      kind: "attack", action: { kind: "attack" }, supplement: maneuver("deadlyPrecision"), last: true,
    }, 5);
    expect(threat.precisionChance).toBe(chance);
    const { projection, diceDefenseGain } = reactionProjection(defender, attacker, { kind: "reaction", threat }, threat.expectedDamage);
    expect(diceDefenseGain(maneuver("sixthSense"), projection(defender))).toBeCloseTo(prevention);
  });

  it.each([[1, 3], [2, 5], [3, 7]])("uses only the maximum for All In grade %s", (rank, bonus) =>
  {
    const offense = twoWeapons();
    const a = makeSnapshot("A", { offense });
    const b = makeSnapshot("B");
    const attack = { assassinDice: { allInRank: rank } };
    const faces = [0.99, 0.8];
    expect(resolveAttack(a, b, () => faces.shift()!, attack)).toMatchObject({
      raw: 6 + 2 + 3 + 2 + bonus + 7 + 1,
      critical: true,
      assassinDice: {
        allIn: {
          rank, changes: [
            { weapon: "leadingWeapon", before: { power: 3, range: 2 }, after: { power: 5 + bonus, range: 0 } },
            { weapon: "secondaryWeapon", before: { power: 4, range: 1 }, after: { power: 5 + bonus, range: 0 } },
          ],
        },
      },
    });
    expect(resolveAttack(a, b, () => 0.8, attack)).toMatchObject({ raw: 5 + 2 + 7 + 1, critical: false });
    expect(offense.leadingWeapon.critical).toEqual({ power: 3, range: 2 });
  });

  it("uses the changed critical for immunity and critical damage reduction", () =>
  {
    const offense = twoWeapons();
    const a = makeSnapshot("A", { offense });
    const b = { ...makeSnapshot("B", { defense: makeDefense("guard", { immunity: 3 }) }), criticalReduction: 2 };
    expect(resolveAttack(a, b, () => 0.99, { assassinDice: { allInRank: 2 } })).toMatchObject({
      raw: 19, dealt: 17, critical: true,
      breakdown: { immunityDice: 1, criticalReduction: 2 },
      assassinDice: { allIn: { changes: [{ weapon: "secondaryWeapon" }] } },
    });
  });

  it("does not restore criticals under stagger or critical suppression", () =>
  {
    const a = makeSnapshot("A", { offense: twoWeapons() });
    const b = makeSnapshot("B");
    for (const disabled of [{ attackerStaggered: true }, { suppressCrit: true }])
    {
      const hit = resolveAttack(a, b, () => 0.99, { ...disabled, assassinDice: { allInRank: 3, criticalPowerOverride: 20 } });
      expect(hit.critical).toBe(false);
      expect(hit.assassinDice).toBeUndefined();
    }
  });

  it("applies All In only on a physical shot that hits", () =>
  {
    const a = makeSnapshot("A", { offense: twoWeapons(), attackKind: "rangedPhysical", precisionValue: 20 });
    const b = makeSnapshot("B");
    const options = { category: "bezpośrednie" as const, distanceST: 5, assassinDice: { allInRank: 1 } };
    expect(resolveRangedAttack(a, b, () => 0.99, options)).toMatchObject({
      hit: true, critical: true, assassinDice: { allIn: { rank: 1 } },
    });
    expect(resolveRangedAttack(a, b, () => 0.99, { ...options, distanceST: 50 }).assassinDice).toBeUndefined();
    expect(resolveRangedAttack({ ...a, attackKind: "rangedMagic" }, b, () => 0.99, options).assassinDice).toBeUndefined();
  });

  it("uses each selected source for Assassin Move before immunity and preserves each damage pool's flat bonus", () =>
  {
    const offense = twoWeapons();
    offense.damageBonus = { amount: 1, grade: 1, bonus: 2, isPhantom: false };
    offense.additionalDamageBonus = { amount: 2, grade: 2, bonus: 3, isPhantom: false };
    const a = makeSnapshot("A", { offense });
    const b = makeSnapshot("B", { defense: makeDefense("guard", { immunity: 2 }) });
    const result = resolveAttack(a, b, () => 0.99, {
      assassinDice: { assassinMove: { weapon: "secondaryWeapon", pool: "additionalDamageBonus" } },
    });
    expect(result).toMatchObject({
      raw: 6 + 2 + 3 + 2 * (8 + 1 + 4) + 2 + 3, critical: true,
      breakdown: { immunityDice: 2 },
      assassinDice: { assassinMove: { weapon: "secondaryWeapon", pool: "additionalDamageBonus", previousGrade: 2, grade: 4, survived: true } },
    });
    expect(offense.additionalDamageBonus.amount).toBe(2);
    expect(offense.secondaryWeapon?.amount).toBe(1);
  });

  it("copies only the selected critical to one phantom damage die and applies critical reduction", () =>
  {
    const offense = twoWeapons();
    offense.damageBonus = { amount: 1, grade: 1, bonus: 2, isPhantom: true };
    offense.additionalDamageBonus = { amount: 2, grade: 3, bonus: 3, isPhantom: true };
    const a = makeSnapshot("A", { offense });
    const b = { ...makeSnapshot("B", { defense: makeDefense("guard", { immunity: 3 }) }), criticalReduction: 7 };
    const result = resolveAttack(a, b, () => 0.99, {
      assassinDice: { throatCut: { weapon: "leadingWeapon", pool: "additionalDamageBonus" } },
    });
    expect(result).toMatchObject({
      raw: 8 + 1 + 4 + 2 + 2 + 6 + 6 + 3 + 3, critical: true,
      breakdown: { immunityDice: 1, criticalReduction: 7 },
      assassinDice: {
        throatCut: { weapon: "leadingWeapon", pool: "additionalDamageBonus", critical: { power: 3, range: 2 }, face: 6, criticalDamage: 3 },
      },
    });
  });

  it("does not offer conversion of a phantom die, nor a throat cut without a phantom pool", () =>
  {
    const offense = twoWeapons();
    offense.damageBonus = { amount: 1, grade: 1, bonus: 0, isPhantom: true };
    offense.additionalDamageBonus = { amount: 1, grade: 2, bonus: 0, isPhantom: false };
    const a = makeSnapshot("A", { offense, maneuvers: [maneuver("assassinMove"), maneuver("throatCut")] });
    const offered = (throatCutPool: "damageBonus" | "additionalDamageBonus", assassinMovePool: "damageBonus" | "additionalDamageBonus") =>
      availableProactiveManeuvers(createRuntime({ ...a, assassinDice: { throatCutPool, assassinMovePool } }));
    expect(offered("damageBonus", "additionalDamageBonus")).toHaveLength(2);
    expect(offered("additionalDamageBonus", "damageBonus")).toEqual([]);
    expect(availableProactiveManeuvers(createRuntime({ ...a, attackKind: "rangedMagic" }))).toEqual([]);
  });

  it("grants Weak Point dice only for actual immunity removals, including on a shot", () =>
  {
    const offense = twoWeapons();
    offense.damageBonus = { amount: 2, grade: 1, bonus: 0, isPhantom: true };
    const a = makeSnapshot("A", { offense, attackKind: "rangedPhysical", precisionValue: 20 });
    const b = makeSnapshot("B", { defense: makeDefense("guard", { immunity: 6 }) });
    const assassinDice = { weakPoint: true };
    const options = { category: "bezpośrednie" as const, distanceST: 5, assassinDice };
    expect(resolveRangedAttack(a, b, () => 0.99, options)).toMatchObject({
      raw: 8 + 1 + 4 + 2 + 2 + 4,
      breakdown: { immunityDice: 1 },
      assassinDice: { weakPoint: { grade: 2, removedDice: 1, faces: [4] } },
    });
    expect(resolveAttack(a, makeSnapshot("C"), () => 0.99, { assassinDice }).assassinDice).toBeUndefined();
    expect(resolveAttack({ ...a, deflectedWeapon: "leadingWeapon" }, b, () => 0.99, { assassinDice, deflected: true }).assassinDice).toBeUndefined();
  });

  it("raises one chosen phantom damage die before reducing ordinary dice", () =>
  {
    const offense = twoWeapons();
    offense.damageBonus = { amount: 1, grade: 1, bonus: 2, isPhantom: false };
    offense.additionalDamageBonus = { amount: 2, grade: 3, bonus: 3, isPhantom: true };
    const a = makeSnapshot("A", { offense });
    const b = makeSnapshot("B", { defense: makeDefense("guard", { immunity: 1 }) });
    const assassinDice = { sixthSense: { pool: "additionalDamageBonus" as const } };
    expect(resolveAttack(a, b, () => 0.99, { assassinDice })).toMatchObject({
      raw: 8 + 1 + 4 + 2 + 3 + 6 + 10,
      breakdown: { immunityDice: 2 },
      assassinDice: { sixthSense: {
        immunity: 1, removedDice: 2, extraRemoved: 1,
        pool: "additionalDamageBonus", isPhantom: true, previousGrade: 3, grade: 5, face: 10,
      } },
    });
    const prepared = prepareDamageDice(offense, 1, [], true, false, undefined, false, undefined, undefined, assassinDice);
    expect(expectedPreparedDamage(prepared)).toBe(4.5 + 1 + 1 + 2 + 3 + 3.5 + 5.5);
    expect(offense.additionalDamageBonus).toMatchObject({ amount: 2, grade: 3, bonus: 3 });
  });

  it("can remove the increased die when immunity reaches that ordinary die", () =>
  {
    const offense = makeOffense("single", 1, 5);
    offense.damageBonus = { amount: 1, grade: 1, bonus: 2, isPhantom: false };
    const a = makeSnapshot("A", { offense });
    const b = makeSnapshot("B");
    const assassinDice = { sixthSense: {} };
    const result = resolveAttack(a, b, () => 0.99, { assassinDice });
    expect(result).toMatchObject({
      raw: 12, breakdown: { immunityDice: 1 },
      assassinDice: { sixthSense: { immunity: 1, removedDice: 1, pool: "damageBonus", previousGrade: 1, grade: 3 } },
    });
    expect(result.assassinDice?.sixthSense?.face).toBeUndefined();
  });

  it("keeps the copied critical on the same phantom die when Sixth Sense raises its grade", () =>
  {
    const offense = twoWeapons();
    offense.damageBonus = { amount: 1, grade: 3, bonus: 0, isPhantom: true };
    const a = makeSnapshot("A", { offense });
    const b = makeSnapshot("B", { defense: makeDefense("guard", { immunity: 2 }) });
    const assassinDice = { throatCut: { weapon: "leadingWeapon" as const }, sixthSense: {} };
    expect(resolveAttack(a, b, () => 0.99, { assassinDice })).toMatchObject({
      raw: 8 + 1 + 4 + 10 + 3,
      breakdown: { immunityDice: 1 },
      assassinDice: {
        throatCut: { pool: "damageBonus", face: 10, criticalDamage: 3 },
        sixthSense: { pool: "damageBonus", face: 10, removedDice: 1, extraRemoved: 0 },
      },
    });
    const prepared = prepareDamageDice(offense, 2, [], true, false, undefined, false, undefined, undefined, assassinDice);
    expect(expectedPreparedDamage(prepared)).toBeCloseTo(4.5 + 1 + 1 + 5.5 + 0.9);
  });

  it("selects the other eligible damage pool if Assassin Move spends the preferred one", () =>
  {
    const offense = twoWeapons();
    offense.damageBonus = { amount: 1, grade: 1, bonus: 0, isPhantom: false };
    offense.additionalDamageBonus = { amount: 1, grade: 3, bonus: 0, isPhantom: true };
    const a = { ...makeSnapshot("A", {
      offense, maneuvers: [maneuver("assassinMove")], initiativeValue: 30, maxHp: 180,
    }), assassinDice: { sixthSensePool: "damageBonus" as const } };
    const b = makeSnapshot("B", { maneuvers: [maneuver("sixthSense")], maxHp: 180 });
    const log = runCombat(a, b, { seed: 39, maxRounds: 1, policyA: scriptedPolicy(["assassinMove"]), policyB: scriptedPolicy(["sixthSense"]) });
    expect(log.events.find(e => e.kind === "reaction")).toMatchObject({ sixthSense: { pool: "additionalDamageBonus", grade: 5 } });
    expect(log.events.find(e => e.kind === "attack" && e.actorId === "A")).toMatchObject({
      assassinDice: {
        assassinMove: { pool: "damageBonus" },
        sixthSense: { pool: "additionalDamageBonus", grade: 5, removedDice: 1, extraRemoved: 1 },
      },
    });
  });

  it.each(["meleeDamage", "extraDie"] as const)("can raise a known %s die in the absence of a base damage die", modifier =>
  {
    const offense = makeOffense("base", 1, 1);
    const a = makeSnapshot("A", { offense });
    const b = makeSnapshot("B");
    const rollMods = [{ type: "roll" as const, modifier, grade: 1 }];
    expect(resolveAttack(a, b, () => 0.99, { rollMods, assassinDice: { sixthSense: {} } })).toMatchObject({
      raw: 6, breakdown: { immunityDice: 1 },
      assassinDice: { sixthSense: {
        previousGrade: 1, grade: 3, face: 6, pool: modifier === "meleeDamage" ? "maneuverDamage" : "extraDie",
      } },
    });
  });

  it.each(["melee", "rangedPhysical", "rangedMagic"] as const)("rechecks the legal reaction window for %s", attackKind =>
  {
    const offense = twoWeapons();
    offense.damageBonus = { amount: 1, grade: 1, bonus: 0, isPhantom: false };
    offense.additionalDamageBonus = { amount: 1, grade: 2, bonus: 0, isPhantom: true };
    const a = { ...makeSnapshot("A", { offense, attackKind, precisionValue: 20, initiativeValue: 30, maxHp: 180 }),
      assassinDice: { sixthSensePool: "additionalDamageBonus" as const } };
    const b = makeSnapshot("B", { maneuvers: [maneuver("sixthSense")], maxHp: 180 });
    const options = { seed: 39, maxRounds: 1, policyB: scriptedPolicy(["sixthSense"]) };
    const log = runCombat(a, b, options);
    const reaction = log.events.find(e => e.kind === "reaction");
    if (attackKind === "rangedMagic")
    {
      expect(reaction).toBeUndefined();
      return;
    }
    expect(reaction).toMatchObject({ maneuverId: "sixthSense", sixthSense: { pool: "additionalDamageBonus", grade: 4, immunity: 1 } });
    expect(log.events.find(e => (e.kind === "attack" || e.kind === "rangedAttack") && e.actorId === "A"))
      .toMatchObject({ assassinDice: { sixthSense: { grade: 4, removedDice: 1 } } });
    const fists = makeOffense("fists", 1, 2);
    const bare = { ...a, offenses: [fists], defaultOffenseId: fists.id, unarmedOffenseId: fists.id, assassinDice: undefined };
    expect(runCombat(bare, b, options).events.find(e => e.kind === "reaction")).toBeUndefined();
  });

  it("declares All In and records it on the next physical hit", () =>
  {
    const a = makeSnapshot("A", {
      offense: twoWeapons(), maneuvers: [maneuver("allIn", 2)], maxHp: 180, initiativeValue: 30,
    });
    const b = makeSnapshot("B", { maxHp: 180 });
    const log = runCombat(a, b, { seed: 39, maxRounds: 1, policyA: scriptedPolicy(["allIn"]) });
    expect(log.events.find(e => e.kind === "maneuver")).toMatchObject({ maneuverId: "allIn" });
    expect(log.events.filter(e => e.kind === "attack").find(e => e.actorId === "A"))
      .toMatchObject({ assassinDice: { allIn: { rank: 2 } } });
  });

  it.each(["melee", "rangedPhysical"] as const)("uses the won Deadly Precision contest on only its %s hit", attackKind =>
  {
    const offense = twoWeapons();
    const a = makeSnapshot("A", {
      attackKind, offense, maneuvers: [maneuver("deadlyPrecision")], precisionValue: 20, initiativeValue: 30, maxHp: 180,
      attributes: { artifice: { grade: 4, value: 12, bonus: 3, testBonus: 20 } },
    });
    const b = makeSnapshot("B", { maxHp: 180 });
    let declared = false;
    const log = runCombat(a, b, {
      seed: 39, maxRounds: 2, policyA: {
        name: "declare precision once",
        chooseAction: (_self, _opponent, options) =>
        {
          const option = !declared && options.find(action => action.kind === "maneuver" && action.maneuver.warrior === "deadlyPrecision");
          if (option)
          {
            declared = true;
            return option;
          }
          return options[0]!;
        },
      },
    });
    const hitKind = attackKind === "melee" ? "attack" : "rangedAttack";
    const hits = log.events.filter(e => (e.kind === "attack" || e.kind === "rangedAttack") && e.kind === hitKind && e.actorId === "A");
    const contestIndex = log.events.findIndex(e => e.kind === "contestedTest");
    expect(contestIndex).toBeGreaterThan(-1);
    expect(log.events.indexOf(hits[0]!)).toBeGreaterThan(contestIndex);
    expect(hits[0]).toMatchObject({ assassinDice: { deadlyPrecision: {
      power: 15,
      changes: [
        { weapon: "leadingWeapon", after: { power: 15, range: 2 } },
        { weapon: "secondaryWeapon", after: { power: 15, range: 1 } },
      ],
    } } });
    expect(hits[1]).toBeDefined();
    expect(hits[1]).not.toHaveProperty("assassinDice");
  });
});
