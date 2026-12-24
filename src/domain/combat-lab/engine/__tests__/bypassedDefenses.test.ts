import { describe, expect, it } from "vitest";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { COMBAT_RULES_VERSION, DUEL_20_RULES_VERSION } from "../../persistence/SavedSimulation";
import { reproduceFight } from "../../persistence/reproduceFight";
import { availableReactiveManeuvers } from "../actionEconomy";
import { createRuntime } from "../CombatState";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

const stat = (value: number) => ({ value, grade: 1, bonus: 0, testBonus: 0 });

const cases = [
  ["elusiveness", "bezpośrednie", 4, { elusiveness: { dodge: 4, ownTurns: 3 } }],
  ["secretGuard", "bezpośrednie", 3, { secretParry: 3 }],
  ["powerParry", "nieuchronne", 4, { powerReduction: 4 }],
  ["cunningMove", "śmiertelne", 4, { cunningReduction: 4 }],
] as const;

describe("defensive reactions on bypassed layers", () =>
{
  it.each(cases)("%s can begin before %s damage and retains its capacity for later", (warrior, damageType, bonus, receipt) =>
  {
    const reaction = {
      ...toManeuverDefinition({
        id: warrior, name: warrior, grade: 1, description: "", price: 1,
        castTime: "Natychmiastowa", cooldown: 0, tags: [],
      }),
      warrior,
    };
    const bypass = toManeuverDefinition({
      id: "bypass", name: "bypass", grade: 1, description: "", price: 1,
      castTime: "Standardowa", cooldown: 0, tags: [], simulatable: true,
      effects: [{ type: "damage", damage: { amount: 0, grade: 0, bonus: 10 }, damageType }],
    });
    const a = makeSnapshot("attacker", { maxHp: 120, initiativeValue: 30, offense: makeOffense("sword", 1, 2, 20), maneuvers: [bypass] });
    const b = makeSnapshot("defender", { maxHp: 120, maneuvers: [reaction],
      characteristics: { dexterity: stat(4), strength: stat(4) }, attributes: { artifice: stat(4) },
      defense: makeDefense("guard", { parry: 3, dodge: 1 }),
    });
    if (warrior === "powerParry" || warrior === "cunningMove")
    {
      const insufficient = createRuntime(makeSnapshot("insufficient", {
        maneuvers: [reaction], characteristics: { strength: { ...stat(0), testBonus: 10 } },
        attributes: { artifice: { ...stat(0), testBonus: 10 } },
      }));
      expect(availableReactiveManeuvers(insufficient)).toEqual([]);
      expect(availableReactiveManeuvers(insufficient, damageType)).toEqual([]);
    }
    const configuration = {
      a, b, count: 1, seedStart: 1, maxRounds: 2,
      policyA: { name: "scripted", sequence: [bypass.name] },
      policyB: { name: "scripted", sequence: [reaction.name] },
    };

    for (const [rulesVersion, isLegacy] of [[COMBAT_RULES_VERSION, false], [DUEL_20_RULES_VERSION, true]] as const)
    {
      const options = availableReactiveManeuvers(createRuntime(b), damageType, false, false, isLegacy);
      expect(options).toHaveLength(isLegacy ? 0 : 1);
      expect(availableReactiveManeuvers(createRuntime(b))).toHaveLength(1);
      const replay = JSON.parse(JSON.stringify({ ...configuration, rulesVersion }));
      const { events } = reproduceFight(replay, 1);
      const firstDamage = events.findIndex(event => event.kind === "damage" && event.targetId === b.id);
      const declared = events.findIndex(event => event.kind === "reaction" && event.actorId === b.id);
      expect(firstDamage).toBeGreaterThan(0);
      expect(declared).toBeGreaterThan(0);
      expect(isLegacy ? declared > firstDamage : declared < firstDamage).toBe(true);
      expect(events[declared]).toMatchObject({ ...receipt, cooldown: 0, castTime: "Natychmiastowa" });
      expect(events[firstDamage]).toMatchObject({ kind: "damage", damageType, amount: 10 });
      expect(events.find(event => event.kind === "attack" && event.targetId === b.id)).toMatchObject({ reduction: 4 + bonus });
      expect(events.filter(event => event.kind === "reaction" && event.actorId === b.id)).toHaveLength(1);
    }

    for (const name of ["value", "balanced"])
    {
      const { events } = reproduceFight({
        ...configuration, rulesVersion: COMBAT_RULES_VERSION, maxRounds: 1, policyB: { name },
        a: { ...a, maneuvers: [{ ...bypass, castTime: "Pełnorundowa", cost: { castTime: "Pełnorundowa" } }] },
      }, 1);
      expect(events.some(event => event.kind === "damage" && event.targetId === b.id)).toBe(true);
      expect(events.some(event => event.kind === "reaction" && event.actorId === b.id)).toBe(false);
      if (name === "balanced")
        expect(events).toContainEqual(expect.objectContaining({ kind: "decision", phase: "reaction", declined: true, alternative: expect.stringContaining(warrior) }));
    }
  });
});
