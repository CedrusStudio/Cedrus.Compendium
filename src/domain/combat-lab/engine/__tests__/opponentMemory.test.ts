import { describe, expect, it } from "vitest";
import type { ContestedTestEffect, Effect, SkillRef, TestSide } from "@/domain/combat-lab/effects/Effect";
import type { ManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import type { ActionPolicy } from "../ai/policy";
import { describeEvent } from "../../replay/describeEvent";
import { applyEffects } from "../applyEffect";
import { CombatLogBuilder } from "../CombatLog";
import { createRuntime } from "../CombatState";
import { runCombat } from "../runCombat";
import { beginOpponentPerkTurn, endOpponentPerkTurn, hasForcedTest, recordOpponentPerkTrigger, riposteAgainst } from "../opponentMemory";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

const fencing: SkillRef = { group: "attributes", key: "fencing" };
const strength: SkillRef = { group: "characteristics", key: "strength" };
const reflex: SkillRef = { group: "attributes", key: "reflex" };

function pool(skill: SkillRef, modifier = 0): TestSide
{
  return { pool: [{ anyOf: [skill] }], modifier };
}

function contest(defender: TestSide, initiatorModifier: number, onWin: Effect[] = []): ContestedTestEffect
{
  return { type: "contested", attacker: pool(fencing, initiatorModifier), defender, onWin };
}

function maneuver(effects: Effect[], castTime: ManeuverDefinition["castTime"] = "Standardowa", name = "Test maneuver"): ManeuverDefinition
{
  return {
    id: name, name, grade: 1, description: "", price: 1, tags: [], castTime,
    cost: { castTime }, hardRequirements: [], effects,
  };
}

function fighter(id: string, initiativeValue: number, maneuvers: ManeuverDefinition[] = [])
{
  const offense = makeOffense(`${id}-offense`, 0, 3);
  offense.damageBonus.bonus = 10;
  return makeSnapshot(id, { maxHp: 200, offense, initiativeValue, maneuvers });
}

const takeManeuver: ActionPolicy =
{
  name: "take offered maneuver",
  chooseAction(_self, _opponent, options)
  {
    return options.find(action => action.kind === "maneuver") ?? options[0]!;
  },
};

const options = { seed: 2, maxRounds: 3, policyA: takeManeuver, policyB: takeManeuver };

describe("forced test coverage", () =>
{
  it("finds potential opponent tests in nested maneuver and mode effects", () =>
  {
    const source = {
      ...fighter("initiator", 20, [maneuver([{
        type: "chance", chance: 50, then: [
          { type: "when", condition: { kind: "opponentCharging" }, then: [contest({ pool: [{ anyOf: [reflex, fencing] }] }, 0)] },
        ],
      }])]),
      state: {
        name: "Test state", baseGrade: 1,
        variantsByGrade: { 1: [
          { type: "save", pool: pool(strength), st: 7, onFail: [] },
        ] satisfies Effect[] },
      },
    };
    expect(hasForcedTest(source, "fencing")).toBe(true);
    expect(hasForcedTest(source, "strength")).toBe(true);
  });

  it("excludes self tests and descendants that inherit self targeting", () =>
  {
    const source = fighter("initiator", 20, [maneuver([
      { type: "save", pool: pool(fencing), st: 7, onFail: [contest(pool(strength), 0)], who: "self" },
      { ...contest(pool(reflex), 0, [contest(pool(fencing), 0)]), onWinTarget: "self" },
    ])]);
    expect(hasForcedTest(source, "fencing")).toBe(false);
    expect(hasForcedTest(source, "strength")).toBe(false);
  });

  it("excludes empty snapshots and maneuvers disabled for simulation", () =>
  {
    const source = fighter("initiator", 20);
    const disabled = { ...maneuver([contest(pool(fencing), 25)]), simulatable: false };
    expect(hasForcedTest(source, "fencing")).toBe(false);
    expect(hasForcedTest({ ...source, maneuvers: [disabled] }, "fencing")).toBe(false);
  });
});

describe("opponent memory perks", () =>
{
  it.each([
    { skill: fencing, initiatorModifier: -30 },
    { skill: strength, initiatorModifier: 30 },
    { skill: reflex, initiatorModifier: 30 },
    { skill: reflex, initiatorModifier: -30 },
  ])("ignores the wrong result or the wrong skill ($skill.key, initiator modifier $initiatorModifier)", ({ skill, initiatorModifier }) =>
  {
    const source = fighter("initiator", 20, [maneuver([contest(pool(skill), initiatorModifier)])]);
    const target = { ...fighter("recipient", 0), riposte: 2, steelResistance: 3 };
    const log = runCombat(source, target, options);
    const test = log.events.find(event => event.kind === "contestedTest");
    expect(test).toMatchObject({ win: initiatorModifier > 0 });
    expect(test).not.toHaveProperty("opponentPerk");
    const attacks = log.events.filter(event => event.kind === "attack");
    expect(attacks).toHaveLength(6);
    expect(attacks.every(event => event.raw === 10 && event.dealt === 10)).toBe(true);
  });

  it.each([
    { skill: fencing, modifier: 30, perk: "riposte", rank: 2 },
    { skill: strength, modifier: -30, perk: "steelResistance", rank: 3 },
  ])("keeps the original $perk diagnosis in legacy replays", ({ skill, modifier, perk, rank }) =>
  {
    const source = fighter("card", 20, [maneuver([contest(pool(skill), modifier)])]);
    const target = { ...fighter("card", 0), riposte: 2, steelResistance: 3 };
    const log = runCombat(source, target, { ...options, legacyW13: true });
    const test = log.events.find(event => event.kind === "contestedTest");
    expect(test).toMatchObject({
      sourceId: "card:A", targetId: "card:B",
      opponentPerk: { perk, rank, initiatorId: "card:A", wearerId: "card:B" },
    });
    expect(test?.opponentPerk).toEqual({ perk, rank, initiatorId: "card:A", wearerId: "card:B" });
    expect(describeEvent(test!, id => id)).toContain("card:B wobec card:A");
    expect(describeEvent(test!, id => id)).toContain("moment i premia do rozliczenia ręcznego");
    const attacks = log.events.filter(event => event.kind === "attack");
    expect(attacks).toHaveLength(6);
    expect(attacks.every(event => event.raw === 10 && event.dealt === 10)).toBe(true);
  });

  it.each([
    { skill: fencing, st: 30, perk: "riposte", rank: 2 },
    { skill: strength, st: 1, perk: "steelResistance", rank: 3 },
  ])("records the initiator of an opponent-imposed save ($perk)", ({ skill, st, perk, rank }) =>
  {
    const source = fighter("initiator", 20, [maneuver([{ type: "save", pool: pool(skill), st, onFail: [] }])]);
    const target = { ...fighter("recipient", 0), riposte: 2, steelResistance: 3 };
    const log = runCombat(source, target, options);
    expect(log.events.find(event => event.kind === "saveTest")).toMatchObject({
      targetId: "recipient",
      opponentPerk: {
        perk, rank, initiatorId: "initiator", wearerId: "recipient",
        timing: perk === "riposte" ? "nextOwnTurn" : "nextAttack",
      },
    });
  });

  it("arms Riposta for the next own turn and refreshes only the matching opponent's entry", () =>
  {
    const source = createRuntime(fighter("initiator", 20));
    const other = createRuntime(fighter("other", 20));
    const wearer = createRuntime({ ...fighter("recipient", 0), riposte: 2 });
    const receipt = { rank: 2, initiatorId: "initiator", wearerId: "recipient" };

    beginOpponentPerkTurn(wearer);
    expect(recordOpponentPerkTrigger(source, wearer, [fencing], "lost"))
      .toEqual({ perk: "riposte", timing: "nextOwnTurn", ...receipt });
    expect(recordOpponentPerkTrigger(source, wearer, [fencing], "lost"))
      .toEqual({ perk: "riposte", timing: "nextOwnTurn", refreshed: true, ...receipt });
    expect(riposteAgainst(wearer, source)).toBeUndefined();
    expect(endOpponentPerkTurn(wearer)).toBeUndefined();

    beginOpponentPerkTurn(wearer);
    expect(riposteAgainst(wearer, source)).toEqual({ ...receipt, amount: 2 });
    expect(riposteAgainst(wearer, other)).toBeUndefined();
    expect(endOpponentPerkTurn(wearer)).toEqual([receipt]);
    beginOpponentPerkTurn(wearer);
    expect(riposteAgainst(wearer, source)).toBeUndefined();
  });

  it("adds a refreshed Riposta once to damage on the upcoming turn and logs the expiry", () =>
  {
    const forcingTest = contest(pool(fencing), 30);
    const source = fighter("initiator", 20, [maneuver([forcingTest, forcingTest])]);
    const wearer = { ...fighter("recipient", 0), riposte: 3 };
    const { events } = runCombat(source, wearer, options);
    const receipts = events.filter(event => event.kind === "contestedTest").map(event => event.opponentPerk);
    const perk = { perk: "riposte", timing: "nextOwnTurn", rank: 3, initiatorId: "initiator", wearerId: "recipient" };
    expect(receipts).toEqual([perk, { ...perk, refreshed: true }]);
    const attacks = events.filter(event => event.kind === "attack" && event.actorId === "recipient");
    expect(attacks).toMatchObject([
      { raw: 13, dealt: 13, riposte: { amount: 3, rank: 3, initiatorId: "initiator", wearerId: "recipient" } },
      { raw: 10, dealt: 10 },
      { raw: 10, dealt: 10 },
    ]);
    expect(attacks[1]).not.toHaveProperty("riposte");
    expect(describeEvent(attacks[0]!, id => id)).toContain("Riposta +3 obr. wobec initiator");
    const expiry = events.find(event => event.kind === "turnEnd" && event.expiredRiposte);
    expect(expiry).toMatchObject({ actorId: "recipient", round: 1 });
    expect(describeEvent(expiry!, id => id)).toContain("Riposta wygasa wobec initiator");
  });

  it("waits until the next own turn when a reaction forces a Fencing loss during the wearer's turn", () =>
  {
    const source = fighter("initiator", 0, [maneuver([contest(pool(fencing), 30)], "Natychmiastowa")]);
    const wearer = { ...fighter("recipient", 20), riposte: 2 };
    const { events } = runCombat(source, wearer, options);
    const attacks = events.filter(event => event.kind === "attack" && event.actorId === "recipient");
    expect(attacks).toMatchObject([{ raw: 10 }, { raw: 12, riposte: { amount: 2 } }, { raw: 10 }]);
  });

  it("expires Riposta at the end of a skipped turn", () =>
  {
    const source = fighter("initiator", 20, [maneuver([contest(pool(fencing), 30, [{ type: "status", status: "stun", duration: 1 }])])]);
    const wearer = { ...fighter("recipient", 0), riposte: 2 };
    const { events } = runCombat(source, wearer, options);
    expect(events).toContainEqual({ kind: "pass", actorId: "recipient", reason: "controlled" });
    expect(events.find(event => event.kind === "turnEnd" && event.expiredRiposte))
      .toMatchObject({ actorId: "recipient", round: 1 });
    const attacks = events.filter(event => event.kind === "attack" && event.actorId === "recipient");
    expect(attacks).toMatchObject([{ raw: 10 }, { raw: 10 }]);
    expect(attacks[0]).not.toHaveProperty("riposte");
  });

  it.each([
    { attackKind: "rangedPhysical", precisionValue: 30, hit: true, raw: 12 },
    { attackKind: "rangedPhysical", precisionValue: -30, hit: false, raw: 0 },
    { attackKind: "rangedMagic", precisionValue: 30, hit: true, raw: 10 },
  ] as const)("limits Riposta to a landed physical attack ($attackKind, hit $hit)", ({ attackKind, precisionValue, hit, raw }) =>
  {
    const source = fighter("initiator", 20, [maneuver([contest(pool(fencing), 30)])]);
    const wearer = { ...fighter("recipient", 0), riposte: 2, attackKind };
    wearer.precision.value = precisionValue;
    const { events } = runCombat(source, wearer, options);
    const attack = events.find(event => event.kind === "rangedAttack" && event.actorId === "recipient");
    expect(attack).toMatchObject({ hit, raw });
    if (raw === 12) expect(attack).toMatchObject({ riposte: { amount: 2 } });
    else expect(attack).not.toHaveProperty("riposte");
  });

  it("uses Stalowy Opór on the same Shield Attack that it resisted", () =>
  {
    const shield = { ...maneuver([], "Standardowa", "Atak Tarczą"), warrior: "shieldAttack" as const };
    const source = { ...fighter("initiator", 20, [shield]), usesShield: true };
    const wearer = { ...fighter("recipient", 0), steelResistance: 3 };
    wearer.skills.characteristics.strength.value = 30;
    const { events } = runCombat(source, wearer, options);
    expect(events.find(event => event.kind === "contestedTest")).toMatchObject({
      shieldAttack: { defense: "strength", damage: 0 },
      opponentPerk: { perk: "steelResistance", rank: 3, timing: "nextAttack", initiatorId: "initiator" },
    });
    const attacks = events.filter(event => event.kind === "attack" && event.actorId === "initiator");
    expect(attacks).toMatchObject([{ dealt: 7, reduction: 3, steelResistance: { amount: 3 } }, { dealt: 10 }, { dealt: 10 }]);
    expect(attacks[1]).not.toHaveProperty("steelResistance");
  });

  it.each([
    { attackKind: "rangedPhysical", precisionValue: 30, hit: true, dealt: 6, amount: 3 },
    { attackKind: "rangedPhysical", precisionValue: -30, hit: false, dealt: 0, amount: 0 },
    { attackKind: "rangedMagic", precisionValue: 30, hit: true, dealt: 6, amount: 3 },
  ] as const)("consumes Stalowy Opór on the next shot or magic attack ($attackKind, hit $hit)", ({ attackKind, precisionValue, hit, dealt, amount }) =>
  {
    const forcingTest = contest(pool(strength), -30);
    const source = { ...fighter("initiator", 20, [maneuver([forcingTest, forcingTest])]), attackKind };
    source.precision.value = precisionValue;
    const defense = makeDefense("guard", { protection: 1 });
    const wearer = { ...fighter("recipient", 0), defenses: [defense], defaultDefenseId: defense.id, steelResistance: 3 };
    const { events } = runCombat(source, wearer, options);
    expect(events.filter(event => event.kind === "contestedTest").map(event => event.opponentPerk?.refreshed))
      .toEqual([undefined, true]);
    const attacks = events.filter(event => event.kind === "rangedAttack").filter(event => event.actorId === "initiator");
    expect(attacks[0]).toMatchObject({ hit, dealt, steelResistance: { amount, rank: 3 } });
    expect(attacks.slice(1).length).toBeGreaterThan(0);
    expect(attacks.slice(1).every(event => event.dealt === (hit ? 9 : 0) && !event.steelResistance)).toBe(true);
    expect(attacks[1]).not.toHaveProperty("steelResistance");
    if (!hit) expect(describeEvent(attacks[0]!, id => id)).toContain("zużyta przy chybieniu");
  });

  it("uses Stalowy Opór after resistance and before parry on a maneuver's first reducible attack", () =>
  {
    const forcingTest = contest(pool(strength), -30);
    const hit = { type: "damage", damage: { amount: 0, grade: 0, bonus: 7 }, damageType: "zwyczajne" } as const;
    const source = fighter("initiator", 20, [maneuver([forcingTest, { ...hit, damageType: "nieuchronne" }, hit, hit])]);
    const defense = makeDefense("guard", { parry: 5, resistance: 2 });
    const wearer = { ...fighter("recipient", 0), defenses: [defense], defaultDefenseId: defense.id, steelResistance: 2 };
    const { events } = runCombat(source, wearer, { ...options, maxRounds: 1 });
    const attacks = events.filter(event => event.kind === "damage" && event.sourceId === "initiator");
    expect(attacks).toMatchObject([
      { amount: 7, damageType: "nieuchronne" },
      { amount: 0, steelResistance: { rank: 2, amount: 2 }, defense: { resistance: 2, spent: { parry: 3 } } },
      { amount: 3, defense: { resistance: 2, spent: { parry: 2 } } },
    ]);
    expect(attacks[0]).not.toHaveProperty("steelResistance");
    expect(attacks[2]).not.toHaveProperty("steelResistance");
  });

  it("preserves Stalowy Opór across a status tick and spends it on a spell", () =>
  {
    const forcingTest = contest(pool(strength), -30);
    const poison = {
      type: "status", status: "poisoned", duration: 1,
      tick: { damage: { amount: 0, grade: 0, bonus: 3 }, damageType: "zwyczajne" },
    } as const;
    const source = fighter("initiator", 20, [maneuver([forcingTest, poison])]);
    source.spells = [{
      id: "spell", name: "Test spell", offense: source.offenses[0]!, costEssence: 0, castTime: "Standardowa",
    }];
    source.offenses = [];
    source.precision.value = 30;
    const wearer = { ...fighter("recipient", 0), steelResistance: 2 };
    const policyA: ActionPolicy = {
      ...takeManeuver,
      chooseAction(self, opponent, actions)
      {
        return actions.find(action => action.kind === "spell") ?? takeManeuver.chooseAction(self, opponent, actions);
      },
    };
    const { events } = runCombat(source, wearer, { ...options, policyA });
    const tick = events.find(event => event.kind === "statusTick");
    expect(tick).toMatchObject({ kind: "statusTick", amount: 3, remainingHp: 197 });
    expect(tick).not.toHaveProperty("steelResistance");
    const spell = events.find(event => event.kind === "spellCast");
    expect(spell).toMatchObject({ hit: true, dealt: 8, steelResistance: { rank: 2, amount: 2 } });
    expect(events.indexOf(spell!)).toBeGreaterThan(events.indexOf(tick!));
  });

  it("retains the old Steel Resistance diagnosis for ties and excludes them from duel-12", () =>
  {
    const source = createRuntime(fighter("initiator", 20));
    const recipient = { ...fighter("recipient", 0), riposte: 2, steelResistance: 3 };
    const tests: Effect[] = [
      { ...contest(pool(strength), 0), attacker: pool(strength) },
      { type: "save", pool: pool(strength), st: 1, onFail: [] },
    ];
    for (const legacyW13 of [true, false])
    {
      const log = new CombatLogBuilder(0);
      applyEffects(tests, source, createRuntime(recipient, legacyW13), { random: () => 0, log });
      const events = log.build().events;
      expect(events).toMatchObject([{ kind: "contestedTest", margin: 0, win: false }, { kind: "saveTest", failed: false }]);
      expect(events.every(event => ("opponentPerk" in event) === legacyW13)).toBe(true);
    }
  });

  it("uses the chosen skill in a pool with alternatives", () =>
  {
    const source = fighter("initiator", 20, [maneuver([
      contest({ pool: [{ anyOf: [fencing, reflex] }] }, 50),
      contest({ pool: [{ anyOf: [strength, reflex] }] }, -50),
    ])]);
    const target = { ...fighter("recipient", 0), riposte: 2, steelResistance: 3 };
    target.skills.attributes.reflex.value = 25;
    const log = runCombat(source, target, options);
    const testEvents = log.events.filter(event => event.kind === "contestedTest");
    expect(testEvents.map(event => event.win)).toEqual([true, false]);
    expect(testEvents.every(event => !("opponentPerk" in event))).toBe(true);
  });

  it("ignores a combatant's own test, including an explicit self save", () =>
  {
    const source = {
      ...fighter("initiator", 20, [maneuver([
        contest(pool(fencing, 30), 0),
        { type: "save", pool: pool(fencing), st: 30, onFail: [], who: "self" },
        { type: "save", pool: pool(strength), st: 1, onFail: [], who: "self" },
      ])]),
      riposte: 2,
      steelResistance: 3,
    };
    const log = runCombat(source, fighter("opponent", 0), options);
    expect(log.events.find(event => event.kind === "contestedTest")).toMatchObject({ win: false });
    expect(log.events.filter(event => event.kind === "saveTest").map(event => event.failed)).toEqual([true, false]);
    expect(log.events.some(event => "opponentPerk" in event)).toBe(false);
    const attacks = log.events.filter(event => event.kind === "attack");
    expect(attacks).toHaveLength(6);
    expect(attacks.every(event => event.raw === 10 && event.dealt === 10)).toBe(true);
  });

  it("does not grant the perk from a maneuver called Riposta", () =>
  {
    const source = fighter("initiator", 20, [maneuver([contest(pool(fencing), 30)])]);
    const target = fighter("recipient", 0, [maneuver([
      { type: "damage", damage: { amount: 0, grade: 0, bonus: 4 }, damageType: "zwyczajne" },
    ], "Natychmiastowa", "Riposta")]);
    const log = runCombat(source, target, options);
    expect(log.events.find(event => event.kind === "reaction")).toMatchObject({ maneuverName: "Riposta" });
    expect(log.events.some(event => "opponentPerk" in event)).toBe(false);
    expect(log.events.find(event => event.kind === "damage")).toMatchObject({ sourceId: "recipient", amount: 4 });
    expect(log.events.filter(event => event.kind === "attack" && event.actorId === "recipient"))
      .toMatchObject([{ raw: 10, dealt: 10 }, { raw: 10, dealt: 10 }, { raw: 10, dealt: 10 }]);
  });
});
