import { describe, expect, it } from "vitest";
import type { Effect } from "@/domain/combat-lab/effects/Effect";
import type { ManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import { makeOffense, makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import type { CombatEvent } from "@/domain/combat-lab/engine/CombatLog";
import type { CombatantSnapshot, SnapshotMode, SnapshotSpell } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { greedyDamagePolicy, valuePolicy, type ActionPolicy } from "@/domain/combat-lab/engine/ai/policy";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";
import { COMBAT_RULES_VERSION } from "@/domain/combat-lab/persistence/SavedSimulation";
import { reproduceFight } from "@/domain/combat-lab/persistence/reproduceFight";

function afterFirstTurnStart(events: CombatEvent[]): CombatEvent[]
{
  const firstTurn = events.findIndex(event => event.kind === "turnStart");
  return events.slice(firstTurn + 1);
}

function damage(bonus: number): Effect
{
  return { type: "damage", damage: { amount: 0, grade: 0, bonus }, damageType: "nieuchronne" };
}

function flatOffense(bonus: number)
{
  const offense = makeOffense("flat", 0, 3);
  offense.damageBonus.bonus = bonus;
  return offense;
}

function maneuver(effects: Effect[], castTime: ManeuverDefinition["castTime"] = "Natychmiastowa"): ManeuverDefinition
{
  return {
    id: "maneuver", name: "Test maneuver", grade: 1, description: "", price: 1, tags: [],
    castTime, cooldown: 1, cost: { castTime }, hardRequirements: [], effects,
  };
}

function mode(name: string, effects: Effect[]): SnapshotMode
{
  return { name, baseGrade: 1, variantsByGrade: { 1: effects } };
}

const takeOfferedAction: ActionPolicy =
{
  name: "take offered action",
  chooseAction(_self, _opponent, options)
  {
    return options.find(action => action.kind !== "pass") ?? options[0]!;
  },
};

const preferSpell: ActionPolicy =
{
  name: "prefer spell",
  chooseAction(_self, _opponent, options)
  {
    return options.find(action => action.kind === "spell") ?? options[0]!;
  },
};

const spell: SnapshotSpell =
{
  id: "spell", name: "Test spell", offense: flatOffense(10), costEssence: 8,
  castTime: "Standardowa", cooldown: 2,
};

function caster(): CombatantSnapshot
{
  return {
    ...makeSnapshot("A", { maxHp: 5, initiativeValue: 20, precisionValue: 20 }),
    spells: [spell],
    startingResources: { essence: 8 },
  };
}

describe("pre-attack reactions", () =>
{
  const incomingActions = [
    { kind: "melee", a: makeSnapshot("A", { maxHp: 5, initiativeValue: 20, offense: flatOffense(10) }) },
    { kind: "rangedPhysical", a: makeSnapshot("A", { maxHp: 5, initiativeValue: 20, precisionValue: 20, offense: flatOffense(10), attackKind: "rangedPhysical" }) },
    { kind: "rangedMagic", a: makeSnapshot("A", { maxHp: 5, initiativeValue: 20, precisionValue: 20, offense: flatOffense(10), attackKind: "rangedMagic" }) },
    { kind: "spell", a: caster() },
  ];

  it.each(incomingActions)("ends the fight before the $kind attack when the reaction eliminates its source", ({ a }) =>
  {
    const b = makeSnapshot("B", { maxHp: 6, maneuvers: [maneuver([damage(10)])] });
    const { events } = runCombat(a, b, { seed: 7, policyA: preferSpell, policyB: greedyDamagePolicy });

    expect(afterFirstTurnStart(events)).toMatchObject([
      { kind: "reaction", actorId: "B", targetId: "A" },
      { kind: "damage", sourceId: "B", targetId: "A", remainingHp: -5 },
      { kind: "turnEnd", actorId: "A" },
      { kind: "combatEnd", reason: "knockout", winnerId: "B", rounds: 1 },
    ]);
  });

  it("reproduces the same pre-attack knockout under the default value strategy", () =>
  {
    const a = makeSnapshot("A", { maxHp: 10, initiativeValue: 10, offense: makeOffense("profile", 1, 3, 14) });
    const b = makeSnapshot("B", { maxHp: 10, maneuvers: [maneuver([damage(15)])] });
    const fight = runCombat(a, b, { seed: 0, policyA: valuePolicy, policyB: valuePolicy, maxRounds: 100 });
    const reproduced = reproduceFight({
      rulesVersion: COMBAT_RULES_VERSION,
      a, b, policyA: { name: "value" }, policyB: { name: "value" }, count: 1, seedStart: 0, maxRounds: 100,
    }, 0);

    expect(afterFirstTurnStart(fight.events)).toMatchObject([
      { kind: "reaction", actorId: "B" },
      { kind: "damage", targetId: "A", remainingHp: -5 },
      { kind: "turnEnd", actorId: "A" },
      { kind: "combatEnd", reason: "knockout", winnerId: "B", rounds: 1 },
    ]);
    expect(reproduced).toEqual(fight);
  });

  it.each([10, 9])("offers no reaction when the defender started with %i HP and has since been downed", (maxHp) =>
  {
    const a = makeSnapshot("A", { maxHp: 100, initiativeValue: 20, offense: flatOffense(10) });
    const b = makeSnapshot("B", { maxHp, lethalHealth: 15, lethalRounds: 3, maneuvers: [maneuver([damage(10)])] });
    const { events } = runCombat(a, b, { seed: 7, policyB: greedyDamagePolicy, maxRounds: 2 });

    expect(events.filter(event => event.kind === "reaction")).toMatchObject([{ actorId: "B", targetId: "A" }]);
    expect(events.filter(event => event.kind === "attack")).toMatchObject([
      { actorId: "A", targetId: "B", remainingHp: maxHp - 10 },
      { actorId: "A", targetId: "B", remainingHp: maxHp - 20 },
    ]);
    expect(events).toContainEqual({ kind: "pass", actorId: "B", reason: "downed" });
  });

  const disablingEffects: Effect[] = [
    { type: "control", control: "stun", duration: 2 },
    { type: "status", status: "stagger", duration: 2 },
  ];

  it.each(disablingEffects)("offers no reaction to a defender under $type", (effect) =>
  {
    const a = makeSnapshot("A", { initiativeValue: 20, offense: flatOffense(10), maneuvers: [maneuver([effect], "Standardowa")] });
    const b = makeSnapshot("B", { maneuvers: [maneuver([damage(10)])] });
    const { events } = runCombat(a, b, { seed: 7, policyA: takeOfferedAction, policyB: greedyDamagePolicy, maxRounds: 1 });

    expect(events).toContainEqual(expect.objectContaining({ kind: "attack", actorId: "A", targetId: "B", remainingHp: 30 }));
    expect(events.find(event => event.kind === "reaction")).toBeUndefined();
  });

  it.each([
    { reason: "stunned", effect: disablingEffects[0]! },
    { reason: "downed", effect: damage(10) },
  ])("closes the attacker's turn when $reason by a reaction without elimination", ({ effect }) =>
  {
    const a = makeSnapshot("A", { maxHp: 5, lethalHealth: 8, lethalRounds: 3, initiativeValue: 20 });
    const b = makeSnapshot("B", { maxHp: 30, offense: flatOffense(0), maneuvers: [maneuver([effect])] });
    const { events } = runCombat(a, b, { seed: 7, policyB: takeOfferedAction, maxRounds: 1 });

    expect(afterFirstTurnStart(events)).toMatchObject([
      { kind: "reaction", actorId: "B" },
      { targetId: "A" },
      { kind: "turnEnd", actorId: "A" },
      { kind: "turnStart", actorId: "B" },
      { kind: "attack", actorId: "B", dealt: 0 },
      { kind: "turnEnd", actorId: "B" },
      { kind: "combatEnd", reason: "timeout", eliminations: [] },
    ]);
  });

  it("cancels a spell if a reaction drains the essence required to cast it", () =>
  {
    const b = makeSnapshot("B", {
      offense: flatOffense(0), maneuvers: [maneuver([{ type: "resource", resource: "essence", delta: -1 }])],
    });
    const { events } = runCombat(caster(), b, { seed: 7, policyA: preferSpell, policyB: takeOfferedAction, maxRounds: 1 });

    expect(events).toContainEqual({ kind: "resource", targetId: "A", resource: "essence", delta: -1 });
    expect(events.find(event => event.kind === "spellCast")).toBeUndefined();
  });

  it("resolves both eliminations when the reaction's own effects defeat both combatants", () =>
  {
    const a = makeSnapshot("A", { maxHp: 5, initiativeValue: 20 });
    const b = makeSnapshot("B", {
      maxHp: 5,
      maneuvers: [maneuver([
        damage(10),
        { type: "save", who: "self", pool: { pool: [] }, st: 3, onFail: [damage(10)] },
      ])],
    });
    const { events } = runCombat(a, b, { seed: 7, policyB: takeOfferedAction });

    expect(afterFirstTurnStart(events)).toMatchObject([
      { kind: "reaction", actorId: "B" },
      { kind: "damage", sourceId: "B", targetId: "A", remainingHp: -5 },
      { kind: "saveTest", targetId: "B", failed: true },
      { kind: "damage", sourceId: "B", targetId: "B", remainingHp: -5 },
      { kind: "turnEnd", actorId: "A" },
      {
        kind: "combatEnd", reason: "draw", winnerId: null, rounds: 1,
        eliminations: [
          { targetId: "A", causeEventIndex: events.findIndex(event => event.kind === "damage" && event.targetId === "A") },
          { targetId: "B", causeEventIndex: events.findIndex(event => event.kind === "damage" && event.targetId === "B") },
        ],
      },
    ]);
  });
});

describe("elimination after other effects within a turn", () =>
{
  it("ends the fight when a turn-opening stance eliminates the opponent", () =>
  {
    const a = {
      ...makeSnapshot("A", { initiativeValue: 20 }),
      stance: mode("Strike", [damage(10)]),
      state: mode("Another strike", [damage(10)]),
    };
    const b = makeSnapshot("B", { maxHp: 5, maneuvers: [maneuver([damage(10)])] });
    const { events } = runCombat(a, b, { seed: 7, policyB: greedyDamagePolicy });

    expect(afterFirstTurnStart(events)).toMatchObject([
      { kind: "damage", sourceId: "A", targetId: "B", remainingHp: -5 },
      { kind: "turnEnd", actorId: "A" },
      { kind: "combatEnd", reason: "knockout", winnerId: "A", rounds: 1 },
    ]);
  });

  it("ends the fight when a stance change eliminates the opponent before the attack", () =>
  {
    const a = { ...makeSnapshot("A", { initiativeValue: 20 }), stanceOptions: [mode("Strike", [damage(10)])] };
    const b = makeSnapshot("B", { maxHp: 5, maneuvers: [maneuver([damage(10)])] });
    const { events } = runCombat(a, b, { seed: 7, policyA: takeOfferedAction, policyB: greedyDamagePolicy });

    expect(events.findIndex(e => e.kind === "stanceChange")).toBeLessThan(events.findIndex(e => e.kind === "turnStart"));
    expect(events).toContainEqual(expect.objectContaining({ kind: "stanceChange", actorId: "A", timing: "roundStart" }));
    expect(afterFirstTurnStart(events)).toMatchObject([
      { kind: "damage", sourceId: "A", targetId: "B", remainingHp: -5 },
      { kind: "turnEnd", actorId: "A" },
      { kind: "combatEnd", reason: "knockout", winnerId: "A", rounds: 1 },
    ]);
  });

  it("stops a proactive maneuver's source from attacking after self-elimination", () =>
  {
    const a = makeSnapshot("A", {
      maxHp: 5, initiativeValue: 20, maneuvers: [maneuver([
        { type: "save", who: "self", pool: { pool: [] }, st: 3, onFail: [damage(10)] },
      ], "Standardowa")],
    });
    const b = makeSnapshot("B");
    const { events } = runCombat(a, b, { seed: 7, policyA: takeOfferedAction });

    expect(afterFirstTurnStart(events)).toMatchObject([
      { kind: "maneuver", actorId: "A" },
      { kind: "saveTest", targetId: "A", failed: true },
      { kind: "damage", sourceId: "A", targetId: "A", remainingHp: -5 },
      { kind: "turnEnd", actorId: "A" },
      { kind: "combatEnd", reason: "knockout", winnerId: "B", rounds: 1 },
    ]);
  });
});

describe("elimination causes", () =>
{
  it("records no lethal hit for a shielded target that starts at the lethal threshold", () =>
  {
    const a = makeSnapshot("A", { initiativeValue: 20, offense: flatOffense(10) });
    const b = makeSnapshot("B", { maxHp: 0, barrier: 10 });
    const { events } = runCombat(a, b, { seed: 7 });

    expect(events.find(event => event.kind === "attack")).toMatchObject({
      actorId: "A", targetId: "B", dealt: 10, remainingHp: 0,
    });
    expect(events.at(-1)).toEqual({
      kind: "combatEnd", reason: "knockout", winnerId: "A", rounds: 1, eliminations: [{ targetId: "B" }],
    });
  });

  it("points to the first damage crossing the lethal threshold in an effect batch", () =>
  {
    const a = makeSnapshot("A", {
      initiativeValue: 20,
      maneuvers: [maneuver([damage(6), damage(9)], "Standardowa")],
    });
    const b = makeSnapshot("B", { maxHp: 5 });
    const { events } = runCombat(a, b, { seed: 7, policyA: takeOfferedAction });
    const causeEventIndex = events.findIndex(event => event.kind === "damage" && event.remainingHp === -1);

    expect(causeEventIndex).toBeGreaterThanOrEqual(0);
    expect(events.at(-1)).toMatchObject({ eliminations: [{ targetId: "B", causeEventIndex }] });
  });

  it("points to the lethal status tick after the barrier absorbs weapon damage", () =>
  {
    const a = makeSnapshot("A", {
      initiativeValue: 20,
      offense: flatOffense(3),
      maneuvers: [maneuver([{
        type: "status", status: "bleeding", duration: 1,
        tick: { damage: { amount: 0, grade: 0, bonus: 9 }, damageType: "bezpośrednie" },
      }], "Standardowa")],
    });
    const b = makeSnapshot("B", { maxHp: 5, barrier: 3, lethalHealth: 4, lethalRounds: 3 });
    const { events } = runCombat(a, b, { seed: 7, policyA: takeOfferedAction });
    const causeEventIndex = events.findIndex(event => event.kind === "statusTick" && event.remainingHp === -4);

    expect(events.find(event => event.kind === "attack")).toMatchObject({ targetId: "B", remainingHp: 5 });
    expect(causeEventIndex).toBeGreaterThanOrEqual(0);
    expect(events.at(-1)).toMatchObject({ eliminations: [{ targetId: "B", causeEventIndex }] });
  });

  it.each(["neither", "A", "B"])("preserves the downed timer and its cause when %s has a passive stance", (stanceOwner) =>
  {
    const stance = mode("Passive defense", [{ type: "stat", mode: "self", duration: 1, protection: 1 }]);
    const a = {
      ...makeSnapshot("A", { initiativeValue: 20, offense: flatOffense(10) }),
      stance: stanceOwner === "A" ? stance : undefined,
    };
    // Start the armored defender one HP lower so every case reaches exactly
    // zero HP on the first hit. The stance now protects before B's first turn.
    const b = {
      ...makeSnapshot("B", { maxHp: stanceOwner === "B" ? 9 : 10, lethalHealth: 30, lethalRounds: 1, maneuvers: [maneuver([damage(1)])] }),
      stance: stanceOwner === "B" ? stance : undefined,
    };
    const { events } = runCombat(a, b, { seed: 7, policyB: greedyDamagePolicy });
    const attacks = events.filter(event => event.kind === "attack");

    expect(attacks).toMatchObject([
      { actorId: "A", targetId: "B", remainingHp: 0 },
      { actorId: "A", targetId: "B", remainingHp: stanceOwner === "B" ? -9 : -10 },
    ]);
    expect(events.filter(event => event.kind === "reaction")).toMatchObject([{ actorId: "B", targetId: "A" }]);
    expect(events.at(-1)).toEqual({
      kind: "combatEnd", reason: "knockout", winnerId: "A", rounds: 2, eliminations: [{ targetId: "B" }],
    });
  });
});
