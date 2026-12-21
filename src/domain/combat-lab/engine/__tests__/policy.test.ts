import { describe, it, expect } from "vitest";
import { greedyDamagePolicy, valuePolicy } from "@/domain/combat-lab/engine/ai/policy";
import { createRuntime } from "@/domain/combat-lab/engine/CombatState";
import { makeSnapshot, makeOffense } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import type { Action } from "@/domain/combat-lab/engine/actionEconomy";
import type { Effect, SaveTestEffect, TestSide } from "@/domain/combat-lab/effects/Effect";
import { expectedManeuverValue } from "@/domain/combat-lab/engine/ai/policyValue";
import { createDefaultBuffProfile } from "@/domain/characters/buffs/BuffProfile";
import { statEffectToProfile } from "@/domain/combat-lab/effects/statBuff";
import type { ManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";

function flatOffense(id: string, bonus: number)
{
  const offense = makeOffense(id, 0, 0);
  offense.damageBonus.bonus = bonus;
  return offense;
}

const maneuver = (id: string, effects: Effect[]): ManeuverDefinition => ({
  id, name: id, grade: 1, description: "", price: 1, tags: [],
  castTime: "Standardowa", cooldown: 1, cost: { castTime: "Standardowa" }, hardRequirements: [], effects,
});

describe("greedyDamagePolicy", () => {
  it("uses a self-buff maneuver that raises this turn's attack", () => {
    const self = createRuntime(makeSnapshot("A", { offense: makeOffense("o", 2, 5, 0) }));
    const opponent = createRuntime(makeSnapshot("B"));
    const buff = maneuver("Ostrze", [{ type: "stat", mode: "self", duration: 1, damage: 5 }]);
    const available: Action[] = [{ kind: "pass" }, { kind: "maneuver", maneuver: buff }];
    expect(greedyDamagePolicy.chooseAction(self, opponent, available).kind).toBe("maneuver");
  });

  it("declines a pure-control maneuver (no damage, no attack gain)", () => {
    const self = createRuntime(makeSnapshot("A"));
    const opponent = createRuntime(makeSnapshot("B"));
    const control = maneuver("Więzy", [{ type: "control", control: "root", duration: 1 }]);
    const available: Action[] = [{ kind: "pass" }, { kind: "maneuver", maneuver: control }];
    expect(greedyDamagePolicy.chooseAction(self, opponent, available).kind).toBe("pass");
  });
});


describe("physical attack damage in the policies", () => {
  it.each([greedyDamagePolicy, valuePolicy])("values a physical-only buff for eligible basics ($name)", (policy) => {
    const opponent = createRuntime(makeSnapshot("B"));
    const effects: Effect[] = [{ type: "stat", mode: "self", duration: 1, physicalDamage: 2 }];
    const options: Action[] = [{ kind: "pass" }, { kind: "maneuver", maneuver: maneuver("buff", effects) }];

    for (const attackKind of ["melee", "rangedPhysical", "rangedMagic"] as const)
    {
      const self = createRuntime(makeSnapshot("A", { attackKind }));
      const expected = attackKind === "rangedMagic" ? "pass" : "maneuver";
      expect(policy.chooseAction(self, opponent, options).kind).toBe(expected);
    }
  });

  it.each([greedyDamagePolicy, valuePolicy])("only scores the active modifier on physical attack choices ($name)", (policy) => {
    const opponent = createRuntime(makeSnapshot("B"));
    const spell: Action = {
      kind: "spell",
      spell: { id: "s", name: "Czar", offense: flatOffense("s", 9), costEssence: 0, castTime: "Standardowa" },
    };
    const physicalDamage = -2;
    const profile = statEffectToProfile({ type: "stat", mode: "self", duration: 1, physicalDamage });

    for (const attackKind of ["melee", "rangedPhysical", "rangedMagic"] as const)
    {
      const self = createRuntime(makeSnapshot("A", { attackKind, offense: flatOffense("o", 10) }));
      self.activeBuffs.push({ profile, physicalDamage, modeSlot: "stance", remaining: 1 });
      const basic: Action = { kind: attackKind === "melee" ? "attack" : "ranged" };
      const expected = attackKind === "rangedMagic" ? basic : spell;
      expect(policy.chooseAction(self, opponent, [basic, spell])).toBe(expected);

      self.statuses.push({ status: "stagger", remaining: 1, stacks: 1 });
      expect(policy.chooseAction(self, opponent, [basic, spell])).toBe(basic);
    }
  });
});

describe("expectedManeuverValue", () => {
  const damage: Effect = { type: "damage", damage: { amount: 0, grade: 0, bonus: 8 }, damageType: "zwyczajne" };

  function combatants()
  {
    return {
      self: createRuntime(makeSnapshot("A", { maxHp: 20, offense: flatOffense("self", 10) })),
      opponent: createRuntime(makeSnapshot("B", {
        offense: flatOffense("target", 20),
        attributes: { fortitude: { value: 10, grade: 3, bonus: 0, testBonus: 0 } },
      })),
    };
  }

  it("credits healing only up to missing health", () => {
    const { self, opponent } = combatants();
    const heal: Effect = { type: "heal", amount: { amount: 1, grade: 3, bonus: 3 } };
    expect(expectedManeuverValue(self, opponent, [heal])).toBe(0);
    self.currentHp = 17;
    expect(expectedManeuverValue(self, opponent, [heal])).toBe(3);
    self.currentHp = 10;
    expect(expectedManeuverValue(self, opponent, [heal])).toBe(6.5);
  });

  it("scales damage ticks by duration and values action denial against the opponent's damage", () => {
    const { self, opponent } = combatants();
    expect(expectedManeuverValue(self, opponent, [{
      type: "status", status: "poisoned", duration: 3,
      tick: { damage: { amount: 0, grade: 0, bonus: 2 }, damageType: "śmiertelne" },
    }])).toBe(6);
    expect(expectedManeuverValue(self, opponent, [
      { type: "status", status: "stagger", duration: 0 },
      { type: "control", control: "disarm", duration: 2 },
    ])).toBe(38);
  });

  it("weights nested damage by its chance, condition and capped scale", () => {
    const { self, opponent } = combatants();
    self.resources.essence = 9;
    expect(expectedManeuverValue(self, opponent, [{
      type: "chance", chance: 25, then: [{
        type: "when", condition: { kind: "onCritical" }, then: [{
          type: "scale", source: { kind: "selfResource", resource: "essence" }, per: 2, cap: 3, effect: damage,
        }],
      }],
    }])).toBe(3);
  });

  it("distinguishes the attacker and recipient of damage multipliers", () => {
    const { self, opponent } = combatants();
    const cases: [Effect, number][] = [
      [{ type: "multiplier", target: "damageDealt", mode: "self", factor: 1.5, duration: 2 }, 10],
      [{ type: "multiplier", target: "damageDealt", mode: "target", factor: 0.5, duration: 2 }, 20],
      [{ type: "multiplier", target: "damageTaken", mode: "self", factor: 0.5, duration: 2 }, 20],
      [{ type: "multiplier", target: "damageTaken", mode: "target", factor: 1.5, duration: 2 }, 10],
    ];
    for (const [effect, expected] of cases) {
      expect(expectedManeuverValue(self, opponent, [effect]), JSON.stringify(effect)).toBe(expected);
    }
  });

  it("uses different skill pools for own and enemy saves and caps opposed-test probabilities", () => {
    const { self, opponent } = combatants();
    const fortitude: TestSide = { pool: [{ anyOf: [{ group: "attributes", key: "fortitude" }] }] };
    const save: SaveTestEffect = { type: "save", pool: fortitude, st: 14, onFail: [damage] };
    expect(expectedManeuverValue(self, opponent, [save])).toBeCloseTo(4.2);
    expect(expectedManeuverValue(self, opponent, [{ ...save, who: "self" }])).toBe(8);
    expect(expectedManeuverValue(self, opponent, [{
      type: "contested", attacker: { ...fortitude, modifier: -20 }, defender: fortitude, onWin: [damage],
    }])).toBe(0);
    expect(expectedManeuverValue(self, opponent, [{
      type: "contested", attacker: { ...fortitude, modifier: 30 }, defender: fortitude, onWin: [damage],
    }])).toBe(8);
  });


  it.each([-2, 2])("uses a test-only Fencing modifier of %i when estimating test outcomes", (fencingTest) => {
    const { self, opponent } = combatants();
    const fencing: TestSide = { pool: [{ anyOf: [{ group: "attributes", key: "fencing" }] }] };
    const opposed: Effect = { type: "contested", attacker: fencing, defender: fencing, onWin: [damage] };
    const save: Effect = { type: "save", pool: fencing, st: 2, who: "self", onFail: [damage] };
    const opposedBefore = expectedManeuverValue(self, opponent, [opposed]);
    const saveBefore = expectedManeuverValue(self, opponent, [save]);

    const profile = statEffectToProfile({ type: "stat", mode: "self", duration: 1, fencingTest });
    self.activeBuffs.push({ profile, remaining: 1 });

    const difference = 8 * fencingTest / 20;
    expect(expectedManeuverValue(self, opponent, [opposed])).toBeCloseTo(opposedBefore + difference);
    expect(expectedManeuverValue(self, opponent, [save])).toBeCloseTo(saveBefore - difference);
  });


  it("keeps the general damage delta and scopes the physical delta to the recipient", () => {
    const { self, opponent } = combatants();
    const mage = createRuntime(makeSnapshot("M", { attackKind: "rangedMagic" }));
    const buff: Effect = { type: "stat", mode: "self", duration: 1, damage: 1, physicalDamage: 2 };
    const penalty: Effect = { type: "stat", mode: "target", duration: 1, damage: -1, physicalDamage: -2 };

    expect(expectedManeuverValue(self, mage, [buff])).toBe(3);
    expect(expectedManeuverValue(mage, self, [buff])).toBe(1);
    expect(expectedManeuverValue(self, mage, [penalty])).toBe(1);
    expect(expectedManeuverValue(mage, opponent, [penalty])).toBe(3);
  });

  it("values protection and vulnerability through the caster's matching buff profiles", () => {
    const { self, opponent } = combatants();
    const protection = { ...createDefaultBuffProfile(), id: "protection" };
    protection.defense.block = 30;
    const vulnerability = { ...createDefaultBuffProfile(), id: "vulnerability" };
    vulnerability.defense.protection = -5;
    self.snapshot.buffProfiles.push(protection, vulnerability);

    expect(expectedManeuverValue(self, opponent, [
      { type: "buff", profile: { profileId: protection.id }, duration: 2 },
      { type: "debuff", profile: { profileId: vulnerability.id }, duration: 3 },
      { type: "buff", profile: { profileId: "missing" }, duration: 9 },
      { type: "debuff", profile: { profileId: "missing" }, duration: 9 },
    ])).toBe(55);
  });

  it("credits extra dice and advantage without rewarding disadvantage", () => {
    const { self, opponent } = combatants();
    expect(expectedManeuverValue(self, opponent, [
      { type: "roll", modifier: "extraDie" },
      { type: "roll", modifier: "extraDie", grade: 4 },
      { type: "roll", modifier: "advantage" },
      { type: "roll", modifier: "disadvantage" },
    ])).toBe(10);
  });
});
