import { describe, expect, it, vi } from "vitest";
import { collectAbilityEvidence } from "../../analysis/abilityEvidence";
import { summarizeFight } from "../../analysis/designer/pairedComparison";
import type { Effect } from "../../effects/Effect";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { buildReplayFrames } from "../../replay/buildReplayFrames";
import { availableProactiveManeuvers, recordAction } from "../actionEconomy";
import { declaredThreat } from "../ai/declaredThreat";
import { basicAttackPolicy, scriptedPolicy, valuePolicy, type ActionPolicy } from "../ai/policy";
import { expectedManeuverValue } from "../ai/policyValue";
import {
  declareAdrenaline, expectedBestiaryAttackBonus, finishAdrenalineTurn, resolveBestiaryAttackBonus,
} from "../bestiaryTraits";
import { CombatLogBuilder } from "../CombatLog";
import { createRuntime, effectiveMaxHp } from "../CombatState";
import { healDamage } from "../damage";
import { hasForcedTest } from "../opponentMemory";
import { runCombat } from "../runCombat";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

const stat = (value: number, bonus = 0, testBonus = 0, grade = 1) => ({ value, bonus, testBonus, grade });

function maneuver(
  id: string, warrior?: ManeuverDefinition["warrior"], grade = 1, effects: Effect[] = [],
  castTime: ManeuverDefinition["castTime"] = "Standardowa",
): ManeuverDefinition
{
  return { id, name: id, warrior, grade, effects, castTime, description: "", price: 0, tags: [], cooldown: 0,
    cost: { castTime }, hardRequirements: [] };
}

function flat(bonus: number)
{
  const offense = makeOffense("flat", 0, 0);
  offense.damageBonus.bonus = bonus;
  return offense;
}

function useInRounds(sequence: Partial<Record<number, ManeuverDefinition>>): ActionPolicy
{
  return {
    name: "test turn schedule",
    chooseAction(self, opponent, available)
    {
      const round = self.actions.filter(action => action === "end").length + 1;
      return available.find(action => action.kind === "maneuver" && action.maneuver.id === sequence[round]?.id)
        ?? basicAttackPolicy.chooseAction(self, opponent, available);
    },
  };
}

function wound(amount: number): ManeuverDefinition
{
  return maneuver(`wound-${amount}`, undefined, 1, [
    { type: "damage", damageType: "nieuchronne", damage: { amount: 0, grade: 0, bonus: amount } },
  ]);
}

const adrenaline = maneuver("Zryw Adrenaliny", "adrenaline");
const ambush = maneuver("Zaczajenie", "ambush");
const ferocity = (grade = 3) => maneuver("Dzikość", "ferocity", grade);
const durationActor = () => makeSnapshot("A", {
  maxHp: 12, offense: flat(0), maneuvers: [adrenaline], attributes: { fortitude: stat(3, 2, 20) },
});

describe("bestiary damage contests", () =>
{
  it.each([[1, -4, 1], [2, -3, 2], [3, -2, 3]])(
    "tests Dzikość rank %i at modifier %i and adds half the trait before test-only changes",
    (grade, modifier, margin) =>
    {
      const actor = createRuntime(makeSnapshot("A", { characteristics: { strength: stat(4, 1, 2) } }));
      const target = createRuntime(makeSnapshot("B", { characteristics: { strength: stat(1), dexterity: stat(2) } }));
      const random = vi.fn(() => 0);
      const log = new CombatLogBuilder(0);
      expect(resolveBestiaryAttackBonus(actor, target, ferocity(grade), random, log)).toBe(2);
      expect(random).toHaveBeenCalledTimes(2);
      expect(log.build().events).toMatchObject([{
        kind: "contestedTest", margin, win: true,
        bestiaryContest: { modifier, base: 5, defense: "dexterity", damage: 2 },
      }]);
    },
  );

  it("uses a single die and a single test bonus for triple Mind when it beats Cunning", () =>
  {
    const actor = createRuntime(makeSnapshot("A", { attributes: { reflex: stat(4, 1, 8) } }));
    const target = createRuntime(makeSnapshot("B", {
      attributes: { artifice: stat(9, 0, 0, 2) }, characteristics: { mind: stat(2, 1, 3) },
    }));
    const random = vi.fn(() => 0);
    const log = new CombatLogBuilder(0);
    expect(expectedBestiaryAttackBonus(actor, target, ambush)).toBe(0.5);
    expect(resolveBestiaryAttackBonus(actor, target, ambush, random, log)).toBe(0);
    expect(random).toHaveBeenCalledTimes(2);
    expect(log.build().events).toMatchObject([{
      kind: "contestedTest", attackerResult: 13, defenderResult: 13, margin: 0, win: false,
      bestiaryContest: { modifier: -1, base: 5, defense: "mind", damage: 0 },
    }]);
  });

  it("compares the defense die as well as trait values and gives no minimum damage", () =>
  {
    const actor = createRuntime(makeSnapshot("A", { attributes: { reflex: stat(1, 0, 20) } }));
    const target = createRuntime(makeSnapshot("B", {
      attributes: { artifice: stat(5, 0, 0, 4) }, characteristics: { mind: stat(2) },
    }));
    const log = new CombatLogBuilder(0);
    expect(resolveBestiaryAttackBonus(actor, target, ambush, () => 0, log)).toBe(0);
    expect(log.build().events).toMatchObject([{
      kind: "contestedTest", win: true, bestiaryContest: { base: 1, defense: "artifice", damage: 0 },
    }]);
  });

  it.each(["melee", "rangedPhysical"] as const)("adds the bonus to one %s attack after its reaction", kind =>
  {
    const source = makeSnapshot("A", {
      initiativeValue: 30, precisionValue: 30, attackKind: kind, offense: flat(10), maneuvers: [ambush],
      attributes: { reflex: stat(4, 1, 30) },
    });
    const stance = maneuver("Guard", undefined, 1, [{ type: "stat", mode: "self", protection: 1, duration: 1 }], "Natychmiastowa");
    const target = makeSnapshot("B", { offense: flat(0), maneuvers: [stance] });
    const fight = runCombat(source, target, {
      seed: 54, maxRounds: 1, policyA: scriptedPolicy([ambush.name]), policyB: scriptedPolicy([stance.name]),
    });
    const hitKind = kind === "melee" ? "attack" : "rangedAttack";
    expect(fight.events.filter(event => (event.kind === hitKind && event.actorId === source.id) ||
      event.kind === "reaction" || event.kind === "contestedTest")).toMatchObject([
      { kind: "reaction" }, { kind: "contestedTest", bestiaryContest: { damage: 2 } }, { kind: hitKind, raw: 12 },
    ]);
    expect(collectAbilityEvidence(fight, [source, target]).find(item => item.id === ambush.id)?.observations)
      .toMatchObject([{ kind: "declared" }, { kind: "active" }, { kind: "effect", detail: "contest-hit" }]);
  });

  it("triggers and spends Stalowy Opór on the same attack when the defender wins with Strength", () =>
  {
    const rank = ferocity(1);
    const source = makeSnapshot("A", {
      initiativeValue: 30, offense: flat(10), maneuvers: [rank], characteristics: { strength: stat(5) },
    });
    const target = { ...makeSnapshot("B", { characteristics: { strength: stat(20) }, offense: flat(0) }), steelResistance: 2 };
    expect(hasForcedTest(source, "strength")).toBe(true);
    const fight = runCombat(source, target, { seed: 54, maxRounds: 1, policyA: scriptedPolicy([rank.name]) });
    expect(fight.events.find(event => event.kind === "contestedTest")).toMatchObject({
      bestiaryContest: { defense: "strength", damage: 0 }, opponentPerk: { perk: "steelResistance", timing: "nextAttack", rank: 2 },
    });
    expect(fight.events.find(event => event.kind === "attack" && event.actorId === source.id))
      .toMatchObject({ raw: 10, dealt: 8, steelResistance: { amount: 2 } });
  });

  it("spends the declaration through an interrupting reaction and leaves the ordinary hit", () =>
  {
    const rank = ferocity();
    const stagger = maneuver("Stagger", undefined, 1, [{ type: "status", status: "stagger", duration: 1 }], "Natychmiastowa");
    const source = makeSnapshot("A", {
      initiativeValue: 30, offense: flat(10), maneuvers: [rank], characteristics: { strength: stat(5) },
    });
    const target = makeSnapshot("B", { offense: flat(0), maneuvers: [stagger] });
    const fight = runCombat(source, target, {
      seed: 54, maxRounds: 2, policyA: scriptedPolicy([rank.name]), policyB: scriptedPolicy([stagger.name]),
    });
    expect(fight.events.filter(event => event.kind === "maneuver" && event.maneuverId === rank.id)).toHaveLength(1);
    expect(fight.events.some(event => event.kind === "contestedTest")).toBe(false);
    expect(fight.events.find(event => event.kind === "attack" && event.actorId === source.id))
      .toMatchObject({ raw: 10, staggered: true });
    expect(collectAbilityEvidence(fight, [source, target]).find(item => item.id === rank.id)?.observations)
      .toMatchObject([{ kind: "declared" }, { kind: "interrupted" }, { kind: "limited", detail: "scripted-unavailable" }]);
  });

  it("offers a useful contest to the value policy and respects attack bans and an occupied maneuver slot", () =>
  {
    const rank = ferocity();
    const source = makeSnapshot("A", {
      initiativeValue: 30, offense: flat(10), maneuvers: [rank], characteristics: { strength: stat(5, 0, 20) },
    });
    const target = makeSnapshot("B", { offense: flat(0) });
    const fight = runCombat(source, target, { seed: 54, maxRounds: 1, policyA: valuePolicy });
    expect(fight.events.find(event => event.kind === "contestedTest")).toMatchObject({ win: true });
    const unavailable = createRuntime(source);
    unavailable.forbiddenActions.push({ action: "attack", remaining: 1 });
    expect(availableProactiveManeuvers(unavailable, createRuntime(target))).toEqual([]);
    unavailable.forbiddenActions = [];
    recordAction(unavailable, { kind: "maneuver", maneuver: ambush });
    expect(availableProactiveManeuvers(unavailable, createRuntime(target))).toEqual([]);

    target.skills.characteristics.strength = stat(50);
    const losingFight = runCombat(source, target, { seed: 54, maxRounds: 1, policyA: valuePolicy });
    expect(losingFight.events.some(event => event.kind === "maneuver")).toBe(false);
  });
});

describe("Zryw Adrenaliny", () =>
{
  it("offers a positive temporary maximum to the value policy", () =>
  {
    const actor = durationActor();
    const opponent = makeSnapshot("B", { offense: flat(0) });
    const fight = runCombat(actor, opponent, { seed: 54, maxRounds: 1, policyA: valuePolicy });
    expect(fight.events.find(event => event.kind === "adrenaline"))
      .toMatchObject({ change: "applied", bonus: 5, previousMaxHp: 12, maxHp: 17 });
  });

  it.each([0, 4])("expires after five own turns including a lost turn with %i intervening damage", damage =>
  {
    const actor = durationActor();
    const opening = wound(5);
    const later = wound(damage);
    const stun = maneuver("Stun", undefined, 1, [{ type: "control", control: "stun", duration: 1 }]);
    const opponent = makeSnapshot("B", { initiativeValue: 30, offense: flat(0), maneuvers: [opening, later, stun] });
    const fight = runCombat(actor, opponent, {
      seed: 54, maxRounds: 6, policyA: useInRounds({ 1: adrenaline }), policyB: useInRounds({ 1: opening, 2: stun, 3: later }),
    });
    const frames = buildReplayFrames(fight);
    expect(frames.find(frame => frame.event.kind === "pass" && frame.event.actorId === actor.id))
      .toMatchObject({ round: 2, event: { reason: "controlled" } });
    expect(frames.filter(frame => frame.event.kind === "adrenaline")).toMatchObject([
      { round: 1, event: { change: "applied", ownTurns: 5, previousHp: 7, previousMaxHp: 12 },
        combatants: [{ id: "A", hp: 12, maxHp: 17 }, { id: "B" }] },
      { round: 5, event: { change: "expired", ownTurns: 0 },
        combatants: [{ id: "A", hp: 12 - damage, maxHp: 12 }, { id: "B" }] },
    ]);
    expect(actor.maxHp).toBe(12);
    expect(collectAbilityEvidence(fight, [actor, opponent]).find(item => item.id === adrenaline.id)?.observations)
      .toMatchObject([{ kind: "declared" }, { kind: "effect", detail: "adrenaline-applied" },
        { kind: "effect", detail: "adrenaline-expired" }]);
  });

  it("heals to the raised maximum and excludes expiration from damage statistics", () =>
  {
    const snapshot = durationActor();
    const actor = createRuntime(snapshot);
    const opponent = createRuntime(makeSnapshot("B"));
    const log = new CombatLogBuilder(0);
    log.push({ kind: "combatStart", seed: 0, combatants: [
      { id: "A", name: "A", maxHp: 12 }, { id: "B", name: "B", maxHp: 40 },
    ] });
    actor.currentHp = 7;
    log.push({ kind: "damage", sourceId: "B", targetId: "A", damageType: "nieuchronne", amount: 5, remainingHp: 7 });
    declareAdrenaline(actor, adrenaline, log);
    const heal: Effect = { type: "heal", amount: { amount: 0, grade: 0, bonus: 20 } };
    expect(expectedManeuverValue(actor, opponent, [heal])).toBe(5);
    expect(healDamage(actor, 20)).toBe(17);
    log.push({ kind: "heal", sourceId: "A", targetId: "A", amount: 20, remainingHp: actor.currentHp });
    expect(availableProactiveManeuvers(actor, opponent)).toEqual([]);
    for (let turn = 0; turn < 5; turn++) finishAdrenalineTurn(actor, log);
    expect(actor.currentHp).toBe(12);
    expect(effectiveMaxHp(actor)).toBe(12);
    expect(summarizeFight(log.finish("timeout", null, 5), snapshot, opponent.snapshot).hpLost.A).toBe(5);
  });

  it("resets the Determination turn counter when the bonus raises HP above zero", () =>
  {
    const actor = { ...durationActor(), lethalHealth: 5, lethalRounds: 3 };
    const opening = wound(13);
    const later = wound(4);
    const opponent = makeSnapshot("B", { initiativeValue: 30, offense: flat(0), maneuvers: [opening, later] });
    const fight = runCombat(actor, opponent, {
      seed: 54, maxRounds: 3, policyA: useInRounds({ 2: adrenaline }), policyB: useInRounds({ 1: opening, 3: later }),
    });
    expect(fight.events.find(event => event.kind === "adrenaline")).toMatchObject({ previousHp: -1, remainingHp: 4 });
    expect(fight.events.filter(event => event.kind === "turnEnd").filter(event => event.actorId === "A")
      .map(event => event.determinationLeft)).toEqual([2, undefined, 2]);
  });
});

describe("bestiary threat forecast", () =>
{
  const defender = createRuntime(makeSnapshot("B", {
    defense: makeDefense("armor", { protection: 30, immunity: 6 }), barrier: 10,
  }));
  const offense = flat(29);
  offense.damageBonus = { amount: 1, grade: 3, bonus: 9, isPhantom: true };

  it.each(["melee", "rangedPhysical"] as const)("estimates the declared %s bonuses before mitigation", kind =>
  {
    const attacker = createRuntime(makeSnapshot("A", {
      attackKind: kind, offense, characteristics: { strength: stat(5, 0, 20) }, attributes: { reflex: stat(5, 0, 20) },
    }));
    const action = kind === "melee" ? "attack" : "ranged";
    const window = kind === "melee" ? "zwyczajne" : "shot";
    const incoming = (supplement?: ManeuverDefinition) =>
      declaredThreat(attacker, defender, window, { kind: "attack", action: { kind: action }, supplement, last: true }, 5).expectedDamage;

    expect(incoming()).toBe(12.5);
    expect(incoming(ferocity())).toBe(14.5);
    expect(incoming(ambush)).toBe(14.5);
    expect(incoming(maneuver("Diabelska Kaźń", "devilPunishment"))).toBe(16);
    expect(incoming(maneuver("Roztarcie", "rend"))).toBe(kind === "melee" ? 14.5 : 12.5);
    expect(incoming(maneuver("Przeszycie", "impale"))).toBe(12.5);
    expect(incoming(maneuver("Plugawy Oddech", "foulBreath", 2))).toBe(12.5);
  });
});
