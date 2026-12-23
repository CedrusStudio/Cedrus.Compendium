import { describe, expect, it } from "vitest";
import type { Effect } from "../../effects/Effect";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import type { CombatEvent, CombatLog } from "../../engine/CombatLog";
import { makeOffense, makeSnapshot } from "../../engine/__tests__/engineFixtures";
import { greedyDamagePolicy, scriptedPolicy } from "../../engine/ai/policy";
import { runCombat } from "../../engine/runCombat";
import { collectAbilityEvidence } from "../abilityEvidence";

function maneuver(
  id: string, warrior?: ManeuverDefinition["warrior"], grade = 1, effects: Effect[] = [],
): ManeuverDefinition
{
  const castTime = warrior === "trickKick" || id === "counter" ? "Natychmiastowa" : "Standardowa";
  return {
    id, name: id, grade, description: "", price: 1, tags: [], castTime,
    cost: { castTime }, cooldown: 0, hardRequirements: [], effects, warrior,
  };
}

function declaration(id: string): CombatEvent
{
  return { kind: "maneuver", actorId: "a", targetId: "b", maneuverId: id, maneuverName: id };
}

function attack(overrides: Partial<Extract<CombatEvent, { kind: "attack" }>> = {}): Extract<CombatEvent, { kind: "attack" }>
{
  return {
    kind: "attack", actorId: "a", targetId: "b", raw: 6, reduced: 0, dealt: 6, critical: false,
    remainingHp: 34, resistance: 0, reduction: 0, immunityDice: 0, ...overrides,
  };
}

function contest(
  kind: "relentlessBlows" | "feint" | "trickKick", damage: number, duration?: number,
): CombatEvent
{
  return {
    kind: "contestedTest", sourceId: "a", targetId: "b", win: damage > 0,
    attackerResult: 1 + damage, defenderResult: 1, margin: damage,
    warriorContest: { kind, modifier: 0, defense: kind === "relentlessBlows" ? "martialArt" : "artifice", damage, duration },
  };
}

function log(...events: CombatEvent[]): CombatLog
{
  return { schemaVersion: 1, seed: 1, events };
}

const stat = (value: number) => ({ grade: 1, value, bonus: 0, testBonus: 0 });

describe("maneuver provenance", () =>
{
  it.each([false, true])("credits a plain melee addition after a spell only when the log confirms retention (legacy=%s)", legacyS1 =>
  {
    const move = maneuver("extra", undefined, 1, [{ type: "roll", modifier: "meleeDamage", bonus: 2 }]);
    const magic = makeOffense("magic", 0, 0);
    magic.damageBonus.bonus = 20;
    const a = { ...makeSnapshot("a", {
      offense: makeOffense("blade", 1, 1), initiativeValue: 30, precisionValue: 30, maneuvers: [move],
    }), spells: [{ id: "instant", name: "Instant", offense: magic, castTime: "Natychmiastowa" as const, costEssence: 0 }] };
    const b = makeSnapshot("b", { maxHp: 100 });
    const fight = runCombat(a, b, {
      seed: 33, maxRounds: 1, legacyS1, policyA: greedyDamagePolicy,
    });
    const spellIndex = fight.events.findIndex(event => event.kind === "spellCast");
    const hitIndex = fight.events.findIndex(event => event.kind === "attack" && event.actorId === a.id);
    const buffIndex = fight.events.findIndex(event => event.kind === "buff" && event.profileId === "roll:meleeDamage");
    const result = collectAbilityEvidence(fight, [a, b]).find(row => row.id === move.id)?.observations;

    expect(spellIndex).toBeGreaterThan(buffIndex);
    expect(hitIndex).toBeGreaterThan(spellIndex);
    expect(result?.filter(item => item.kind === "effect")).toEqual(legacyS1 ? [] : [
      { kind: "effect", detail: "melee-addition", eventIndex: hitIndex, relatedEventIndex: buffIndex },
    ]);
  });

  it.each([false, true])("tracks Finta and Podstępne Kopnięcie through a shared attack (interrupted=%s)", interrupted =>
  {
    const feint = maneuver("Finta", "feint");
    const kick = maneuver("Podstępne Kopnięcie", "trickKick");
    const defense: Effect = interrupted ? { type: "status", status: "stagger", duration: 1 }
      : { type: "stat", mode: "self", parry: 1, roundEnd: true, duration: 1 };
    const counter = maneuver("counter", undefined, 1, [defense]);
    const offense = makeOffense("sword", 0, 1);
    offense.damageBonus.bonus = 3;
    const a = makeSnapshot("a", { offense, initiativeValue: 20, maneuvers: [feint, kick], attributes: { artifice: stat(9) } });
    const b = makeSnapshot("b", { maneuvers: [counter], attributes: { fencing: stat(4) } });
    const fight = runCombat(a, b, {
      seed: 42, maxRounds: 1, policyA: scriptedPolicy([feint.name, kick.name]), policyB: scriptedPolicy([counter.name]),
    });
    const evidence = collectAbilityEvidence(fight, [a, b]);
    for (const move of [feint, kick])
    {
      const row = evidence.find(item => item.id === move.id);
      if (interrupted)
      {
        expect(row?.observations).toMatchObject([{ kind: "declared" }, { kind: "interrupted" }]);
      }
      else
      {
        const jointHit = fight.events.findIndex(event => event.kind === "attack" && event.actorId === "a");
        const test = fight.events.findIndex(event => event.kind === "contestedTest" && event.warriorContest?.kind === move.warrior);
        expect(row?.observations).toMatchObject([
          { kind: "declared" },
          { kind: "active", detail: "warrior-contest", eventIndex: test },
          { kind: "effect", detail: "contest-hit", relatedEventIndex: test, eventIndex: jointHit },
        ]);
      }
    }
  });

  it("does not promote a prepared contest after a different first hit or zero damage", () =>
  {
    const a = makeSnapshot("a", { maneuvers: [maneuver("feint", "feint")] });
    const b = makeSnapshot("b");
    const preparedContest = [declaration("feint"), contest("feint", 4)];
    const zero = collectAbilityEvidence(log(...preparedContest, attack({ raw: 0, dealt: 0 })), [a, b]);
    expect(zero[0]?.observations).toContainEqual({
      kind: "limited", detail: "contest-clamped", eventIndex: 2, relatedEventIndex: 1,
    });
    const wrongTarget = log(...preparedContest, attack({ targetId: "other" }), attack());
    expect(collectAbilityEvidence(wrongTarget, [a, b])[0]?.observations.some(item => item.kind === "effect")).toBe(false);
  });

  it("attributes only the extended rounds to the fresh winner and preserves the earlier source through a weaker win", () =>
  {
    const a = { ...makeSnapshot("a", { maneuvers: [
      maneuver("high", "relentlessBlows", 3), maneuver("low", "relentlessBlows", 1), maneuver("refresh", "relentlessBlows", 2),
    ] }), unarmedOffenseId: "a-off" };
    const b = { ...makeSnapshot("b"), unarmedOffenseId: "b-off" };
    const withRelentless = attack({ relentlessBonus: 1 });
    const fight = log(
      { kind: "roundStart", round: 1 }, declaration("high"), contest("relentlessBlows", 1, 4), withRelentless,
      { kind: "roundStart", round: 2 }, declaration("low"), contest("relentlessBlows", 1, 3), withRelentless,
      { kind: "roundStart", round: 3 }, declaration("low"), contest("relentlessBlows", 0), withRelentless,
      { kind: "roundStart", round: 4 }, declaration("refresh"), contest("relentlessBlows", 1, 3), withRelentless,
      { kind: "roundStart", round: 5 }, withRelentless,
      { kind: "roundStart", round: 6 }, withRelentless,
      { kind: "roundStart", round: 7 }, withRelentless,
    );
    const evidence = collectAbilityEvidence(fight, [a, b]);
    const effects = (id: string) => evidence.find(row => row.id === id)?.observations
      .filter(item => item.kind === "effect").map(item => [item.eventIndex, item.relatedEventIndex]);
    expect(effects("high")).toEqual([[3, 2], [7, 2], [11, 2], [15, 2]]);
    expect(effects("low")).toEqual([]);
    expect(effects("refresh")).toEqual([[17, 14], [19, 14]]);
    expect(evidence.find(row => row.id === "low")?.observations).toContainEqual({
      eventIndex: 6, kind: "active", detail: "relentless-kept", relatedEventIndex: 5,
    });
  });

  it("records capacity, payment and actual restored HP separately", () =>
  {
    const a = makeSnapshot("a", { maneuvers: [maneuver("tail", "tailTuck"), maneuver("heal", undefined, 1, [
      { type: "heal", amount: { amount: 0, grade: 0, bonus: 3 } },
    ])] });
    const b = makeSnapshot("b", { maneuvers: [maneuver("steel", "steelClad")] });
    const result = collectAbilityEvidence(log(
      { kind: "combatStart", seed: 1, combatants: [a, b].map(({ id, name, maxHp }) => ({ id, name, maxHp })) },
      { ...declaration("tail"), tailBlock: 2 } as CombatEvent,
      { kind: "reaction", actorId: "b", targetId: "a", maneuverId: "steel", maneuverName: "steel", steelCost: 4 },
      declaration("heal"), { kind: "heal", sourceId: "a", targetId: "a", amount: 3, remainingHp: 40 },
      attack({ actorId: "b", targetId: "a", remainingHp: 34 }),
      declaration("heal"), { kind: "heal", sourceId: "a", targetId: "a", amount: 3, remainingHp: 37 },
    ), [a, b]);
    expect(result.find(row => row.id === "tail")?.observations.map(item => item.kind)).toEqual(["declared", "capacity"]);
    expect(result.find(row => row.id === "steel")?.observations.map(item => item.kind)).toEqual(["reactive", "cost"]);
    expect(result.find(row => row.id === "heal")?.observations.map(item => item.kind)).toEqual(["declared", "limited", "declared", "effect"]);
  });
});
