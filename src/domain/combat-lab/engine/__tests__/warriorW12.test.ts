import { describe, expect, it } from "vitest";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { canReplay, reproduceFight } from "../../persistence/reproduceFight";
import { COMBAT_RULES_VERSION, type SavedSimulationConfiguration } from "../../persistence/SavedSimulation";
import { describeEvent } from "../../replay/describeEvent";
import { availableProactiveManeuvers, availableReactiveManeuvers } from "../actionEconomy";
import { basicAttackPolicy, scriptedPolicy, valuePolicy } from "../ai/policy";
import { activeBuffProfiles, createRuntime } from "../CombatState";
import { canCoverChangeShot } from "../ai/suddenCover";
import { resolveRangedAttack } from "../resolveRangedAttack";
import { resolveAttack } from "../resolveAttack";
import { duelManeuver, ruleNotes } from "../ruleCoverage";
import { runCombat } from "../runCombat";
import { w12WarriorManeuverReviews } from "../warriorManeuvers";
import { declareDefense } from "../warriorRuntime";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

const stat = { grade: 4, value: 10, bonus: 2, testBonus: 4 };
const ranked = w12WarriorManeuverReviews.map(r => duelManeuver(toManeuverDefinition({
  id: r.rule + r.grade, name: r.name, grade: r.grade, castTime: r.castTime, cooldown: r.cooldown,
  price: 1, tags: [], description: r.original, structuredRequirements: [...r.structuredRequirements],
})));

describe("W12 paired declarations and frozen inputs", () =>
{
  it.each(ranked)("replays $name $grade, withholds it in an ineligible scenario and rejects a prior version", m =>
  {
    const reaction = m.warrior === "cunningMove";
    const ranged = m.warrior === "sureShot" || m.warrior === "steadyShot";
    const fists = m.warrior === "relentlessBlows";
    const a = makeSnapshot("A", {
      maneuvers: [m], offense: makeOffense("a", 2, 4, 8), maxHp: 200,
      initiativeValue: reaction ? 0 : 30, attackKind: ranged ? "rangedPhysical" : "melee",
      attributes: { artifice: stat, martialArt: stat }, precisionValue: 20,
    });
    const b = makeSnapshot("B", { initiativeValue: reaction ? 30 : 0, maxHp: 200 });
    if (fists)
    {
      a.unarmedOffenseId = a.defaultOffenseId;
      b.unarmedOffenseId = b.defaultOffenseId;
    }
    const saved: SavedSimulationConfiguration = {
      rulesVersion: COMBAT_RULES_VERSION, a, b, count: 1, seedStart: 1123, maxRounds: 1,
      policyA: { name: "scripted", sequence: [m.name] },
    };
    const restored: SavedSimulationConfiguration = JSON.parse(JSON.stringify(saved));
    const actual = reproduceFight(restored, saved.seedStart);
    expect(actual).toEqual(runCombat(a, b, {
      seed: saved.seedStart, policyA: scriptedPolicy([m.name]), policyB: basicAttackPolicy, maxRounds: 1,
    }));
    expect(actual.events).toContainEqual(expect.objectContaining({
      kind: reaction ? "reaction" : "maneuver", actorId: "A", maneuverId: m.id,
    }));
    const labels = actual.events.map(event => describeEvent(event, id => id));
    expect(labels.some(text => text.includes(reaction ? "puli redukcji ogólnej" : m.name + " ·"))).toBe(true);
    expect(canReplay({ ...restored, rulesVersion: "duel-11" })).toBe(true);
    for (const version of ["duel-6", "duel-7", "duel-8", "duel-9", "duel-10"])
    {
      expect(canReplay({ ...restored, rulesVersion: version })).toBe(false);
      expect(canReplay({ ...restored, rulesVersion: version, a: b, b: a })).toBe(false);
    }
    const invalid = reaction
      ? makeSnapshot("X", { maneuvers: [m] })
      : { ...a, attackKind: ranged ? "melee" as const : "rangedMagic" as const };
    const actor = createRuntime(invalid);
    expect(availableProactiveManeuvers(actor, createRuntime(b))).toEqual([]);
    expect(availableReactiveManeuvers(actor, "zwyczajne")).toEqual([]);
    expect(ruleNotes(invalid, b).some(note => note.name === m.name)).toBe(true);
  });

  it("keeps compatible duel-10 variants apart from earlier rules", () =>
  {
    const a = { ...makeSnapshot("A"), balanceVariant: true as const, balance: { grade: 3, bonus: 3 } };
    const saved = { a, b: makeSnapshot("B"), count: 1, seedStart: 0, maxRounds: 1, rulesVersion: "duel-10" };
    expect(reproduceFight(saved, 0).events.length).toBeGreaterThan(0);
    expect(canReplay({ ...saved, rulesVersion: "duel-9" })).toBe(false);
  });
});

describe("W12 modifiers", () =>
{
  it("uses the current distance and actual dice for aim and cover decisions", () =>
  {
    const a = makeSnapshot("A", {
      attackKind: "rangedPhysical", precisionValue: 4, initiativeValue: 30,
      maneuvers: ranked.filter(m => m.warrior === "sureShot" || m.warrior === "steadyShot"),
    });
    a.precision.grade = 4;
    const b = makeSnapshot("B", { reflexValue: 0 });
    const first = (distanceST: number) => runCombat(a, b, {
      seed: 1, distanceST, policyA: valuePolicy, maxRounds: 1,
    }).events.find(e => e.kind === "maneuver");
    expect(first(5)).toMatchObject({ maneuverName: "Pewny Strzał" });
    expect(first(8)).toMatchObject({ maneuverName: "Stabilny Strzał" });
    expect(first(11)).toBeUndefined();
    const shooter = createRuntime(a);
    const target = createRuntime({ ...b, reflex: { ...b.reflex, value: 11 } });
    expect(canCoverChangeShot(target, shooter, 5, "sureShot")).toBe(false);
    expect(canCoverChangeShot(target, shooter, 5, "steadyShot")).toBe(true);
  });

  it("adds Cleave once to the whole blow including a critical, then applies critical and ordinary defenses", () =>
  {
    const offense = makeOffense("sword", 1, 3, 5);
    offense.leadingWeapon.critical = { power: 5, range: 0 };
    offense.secondaryWeapon = makeOffense("axe", 1, 2, 1).leadingWeapon;
    const attacker = makeSnapshot("A", { offense });
    const defender = { ...makeSnapshot("B", { defense: makeDefense("d", { parry: 4, resistance: 3 }) }), criticalReduction: 4 };
    // 6 + 5 + 5 from the first weapon, 4 + 1 from the other, +8 from the other effects.
    expect(resolveAttack(attacker, defender, () => .99, { damageDelta: 8, cleave: true })).toMatchObject({
      raw: 31, cleaveBonus: 2, critical: true, dealt: 20, breakdown: { reduction: 4, resistance: 3, criticalReduction: 4 },
    });
    expect(resolveAttack(attacker, defender, () => .99, { damageDelta: 9, cleave: true })).toMatchObject({
      raw: 33, cleaveBonus: 3,
    });
    const weak = makeSnapshot("weak", { offense: makeOffense("low", 1, 2, -3) });
    expect(resolveAttack(weak, defender, () => 0, { cleave: true })).toMatchObject({ raw: 0, cleaveBonus: 0, dealt: 0 });
  });

  it("adds unspent general reduction, ignoring test bonuses and retaining prior expenditure", () =>
  {
    const move = ranked.find(m => m.warrior === "cunningMove")!;
    const b = makeSnapshot("B", {
      attributes: { artifice: { ...stat, value: 3 } }, defense: makeDefense("d", { bonus: 4 }), maneuvers: [move],
      maxHp: 500,
    });
    const runtime = createRuntime(b);
    for (const window of ["shot", "blokowane", "zwyczajne", "bezpośrednie"] as const)
      expect(availableReactiveManeuvers(runtime, window)).toHaveLength(1);
    for (const window of ["nieuchronne", "śmiertelne"] as const)
    {
      expect(availableReactiveManeuvers(runtime, window)).toHaveLength(1);
      expect(availableReactiveManeuvers(runtime, window, false, false, true)).toEqual([]);
    }
    runtime.defenseSpent.unique = 3;
    expect(declareDefense(runtime, move)).toEqual({ cunningReduction: 5 });
    const attacker = makeSnapshot("A", { offense: makeOffense("blade", 1, 1, 20), maxHp: 500, initiativeValue: 30 });
    const hit = () => resolveAttack(attacker, b, () => 0, {
      defenseSpent: runtime.defenseSpent, defenderBuffs: activeBuffProfiles(runtime),
    });
    expect(hit().breakdown.reduction).toBe(6);
    expect(hit().breakdown.reduction).toBe(0);
    const log = runCombat(attacker, b, { seed: 33, maxRounds: 2, policyB: valuePolicy });
    expect(log.events.filter(e => e.kind === "reaction")).toHaveLength(1);
    const reductions = log.events.filter(e => e.kind === "attack").filter(e => e.actorId === "A").map(e => e.reduction);
    expect(reductions).toEqual([9, 4]);
  });

  it("offers a Sure Blow for a remaining die, including an explicit bonus die, but not against known total immunity", () =>
  {
    const move = ranked.find(m => m.warrior === "sureBlow")!;
    const a = createRuntime(makeSnapshot("A", { maneuvers: [move], offense: makeOffense("a", 1, 2) }));
    const b = createRuntime(makeSnapshot("B", { defense: makeDefense("d", { immunity: 1 }) }));
    expect(availableProactiveManeuvers(a, b)).toHaveLength(0);
    expect(ruleNotes(a.snapshot, b.snapshot)).toContainEqual(expect.objectContaining({
      name: move.name, support: "partial", reason: expect.stringContaining("nie ma kości"),
    }));
    a.rollMods.push({ type: "roll", modifier: "extraDie", grade: 5 });
    expect(availableProactiveManeuvers(a, b)).toHaveLength(1);
    const immune = createRuntime(makeSnapshot("B", { defense: makeDefense("d", { immunity: 2 }) }));
    expect(availableProactiveManeuvers(a, immune)).toHaveLength(0);
    a.legacyW16 = true;
    expect(availableProactiveManeuvers(a, immune)).toHaveLength(1);
  });

  it("removes late dice before rolling them, preserving saved rules and one roll after advantage", () =>
  {
    const offense = makeOffense("a", 1, 3);
    const attacker = makeSnapshot("A", { offense });
    const defender = makeSnapshot("B", { defense: makeDefense("d", { immunity: 2 }) });
    const extra = { type: "roll", modifier: "extraDie", grade: 5 } as const;
    const rollMods = [extra];
    const never = () => { throw new Error("No damage die survived"); };
    expect(resolveAttack(attacker, defender, never, { rollMods })).toMatchObject({ raw: 0, breakdown: { immunityDice: 2 } });
    expect(resolveAttack(attacker, defender, () => 0, { rollMods, legacyW16: true })).toMatchObject({ raw: 1 });
    const marksman = { ...attacker, attackKind: "rangedPhysical" as const };
    const shot = { distanceST: 0, category: "bezpośrednie" as const, rollMods };
    expect(resolveRangedAttack(marksman, defender, () => 0.99, shot)).toMatchObject({ hit: true, raw: 0, breakdown: { immunityDice: 2 } });
    let calls = 0;
    expect(resolveAttack(attacker, defender, () => { calls++; return 0; }, {
      rollMods: [extra, { ...extra, grade: 1 }, { type: "roll", modifier: "advantage" }],
    })).toMatchObject({ raw: 1, breakdown: { immunityDice: 2 } });
    expect(calls).toBe(1);
    expect(offense.leadingWeapon.amount).toBe(1);
  });
});
