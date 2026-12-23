import { describe, expect, it } from "vitest";
import type { CastTime } from "@/domain/characters/Castable";
import type { Effect } from "../../effects/Effect";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { availableAttack, availableProactiveManeuvers } from "../actionEconomy";
import type { ActionPolicy } from "../ai/policy";
import type { CombatEvent } from "../CombatLog";
import type { SnapshotMode } from "../CombatantSnapshot";
import { createRoundDefense } from "../damage";
import { resolveAttack } from "../resolveAttack";
import { runCombat } from "../runCombat";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

const extraDamage = 6;
type Delivery = "attached" | "split";

function damage(bonus: number): Effect
{
  return { type: "damage", damage: { amount: 0, grade: 0, bonus }, damageType: "zwyczajne" };
}

function flatOffense(bonus: number)
{
  const offense = makeOffense("weapon", 0, 0);
  offense.damageBonus.bonus = bonus;
  return offense;
}

function maneuver(id: string, castTime: CastTime, effect: Effect): ManeuverDefinition
{
  return {
    id, name: id, castTime, effects: [effect], cooldown: 1, cost: { castTime },
    grade: 1, tags: [], hardRequirements: [], description: "", price: 1,
  };
}

function standardManeuver(delivery: Delivery): ManeuverDefinition
{
  return maneuver(delivery, "Standardowa", delivery === "split" ? damage(extraDamage)
    : { type: "roll", modifier: "meleeDamage", bonus: extraDamage });
}

function incomingHits(events: CombatEvent[], targetId: string)
{
  return events.filter(event =>
    (event.kind === "damage" || event.kind === "attack") && event.targetId === targetId);
}

const takeOfferedAction: ActionPolicy = {
  name: "take first offered action",
  chooseAction: (_self, _opponent, options) => options.find(option => option.kind !== "pass") ?? { kind: "pass" },
};

describe("warrior damage sources", () =>
{
  it.each([
    { resistance: 0, singleDealt: 15, splitDealt: 15, firstDodge: 2, firstArmor: 3 },
    { resistance: 4, singleDealt: 11, splitDealt: 7, firstDodge: 1, firstArmor: 0 },
  ])("shares reduction between distinct attackers at resistance $resistance", test =>
  {
    const defender = makeSnapshot("defender", {
      defense: makeDefense("guard", { resistance: test.resistance, parry: 1, dodge: 2, protection: 8 }),
    });
    const firstAttacker = makeSnapshot("first-attacker", { offense: flatOffense(6) });
    const secondAttacker = makeSnapshot("second-attacker", { offense: flatOffense(20) });
    const strongAttacker = makeSnapshot("strong-attacker", { offense: flatOffense(26) });
    const random = () => 0.5;
    const strongRound = createRoundDefense();
    const splitRound = createRoundDefense();

    const strong = resolveAttack(strongAttacker, defender, random, { defenseSpent: strongRound });
    const first = resolveAttack(firstAttacker, defender, random, { defenseSpent: splitRound });
    expect(splitRound).toMatchObject({ sources: 1, parry: 1, dodge: test.firstDodge, armor: test.firstArmor });
    const second = resolveAttack(secondAttacker, defender, random, { defenseSpent: splitRound });

    expect(first).toMatchObject({ raw: 6, dealt: 0, breakdown: { resistance: test.resistance } });
    expect(second).toMatchObject({ raw: 20, dealt: test.splitDealt, breakdown: { resistance: test.resistance } });
    expect(strong).toMatchObject({ raw: first.raw + second.raw, dealt: test.singleDealt, breakdown: { resistance: test.resistance } });
    expect(strongRound).toEqual({ sources: 1, parry: 1, dodge: 2, block: 0, armor: 8, unique: 0 });
    expect(splitRound).toEqual({ ...strongRound, sources: 2 });
  });

  it.each([true, false])("refreshes resistance for each source and shared layers each round (source acts first: %s)", attackerFirst =>
  {
    const b = makeSnapshot("B", {
      initiativeValue: attackerFirst ? 0 : 30,
      maxHp: 100,
      offense: flatOffense(0),
      defense: makeDefense("guard", { resistance: 4, parry: 1, dodge: 2, protection: 8 }),
    });
    const run = (delivery: Delivery) =>
    {
      const a = makeSnapshot("A", {
        initiativeValue: attackerFirst ? 30 : 0,
        maxHp: 100,
        offense: flatOffense(20),
        maneuvers: [standardManeuver(delivery), maneuver("alternate", "Standardowa", damage(30))],
      });
      return runCombat(a, b, { seed: 7, policyA: takeOfferedAction, maxRounds: 2 }).events;
    };
    const attached = run("attached");
    const split = run("split");

    for (const [delivery, events] of [["attached", attached], ["split", split]] as const)
    {
      expect(events.filter(event => event.kind === "turnStart").map(event => event.actorId))
        .toEqual(attackerFirst ? ["A", "B", "A", "B"] : ["B", "A", "B", "A"]);
      expect(events.filter(event => event.kind === "maneuver")).toMatchObject([
        { maneuverId: delivery, castTime: "Standardowa", cooldown: 1 },
        { maneuverId: delivery, castTime: "Standardowa", cooldown: 1 },
      ]);
    }

    expect(incomingHits(attached, "B")).toMatchObject([89, 78].map(remainingHp => ({
      kind: "attack", raw: 26, dealt: 11, remainingHp, castTime: "Standardowa",
      defense: { source: 1, resistance: 4, spent: { parry: 1, dodge: 2, block: 0, armor: 8, unique: 0 } },
    })));
    expect(incomingHits(split, "B")).toMatchObject([100, 93].flatMap(hp => [
      {
        kind: "damage", amount: 0, remainingHp: hp,
        defense: { source: 1, resistance: 4, spent: { parry: 1, dodge: 1, block: 0, armor: 0, unique: 0 } },
      },
      {
        kind: "attack", raw: 20, dealt: 7, remainingHp: hp - 7, castTime: "Standardowa",
        defense: { source: 2, resistance: 4, spent: { parry: 0, dodge: 1, block: 0, armor: 8, unique: 0 } },
      },
    ]));
  });

  it.each(["attached", "split"] as const)("uses the same standard and reaction budgets with %s damage", delivery =>
  {
    const a = makeSnapshot("A", {
      initiativeValue: 30,
      offense: flatOffense(20),
      maxHp: 100,
      maneuvers: [standardManeuver(delivery), maneuver("return", "Natychmiastowa", damage(3))],
    });
    const b = makeSnapshot("B", {
      maxHp: 100,
      offense: flatOffense(1),
      maneuvers: [
        maneuver("first", "Natychmiastowa", damage(1)),
        maneuver("another physical", "Natychmiastowa", damage(10)),
        maneuver("hold for next source", "Nadnatychmiastowa", damage(2)),
      ],
    });
    let checkedBudget = false;
    const policyA: ActionPolicy = {
      name: "verify completed standard pair before countering",
      chooseAction(self, opponent, options)
      {
        const response = options.find(option => option.kind === "maneuver" && option.maneuver.id === "return");
        if (!response) return takeOfferedAction.chooseAction(self, opponent, options);
        checkedBudget = true;
        expect(self.actions).toEqual([
          { kind: "maneuver", castTime: "Standardowa", id: delivery, cooldown: 1 },
          { kind: "attack" },
        ]);
        expect(availableAttack(self)).toBeUndefined();
        expect(availableProactiveManeuvers(self)).toEqual([]);
        return response;
      },
    };
    const policyB: ActionPolicy = {
      name: "hold over-immediate response for the weapon following a separate source",
      chooseAction(self, _opponent, options)
      {
        const available = options.flatMap(option => option.kind === "maneuver" ? [option.maneuver.id] : []);
        if (self.defenseSpent.sources > 0) expect(available).toEqual(["hold for next source"]);
        const id = self.defenseSpent.sources === 0 ? "first" : "hold for next source";
        return options.find(option => option.kind === "maneuver" && option.maneuver.id === id) ?? { kind: "pass" };
      },
    };
    const { events } = runCombat(a, b, { seed: 7, policyA, policyB, maxRounds: 1 });
    const firstWeapon = events.findIndex(event => event.kind === "attack" && event.actorId === "A");

    expect(checkedBudget).toBe(true);
    expect(events.slice(0, firstWeapon + 1).filter(event => event.kind === "reaction" || event.kind === "damage" || event.kind === "attack"))
      .toMatchObject([
        { kind: "reaction", actorId: "B", maneuverId: "first" },
        { kind: "damage", sourceId: "B", amount: 1 },
        ...(delivery === "split" ? [
          { kind: "damage", sourceId: "A", amount: extraDamage },
          { kind: "reaction", actorId: "B", maneuverId: "hold for next source" },
          { kind: "damage", sourceId: "B", amount: 2 },
        ] : []),
        { kind: "attack", actorId: "A", raw: delivery === "split" ? 20 : 26 },
      ]);
    expect(events.slice(firstWeapon + 1).filter(event => event.kind === "reaction" || event.kind === "damage" || event.kind === "attack"))
      .toMatchObject([
        { kind: "reaction", actorId: "A", maneuverId: "return" },
        { kind: "damage", sourceId: "A", amount: 3 },
        { kind: "attack", actorId: "B", raw: 1 },
      ]);
  });

  it.each([0, 1])("interrupts a pending split attack after %i completed sources", completedSources =>
  {
    const a = makeSnapshot("A", {
      maxHp: 100, offense: flatOffense(20), initiativeValue: 30, maneuvers: [standardManeuver("split")],
    });
    const b = makeSnapshot("B", {
      maxHp: 100, offense: flatOffense(1),
      maneuvers: [maneuver("stop", "Natychmiastowa", { type: "control", control: "stun", duration: 1 })],
    });
    const policyB: ActionPolicy = {
      name: "counter in the designated window",
      chooseAction(self, opponent, options)
      {
        return self.defenseSpent.sources === completedSources
          ? takeOfferedAction.chooseAction(self, opponent, options)
          : { kind: "pass" };
      },
    };
    const { events } = runCombat(a, b, { seed: 7, policyA: takeOfferedAction, policyB, maxRounds: 1 });

    expect(events.filter(event => event.kind === "maneuver" || event.kind === "reaction" ||
      event.kind === "control" || event.kind === "damage" || event.kind === "attack"))
      .toMatchObject([
        { kind: "maneuver", actorId: "A", maneuverId: "split" },
        ...(completedSources ? [{ kind: "damage", sourceId: "A", amount: extraDamage }] : []),
        { kind: "reaction", actorId: "B", maneuverId: "stop" },
        { kind: "control", targetId: "A", control: "stun" },
        { kind: "attack", actorId: "B" },
      ]);
  });

  it.each([
    { type: "roll", modifier: "meleeDamage", bonus: extraDamage },
    { type: "roll", modifier: "meleeDamage", profileDice: "claws" },
  ] satisfies Effect[])("drops the interrupted maneuver's queued blow modifier without clearing another source", roll =>
  {
    const a = {
      ...makeSnapshot("A", {
        initiativeValue: 30, offense: flatOffense(20), defense: makeDefense("parry", { parry: 5 }),
        maneuvers: [{
          ...maneuver("attached", "Standardowa", roll),
          effects: [{ type: "stat", mode: "self", parry: -2, duration: 1, roundEnd: true }, roll],
        }],
      }),
      state: {
        name: "Independent extra damage", baseGrade: 1,
        variantsByGrade: { 1: [{ type: "roll", modifier: "meleeDamage", bonus: 2 }] },
      } satisfies SnapshotMode,
    };
    const b = makeSnapshot("B", {
      maxHp: 100, offense: flatOffense(8),
      maneuvers: [maneuver("counter", "Natychmiastowa", { type: "status", status: "stagger", duration: 1 })],
    });

    const { events } = runCombat(a, b, {
      seed: 7, policyA: takeOfferedAction, policyB: takeOfferedAction, maxRounds: 1,
    });
    const blows = events.filter(e => e.kind === "attack");
    expect(blows).toMatchObject([
      { actorId: a.id, raw: 22, staggered: true, defense: { source: 1 } },
      { actorId: b.id, raw: 8, reduced: 3 },
    ]);
    expect(blows[0]).not.toHaveProperty("claws");
  });

  it("uses the same weapon rolls and raw sum with an ordinary fixed supplement", () =>
  {
    const b = makeSnapshot("B", { maxHp: 500, offense: flatOffense(0) });
    const run = (delivery: Delivery) =>
    {
      const a = makeSnapshot("A", {
        maxHp: 500, initiativeValue: 30, offense: makeOffense("weapon", 2, 4, 3),
        maneuvers: [standardManeuver(delivery)],
      });
      return incomingHits(runCombat(a, b, { seed: 7, policyA: takeOfferedAction, maxRounds: 4 }).events, "B");
    };

    const attached = run("attached");
    const split = run("split");
    expect(attached).toHaveLength(4);
    expect(split).toHaveLength(8);
    expect(split.filter(hit => hit.kind === "damage").map(hit => hit.amount)).toEqual([6, 6, 6, 6]);
    expect(split.filter(hit => hit.kind === "attack").map(hit => hit.raw + extraDamage))
      .toEqual(attached.filter(hit => hit.kind === "attack").map(hit => hit.raw));
  });

  it.each(["attached", "split"] as const)("applies the rank III defensive penalty once to the weapon strike with %s damage", delivery =>
  {
    const stance: SnapshotMode = {
      name: "Postawa Defensywna", baseGrade: 3, variantsByGrade: {
        3: [{ type: "stat", mode: "self", duration: 0, physicalDamage: -3, resistance: 4 }],
      },
    };
    const a = makeSnapshot("A", {
      maxHp: 100, initiativeValue: 30, offense: flatOffense(20), maneuvers: [standardManeuver(delivery)],
    });
    const b = makeSnapshot("B", { maxHp: 100, offense: flatOffense(10) });
    const { events } = runCombat({ ...a, stance }, b, { seed: 7, policyA: takeOfferedAction, maxRounds: 1 });

    expect(events.filter(event => event.kind === "attack")).toMatchObject([
      { actorId: "A", raw: delivery === "split" ? 17 : 23 },
      { actorId: "B", raw: 10, dealt: 6, defense: { resistance: 4 } },
    ]);
  });
});
