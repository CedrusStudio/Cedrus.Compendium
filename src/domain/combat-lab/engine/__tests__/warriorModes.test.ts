import { describe, expect, it } from "vitest";
import type { CastTime } from "@/domain/characters/Castable";
import type { DamageType, Effect } from "@/domain/combat-lab/effects/Effect";
import type { ManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import { basicAttackPolicy, type ActionPolicy } from "@/domain/combat-lab/engine/ai/policy";
import type { CombatEvent, CombatLog } from "@/domain/combat-lab/engine/CombatLog";
import type { SnapshotMode } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { makeDefense, makeOffense, makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";
import { describeEvent } from "@/domain/combat-lab/replay/describeEvent";

const mode = (name: string, effects: Effect[], tags: string[] = []): SnapshotMode =>
  ({ name, baseGrade: 1, variantsByGrade: { 1: effects }, tags });

const damage = (bonus: number, damageType: DamageType = "nieuchronne"): Effect =>
  ({ type: "damage", damage: { amount: 0, grade: 0, bonus }, damageType });

const flatOffense = (id: string, bonus = 10) =>
{
  const offense = makeOffense(id, 0, 0);
  return { ...offense, damageBonus: { ...offense.damageBonus, bonus } };
};

const maneuver = (id: string, effects: Effect[], castTime: CastTime = "Standardowa"): ManeuverDefinition =>
  ({ id, name: id, effects, grade: 1, description: "", price: 0, tags: [], castTime, cooldown: 0, cost: { castTime }, hardRequirements: [] });

function rounds(log: CombatLog): CombatEvent[][]
{
  const rounds: CombatEvent[][] = [];
  for (const event of log.events)
  {
    if (event.kind === "roundStart") rounds.push([]);
    rounds.at(-1)?.push(event);
  }
  return rounds;
}

function attacks(events: CombatEvent[], actorId: string)
{
  return events
    .filter(event => event.kind === "attack" || event.kind === "rangedAttack" || event.kind === "spellCast")
    .filter(event => event.actorId === actorId);
}

describe("warrior mode lifecycle", () =>
{
  it("leaves a dual-tagged stance immediately when the state forbids one tag", () =>
  {
    const a = {
      ...makeSnapshot("A", { maxHp: 120, offense: flatOffense("a") }),
      stance: mode("Mixed", [{ type: "stat", mode: "self", duration: 1, parry: 5 }], [" Guarded ", "aggressive"]),
      state: mode("Constraint", [
        { type: "stat", mode: "self", duration: 1, resistance: 2 },
        { type: "forbidTag", tag: "guarded", scope: "stances", duration: 0 },
      ]),
    };
    const b = makeSnapshot("B", { maxHp: 120, offense: flatOffense("b"), initiativeValue: 30 });
    const options = { seed: 1, maxRounds: 2, policyA: basicAttackPolicy };
    const { events } = runCombat(a, b, options);
    expect(events.filter(event => event.kind === "modeLifecycle")).toMatchObject([
      { change: "entered", modeSource: { slot: "state", name: "Constraint" } },
      { change: "left", modeSource: { slot: "stance", name: "Mixed" }, reason: expect.stringContaining("guarded") },
    ]);
    expect(attacks(events, "B")).toMatchObject([{ dealt: 8 }, { dealt: 8 }]);
    const legacy = runCombat(a, b, { ...options, legacyW13: true });
    expect(legacy.events.some(event => event.kind === "modeLifecycle" || event.modeSource)).toBe(false);
    expect(attacks(legacy.events, "B")).toMatchObject([{ dealt: 3 }, { dealt: 3 }]);
    // Frozen W6/W7 studies invoke the engine directly, outside the saved replay adapter.
    expect(runCombat(a, b, { ...options, legacyDuel: true })).toEqual(legacy);
    expect(runCombat(a, b, { ...options, legacyManeuverInterruptions: true })).toEqual(legacy);
  });

  it("never applies a queued stance rank to a state", () =>
  {
    const rank = maneuver("Rank", [{ type: "stanceRank", target: "stance", delta: 1, duration: 2 }]);
    const damageAt = (physicalDamage: number): Effect[] => [{ type: "stat", mode: "self", physicalDamage, duration: 1 }];
    const a = {
      ...makeSnapshot("A", { maxHp: 120, offense: flatOffense("a"), maneuvers: [rank] }),
      state: { name: "Independent", baseGrade: 1, variantsByGrade: { 1: damageAt(2), 2: damageAt(9) } },
    };
    const b = makeSnapshot("B", { maxHp: 120, offense: flatOffense("b") });
    const policy: ActionPolicy = {
      name: "queue a stance rank without a stance",
      chooseAction(self, opponent, options) {
        return options.find(action => action.kind === "maneuver") ?? basicAttackPolicy.chooseAction(self, opponent, options);
      },
    };
    const { events } = runCombat(a, b, { seed: 2, maxRounds: 3, policyA: policy });
    expect(events.find(event => event.kind === "stanceRank")).toMatchObject({ starts: "nextRound", target: "stance" });
    expect(attacks(events, "A").map(event => event.raw)).toEqual([12, 12, 12]);
  });

  it("subtracts a negative reduction bonus from the whole eligible pool and records the lethal-hit source", () =>
  {
    const a = {
      ...makeSnapshot("A", {
        maxHp: 7, offense: flatOffense("a"), defense: makeDefense("guard", { parry: 2, protection: 3, resistance: 1 }),
      }),
      stance: mode("Exposed", [{ type: "stat", mode: "self", duration: 1, reductionBonus: -3 }]),
      state: mode("Focus", [{ type: "stat", mode: "self", duration: 1, resistance: 1 }]),
    };
    const b = makeSnapshot("B", { maxHp: 120, offense: flatOffense("b", 11), initiativeValue: 30 });
    const hit = attacks(runCombat(a, b, { seed: 3, maxRounds: 1 }).events, "B")[0]!;
    expect(hit).toMatchObject({ dealt: 7, defense: {
      spent: { parry: 2, armor: 0 }, resistance: 2,
      modes: { parry: 2, resistance: 2, uniqueReduction: -3, contributions: [
        { source: { slot: "state", name: "Focus" }, values: { resistance: 1 } },
        { source: { slot: "stance", name: "Exposed" }, values: { bonus: -3 } },
      ] },
    } });
    expect(describeEvent(hit, id => id)).toContain("redukcja unikalna -3");
  });

  it.each([40, 0])("activates passive defense before either initiative order and strikes only in its turn (%i)", initiativeValue =>
  {
    const a = {
      ...makeSnapshot("A", { maxHp: 120, offense: flatOffense("a"), initiativeValue }),
      stance: mode("Mixed", [{ type: "stat", mode: "self", duration: 1, resistance: 4 }, damage(3)]),
    };
    const b = makeSnapshot("B", { maxHp: 120, offense: flatOffense("b"), initiativeValue: 20 });
    const log = runCombat(a, b, { seed: 4, policyA: basicAttackPolicy, maxRounds: 2 });

    for (const events of rounds(log))
    {
      expect(events.find(event => event.kind === "turnStart")).toMatchObject({
        actorId: initiativeValue > 20 ? "A" : "B",
      });
      const buff = events.findIndex(event => event.kind === "buff" && event.targetId === "A");
      const firstTurn = events.findIndex(event => event.kind === "turnStart");
      expect(buff).toBeGreaterThan(0);
      expect(buff).toBeLessThan(firstTurn);
      expect(attacks(events, "B")).toMatchObject([{ raw: 10, resistance: 4, dealt: 6 }]);

      const aTurn = events.findIndex(event => event.kind === "turnStart" && event.actorId === "A");
      const aAttack = events.findIndex(event => event.kind === "attack" && event.actorId === "A");
      expect(aTurn).toBeGreaterThanOrEqual(0);
      expect(aAttack).toBeGreaterThan(aTurn);
      expect(events.slice(aTurn + 1, aAttack)).toMatchObject([
        { kind: "damage", sourceId: "A", targetId: "B", amount: 3 },
      ]);
      expect(events.filter(event => event.kind === "damage")).toHaveLength(1);
    }
    expect(rounds(log)).toHaveLength(2);
  });

  it("replaces a stance without erasing identical state and timed modifiers", () =>
  {
    const grant = { type: "stat", mode: "self", duration: 1, physicalDamage: 2 } as const;
    const boosted = mode("Boosted", [grant]);
    const neutral = mode("Neutral", []);
    const boost = maneuver("Temporary", [{ ...grant, duration: 3 }]);
    const a = {
      ...makeSnapshot("A", { maxHp: 120, offense: flatOffense("a"), maneuvers: [boost] }),
      stance: boosted,
      state: mode("Companion", [grant]),
      stanceOptions: [boosted, neutral],
    };
    const b = makeSnapshot("B", { maxHp: 120, offense: flatOffense("b"), initiativeValue: 30 });
    let declarations = 0;
    let usedBoost = false;
    const policy: ActionPolicy = {
      name: "alternate stance after the first round",
      chooseAction(self, opponent, options)
      {
        const change = options.find(action => action.kind === "stanceChange");
        if (change && ++declarations > 1) return change;

        const useBoost = options.find(action => action.kind === "maneuver" && action.maneuver.id === boost.id);
        if (useBoost && !usedBoost)
        {
          usedBoost = true;
          return useBoost;
        }
        return basicAttackPolicy.chooseAction(self, opponent, options);
      },
    };
    const log = runCombat(a, b, { seed: 5, policyA: policy, maxRounds: 4 });

    expect(attacks(log.events, "A").map(event => event.raw)).toEqual([16, 14, 16, 12]);
    expect(log.events.filter(event => event.kind === "stanceChange")).toMatchObject([
      { from: "Boosted", to: "Neutral", timing: "roundStart" },
      { from: "Neutral", to: "Boosted", timing: "roundStart" },
      { from: "Boosted", to: "Neutral", timing: "roundStart" },
    ]);
    expect(log.events.filter(event => event.kind === "maneuver")).toMatchObject([{ maneuverId: boost.id }]);
  });

  it("expires a reaction at the round boundary and lets a timed stance effect age independently", () =>
  {
    const brace = maneuver("Brace", [
      { type: "stat", mode: "self", duration: 0, roundEnd: true, physicalDamage: 5, resistance: 4 },
    ], "Natychmiastowa");
    const start = mode("Delayed defense", [{ type: "stat", mode: "self", duration: 2, resistance: 2 }]);
    const neutral = mode("Neutral", []);
    const a = {
      ...makeSnapshot("A", { maxHp: 120, offense: flatOffense("a"), maneuvers: [brace] }),
      stance: start,
      stanceOptions: [neutral],
    };
    const b = makeSnapshot("B", { maxHp: 120, offense: flatOffense("b"), initiativeValue: 30 });
    let usedBrace = false;
    const policy: ActionPolicy = {
      name: "brace once, then leave the stance",
      chooseAction(self, opponent, options)
      {
        const change = options.find(action => action.kind === "stanceChange");
        if (change && usedBrace) return change;

        const reaction = options.find(action => action.kind === "maneuver" && action.maneuver.id === brace.id);
        if (reaction && !usedBrace)
        {
          usedBrace = true;
          return reaction;
        }
        return basicAttackPolicy.chooseAction(self, opponent, options);
      },
    };
    const log = runCombat(a, b, { seed: 6, policyA: policy, maxRounds: 4 });

    expect(log.events.filter(event => event.kind === "reaction")).toMatchObject([{ actorId: "A", maneuverId: brace.id }]);
    expect(log.events.filter(event => event.kind === "stanceChange")).toMatchObject([{ from: start.name, to: neutral.name }]);
    expect(log.events.filter(event => event.kind === "modeLifecycle" && event.change === "effectExpired")).toMatchObject([
      { modeSource: { slot: "stance", name: start.name }, reason: "początek tury" },
    ]);
    expect(attacks(log.events, "B").map(event => event.dealt)).toEqual([6, 8, 8, 10]);
    expect(attacks(log.events, "A").map(event => event.raw)).toEqual([15, 10, 10, 10]);
  });

  it("suppresses stance defense, bans, and turn damage during stagger while retaining state effects", () =>
  {
    const stagger = maneuver("Disrupt", [{ type: "status", status: "stagger", duration: 2 }]);
    const a = {
      ...makeSnapshot("A", { maxHp: 120, offense: flatOffense("a") }),
      stance: mode("Anchor", [
        { type: "stat", mode: "self", duration: 1, resistance: 4 },
        { type: "forbidAction", action: "attack", duration: 0 },
        damage(7),
      ]),
      state: mode("Focus", [{ type: "stat", mode: "self", duration: 1, resistance: 2 }, damage(3)]),
    };
    const b = makeSnapshot("B", { maxHp: 120, offense: flatOffense("b"), initiativeValue: 30, maneuvers: [stagger] });
    let usedDisrupt = false;
    const policy: ActionPolicy = {
      name: "stagger once",
      chooseAction(self, opponent, options)
      {
        const disrupt = options.find(action => action.kind === "maneuver" && action.maneuver.id === stagger.id);
        if (disrupt && !usedDisrupt)
        {
          usedDisrupt = true;
          return disrupt;
        }
        return basicAttackPolicy.chooseAction(self, opponent, options);
      },
    };
    const log = runCombat(a, b, { seed: 7, policyA: basicAttackPolicy, policyB: policy, maxRounds: 3 });
    const aAttackCounts = rounds(log).map(events => attacks(events, "A").length);
    const turnStrikes = rounds(log).map(events =>
      events.flatMap(event => event.kind === "damage" && event.sourceId === "A" ? [event.amount] : []));

    expect(aAttackCounts).toEqual([1, 1, 0]);
    expect(turnStrikes).toEqual([[3], [3], [7, 3]]);
    expect(attacks(log.events, "B").map(event => event.dealt)).toEqual([8, 8, 4]);
    expect(log.events.filter(event => event.kind === "statusExpired")).toMatchObject([{ targetId: "A", status: "stagger" }]);
  });

  it("enforces state tag bans during declarations and lets an independent timed action ban expire", () =>
  {
    const restrained = mode("Restrained", [
      { type: "forbidAction", action: "attack", duration: 0 },
      { type: "forbidAction", action: "attack", duration: 2 },
    ]);
    const alternateGuard = mode("Other guard", [], ["guarded"]);
    const neutral = mode("Neutral", []);
    const a = {
      ...makeSnapshot("A", { maxHp: 120, offense: flatOffense("a") }),
      stance: restrained,
      state: mode("Constraint", [{ type: "forbidTag", tag: "guarded", scope: "stances", duration: 0 }]),
      stanceOptions: [restrained, alternateGuard, neutral],
    };
    const b = makeSnapshot("B", { maxHp: 120, offense: flatOffense("b") });
    const declarationOptions: string[][] = [];
    const policy: ActionPolicy = {
      name: "leave after the first round",
      chooseAction(self, opponent, options)
      {
        const changes = options.filter(action => action.kind === "stanceChange");
        if (changes.length > 0)
        {
          declarationOptions.push(changes.map(change => change.stance.name));
          if (declarationOptions.length === 2) return changes[0]!;
        }
        return basicAttackPolicy.chooseAction(self, opponent, options);
      },
    };
    const log = runCombat(a, b, { seed: 8, policyA: policy, maxRounds: 3 });

    expect(declarationOptions).toEqual([["Neutral"], ["Neutral"], ["Restrained"]]);
    expect(log.events.filter(event => event.kind === "stanceChange")).toMatchObject([{ from: restrained.name, to: neutral.name }]);
    expect(log.events.filter(event => event.kind === "pass" && event.actorId === "A")).toMatchObject([
      { reason: "attackForbidden" },
      { reason: "attackForbidden" },
    ]);
    expect(rounds(log).map(events => attacks(events, "A").length)).toEqual([0, 0, 1]);
  });
});

describe("warrior mode damage scope", () =>
{
  it.each([
    { attackKind: "melee", kind: "attack", basicDelta: 1 },
    { attackKind: "rangedPhysical", kind: "rangedAttack", basicDelta: 1 },
    { attackKind: "rangedMagic", kind: "rangedAttack", basicDelta: 3 },
  ] as const)("applies the flat physical delta once on $attackKind and preserves general damage on a cast", test =>
  {
    const weapon = makeOffense("dual", 2, 4);
    const a = {
      ...makeSnapshot("A", {
        maxHp: 120,
        precisionValue: 30,
        attackKind: test.attackKind,
        offense: { ...weapon, secondaryWeapon: { ...weapon.leadingWeapon, amount: 1, grade: 3 } },
      }),
      spells: [{ id: "s", name: "Cast", costEssence: 0, castTime: "Standardowa" as const, offense: flatOffense("s") }],
    };
    const b = makeSnapshot("B", { maxHp: 120, offense: flatOffense("b") });
    const mixed = { type: "stat", mode: "self", duration: 1, damage: 3, physicalDamage: -4 } as const;
    const focused = { type: "stat", mode: "self", duration: 1, physicalDamage: 2 } as const;
    const fight = (stance: SnapshotMode, state?: SnapshotMode) =>
    {
      let attackChoices = 0;
      const policy: ActionPolicy = {
        name: "cast in the middle round",
        chooseAction(self, opponent, options)
        {
          const spell = options.find(action => action.kind === "spell");
          if (spell && ++attackChoices === 2) return spell;
          return options.find(action => action.kind === "attack" || action.kind === "ranged")
            ?? basicAttackPolicy.chooseAction(self, opponent, options);
        },
      };
      return runCombat({ ...a, stance, state }, b, { seed: 9, policyA: policy, maxRounds: 3 });
    };
    const plain = fight(mode("Strike", [damage(3)]));
    const buffed = fight(mode("Strike", [mixed, damage(3)]), mode("Focus", [focused]));
    const outcomes = attacks(buffed.events, "A");
    const rawDeltas = attacks(plain.events, "A").map((event, index) => outcomes[index]!.raw - event.raw);

    expect(outcomes.map(event => event.kind)).toEqual([test.kind, "spellCast", test.kind]);
    expect(outcomes.every(event => event.kind === "attack" || event.hit)).toBe(true);
    expect(rawDeltas).toEqual([test.basicDelta, 3, test.basicDelta]);
    expect(buffed.events.filter(event => event.kind === "damage" && event.sourceId === "A")).toMatchObject([
      { amount: 3 },
      { amount: 3 },
      { amount: 3 },
    ]);
  });
});
