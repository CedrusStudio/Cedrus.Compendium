import { describe, expect, it } from "vitest";
import type { CastTime } from "@/domain/characters/Castable";
import type { Effect } from "../../effects/Effect";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { describeEvent } from "../../replay/describeEvent";
import { canKeepFighting } from "@/domain/characters/combat/FightingAbility";
import { availableSpells, endRoundLedger, recordAction } from "../actionEconomy";
import type { ActionPolicy } from "../ai/policy";
import { createRuntime } from "../CombatState";
import { runCombat } from "../runCombat";
import { resolveAttack } from "../resolveAttack";
import { resolveRangedAttack } from "../resolveRangedAttack";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

const preferAction: ActionPolicy = {
  name: "first legal action",
  chooseAction: (_a, _b, options) => options.find(x => x.kind !== "pass") ?? options[0]!,
};
const damage = (bonus: number): Effect => ({ type: "damage", damage: { amount: 0, grade: 0, bonus }, damageType: "zwyczajne" });
const move = (id: string, castTime: CastTime, ...effects: Effect[]): ManeuverDefinition =>
  ({ id, name: id, castTime, effects, cooldown: 1, cost: { castTime }, grade: 1, tags: [], hardRequirements: [], description: "", price: 1 });
function attack(bonus: number)
{
  const offense = makeOffense("flat", 0, 0);
  offense.damageBonus.bonus = bonus;
  return offense;
}
const duel = { seed: 7, maxRounds: 1, policyA: preferAction, policyB: preferAction };
const attacker = (maneuvers: ManeuverDefinition[]) =>
  makeSnapshot("A", { initiativeValue: 30, offense: attack(21), maneuvers, maxHp: 100 });
const counter = move("Kontra", "Natychmiastowa", damage(4));
const target = (maneuvers: ManeuverDefinition[]) =>
  makeSnapshot("B", { maxHp: 100, offense: attack(0), maneuvers });
const cast = { id: "p", name: "spell", costEssence: 2, castTime: "Standardowa" as const, cooldown: 1, offense: attack(8) };

describe("W4 round contract", () =>
{
  it("P04 permits the over-immediate response but no extra weapon attack after a full action", () =>
  {
    const a = attacker([move("Full", "Pełnorundowa", damage(10)), counter, move("Fast", "Nadnatychmiastowa", damage(1))]);
    const events = runCombat(a, target([counter]), duel).events;
    expect(events.filter(e => e.kind === "reaction")).toMatchObject([
      { actorId: "B", maneuverName: "Kontra" }, { actorId: "A", maneuverName: "Fast" },
    ]);
    const response = events.findIndex(e => e.kind === "reaction");
    const hit = events.findIndex(e => e.kind === "damage" && e.targetId === "B");
    expect(response).toBeLessThan(hit);
    expect(events.find(e => e.kind === "attack" && e.actorId === "A")).toBeUndefined();
    const text = events.map(e => describeEvent(e, id => id)).join(" ");
    expect(text).toContain("Pełnorundowa");
    expect(text).toContain("Natychmiastowa fizyczna");
    expect(text).toContain("Nadnatychmiastowa");
  });

  it("P11 shares a standard slot, attack bans and spell cooldown with the round ledger", () =>
  {
    const rt = createRuntime({ ...attacker([]), attackKind: "rangedMagic", spells: [cast], startingResources: { essence: 6 } });
    recordAction(rt, { kind: "ranged" });
    expect(availableSpells(rt)).toEqual([]);
    endRoundLedger(rt);
    recordAction(rt, { kind: "maneuver", maneuver: move("Full", "Pełnorundowa") });
    expect(availableSpells(rt)).toEqual([]);
    endRoundLedger(rt);
    rt.forbiddenActions.push({ action: "attack", remaining: 1 });
    expect(availableSpells(rt)).toEqual([]);
    rt.forbiddenActions = [];
    expect(availableSpells(rt)).toHaveLength(1);
    recordAction(rt, { kind: "spell", spell: cast });
    expect(rt.resources.essence).toBe(4);
    expect(availableSpells(rt)).toEqual([]);
    endRoundLedger(rt);
    expect(availableSpells(rt)).toHaveLength(1);
  });

  it("P15 traces both sources of armor use and the actual barrier loss", () =>
  {
    const b = { ...target([]), barrier: 3, defenses: [makeDefense("d", { protection: 12 })] };
    const events = runCombat(attacker([move("Strike", "Standardowa", damage(10))]), b, duel).events;
    const hits = events.filter(e => e.kind === "damage" || (e.kind === "attack" && e.targetId === "B"));
    expect(hits).toMatchObject([
      { remainingHp: 100, defense: { spent: { armor: 10 }, source: 1, barrierLoss: 0 } },
      { remainingHp: 84, defense: { spent: { armor: 2 }, source: 2, barrierLoss: 3 } },
    ]);
    expect(describeEvent(hits[1]!, id => id)).toContain("zbroja −2");
  });

  it("offers a second window for the weapon, without chaining or spending a second physical instant", () =>
  {
    const a = attacker([move("Strike", "Standardowa", damage(10)), counter]);
    const b = target([counter, move("Shield", "Nadnatychmiastowa", damage(2))]);
    let reactions = 0;
    const policyB: ActionPolicy = {
      name: "hold second response",
      chooseAction(self, other, options)
      {
        if (options.some(x => x.kind === "maneuver") && ++reactions === 2) return { kind: "pass" };
        return preferAction.chooseAction(self, other, options);
      },
    };
    const { events } = runCombat(a, b, { ...duel, policyB });
    expect(events.filter(e => e.kind === "reaction" && e.actorId === "B").map(e => e.kind === "reaction" && e.maneuverName))
      .toEqual(["Kontra", "Shield"]);
    expect(events.filter(e => e.kind === "damage" || e.kind === "attack").slice(0, 4))
      .toMatchObject([{ targetId: "A", amount: 4 }, { targetId: "B", amount: 10 }, { targetId: "A", amount: 2 }, { targetId: "B", dealt: 21 }]);
  });

  it("does not react to a failed condition, self damage or an addition until the actual attack", () =>
  {
    const a = attacker([move("Add", "Standardowa",
      { type: "chance", chance: 0, then: [damage(10)] },
      { type: "save", who: "self", pool: { pool: [] }, st: 3, onFail: [damage(1)] },
      { type: "roll", modifier: "meleeDamage", bonus: 2 })]);
    const { events } = runCombat(a, target([counter]), duel);
    const order = events.filter(event => ["chanceRolled", "damage", "reaction", "attack"].includes(event.kind));
    expect(order.map(e => e.kind)).toEqual(["chanceRolled", "damage", "reaction", "damage", "attack", "attack"]);
    expect(order[4]).toMatchObject({ raw: 23 });
  });

  it("cancels the remaining maneuver effects if the counter stuns its source", () =>
  {
    const a = attacker([move("Interrupted", "Standardowa", damage(10), { type: "status", status: "stun", duration: 1 })]);
    const b = target([move("Stop", "Natychmiastowa", { type: "control", control: "stun", duration: 1 })]);
    const { events } = runCombat(a, b, duel);
    expect(events.filter(e => e.kind === "damage")).toHaveLength(0);
    expect(events.filter(e => e.kind === "attack").map(e => e.actorId)).toEqual(["B"]);
  });

  it("P19 gives no second response at zero HP with zero Determination", () =>
  {
    const b = { ...target([counter]), maxHp: 21, lethalHealth: 5, lethalRounds: 0 };
    const { events } = runCombat(attacker([]), b, { ...duel, maxRounds: 2 });
    expect(events.filter(e => e.kind === "reaction")).toHaveLength(1);
    expect(events.at(-1)).toMatchObject({ winnerId: "A", reason: "knockout", rounds: 1 });
  });

  it.each(["control", "status"] as const)("expires one-turn stun from %s at the end of the interrupted turn", kind =>
  {
    const effect: Effect = kind === "control" ? { type: kind, control: "stun", duration: 1 } : { type: kind, status: "stun", duration: 1 };
    const b = target([{ ...move("Interrupt", "Natychmiastowa", effect), cooldown: 2 }]);
    const { events } = runCombat(attacker([]), b, { ...duel, maxRounds: 2 });
    expect(events.filter(e => e.kind === "attack").map(e => e.actorId)).toEqual(["B", "A", "B"]);
  });

  it("removes one weapon die before immunity and applies critical-only reduction once on a hit", () =>
  {
    const offense = makeOffense("twins", 2, 4, 0);
    offense.leadingWeapon.critical.power = 2;
    const a = makeSnapshot("A", { offense, precisionValue: 20 });
    const b = { ...target([]), criticalReduction: 3 };
    const maximum = () => 0.99999;
    expect(resolveAttack(a, b, maximum)).toMatchObject({ raw: 20, dealt: 17, breakdown: { criticalReduction: 3 } });
    expect(resolveRangedAttack(a, b, maximum, { category: "bezpośrednie", distanceST: 3 })).toMatchObject({ dealt: 17 });
    expect(resolveAttack(a, b, maximum, { attackerStaggered: true })).toMatchObject({ raw: 8, critical: false });
    expect(resolveAttack(a, { ...b, defenses: [makeDefense("d", { immunity: 3 })] }, maximum, { attackerStaggered: true }))
      .toMatchObject({ raw: 0, breakdown: { immunityDice: 1 } });
  });

  it.each([0, -1, -5, -6])("ends only after two own turns at %i HP inside the inclusive range", hp =>
  {
    const a = attacker([{ ...move("One", "Pełnorundowa", damage(10 - hp)), cooldown: 0 }]);
    a.offenses = [attack(0)];
    const b = makeSnapshot("B", { maxHp: 10, lethalHealth: 5, lethalRounds: 2, offense: attack(0) });
    const events = runCombat(a, b, { ...duel, maxRounds: 4 }).events;
    expect(events.filter(e => e.kind === "turnEnd" && e.actorId === "B")).toMatchObject(hp < -5
      ? [] : [{ determinationLeft: 1 }, { determinationLeft: 0 }]);
    expect(events.at(-1)).toMatchObject({ winnerId: "A", reason: "knockout", rounds: hp < -5 ? 1 : 2 });
    expect(canKeepFighting({ lethalRounds: 0, lethalHealth: 5 }, hp, 0)).toBe(false);
  });
});
