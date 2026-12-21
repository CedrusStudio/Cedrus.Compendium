import { describe, expect, it, vi } from "vitest";
import type { Effect, StatBuffEffect } from "@/domain/combat-lab/effects/Effect";
import { describeManeuver } from "@/domain/combat-lab/effects/describeManeuver";
import { effectAuthoringSchema } from "@/domain/combat-lab/effects/effectAuthoringSchema";
import type { ManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import { applyEffects } from "@/domain/combat-lab/engine/applyEffect";
import { CombatLogBuilder } from "@/domain/combat-lab/engine/CombatLog";
import { activeBuffProfiles, createRuntime } from "@/domain/combat-lab/engine/CombatState";
import { makeDefense, makeOffense, makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import type { ActionPolicy } from "@/domain/combat-lab/engine/ai/policy";
import { expectedManeuverValue } from "@/domain/combat-lab/engine/ai/policyValue";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";
import { describeEvent } from "@/domain/combat-lab/replay/describeEvent";

const parry: StatBuffEffect = { type: "stat", mode: "self", duration: 1, parryDieGrade: 1 };
const dodge: StatBuffEffect = { type: "stat", mode: "self", duration: 1, dodgeDieGrade: 3 };

function maneuver(effect: StatBuffEffect, castTime: ManeuverDefinition["castTime"]): ManeuverDefinition
{
  return {
    id: "defense", name: "Premia obronna", grade: 1, description: "", price: 1, tags: [],
    castTime, cooldown: 0, cost: { castTime }, hardRequirements: [], effects: [effect],
  };
}

function damage(damageType: "zwyczajne" | "bezpośrednie"): Effect
{
  return { type: "damage", damage: { amount: 0, grade: 0, bonus: 10 }, damageType };
}

function singleManeuverPolicy(): ActionPolicy
{
  let used = false;
  return {
    name: "use maneuver once",
    chooseAction(_self, _opponent, options)
    {
      const choice = options.find(action => action.kind === "maneuver");
      if (choice && !used)
      {
        used = true;
        return choice;
      }
      return options[0]!;
    },
  };
}

describe("rolled defensive stat bonuses", () =>
{
  it.each([
    { stat: "parry", effect: parry, sides: 2, label: "parowanie" },
    { stat: "dodge", effect: dodge, sides: 6, label: "unik" },
  ] as const)("rolls 1k$sides on the recipient without dealing damage", ({ stat, effect, sides, label }) =>
  {
    for (const [unit, expected] of [[0, 1], [1 - Number.EPSILON, sides]] as const)
    {
      const source = createRuntime(makeSnapshot("defender"));
      const target = createRuntime(makeSnapshot("attacker"));
      const random = vi.fn(() => unit);
      const log = new CombatLogBuilder(1);
      const validated = effectAuthoringSchema.parse(effect);

      applyEffects([validated], source, target, { random, log });

      expect(random).toHaveBeenCalledTimes(1);
      expect(activeBuffProfiles(source)[0]?.defense[stat]).toBe(expected);
      expect(activeBuffProfiles(target)).toHaveLength(0);
      expect(source.currentHp).toBe(source.snapshot.maxHp);
      expect(target.currentHp).toBe(target.snapshot.maxHp);
      const events = log.build().events;
      expect(events).toHaveLength(1);
      expect(events[0]).toMatchObject({ kind: "buff", targetId: "defender", rolledDefense: { [stat]: expected } });
      expect(describeEvent(events[0]!, id => id)).toContain(`rzut: ${label} +${expected}`);
      expect(describeManeuver(maneuver(effect, "Standardowa"))).toContain(`${label} +1k${sides}`);
    }
  });

  it.each([0, -1, 1.5, 16, "3"])("rejects an invalid defense die grade (%s)", (grade) =>
  {
    expect(effectAuthoringSchema.safeParse({ ...parry, parryDieGrade: grade }).success).toBe(false);
    expect(effectAuthoringSchema.safeParse({ ...dodge, dodgeDieGrade: grade }).success).toBe(false);
  });

  it("adds a single roll to the round guard pool and spends it only once", () =>
  {
    const source = createRuntime(makeSnapshot("defender", { defense: makeDefense("shield", { parry: 1 }) }));
    const target = createRuntime(makeSnapshot("attacker"));
    const random = vi.fn(() => 0.9);
    const log = new CombatLogBuilder(1);

    applyEffects([{ ...parry, parry: 1 }], source, target, { random, log });
    applyEffects([damage("zwyczajne"), damage("zwyczajne"), damage("bezpośrednie")], target, source, { random, log });

    expect(random).toHaveBeenCalledTimes(1);
    expect(log.build().events.flatMap(event => event.kind === "damage" ? [event.amount] : [])).toEqual([6, 10, 10]);
  });

  it("rerolls a repeated buff without stacking across roll results", () =>
  {
    const source = createRuntime(makeSnapshot("defender"));
    const target = createRuntime(makeSnapshot("attacker"));
    const random = vi.fn().mockReturnValueOnce(0).mockReturnValueOnce(0.9).mockReturnValueOnce(0);
    const log = new CombatLogBuilder(1);

    applyEffects([dodge], source, target, { random, log });
    applyEffects([{ ...dodge, duration: 2 }], source, target, { random, log });

    expect(source.activeBuffs).toHaveLength(1);
    expect(source.activeBuffs[0]).toMatchObject({ remaining: 2, profile: { defense: { dodge: 6 } } });
    expect(random).toHaveBeenCalledTimes(2);
    const profileIds = log.build().events.flatMap(event => event.kind === "buff" ? [event.profileId] : []);
    expect(profileIds[1]).toBe(profileIds[0]);

    applyEffects([{ ...dodge, dodgeDieGrade: 4 }], source, target, { random, log });
    expect(source.activeBuffs).toHaveLength(2);
  });

  it("values the defensive dice without rolling or treating them as attack damage", () =>
  {
    const source = createRuntime(makeSnapshot("defender"));
    const target = createRuntime(makeSnapshot("attacker"));

    expect(expectedManeuverValue(source, target, [parry])).toBe(1.5);
    expect(expectedManeuverValue(source, target, [dodge])).toBe(3.5);
  });

  it.each([
    { castTime: "Standardowa", effect: parry, defenderFirst: true, protectedAttack: 0, stat: "parry" },
    { castTime: "Standardowa", effect: parry, defenderFirst: false, protectedAttack: 1, stat: "parry" },
    { castTime: "Natychmiastowa", effect: dodge, defenderFirst: true, protectedAttack: 0, stat: "dodge" },
    { castTime: "Natychmiastowa", effect: dodge, defenderFirst: false, protectedAttack: 0, stat: "dodge" },
  ] as const)("activates $castTime with defender first=$defenderFirst and expires on the recipient's next turn", ({ castTime, effect, defenderFirst, protectedAttack, stat }) =>
  {
    const defender = makeSnapshot("defender", {
      initiativeValue: defenderFirst ? 20 : 0,
      maneuvers: [maneuver(effect, castTime)],
      offense: makeOffense("defender-flat", 0, 3, 0),
    });
    const offense = makeOffense("attacker-flat", 0, 3);
    offense.damageBonus.bonus = 10;
    const opponent = makeSnapshot("attacker", {
      initiativeValue: defenderFirst ? 0 : 20,
      offense,
    });
    const duel = () => runCombat(defender, opponent, { seed: 7, policyA: singleManeuverPolicy(), maxRounds: 2 });

    const log = duel();
    expect(duel()).toEqual(log);
    const buff = log.events.find(event => event.kind === "buff");
    const rolled = buff?.rolledDefense?.[stat];
    expect(rolled).toBeGreaterThan(0);
    const attacks = log.events.filter(event => event.kind === "attack" && event.actorId === "attacker");
    expect(attacks).toHaveLength(2);
    expect(attacks[protectedAttack]).toMatchObject({ reduced: rolled, dealt: 10 - rolled! });
    expect(attacks[1 - protectedAttack]).toMatchObject({ reduced: 0, dealt: 10 });
    expect(log.events.indexOf(buff!)).toBeLessThan(log.events.indexOf(attacks[protectedAttack]!));
    expect(log.events.some(event => event.kind === "damage")).toBe(false);
  });
});
