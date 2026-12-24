import { describe, expect, it } from "vitest";
import { toManeuverDefinition, type ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { COMBAT_RULES_VERSION, DUEL_20_RULES_VERSION } from "../../persistence/SavedSimulation";
import { reproduceFight } from "../../persistence/reproduceFight";
import { createRng } from "../../rng/Rng";
import { greedyDamagePolicy, scriptedPolicy, type ActionPolicy } from "../ai/policy";
import { tacticalPolicy } from "../ai/tacticalPolicy";
import { CombatLogBuilder } from "../CombatLog";
import { createRuntime } from "../CombatState";
import { standUp } from "../initiative";
import { runCombat } from "../runCombat";
import { declareWingSpread } from "../wingSpread";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

const wingSpread: ManeuverDefinition = {
  ...toManeuverDefinition({
    id: "wings", name: "Mocne Rozpostarcie Skrzydeł", description: "", grade: 1, castTime: "Standardowa", cooldown: 3, price: 3, tags: [],
  }),
  warrior: "wingSpread",
};

describe("Mocne Rozpostarcie Skrzydeł", () =>
{
  it("adds resistance in the declaring round and changes the established initiative cumulatively", () =>
  {
    const initiative = { grade: 1, value: 0, bonus: 0, testBonus: 0 };
    const wearer = {
      ...makeSnapshot("wearer", {
        maxHp: 200, offense: makeOffense("claw", 1, 1, 6), maneuvers: [wingSpread],
        defense: makeDefense("hide", { resistance: 1 }),
      }),
      initiative,
    };
    const opponent = {
      ...makeSnapshot("opponent", { maxHp: 200, offense: makeOffense("sword", 1, 1, 6) }),
      initiative,
    };
    const { events } = runCombat(wearer, opponent, { seed: 3, maxRounds: 5, policyA: scriptedPolicy([wingSpread.name]) });
    let round = 0;
    const declarations = [];
    for (const event of events)
    {
      if (event.kind === "roundStart") round = event.round;
      if (event.kind === "maneuver") declarations.push({ round, cooldown: event.cooldown, wingSpread: event.wingSpread });
    }
    expect(declarations).toEqual([
      { round: 1, cooldown: 3, wingSpread: { resistance: 2, initiativeDelta: -1, resetsOnStandUp: true } },
      { round: 4, cooldown: 3, wingSpread: { resistance: 2, initiativeDelta: -1, resetsOnStandUp: true } },
    ]);
    expect(events.filter(event => event.kind === "initiative").map(event => event.order)).toEqual([
      [{ id: "wearer", roll: 2 }, { id: "opponent", roll: 1 }],
      [{ id: "wearer", roll: 1, tieBreaks: [5] }, { id: "opponent", roll: 1, tieBreaks: [3] }],
      [{ id: "opponent", roll: 1 }, { id: "wearer", roll: 0 }],
    ]);
    const openingTurns = events.filter(event => event.kind === "turnStart").filter(event => event.round <= 2);
    expect(openingTurns.map(event => event.actorId)).toEqual([
      "wearer", "opponent", "wearer", "opponent",
    ]);
    const incoming = events.filter(event => event.kind === "attack").filter(event => event.targetId === "wearer");
    expect(incoming.map(event => event.resistance)).toEqual([3, 1, 1, 3, 1]);
  });

  it("drops the cumulative penalty when standing up and applies subsequent uses to the new result", () =>
  {
    const wearer = createRuntime(makeSnapshot("wearer"));
    wearer.initiativeRoll = 6;
    declareWingSpread(wearer);
    declareWingSpread(wearer);
    expect(wearer.initiativeRoll).toBe(4);
    wearer.prone = true;
    const log = new CombatLogBuilder(1);
    standUp(wearer, createRng(1), log);
    expect(wearer.prone).toBe(false);
    expect(log.build().events).toEqual([{ kind: "standUp", actorId: "wearer", initiative: 4 }]);
    declareWingSpread(wearer);
    expect(wearer.initiativeRoll).toBe(3);
  });

  it.each([
    [DUEL_20_RULES_VERSION, 23, {}],
    [COMBAT_RULES_VERSION, 24, { resetsOnStandUp: true }],
  ])("replays the initiative after a shield knockdown under %s", (rulesVersion, initiative, receipt) =>
  {
    const shield: ManeuverDefinition = { ...wingSpread, id: "shield", name: "Atak Tarczą", warrior: "shieldAttack", grade: 2 };
    const a = {
      ...makeSnapshot("wearer", { maxHp: 500, maneuvers: [wingSpread], defense: makeDefense("hide", { protection: 100 }) }),
      initiative: { grade: 4, value: 7, bonus: 3, testBonus: 10 },
    };
    const b = {
      ...makeSnapshot("attacker", { maxHp: 500, offense: makeOffense("sword", 1, 1, 20), maneuvers: [shield],
        characteristics: { strength: { grade: 1, value: 20, bonus: 0, testBonus: 0 } } }),
      usesShield: true,
    };
    const configuration = { a, b, rulesVersion, count: 1, seedStart: 1, maxRounds: 3,
      policyA: { name: "scripted", sequence: [wingSpread.name] }, policyB: { name: "scripted", sequence: [shield.name] },
    };
    const { events } = reproduceFight(JSON.parse(JSON.stringify(configuration)), 1);
    const declaration = events.find(event => event.kind === "maneuver" && event.wingSpread);
    expect(declaration?.kind === "maneuver" && declaration.wingSpread).toEqual({ resistance: 2, initiativeDelta: -1, ...receipt });
    expect(events.filter(event => event.kind === "standUp")).toEqual([{ kind: "standUp", actorId: "wearer", initiative }]);
  });

  it("offers a defensive strategy protection even with no physical offense", () =>
  {
    const wearer = {
      ...makeSnapshot("wearer", { maxHp: 200, initiativeValue: 30, maneuvers: [wingSpread] }),
      offenses: [],
    };
    const opponent = makeSnapshot("opponent", { maxHp: 200, offense: makeOffense("sword", 1, 1, 6) });
    const defensive = runCombat(wearer, opponent, { seed: 1, maxRounds: 1, policyA: tacticalPolicy("tacticalDefense") });
    expect(defensive.events.find(event => event.kind === "maneuver")).toMatchObject({
      maneuverId: wingSpread.id, wingSpread: { resistance: 2, initiativeDelta: -1 },
    });
    expect(defensive.events.find(event => event.kind === "attack" && event.targetId === "wearer"))
      .toMatchObject({ resistance: 2 });
    const greedy = runCombat(wearer, opponent, { seed: 1, maxRounds: 1, policyA: greedyDamagePolicy });
    expect(greedy.events.some(event => event.kind === "maneuver")).toBe(false);
  });

  it("can declare protection in the turn after a shot while reloading", () =>
  {
    const wearer = {
      ...makeSnapshot("wearer", {
        attackKind: "rangedPhysical", maxHp: 200, initiativeValue: 30, precisionValue: 30, maneuvers: [wingSpread],
      }),
      reloadAfterShot: true as const,
    };
    const opponent = makeSnapshot("opponent", { maxHp: 200, offense: makeOffense("sword", 1, 1, 6) });
    const protectWhileReloading: ActionPolicy = {
      name: "protect while reloading",
      chooseAction(self, _opponent, options)
      {
        return (self.reloadTurns ? options.find(action => action.kind === "maneuver") : undefined) ?? options[0]!;
      },
    };
    const { events } = runCombat(wearer, opponent, { seed: 1, maxRounds: 2, policyA: protectWhileReloading });
    expect(events.filter(event => event.kind === "rangedAttack" || event.kind === "maneuver")).toMatchObject([
      { kind: "rangedAttack", hit: true },
      { kind: "maneuver", maneuverId: wingSpread.id },
    ]);
    const incoming = events.filter(event => event.kind === "attack").filter(event => event.targetId === "wearer");
    expect(incoming.map(event => event.resistance)).toEqual([0, 2]);
  });
});
