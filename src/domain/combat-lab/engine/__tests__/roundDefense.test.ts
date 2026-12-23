import { describe, expect, it } from "vitest";
import { makeDefense, makeOffense, makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import { bypassesBarrier, createRoundDefense, dealDamage, healDamage, reduceDamage } from "@/domain/combat-lab/engine/damage";
import { resolveAttack } from "@/domain/combat-lab/engine/resolveAttack";
import { resolveRangedAttack } from "@/domain/combat-lab/engine/resolveRangedAttack";

import { applyCriticalDamageReduction } from "@/domain/characters/combat/DefenseResolution";
import type { DamageType } from "@/domain/combat-lab/effects/Effect";
import type { ManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import { createRuntime } from "@/domain/combat-lab/engine/CombatState";
import { basicAttackPolicy, type ActionPolicy } from "@/domain/combat-lab/engine/ai/policy";
import { CombatLogBuilder } from "@/domain/combat-lab/engine/CombatLog";
import { applyEffects } from "@/domain/combat-lab/engine/applyEffect";
import { describeDefense } from "@/domain/combat-lab/engine/defenseTrace";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";

describe("round defense", () =>
{
  it("P15 shares armor between a maneuver and its turn's follow-up attack, then restores it next round", () =>
  {
    const maneuver: ManeuverDefinition = {
      id: "p15", name: "P15", description: "", grade: 1, price: 0, tags: [], hardRequirements: [],
      castTime: "Standardowa", cost: { castTime: "Standardowa" }, cooldown: 0,
      effects: [{ type: "damage", damage: { amount: 0, grade: 0, bonus: 10 }, damageType: "zwyczajne" }],
    };
    const offense = makeOffense("attack", 0, 0);
    offense.damageBonus.bonus = 21;
    const attacker = makeSnapshot("A", { initiativeValue: 40, offense, maneuvers: [maneuver] });
    const defender = makeSnapshot("B", { maxHp: 100, offense: makeOffense("no damage", 0, 0), defense: makeDefense("armor", { protection: 12 }) });
    let choseManeuver = false;
    const policyA: ActionPolicy = {
      name: "Use one independent damage maneuver",
      chooseAction(self, opponent, options)
      {
        const useManeuver = options.find(action => action.kind === "maneuver" && action.maneuver.id === maneuver.id);
        if (!choseManeuver && useManeuver)
        {
          choseManeuver = true;
          return useManeuver;
        }
        return basicAttackPolicy.chooseAction(self, opponent, options);
      },
    };
    const log = runCombat(attacker, defender, { seed: 1, maxRounds: 2, policyA });

    expect(log.events.filter(event => event.kind === "damage")).toMatchObject([
      { targetId: "B", remainingHp: 100, defense: { spent: { armor: 10 }, source: 1 } },
    ]);
    expect(log.events.filter(event => event.kind === "attack" && event.actorId === "A")).toMatchObject([
      { raw: 21, reduction: 2, dealt: 19, remainingHp: 81 },
      { raw: 21, reduction: 12, dealt: 9, remainingHp: 72 },
    ]);
  });

  it.each<[DamageType, number, number]>([
    ["zwyczajne", 35, 0],
    ["blokowane", 26, 0],
    ["bezpośrednie", 23, 0],
    ["nieuchronne", 20, 0],
    ["śmiertelne", 15, 5],
  ])("P18 applies the eligible layers and barrier for %s", (damageType, hp, barrier) =>
  {
    const defense = makeDefense("defense", { resistance: 1, protection: 2, block: 3, parry: 4, dodge: 5 });
    const defender = createRuntime(makeSnapshot("B", { maxHp: 40, barrier: 5, defense }));
    const reduced = reduceDamage(25, defense, damageType, defender.defenseSpent);
    dealDamage(defender, reduced, bypassesBarrier(damageType));
    expect(defender).toMatchObject({ currentHp: hp, barrier });
  });

  it("records the real resistance, armor and barrier spent on a stunned defender hit by an effect", () =>
  {
    const source = createRuntime(makeSnapshot("A"));
    const defense = makeDefense("defense", { resistance: 2, parry: 10, block: 10, dodge: 10, protection: 3 });
    const target = createRuntime(makeSnapshot("B", { maxHp: 40, barrier: 4, defense }));
    target.controls.push({ control: "stun", remaining: 1 });
    const log = new CombatLogBuilder(1);

    applyEffects([
      { type: "damage", damage: { amount: 0, grade: 0, bonus: 10 }, damageType: "zwyczajne" },
    ], source, target, { log, random: () => 0.9 });

    const event = log.build().events[0];
    expect(event).toMatchObject({
      kind: "damage", amount: 5, remainingHp: 39,
      defense: {
        source: 1,
        spent: { parry: 0, dodge: 0, block: 0, armor: 3, unique: 0 },
        resistance: 2, criticalReduction: 0, barrierLoss: 4, remainingBarrier: 0,
      },
    });
    expect(describeDefense(event?.kind === "damage" ? event.defense : undefined))
      .toBe(" · źródło nr 1 · odporność −2 · zbroja −3 · bariera −4, zostało 0");
    expect(describeDefense()).toBe("");
  });

  it("resets the downed turn count only when healing raises HP above zero", () =>
  {
    const defender = createRuntime(makeSnapshot("B", { maxHp: 40, lethalHealth: 5, lethalRounds: 2 }));
    defender.currentHp = -2;
    defender.roundsDowned = 1;

    expect(healDamage(defender, 2)).toBe(0);
    expect(defender.roundsDowned).toBe(1);
    expect(healDamage(defender, 1)).toBe(1);
    expect(defender.roundsDowned).toBe(0);
  });

  it("removes only critical damage before applying the ordinary defense layers", () =>
  {
    const defense = makeDefense("defense", { resistance: 1, protection: 2 });
    const reduced = applyCriticalDamageReduction(10, 4, 3);
    expect(reduceDamage(reduced, defense, "zwyczajne", createRoundDefense())).toBe(4);
    expect(applyCriticalDamageReduction(10, 4, 9)).toBe(6);
    expect(applyCriticalDamageReduction(10, 0, 9)).toBe(10);
  });

  it("spends only eligible layers and shares those layers across damage types", () =>
  {
    const defense = makeDefense("defense", { parry: 2, dodge: 1, block: 2, protection: 2, bonus: 1, resistance: 1 });
    const spent = createRoundDefense();

    expect(reduceDamage(2, defense, "bezpośrednie", spent)).toBe(0);
    expect(spent).toEqual({ sources: 1, parry: 0, dodge: 0, block: 0, armor: 1, unique: 0 });
    expect(reduceDamage(5, defense, "zwyczajne", spent)).toBe(0);
    expect(spent).toEqual({ sources: 2, parry: 2, dodge: 1, block: 1, armor: 1, unique: 0 });
    expect(reduceDamage(4, defense, "blokowane", spent)).toBe(0);
    expect(spent).toEqual({ sources: 3, parry: 2, dodge: 1, block: 2, armor: 2, unique: 1 });
    expect(reduceDamage(4, defense, "bezpośrednie", spent)).toBe(3);
  });

  it("applies resistance to the first six positive eligible sources and leaves reduction until needed", () =>
  {
    const defense = makeDefense("defense", { protection: 4, resistance: 5 });
    const spent = createRoundDefense();

    expect(reduceDamage(4, defense, "nieuchronne", spent)).toBe(4);
    expect(reduceDamage(4, defense, "śmiertelne", spent)).toBe(4);
    expect(reduceDamage(0, defense, "zwyczajne", spent)).toBe(0);
    expect(reduceDamage(-1, defense, "zwyczajne", spent)).toBe(0);
    expect(spent).toEqual(createRoundDefense());

    for (let source = 0; source < 6; source++)
    {
      expect(reduceDamage(1, defense, "zwyczajne", spent)).toBe(0);
    }
    expect(spent).toEqual({ ...createRoundDefense(), sources: 6 });
    expect(reduceDamage(8, defense, "zwyczajne", spent)).toBe(4);
    expect(reduceDamage(8, defense, "zwyczajne", spent)).toBe(8);
    expect(reduceDamage(8, defense, "zwyczajne", createRoundDefense())).toBe(0);
  });

  it("carries spending through changes in capacity and keeps armor and unique reduction independent", () =>
  {
    const defense = makeDefense("defense", { parry: 2, protection: 3, bonus: 3 });
    const spent = createRoundDefense();

    expect(reduceDamage(4, defense, "zwyczajne", spent)).toBe(0);
    expect(spent).toMatchObject({ parry: 2, armor: 2, unique: 0 });
    expect(reduceDamage(2, { ...defense, protection: 0 }, "bezpośrednie", spent)).toBe(0);
    expect(spent).toMatchObject({ parry: 2, armor: 2, unique: 2 });
    expect(reduceDamage(4, { ...defense, protection: 4, parry: 5 }, "zwyczajne", spent)).toBe(0);
    expect(spent).toMatchObject({ parry: 5, armor: 3, unique: 2 });
  });

  it("keeps unspent dodge when a hook lowers previously spent parry", () =>
  {
    const defense = makeDefense("guard", { parry: 2, dodge: 2 });
    const spent = createRoundDefense();
    expect(reduceDamage(2, defense, "zwyczajne", spent)).toBe(0);
    expect(spent).toMatchObject({ parry: 2, dodge: 0 });
    expect(reduceDamage(3, { ...defense, parry: 0 }, "zwyczajne", spent)).toBe(1);
    expect(spent).toMatchObject({ parry: 2, dodge: 2 });
  });

  it("applies signed penalties to the eligible pool without negative spending", () =>
  {
    const defense = makeDefense("defense", { block: -2, parry: 5, protection: 1 });
    const spent = createRoundDefense();

    expect(reduceDamage(6, defense, "zwyczajne", spent)).toBe(2);
    expect(spent).toMatchObject({ parry: 4, block: 0, armor: 0 });
    expect(reduceDamage(3, defense, "zwyczajne", spent)).toBe(3);
    expect(reduceDamage(1, defense, "bezpośrednie", spent)).toBe(0);
    expect(spent).toMatchObject({ parry: 4, block: 0, armor: 1 });
  });

  it("resolves raw damage when no defense is available", () =>
  {
    const spent = createRoundDefense();

    expect(reduceDamage(7, undefined, "zwyczajne", spent)).toBe(7);
    expect(spent).toEqual({ ...createRoundDefense(), sources: 1 });
    expect(reduceDamage(7, undefined, "zwyczajne")).toBe(7);
  });

  it("shares the ledger between ranged and melee hits and shows actual melee defense", () =>
  {
    const offense = makeOffense("weapon", 1, 3);
    offense.damageBonus.bonus = 5;
    const attacker = makeSnapshot("attacker", { offense, precisionValue: 20 });
    const defender = makeSnapshot("defender", {
      defense: makeDefense("defense", { immunity: 1, resistance: 2, parry: 1, protection: 3 }),
    });
    const defenseSpent = createRoundDefense();
    const random = () => 0.9;
    const options = { category: "bezpośrednie" as const, defenseSpent };

    expect(resolveRangedAttack(attacker, defender, random, { ...options, distanceST: 100 })).toMatchObject({ hit: false });
    expect(defenseSpent.sources).toBe(0);
    expect(resolveRangedAttack(attacker, defender, random, { ...options, distanceST: 1 })).toMatchObject({ raw: 5, dealt: 0 });
    expect(resolveAttack(attacker, defender, random, { defenseSpent })).toMatchObject({
      raw: 5,
      dealt: 2,
      breakdown: { resistance: 2, reduction: 1, immunityDice: 1 },
    });
    expect(resolveAttack(attacker, defender, random, { defenseSpent })).toMatchObject({
      raw: 5,
      dealt: 3,
      breakdown: { resistance: 2, reduction: 0, immunityDice: 1 },
    });
    expect(defenseSpent.sources).toBe(3);
  });
});
