import { describe, expect, it } from "vitest";
import { applyStaggerToOffense, CreateDefaultOffense, handleWeaponDamageRolls, type Offense } from "@/domain/characters/combat/Offense";
import { offensePreset, executeRoll, makeRollRecord, rerollDie } from "@/domain/diceRoller";
import { applyImmunityWithCount, rollMeleeDamage, rollOffense, rollOffenseWithModifiers } from "@/domain/combat-lab/engine/rollOffense";

const maximum = () => 0.99;

const offense: Offense = {
  id: "sword",
  name: "Sword",
  leadingWeapon: { amount: 2, grade: 5, bonus: 0, critical: { power: 1, range: 0 }, isPhantom: false },
  damageBonus: { amount: 1, grade: 2, bonus: 0, isPhantom: false },
};

describe("weapon dice and criticals", () => {
  it("uses the base critical for new weapons while a configured zero still rolls without critical damage", () => {
    const { leadingWeapon } = CreateDefaultOffense();
    const maximumFace = leadingWeapon.grade * 2;
    expect(handleWeaponDamageRolls(leadingWeapon, maximum)).toEqual({ total: maximumFace + 1, rolls: [[maximumFace, true]] });
    expect(handleWeaponDamageRolls({ ...leadingWeapon, critical: { range: 0, power: 0 } }, maximum))
      .toEqual({ total: maximumFace, rolls: [[maximumFace, false]] });
  });

  it("removes a weapon die and suppresses criticals at maximum in both the sheet and simulator roll", () => {
    const effective = applyStaggerToOffense(offense);
    const preset = offensePreset(effective);
    const rolled = executeRoll(preset, maximum);
    const recorded = makeRollRecord(preset, rolled.dice);
    const repeated = rerollDie(recorded, 0, 0, maximum);
    expect(recorded).toMatchObject({ total: 14, dice: [[{ value: 10, critical: false }], [{ value: 4, critical: false }]] });
    expect(repeated).toMatchObject({ total: 14, dice: recorded.dice });
    expect(rollOffense(effective, maximum)).toMatchObject({ total: 14, critical: false });
    expect(rollOffense(offense, maximum)).toMatchObject({ total: 26, critical: true, criticalBonus: 2 });
  });

  it("reports critical bonus only from the chosen blow", () => {
    const draws = [0.99, 0.99, 0.99, 0, 0, 0];
    const roll = () => draws.shift() ?? 0;
    expect(rollOffenseWithModifiers(offense, roll, [{ type: "roll", modifier: "disadvantage" }]))
      .toMatchObject({ total: 3, critical: false, criticalBonus: 0 });
  });

  it("can remove a phantom weapon die while leaving ordinary damage dice", () => {
    const effective = applyStaggerToOffense({
      ...offense,
      leadingWeapon: { ...offense.leadingWeapon, amount: 1, isPhantom: true },
    });
    expect(rollOffense(effective, maximum)).toMatchObject({ total: 4, critical: false });
  });

  it("removes the least expected damage and counts only dice actually removed", () => {
    const configured = {
      ...offense,
      leadingWeapon: { ...offense.leadingWeapon, grade: 2, bonus: 1, critical: { power: 8, range: 0 } },
      secondaryWeapon: { ...offense.leadingWeapon, amount: 1, grade: 2, critical: { power: 1, range: 0 } },
      damageBonus: { ...offense.damageBonus, bonus: 8 },
    };
    const first = applyImmunityWithCount(configured, 1);
    expect(first.removedDice).toBe(1);
    expect(first.offense.damageBonus).toMatchObject({ amount: 0, bonus: 8 });
    const second = applyImmunityWithCount(first.offense, 1);
    expect(second.offense.leadingWeapon.amount).toBe(2);
    expect(second.offense.secondaryWeapon?.amount).toBe(0);
    expect(applyImmunityWithCount(second.offense, 10).removedDice).toBe(2);
  });

  it("keeps maneuver dice ordinary and counts a removed maneuver die", () => {
    const base = { ...offense, leadingWeapon: { ...offense.leadingWeapon, amount: 0 } };
    const modifiers = [{ type: "roll", modifier: "meleeDamage", grade: 1, bonus: 2 }] as const;
    expect(rollMeleeDamage(base, 0, maximum, [...modifiers])).toEqual({ total: 8, critical: false, criticalBonus: 0, removedDice: 0, weaponDice: 0, rolledDice: 2 });
    expect(rollMeleeDamage(base, 1, maximum, [...modifiers])).toEqual({ total: 6, critical: false, criticalBonus: 0, removedDice: 1, weaponDice: 0, rolledDice: 1 });
  });
});
