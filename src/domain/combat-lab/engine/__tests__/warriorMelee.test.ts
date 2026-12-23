import { describe, expect, it, vi } from "vitest";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { availableProactiveManeuvers } from "../actionEconomy";
import { scriptedPolicy } from "../ai/policy";
import { CombatLogBuilder } from "../CombatLog";
import { createRuntime } from "../CombatState";
import { hasForcedTest } from "../opponentMemory";
import { profileRuleNames } from "../profileRules";
import { resolveAttack } from "../resolveAttack";
import { runCombat } from "../runCombat";
import { expectedWarriorMeleeValue, resolveWarriorMelee } from "../warriorMelee";
import type { WarriorMeleeKind } from "../warriorMeleeOffense";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

const stat = (value: number, grade = 1) => ({ value, grade, bonus: 0, testBonus: 0 });
const firstFace = () => 0;

function maneuver(warrior: WarriorMeleeKind, grade: number, cooldown = 4)
{
  return {
    ...toManeuverDefinition({
      id: warrior + grade, name: profileRuleNames[warrior], description: "", grade, cooldown,
      castTime: "Standardowa", price: 1, tags: ["ofensywa"],
    }),
    warrior,
  };
}

function attacker(kind: WarriorMeleeKind, grade: number)
{
  const offense = makeOffense("test-weapon", 2, 2, 2);
  const snapshot = makeSnapshot("attacker", {
    initiativeValue: 30, offense, maxHp: 120, maneuvers: [maneuver(kind, grade)],
    characteristics: { strength: stat(8) }, attributes: { martialArt: stat(8) },
  });
  return kind === "professionalStrike" ? { ...snapshot, unarmedOffenseId: offense.id } : snapshot;
}

describe("Warrior melee contests", () =>
{
  const defender = createRuntime(makeSnapshot("defender", {
    characteristics: { strength: stat(3), dexterity: stat(5) },
    attributes: { martialArt: stat(1), artifice: stat(6) },
  }));

  it.each([
    { kind: "heavyBlow", defense: "artifice", modifiers: [-1, 0, 1], margins: [3, 4, 5], damage: [3, 6, 6] },
    { kind: "shatter", defense: "dexterity", modifiers: [-2, -1, 0], margins: [1, 2, 3], damage: [1, 2, 3] },
    { kind: "barrage", defense: "artifice", modifiers: [-2, -1, 0], margins: [0, 1, 2], damage: [0, 0, 0] },
    { kind: "furiousCharge", defense: "dexterity", modifiers: [-1, 0, 1], margins: [2, 3, 4], damage: [0, 0, 0] },
  ] as const)("applies all three $kind rank modifiers to the selected defense", data =>
  {
    for (const [index, modifier] of data.modifiers.entries())
    {
      const grade = index + 1;
      const log = new CombatLogBuilder(42);
      const random = vi.fn(firstFace);
      const added = resolveWarriorMelee(createRuntime(attacker(data.kind, grade)), defender, data.kind, grade, random, log);
      expect(random).toHaveBeenCalledTimes(2);
      expect(added.damage).toBe(data.damage[index]);
      expect(added.modifier?.kind).toBe(
        data.kind === "furiousCharge" || (data.kind === "barrage" && grade > 1) ? data.kind : undefined,
      );
      expect(log.build().events).toMatchObject([{
        kind: "contestedTest", margin: data.margins[index], win: data.margins[index]! > 0,
        warriorContest: { kind: data.kind, modifier, defense: data.defense, damage: data.damage[index],
          ...(data.kind === "heavyBlow" && { defenderModifier: -2 }) },
      }]);
    }
  });

  it.each([5, 6, 7])("retains the ordinary hit with a losing or small margin against Strength %i", strength =>
  {
    const source = attacker("heavyBlow", 1);
    source.skills.characteristics.strength = stat(5);
    const target = createRuntime(makeSnapshot("defender", { characteristics: { strength: stat(strength) } }));
    const log = new CombatLogBuilder(42);
    const bonus = resolveWarriorMelee(createRuntime(source), target, "heavyBlow", 1, firstFace, log);
    expect(bonus).toEqual({ damage: 0 });
    expect(log.build().events).toMatchObject([{
      margin: 6 - strength, warriorContest: { defense: "strength", defenderModifier: -2, damage: 0 },
    }]);
  });

  it("uses the chosen Strength defense to trigger Steel Resistance before reducing the hit", () =>
  {
    const source = attacker("heavyBlow", 1);
    source.offenses[0]!.damageBonus.bonus = 20;
    const target = {
      ...makeSnapshot("defender", { maxHp: 120, characteristics: { strength: stat(30) } }),
      steelResistance: 2,
    };
    expect(hasForcedTest(source, "strength")).toBe(true);
    expect(hasForcedTest(source, "fencing")).toBe(false);
    const fight = runCombat(source, target, {
      seed: 54, maxRounds: 1, policyA: scriptedPolicy([profileRuleNames.heavyBlow]),
    });
    expect(fight.events.find(event => event.kind === "contestedTest")).toMatchObject({
      warriorContest: { kind: "heavyBlow", defense: "strength", damage: 0 },
      opponentPerk: { perk: "steelResistance", rank: 2, timing: "nextAttack" },
    });
    expect(fight.events.filter(event => event.kind === "attack" && event.actorId === source.id)).toMatchObject([
      { steelResistance: { rank: 2, amount: 2 }, reduced: 2 },
    ]);
  });

  it.each(["shatter", "splitStrike"] as const)("uses melee attack type for %s even with the two-handed tag", kind =>
  {
    const source = attacker(kind, 1);
    source.maneuvers = source.maneuvers.map(m => ({ ...m, tags: [...m.tags, "dwuręczny"] }));
    const target = createRuntime(makeSnapshot("defender"));
    expect(availableProactiveManeuvers(createRuntime(source), target)).toHaveLength(1);
    expect(availableProactiveManeuvers(createRuntime({ ...source, attackKind: "rangedPhysical" }), target)).toHaveLength(0);
  });

  it("requires the selected profile to be unarmed for Professional Strike", () =>
  {
    const source = attacker("professionalStrike", 1);
    const target = createRuntime(makeSnapshot("defender"));
    expect(availableProactiveManeuvers(createRuntime(source), target)).toHaveLength(1);
    expect(availableProactiveManeuvers(createRuntime({ ...source, unarmedOffenseId: "other" }), target)).toHaveLength(0);
    expect(availableProactiveManeuvers(createRuntime({ ...source, unarmedOffenseId: undefined }), target)).toHaveLength(0);
  });

  it("lets a reaction interrupt the pending test while charging the declared cooldown", () =>
  {
    const source = attacker("heavyBlow", 1);
    const reaction = toManeuverDefinition({
      id: "stop", name: "Przerwanie", description: "", grade: 1, castTime: "Natychmiastowa",
      effects: [{ type: "status", status: "stagger", duration: 1 }], price: 1, tags: [],
    });
    const target = makeSnapshot("defender", { maxHp: 120, maneuvers: [reaction] });
    const fight = runCombat(source, target, {
      seed: 54, maxRounds: 2, policyA: scriptedPolicy([profileRuleNames.heavyBlow]), policyB: scriptedPolicy([reaction.name]),
    });
    const declaration = fight.events.findIndex(event => event.kind === "maneuver" && event.maneuverId === "heavyBlow1");
    const react = fight.events.findIndex(event => event.kind === "reaction" && event.maneuverId === "stop");
    const hit = fight.events.findIndex(event => event.kind === "attack" && event.actorId === source.id);
    expect(declaration).toBeGreaterThanOrEqual(0);
    expect(react).toBeGreaterThan(declaration);
    expect(hit).toBeGreaterThan(react);
    expect(fight.events[hit]).toMatchObject({ raw: expect.any(Number), staggered: true });
    expect(fight.events.filter(event => event.kind === "maneuver" && event.maneuverId === "heavyBlow1")).toHaveLength(1);
    expect(fight.events.some(event => event.kind === "contestedTest")).toBe(false);
  });

  it("resolves one reaction and one test before the single hit that carries its damage", () =>
  {
    const source = attacker("heavyBlow", 3);
    const reaction = toManeuverDefinition({
      id: "armor", name: "Zbroja", description: "", grade: 1, castTime: "Natychmiastowa",
      effects: [{ type: "stat", mode: "self", protection: 1, duration: 1 }], price: 1, tags: [],
    });
    const target = makeSnapshot("defender", { maxHp: 120, maneuvers: [reaction] });
    const fight = runCombat(source, target, {
      seed: 54, maxRounds: 1, policyA: scriptedPolicy([profileRuleNames.heavyBlow]), policyB: scriptedPolicy([reaction.name]),
    });
    const check = fight.events.find(event => event.kind === "contestedTest");
    const hits = fight.events.filter(event => event.kind === "attack").filter(event => event.actorId === source.id);
    expect(fight.events.filter(event => event.kind === "reaction" || event.kind === "contestedTest").map(event => event.kind))
      .toEqual(["reaction", "contestedTest"]);
    expect(check?.warriorContest?.damage).toBeGreaterThan(0);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.raw).toBeGreaterThan(check!.warriorContest!.damage);
    expect(fight.events.some(event => event.kind === "damage")).toBe(false);
  });
});

describe("Warrior melee weapon changes", () =>
{
  const defender = makeSnapshot("defender");

  it.each([
    ["professionalStrike", 1], ["professionalStrike", 2], ["professionalStrike", 3],
    ["splitStrike", 1], ["splitStrike", 2], ["splitStrike", 3],
  ] as const)("raises both active weapon pools for %s rank %i for one hit", (kind, grade) =>
  {
    const source = attacker(kind, grade);
    source.offenses[0]!.secondaryWeapon = { ...makeOffense("second", 1, 3).leadingWeapon };
    source.offenses[0]!.damageBonus = { amount: 1, grade: 2, bonus: 0, isPhantom: true };
    const modifier = resolveWarriorMelee(createRuntime(source), createRuntime(defender), kind, grade, firstFace, new CombatLogBuilder(42));
    const maxFace = () => 0.999;
    const plain = resolveAttack(source, defender, maxFace);
    const modified = resolveAttack(source, defender, maxFace, { meleeManeuver: modifier.modifier });
    expect(modified.raw - plain.raw).toBe(6 * grade);
    expect(expectedWarriorMeleeValue(createRuntime(source), createRuntime(defender), kind, grade)).toBe(3 * grade);
    expect(resolveAttack(source, defender, maxFace)).toEqual(plain);
  });

  it("adds a full phantom weapon die before immunity and carries normal critical damage", () =>
  {
    const source = attacker("barrage", 3);
    source.offenses[0]!.leadingWeapon = { ...makeOffense("sword", 1, 2, 2).leadingWeapon,
      isPhantom: true, critical: { power: 3, range: 0 } };
    const target = makeSnapshot("target", { defense: makeDefense("shield", { immunity: 2 }) });
    const rolled = resolveAttack(source, target, () => 0.999, { meleeManeuver: { kind: "barrage" } });
    expect(rolled).toMatchObject({ raw: 18, breakdown: { immunityDice: 0 }, critical: true });
  });

  it("drops the lowest face from the added die's pool, preserving dice from the other weapon", () =>
  {
    const source = attacker("furiousCharge", 3);
    source.offenses[0]!.secondaryWeapon = { ...makeOffense("secondary", 1, 2, 7).leadingWeapon };
    source.offenses[0]!.secondaryWeapon.critical.power = 3;
    const rolls = vi.fn(firstFace).mockReturnValueOnce(0).mockReturnValueOnce(0.5).mockReturnValueOnce(0).mockReturnValueOnce(0.999);
    const result = resolveAttack(source, defender, rolls, { meleeManeuver: { kind: "furiousCharge" } });
    expect(rolls).toHaveBeenCalledTimes(4);
    expect(result).toMatchObject({
      raw: 22, critical: true,
      warriorDice: { discardedWeapon: { pool: "secondaryWeapon", index: 0, grade: 2, face: 1 } },
    });
  });

  it("records the discarded last weapon die after immunity and discards its critical and bonus", () =>
  {
    const source = attacker("furiousCharge", 3);
    source.offenses[0]!.leadingWeapon.critical.power = 3;
    const target = makeSnapshot("immune", { defense: makeDefense("shield", { immunity: 2 }) });
    const onlyRoll = vi.fn(() => 0.999);
    const result = resolveAttack(source, target, onlyRoll, { meleeManeuver: { kind: "furiousCharge" } });
    expect(onlyRoll).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      raw: 0, critical: false, breakdown: { immunityDice: 2 },
      warriorDice: { discardedWeapon: { pool: "leadingWeapon", index: 0, grade: 2, face: 4 } },
    });
    expect(expectedWarriorMeleeValue(createRuntime(source), createRuntime(target), "furiousCharge", 3)).toBeCloseTo(0);
  });

  it("records the pending weapon change and discarded face in a complete duel", () =>
  {
    const source = attacker("furiousCharge", 3);
    const target = makeSnapshot("immune", { defense: makeDefense("shield", { immunity: 2 }) });
    const fight = runCombat(source, target, {
      seed: 54, maxRounds: 1, policyA: scriptedPolicy([profileRuleNames.furiousCharge]),
    });
    expect(fight.events.find(event => event.kind === "contestedTest")).toMatchObject({
      win: true, warriorContest: { kind: "furiousCharge" },
    });
    expect(fight.events.find(event => event.kind === "attack" && event.actorId === source.id)).toMatchObject({
      raw: 0, immunityDice: 2, meleeManeuver: { kind: "furiousCharge" },
      warriorDice: { discardedWeapon: { pool: "leadingWeapon", index: 0, grade: 2, face: expect.any(Number) } },
    });
  });

  it("does the discard within each advantage candidate before follow-up checks", () =>
  {
    const source = { ...attacker("furiousCharge", 3), followUpStrike: 1 };
    const random = vi.fn(firstFace)
      .mockReturnValueOnce(0).mockReturnValueOnce(0.25).mockReturnValueOnce(0.5)
      .mockReturnValueOnce(0).mockReturnValueOnce(0.75).mockReturnValueOnce(0.75);
    const resolve = resolveAttack(source, defender, random, {
      meleeManeuver: { kind: "furiousCharge" }, rollMods: [{ type: "roll", modifier: "advantage" }],
    });
    expect(resolve.raw).toBeGreaterThan(12);
    expect(resolve.warriorDice?.discardedWeapon).toMatchObject({ face: 1 });
    expect(resolve.followUpStrike?.roll).toBe(1);
  });
});
