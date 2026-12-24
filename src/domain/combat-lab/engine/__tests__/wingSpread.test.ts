import { describe, expect, it } from "vitest";
import { toManeuverDefinition, type ManeuverDefinition } from "../../effects/ManeuverDefinition";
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
  it("adds resistance in the declaring round and reorders future turns using the penalized tie-breaks", () =>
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
      { round: 1, cooldown: 3, wingSpread: { resistance: 2, initiativeDelta: -1 } },
      { round: 4, cooldown: 3, wingSpread: { resistance: 2, initiativeDelta: -1 } },
    ]);
    expect(events.filter(event => event.kind === "initiative").map(event => event.order)).toEqual([
      [{ id: "wearer", roll: 2 }, { id: "opponent", roll: 1 }],
      [{ id: "opponent", roll: 1, tieBreaks: [1, 1] }, { id: "wearer", roll: 1, tieBreaks: [1, 0] }],
      [{ id: "opponent", roll: 1 }, { id: "wearer", roll: 0 }],
    ]);
    const openingTurns = events.filter(event => event.kind === "turnStart").filter(event => event.round <= 2);
    expect(openingTurns.map(event => event.actorId)).toEqual([
      "wearer", "opponent", "opponent", "wearer",
    ]);
    const incoming = events.filter(event => event.kind === "attack").filter(event => event.targetId === "wearer");
    expect(incoming.map(event => event.resistance)).toEqual([3, 1, 1, 1, 1]);
  });

  it("keeps both initiative penalties when standing up establishes a new result", () =>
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
    expect(log.build().events).toEqual([{ kind: "standUp", actorId: "wearer", initiative: 2 }]);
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
