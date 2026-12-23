import { describe, expect, it, vi } from "vitest";
import { createDefaultBuffProfile } from "@/domain/characters/buffs/BuffProfile";
import type { Effect } from "../../effects/Effect";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { scriptedPolicy } from "../ai/policy";
import { CombatLogBuilder } from "../CombatLog";
import { createRuntime } from "../CombatState";
import { runCombat } from "../runCombat";
import {
  cunningValue, expectedWarriorContestValue, relentlessBlowsBonus, resolveWarriorContest, tickRelentlessBlows,
} from "../warriorContests";
import { makeOffense, makeSnapshot } from "./engineFixtures";

const stat = (value: number, grade = 1, bonus = 0, testBonus = 0) => ({ value, grade, bonus, testBonus });
const firstFace = () => 0;

function boxer(id: string, value: number)
{
  const offense = makeOffense(id, 0, 1);
  offense.damageBonus.bonus = 3;
  const snapshot = makeSnapshot(id, { offense, attributes: { martialArt: stat(value) } });
  return createRuntime({ ...snapshot, unarmedOffenseId: offense.id });
}

describe("W12 feint and trick kick contests", () =>
{
  it.each([[1, 1], [2, 3], [3, 5]])("adds the whole winning margin for Feint rank %i", (grade, modifier) =>
  {
    const actor = createRuntime(makeSnapshot("actor", { attributes: { artifice: stat(4) } }));
    const defender = createRuntime(makeSnapshot("defender", { attributes: { fencing: stat(4) } }));
    const log = new CombatLogBuilder(42);

    expect(resolveWarriorContest(actor, defender, "feint", grade, firstFace, log)).toBe(modifier);
    expect(expectedWarriorContestValue(actor, defender, "feint", grade)).toBe(modifier);
    expect(log.build().events).toEqual([{
      kind: "contestedTest", sourceId: "actor", targetId: "defender",
      attackerResult: 5 + modifier, defenderResult: 5, margin: modifier, win: true,
      warriorContest: { kind: "feint", modifier, defense: "fencing", damage: modifier },
    }]);
    expect(defender.currentHp).toBe(defender.snapshot.maxHp);
  });

  it("uses the effective test values and picks the defender's better stat before either roll", () =>
  {
    const actor = createRuntime(makeSnapshot("actor", { attributes: { artifice: stat(3, 1, 1, 2) } }));
    const defender = createRuntime(makeSnapshot("defender", {
      attributes: { fencing: stat(6), artifice: stat(5, 3) },
    }));
    const profile = createDefaultBuffProfile();
    profile.attributes.artifice.testBonus = 1;
    actor.activeBuffs.push({ profile, remaining: 1 });
    const random = vi.fn(firstFace);
    const log = new CombatLogBuilder(42);

    expect(resolveWarriorContest(actor, defender, "feint", 1, random, log)).toBe(3);
    expect(random).toHaveBeenCalledTimes(2);
    expect(log.build().events[0]).toMatchObject({
      attackerResult: 9, defenderResult: 6,
      warriorContest: { kind: "feint", defense: "artifice", damage: 3 },
    });
    expect(actor.snapshot.skills.attributes.artifice).toEqual(stat(3, 1, 1, 2));
  });

  it.each([[8, 3, 2], [4, 3, 2], [3, 3, 0], [2, 3, 0]])(
    "adds a fixed two for Trick Kick with Artifice %i against Fencing %i only on a win",
    (artifice, fencing, damage) =>
    {
      const actor = createRuntime(makeSnapshot("actor", { attributes: { artifice: stat(artifice) } }));
      const defender = createRuntime(makeSnapshot("defender", { attributes: { fencing: stat(fencing) } }));
      defender.snapshot.riposte = 2;
      const log = new CombatLogBuilder(42);

      expect(resolveWarriorContest(actor, defender, "trickKick", 1, firstFace, log)).toBe(damage);
      expect(log.build().events).toEqual([{
        kind: "contestedTest", sourceId: "actor", targetId: "defender",
        attackerResult: artifice + 1, defenderResult: fencing + 1, margin: artifice - fencing, win: damage > 0,
        warriorContest: { kind: "trickKick", modifier: 0, defense: "fencing", damage },
        ...(damage > 0 && { opponentPerk: { perk: "riposte", rank: 2, initiatorId: "actor", wearerId: "defender", timing: "nextOwnTurn" } }),
      }]);
      expect(defender.currentHp).toBe(defender.snapshot.maxHp);
    },
  );

  it("adds no Feint damage on a tie after its rank modifier", () =>
  {
    const actor = createRuntime(makeSnapshot("actor", { attributes: { artifice: stat(4) } }));
    const defender = createRuntime(makeSnapshot("defender", { attributes: { artifice: stat(5) } }));
    const log = new CombatLogBuilder(42);

    expect(resolveWarriorContest(actor, defender, "feint", 1, firstFace, log)).toBe(0);
    expect(log.build().events[0]).toMatchObject({
      margin: 0, win: false, warriorContest: { kind: "feint", defense: "artifice", damage: 0 },
    });
  });
});

describe("W12 relentless blows", () =>
{
  it.each([[1, 2], [2, 3], [3, 4]])("applies rank %i immediately for %i rounds", (grade, duration) =>
  {
    const actor = boxer("actor", 6);
    const defender = boxer("defender", 4);
    const log = new CombatLogBuilder(42);

    expect(resolveWarriorContest(actor, defender, "relentlessBlows", grade, firstFace, log)).toBe(0);
    expect(log.build().events[0]).toMatchObject({
      win: true, warriorContest: { kind: "relentlessBlows", modifier: 0, defense: "martialArt", damage: 1, duration },
    });
    for (let round = 0; round < duration; round++)
    {
      expect(relentlessBlowsBonus(actor, defender)).toBe(1);
      tickRelentlessBlows(actor);
    }
    expect(relentlessBlowsBonus(actor, defender)).toBe(0);
    expect(actor.relentlessBlows).toBeUndefined();
  });

  it.each([true, false])("rejects a contest with an armed participant (armed attacker: %s)", armedActor =>
  {
    const boxerActor = boxer("boxer", 6);
    const armed = createRuntime(makeSnapshot("armed", { attributes: { martialArt: stat(6) } }));
    const [actor, defender] = armedActor ? [armed, boxerActor] : [boxerActor, armed];
    const log = new CombatLogBuilder(42);
    const random = vi.fn(firstFace);

    expect(expectedWarriorContestValue(actor, defender, "relentlessBlows", 1)).toBe(0);
    expect(resolveWarriorContest(actor, defender, "relentlessBlows", 1, random, log)).toBe(0);
    expect(random).not.toHaveBeenCalled();
    expect(log.build().events).toEqual([]);
    expect(relentlessBlowsBonus(actor, defender)).toBe(0);
  });

  it("keeps the larger remaining duration and leaves it alone after a failed refresh", () =>
  {
    const actor = boxer("actor", 6);
    const defender = boxer("defender", 6);
    const log = new CombatLogBuilder(42);

    expect(expectedWarriorContestValue(actor, defender, "relentlessBlows", 3)).toBe(1);
    const winningRoll = () => vi.fn(firstFace).mockReturnValueOnce(0.99);
    resolveWarriorContest(actor, defender, "relentlessBlows", 3, winningRoll(), log);
    tickRelentlessBlows(actor);
    expect(expectedWarriorContestValue(actor, defender, "relentlessBlows", 3)).toBe(0.25);
    expect(expectedWarriorContestValue(actor, defender, "relentlessBlows", 1)).toBe(0);
    resolveWarriorContest(actor, defender, "relentlessBlows", 1, winningRoll(), log);
    expect(actor.relentlessBlows).toEqual({ targetId: "defender", remaining: 3 });
    expect(relentlessBlowsBonus(actor, defender)).toBe(1);
    expect(relentlessBlowsBonus(actor, boxer("other", 6))).toBe(0);

    resolveWarriorContest(actor, defender, "relentlessBlows", 3, firstFace, log);
    expect(log.build().events.at(-1)).toMatchObject({
      win: false, warriorContest: { kind: "relentlessBlows", damage: 0 },
    });
    expect(actor.relentlessBlows).toEqual({ targetId: "defender", remaining: 3 });

    resolveWarriorContest(actor, defender, "relentlessBlows", 3, winningRoll(), log);
    expect(actor.relentlessBlows).toEqual({ targetId: "defender", remaining: 4 });
    expect(relentlessBlowsBonus(actor, defender)).toBe(1);
  });

  it.each([[1, 2], [2, 3], [3, 4]])("limits rank %i's damage bonus to %i rounds in a duel", (grade, duration) =>
  {
    const { snapshot: actor } = boxer("actor", 8);
    const { snapshot: defender } = boxer("defender", 4);
    actor.maneuvers = [{
      ...toManeuverDefinition({
        id: "blows", name: "Ustawiczne Ciosy", description: "", grade, cooldown: 0,
        price: 3, tags: [], castTime: "Standardowa",
      }),
      warrior: "relentlessBlows",
    }];

    function duel()
    {
      return runCombat(actor, defender, {
        seed: 42, maxRounds: duration + 1, policyA: scriptedPolicy(["Ustawiczne Ciosy"]),
      });
    }

    const log = duel();
    expect(log.events.filter(event => event.kind === "maneuver")).toHaveLength(1);
    expect(log.events.flatMap(event => event.kind === "attack" && event.actorId === "actor" ? [event.raw] : []))
      .toEqual([...Array.from({ length: duration }, () => 4), 3]);
    expect(duel()).toEqual(log);
  });
});

it("uses the effective Artifice value and bonus for Cunning Move, clamped to zero", () =>
{
  const actor = createRuntime(makeSnapshot("actor", { attributes: { artifice: stat(-2, 1, 1, 10) } }));
  expect(cunningValue(actor)).toBe(0);
  const profile = createDefaultBuffProfile();
  profile.attributes.artifice.value = 4;
  profile.attributes.artifice.bonus = 1;
  profile.attributes.artifice.testBonus = 3;
  actor.activeBuffs.push({ profile, remaining: 1 });
  expect(cunningValue(actor)).toBe(4);
});
describe("W12 single melee hit with Feint and Trick Kick", () =>
{
  const feint = {
    ...toManeuverDefinition({
      id: "feint", name: "Finta", description: "", grade: 1, cooldown: 3,
      price: 1, tags: [], castTime: "Standardowa",
    }),
    warrior: "feint" as const,
  };
  const kick = {
    ...toManeuverDefinition({
      id: "kick", name: "Podstępne Kopnięcie", description: "", grade: 1, cooldown: 4,
      price: 4, tags: [], castTime: "Natychmiastowa",
    }),
    warrior: "trickKick" as const,
  };

  function physicalReaction(name: string, effect: Effect)
  {
    return toManeuverDefinition({
      id: name, name, description: "", grade: 1, cooldown: 0,
      price: 0, tags: [], castTime: "Natychmiastowa", effects: [effect],
    });
  }

  const guard = physicalReaction("Guard", { type: "stat", mode: "self", parry: 1, duration: 1, roundEnd: true });

  function fighters(reactBeforeOwnTurn = false)
  {
    const offense = makeOffense("actor", 0, 1);
    offense.damageBonus.bonus = 3;
    return {
      actor: makeSnapshot("actor", {
        offense, initiativeValue: reactBeforeOwnTurn ? 0 : 20,
        attributes: { artifice: stat(9) }, maneuvers: [feint, kick, guard],
      }),
      defender: makeSnapshot("defender", {
        initiativeValue: reactBeforeOwnTurn ? 20 : 0, attributes: { fencing: stat(4) },
      }),
    };
  }

  it("spends both declared actions and shares one reaction and one defense", () =>
  {
    const { actor, defender } = fighters();
    defender.maneuvers = [guard];
    const plan = scriptedPolicy([feint.name, kick.name]);
    const { events } = runCombat(actor, defender, {
      seed: 42, maxRounds: 1, policyB: scriptedPolicy([guard.name]),
      policyA: {
        ...plan,
        chooseAction(self, opponent, available, context)
        {
          return available.find(action => action.kind === "maneuver" && action.maneuver === guard) ??
            plan.chooseAction(self, opponent, available, context);
        },
      },
    });

    expect(events.filter(event => event.kind === "maneuver")).toMatchObject([
      { maneuverId: feint.id, castTime: "Standardowa", cooldown: 3 },
      { maneuverId: kick.id, castTime: "Natychmiastowa", cooldown: 4 },
    ]);
    const hitEvents = events.filter(event => event.kind === "reaction" || event.kind === "contestedTest" ||
      (event.kind === "attack" && event.actorId === "actor"));
    expect(hitEvents.map(event => event.kind)).toEqual(["reaction", "contestedTest", "contestedTest", "attack"]);
    const contests = hitEvents.filter(event => event.kind === "contestedTest");
    expect(contests).toMatchObject([
      { win: true, warriorContest: { kind: "feint" } },
      { win: true, warriorContest: { kind: "trickKick", damage: 2 } },
    ]);
    expect(hitEvents.at(-1)).toMatchObject({
      kind: "attack", raw: 3 + contests[0]!.margin + 2, reduction: 1, dealt: 3 + contests[0]!.margin + 2 - 1,
    });
  });

  it("omits Trick Kick after a physical reaction spent the same round's slot", () =>
  {
    const { actor, defender } = fighters(true);
    const { events } = runCombat(actor, defender, {
      seed: 42, maxRounds: 1, policyA: scriptedPolicy([guard.name, feint.name, kick.name]),
    });

    expect(events.filter(event => event.kind === "reaction")).toMatchObject([
      { actorId: "actor", maneuverId: guard.id, castTime: "Natychmiastowa" },
    ]);
    expect(events.filter(event => event.kind === "maneuver")).toMatchObject([
      { actorId: "actor", maneuverId: feint.id },
    ]);
    expect(events.filter(event => event.kind === "contestedTest")).toMatchObject([
      { win: true, warriorContest: { kind: "feint" } },
    ]);
  });

  it("keeps both declarations when a reaction staggers the attacker before their rolls", () =>
  {
    const { actor, defender } = fighters();
    const counter = physicalReaction("Counter", { type: "status", status: "stagger", duration: 1 });
    defender.maneuvers = [counter];
    const { events } = runCombat(actor, defender, {
      seed: 42, maxRounds: 1, policyA: scriptedPolicy([feint.name, kick.name]), policyB: scriptedPolicy([counter.name]),
    });

    expect(events.filter(event => event.kind === "maneuver")).toMatchObject([
      { actorId: "actor", maneuverId: feint.id }, { actorId: "actor", maneuverId: kick.id },
    ]);
    expect(events.filter(event => event.kind === "contestedTest")).toEqual([]);
    expect(events.filter(event => event.kind === "attack").find(event => event.actorId === "actor"))
      .toMatchObject({ raw: 3, staggered: true });
  });
});
