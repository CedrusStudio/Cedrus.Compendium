import { describe, expect, it, vi } from "vitest";
import { toManeuverDefinition, type ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { greedyDamagePolicy, type ActionPolicy } from "../ai/policy";
import { tacticalPolicy } from "../ai/tacticalPolicy";
import type { SnapshotSpell } from "../CombatantSnapshot";
import { resolveAttack } from "../resolveAttack";
import { resolveRangedAttack } from "../resolveRangedAttack";
import { runCombat } from "../runCombat";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

const snakeMove: ManeuverDefinition = {
  ...toManeuverDefinition({
    id: "snake", name: "Wężowy Ruch", description: "", grade: 1, castTime: "Standardowa", cooldown: 0, price: 9, tags: [],
  }),
  warrior: "snakeMove",
};
const criticalBonus = { criticalPowerBonus: 1, criticalRangeBonus: 1 };
const offense = {
  ...makeOffense("weapons", 2, 3),
  leadingWeapon: { ...makeOffense("sword", 2, 3).leadingWeapon, critical: { power: 2, range: 0 } },
  secondaryWeapon: { ...makeOffense("dagger", 2, 2).leadingWeapon, isPhantom: true, critical: { power: 1, range: 0 } },
  damageBonus: { amount: 1, grade: 2, bonus: 0, isPhantom: false },
  additionalDamageBonus: { amount: 1, grade: 3, bonus: 0, isPhantom: false },
};
const target = makeSnapshot("target", { maxHp: 200 });
const draws = [0.7, 0.99, 0.6, 0.99, 0.99, 0.99];
const shot = { category: "bezpośrednie", distanceST: 4, snakeMove: true } as const;

function sequence(...draws: number[])
{
  return vi.fn(() => {
    const next = draws.shift();
    if (next === undefined) throw new Error("Unexpected draw");
    return next;
  });
}

describe("Wężowy Ruch", () =>
{
  it("raises power and range on every die in both weapon pools, leaving the damage dice intact", () =>
  {
    const before = structuredClone(offense);
    const fighter = makeSnapshot("fighter", { offense });
    const archer = { ...fighter, attackKind: "rangedPhysical" } as const;
    const defender = { ...target, criticalReduction: 3 };
    const enhanced = { raw: 38, dealt: 35, critical: true, snakeMove: criticalBonus };
    expect(resolveAttack(fighter, defender, sequence(...draws), { snakeMove: true })).toMatchObject(enhanced);
    expect(resolveRangedAttack(archer, defender, sequence(0.99, ...draws), shot)).toMatchObject({ hit: true, ...enhanced });
    expect(resolveAttack(fighter, defender, sequence(...draws))).toMatchObject({ raw: 31, dealt: 28, critical: true });
    expect(offense).toEqual(before);
  });

  it("spends no damage draws on a miss and leaves magic and critical suppression intact", () =>
  {
    const fighter = makeSnapshot("fighter", { offense, attackKind: "rangedPhysical" });
    const missed = sequence(0.6);
    const miss = resolveRangedAttack(fighter, target, missed, shot);
    expect(miss).toMatchObject({ hit: false, attackRoll: 4, st: 4, raw: 0 });
    expect(miss.snakeMove).toBeUndefined();
    expect(missed).toHaveBeenCalledTimes(1);

    const magic = { ...fighter, attackKind: "rangedMagic" } as const;
    const spell = resolveRangedAttack(fighter, target, sequence(0.99, ...draws), { ...shot, offenseOverride: offense });
    const power = resolveRangedAttack(magic, target, sequence(0.99, ...draws), shot);
    const suppressed = resolveRangedAttack(fighter, target, sequence(0.99, ...draws), { ...shot, suppressCrit: true });
    expect([spell, power, suppressed].map(result => [result.raw, result.critical, result.snakeMove])).toEqual([
      [31, true, undefined], [31, true, undefined], [28, false, undefined],
    ]);
  });

  it("combines with Precise Strike through the critical range of its replacement face", () =>
  {
    const fighter = makeSnapshot("fighter", {
      offense: { ...makeOffense("sword", 1, 3), leadingWeapon: { ...offense.leadingWeapon, amount: 1 } },
    });
    const result = resolveAttack(fighter, target, sequence(0, 0.7), { snakeMove: true, warriorDice: { preciseStrike: 2 } });
    expect(result).toMatchObject({
      raw: 8, critical: true, snakeMove: criticalBonus,
      warriorDice: { preciseStrike: { rank: 2, rerolls: [{ pool: "leadingWeapon", before: 1, after: 5 }] } },
    });
  });

  it("keeps the queued maneuver through a cast and consumes it on the attached physical attack", () =>
  {
    const spell: SnapshotSpell = { id: "magic", name: "Magic", offense, castTime: "Natychmiastowa", cooldown: 1, costEssence: 0 };
    const fighter = {
      ...makeSnapshot("fighter", { initiativeValue: 30, precisionValue: 30, maxHp: 200, offense, maneuvers: [snakeMove] }),
      spells: [spell],
    };
    const castFirst: ActionPolicy = {
      name: "spell before weapons",
      chooseAction(self, _target, options)
      {
        return options.find(action => action.kind === "spell")
          ?? (!self.actions.includes("end") ? options.find(action => action.kind === "maneuver") : undefined)
          ?? options[0]!;
      },
    };
    const { events } = runCombat(fighter, target, { seed: 1, maxRounds: 2, policyA: castFirst });
    const turns = events.filter(event => (event.kind === "maneuver" || event.kind === "spellCast" || event.kind === "attack")
      && event.actorId === "fighter");
    expect(turns).toMatchObject([
      { kind: "maneuver", maneuverId: snakeMove.id },
      { kind: "spellCast", hit: true },
      { kind: "attack", snakeMove: criticalBonus },
      { kind: "spellCast", hit: true },
      { kind: "attack" },
    ]);
    expect(turns[1]).not.toHaveProperty("snakeMove");
    expect(turns[4]).not.toHaveProperty("snakeMove");
  });

  it("leaves no applied critical bonus when immunity removed every weapon die", () =>
  {
    const fighter = makeSnapshot("fighter", { offense: makeOffense("sword", 1, 3) });
    const immune = makeSnapshot("immune", { defense: makeDefense("hide", { immunity: 1 }) });
    const result = resolveAttack(fighter, immune, sequence(), { snakeMove: true });
    expect(result).toMatchObject({ raw: 0, critical: false, breakdown: { immunityDice: 1 } });
    expect(result.snakeMove).toBeUndefined();
  });

  it.each([greedyDamagePolicy, tacticalPolicy("balanced")])(
    "values a boosted weapon against immunity in the $name policy",
    policyA =>
    {
      const weapon = makeOffense("bow", 1, 3);
      weapon.damageBonus = { amount: 1, grade: 3, bonus: 0, isPhantom: false };
      const shooter = makeSnapshot("shooter", {
        attackKind: "rangedPhysical", maxHp: 200, initiativeValue: 30, precisionValue: 30,
        offense: weapon, maneuvers: [snakeMove],
      });
      const defender = makeSnapshot("defender", { defense: makeDefense("hide", { immunity: 1 }) });
      const { events } = runCombat(shooter, defender, { seed: 1, maxRounds: 1, policyA });
      expect(events.find(event => event.kind === "maneuver")).toMatchObject({ maneuverId: snakeMove.id });
      expect(events.find(event => event.kind === "rangedAttack"))
        .toMatchObject({ hit: true, immunityRemoved: 1, snakeMove: criticalBonus });
    },
  );
});
