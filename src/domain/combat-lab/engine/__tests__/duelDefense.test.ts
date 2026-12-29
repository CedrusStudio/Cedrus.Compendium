import { describe, expect, it } from "vitest";
import { collectAbilityEvidence } from "../../analysis/abilityEvidence";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { duelRanks, type DuelRule } from "../duelRules";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";
import { activeBuffProfiles, createRuntime } from "../CombatState";
import { defenseForHit } from "../buffs";
import { declareDefense } from "../warriorRuntime";
import { availableReactiveManeuvers } from "../actionEconomy";
import { resolveAttack } from "../resolveAttack";
import { resolveRangedAttack } from "../resolveRangedAttack";
import { scriptedPolicy, valuePolicy } from "../ai/policy";
import { runCombat } from "../runCombat";
import { duelManeuver, ruleNotes } from "../ruleCoverage";

function definition(key: DuelRule, grade = 1)
{
  const row = duelRanks.find(r => r.rule === key && r.grade === grade)!;
  return duelManeuver(toManeuverDefinition({
    id: key, name: row.name, price: 1, description: row.description, grade, tags: [...row.tags],
    castTime: row.castTime, cooldown: row.cooldown, structuredRequirements: [...(row.structuredRequirements ?? [])],
    ...(row.historicalReason && { simulatable: false, unsupportedReason: row.historicalReason }),
  }));
}

const hands = makeOffense("hands", 1, 4, 2);
hands.secondaryWeapon = { ...hands.leadingWeapon, isPhantom: true, grade: 1 };
hands.damageBonus = { amount: 1, grade: 3, bonus: 3, isPhantom: false };
const actor = makeSnapshot("A", { offense: hands, initiativeValue: 30 });
const target = makeSnapshot("B");
const high = { grade: 3, value: 30, bonus: 0, testBonus: 0 };
const highRoll = () => 0.99;

describe("physical reactions", () =>
{
  it("doubles the entire pool once, preserves spent points and expires after this round", () =>
  {
    const instinct = definition("survivalInstinct");
    const b = makeSnapshot("B", { defense: makeDefense("d", { dodge: 8 }), maneuvers: [instinct], maxHp: 120 });
    const defender = createRuntime(b);
    defender.defenseSpent.dodge = 3;
    expect(availableReactiveManeuvers(defender, "shot", false, true)).toHaveLength(1);
    expect(declareDefense(defender, instinct)).toEqual({ dodgeGrant: 8 });
    const defense = defenseForHit(b, activeBuffProfiles(defender), false)!;
    expect(defense.dodge - defender.defenseSpent.dodge).toBe(13);
    const log = runCombat(actor, b, { seed: 1, maxRounds: 2, policyB: scriptedPolicy([instinct.name]) });
    expect(log.events.filter(e => e.kind === "reaction")).toHaveLength(1);
    const attacks = log.events.filter(e => e.kind === "attack" && e.targetId === "B");
    expect(attacks).toHaveLength(2);
    expect(attacks[1]).toMatchObject({ reduced: 8 });
  });

  it.each([1, 2, 3])("only requires an incoming unarmed blow for feint rank %i", grade =>
  {
    const move = definition("nimbleFeint", grade);
    const defender = makeSnapshot("B", { maneuvers: [move] });
    const runtime = createRuntime(defender);
    expect(availableReactiveManeuvers(runtime, "zwyczajne", false, true)).toEqual([]);
    expect(availableReactiveManeuvers(runtime, "zwyczajne", true, true)).toHaveLength(1);
    expect(availableReactiveManeuvers(runtime, "shot", true, true)).toEqual([]);
    expect(ruleNotes(defender, actor).some(note => note.name === move.name)).toBe(true);
    const fist = { ...actor, unarmedOffenseId: hands.id };
    const log = runCombat(fist, defender, { seed: 0, maxRounds: 1, policyB: valuePolicy });
    expect(log.events).toContainEqual(expect.objectContaining({ kind: "reaction", dodgeGrant: grade }));
    expect(collectAbilityEvidence(log, [fist, defender])[0]?.observations.map(o => o.kind)).toContain("capacity");
  });

  it.each(["strikeDeflection", "antiZeal"] as const)("never spends %s against magic or independent effects", key =>
  {
    const defender = createRuntime({ ...target, maneuvers: [definition(key)] });
    expect(availableReactiveManeuvers(defender, "blokowane", false, true)).toEqual([]);
    expect(availableReactiveManeuvers(defender, "zwyczajne", false, false)).toEqual([]);
    for (const window of ["zwyczajne", "shot"] as const)
      expect(availableReactiveManeuvers(defender, window, false, true)).toHaveLength(1);
  });

  it("deflects the selected phantom die between stagger and immunity without suppressing other criticals", () =>
  {
    const offense = structuredClone(hands);
    offense.leadingWeapon.critical.power = 4;
    const attacker = { ...actor, offenses: [offense], deflectedWeapon: "secondaryWeapon" as const };
    const result = resolveAttack(attacker, target, highRoll, { deflected: true });
    expect(result).toMatchObject({ deflectedWeapon: "secondaryWeapon", critical: true, raw: 23 });
    const immune = makeSnapshot("B", { defense: makeDefense("d", { immunity: 1 }) });
    expect(resolveAttack(attacker, immune, highRoll, { attackerStaggered: true, deflected: true }))
      .toMatchObject({ deflectedWeapon: "leadingWeapon", breakdown: { immunityDice: 1 }, raw: 3 });
    expect(offense.secondaryWeapon?.amount).toBe(1);
  });

  it("removes one die after adding the maneuver die and before discarding the worst roll", () =>
  {
    const single = makeSnapshot("A", { offense: makeOffense("sword", 1, 3) });
    expect(resolveAttack(single, target, highRoll, { deflected: true, meleeManeuver: { kind: "barrage" } }))
      .toMatchObject({ raw: 6, deflectedWeapon: "leadingWeapon" });
    expect(resolveAttack(single, target, highRoll, { deflected: true, meleeManeuver: { kind: "furiousCharge" } }))
      .toMatchObject({ raw: 0, deflectedWeapon: "leadingWeapon", warriorDice: { discardedWeapon: { face: 6 } } });
  });

  it("keeps the phantom copy even if the remaining weapon is deflected", () =>
  {
    const single = makeSnapshot("A", { offense: makeOffense("sword", 2, 5) });
    expect(resolveAttack(single, target, highRoll, { deflected: true, attackerStaggered: true, chessSwap: true }))
      .toMatchObject({ raw: 4, deflectedWeapon: "leadingWeapon", chessSwap: { phantomRolls: [4] } });
  });

  it("records deflection on a won contest, and never carries an unused removal to the next shot", () =>
  {
    const move = definition("strikeDeflection");
    const defender = makeSnapshot("B", { attributes: { artifice: high }, maneuvers: [move], maxHp: 200 });
    for (const hit of [true, false])
    {
      const shooter = { ...actor, attackKind: "rangedPhysical" as const, precision: { ...high, value: hit ? 30 : -30 }, maxHp: 200 };
      const log = runCombat(shooter, defender, { seed: 2, maxRounds: 2, policyB: scriptedPolicy([move.name]) });
      const attacks = log.events.filter(e => e.kind === "rangedAttack");
      expect(attacks).toHaveLength(2);
      expect(attacks[0]?.deflectedWeapon).toBe(hit ? "secondaryWeapon" : undefined);
      expect(attacks[1]?.deflectedWeapon).toBeUndefined();
      const traces = collectAbilityEvidence(log, [shooter, defender]).find(r => r.id === move.id)!.observations;
      expect(traces.map(row => row.kind)).toEqual(expect.arrayContaining(["reactive", "active", hit ? "effect" : "limited"]));
    }
  });

  it("credits only the surviving rolled dice and shares the temporary layer with Steel Resistance", () =>
  {
    const b = makeSnapshot("B", { defense: makeDefense("d", { immunity: 1, parry: 5 }) });
    const spent = createRuntime(b).defenseSpent;
    const result = resolveAttack(actor, b, highRoll, { antiZeal: true, temporaryReductionCapacity: 2, defenseSpent: spent,
      rollMods: [{ type: "roll", modifier: "extraDie", grade: 2 }] });
    expect(result.antiZeal).toEqual({ dice: 3, used: 3 });
    expect(result.breakdown.temporaryReduction).toBe(5);
    expect(spent.parry).toBe(5);
    const placed = resolveAttack(actor, target, highRoll, { antiZeal: true, warriorDice: { instinctiveAttack: 2 } });
    expect(placed.antiZeal?.dice).toBe(2);
  });

  it("includes a phantom Jager die but excludes a placed weapon die", () =>
  {
    const shooter = { ...actor, attackKind: "rangedPhysical" as const, precision: high };
    const options = { category: "bezpośrednie" as const, distanceST: 4, antiZeal: true, shotGrade: 1 };
    const shoot = (shotManeuver: "jager" | "sensibleShot") =>
      resolveRangedAttack(shooter, target, highRoll, { ...options, shotManeuver });
    expect(shoot("jager").antiZeal).toEqual({ dice: 4, used: 4 });
    expect(shoot("sensibleShot").antiZeal).toEqual({ dice: 2, used: 2 });
  });

  it("can spend Anti-Zeal on Jager against immunity, but saves Deflection against a fully removed weapon", () =>
  {
    const single = makeOffense("bow", 1, 3);
    single.damageBonus.bonus = 10;
    const shooter = { ...actor, attackKind: "rangedPhysical" as const, precision: high, offenses: [single],
      defaultOffenseId: single.id, maneuvers: [definition("jager")] };
    for (const key of ["antiZeal", "strikeDeflection"] as const)
    {
      const defender = makeSnapshot("B", { defense: makeDefense("d", { immunity: 1 }), maneuvers: [definition(key)] });
      const log = runCombat(shooter, defender, { seed: 1, policyA: scriptedPolicy(["Jager"]), policyB: valuePolicy, maxRounds: 1 });
      expect(log.events.filter(e => e.kind === "reaction")).toHaveLength(key === "antiZeal" ? 1 : 0);
      if (key === "antiZeal")
        expect(log.events).toContainEqual(expect.objectContaining({ kind: "rangedAttack", antiZeal: { dice: 1, used: 1 } }));
    }
  });

  it("separates anti-zeal capacity from actual mitigation and discards it immediately", () =>
  {
    const move = definition("antiZeal");
    const b = makeSnapshot("B", { defense: makeDefense("d", { resistance: 100 }), maneuvers: [move] });
    const log = runCombat(actor, b, { seed: 4, maxRounds: 2, policyB: scriptedPolicy([move.name]) });
    const hits = log.events.filter(e => e.kind === "attack" && e.actorId === "A");
    expect(hits[0]).toMatchObject({ antiZeal: { dice: 3, used: 0 } });
    expect(hits[1]).not.toHaveProperty("antiZeal");
    const trace = collectAbilityEvidence(log, [actor, b]).find(r => r.id === move.id)!;
    expect(trace.observations.map(row => row.kind)).toEqual(expect.arrayContaining(["reactive", "capacity", "limited"]));
  });
});
