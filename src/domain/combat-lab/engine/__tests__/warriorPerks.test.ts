import { describe, expect, it } from "vitest";
import { CreateEmptyCharacter } from "@/domain/characters/Character";
import { defaultPerk } from "@/domain/characters/Perk";
import { applyActiveBuffProfile } from "@/domain/characters/buffs/applyBuffProfile";
import { createDefaultBuffProfile } from "@/domain/characters/buffs/BuffProfile";
import { readWarriorPerks, withWeaponFocus } from "@/domain/characters/combat/warriorPerks";
import { executeRoll, offensePreset, statisticPreset } from "@/domain/diceRoller";
import { getStatisticTotalTestValue } from "@/domain/characters/statistics/Statistic";
import { COMBAT_RULES_VERSION, type SavedSimulationConfiguration } from "../../persistence/SavedSimulation";
import { describeEvent } from "../../replay/describeEvent";
import { reproduceFight } from "../../persistence/reproduceFight";
import { expectedOffenseDamage } from "../ai/expectedDamage";
import { selectDefaultOffense, toCombatantSnapshot } from "../CombatantSnapshot";
import { effectiveSkills } from "../buffs";
import { resolveAttack } from "../resolveAttack";
import { resolveRangedAttack } from "../resolveRangedAttack";
import { rollTestSide } from "../resolveContestedTest";
import { rollOffense } from "../rollOffense";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

const perk = (name: string, grade: number) => ({ ...defaultPerk, name, grade, id: name + grade });
const focus = (grade: number) => perk("Skupienie na Broni", grade);
const fencing = (grade: number) => perk("Większy Fechtunek", grade);

function sheet(rank = 8, focusRank = 2)
{
  const sheet = CreateEmptyCharacter({ name: "Duel", shortName: "D", description: "", tags: [] });
  const sword = makeOffense("sword", 2, 4, 1);
  sword.leadingWeapon.critical = { power: 5, range: 0 };
  sword.secondaryWeapon = { ...makeOffense("other", 1, 5, -1).leadingWeapon, isPhantom: true };
  sword.damageBonus = { amount: 2, grade: 6, bonus: 3, isPhantom: false };
  sword.additionalDamageBonus = { amount: 1, grade: 6, bonus: 4, isPhantom: false };
  return {
    ...sheet,
    attributes: {
      ...sheet.attributes,
      fencing: { grade: 4, value: rank, bonus: 1, testBonus: 0 },
      precision: { grade: 4, value: 30, bonus: 0, testBonus: 0 },
    },
    perks: [fencing(rank), focus(focusRank)],
    offenses: [sword, makeOffense("other", 1, 3, 5)], defaultOffenseId: sword.id,
  };
}

describe("warrior perks from character sheet to duel", () =>
{
  it("uses only the highest held rank and never extracts bonuses from prose", () =>
  {
    expect(readWarriorPerks([
      ...sheet().perks, focus(2), focus(1), focus(4), focus(2.5), fencing(3), fencing(13),
      { ...perk("Other", 3), description: "Skupienie na Broni +3" },
    ])).toEqual({ greaterFencing: 8, weaponFocus: 2 });
    expect(readWarriorPerks([])).toEqual({ greaterFencing: 0, weaponFocus: 0 });
  });

  it.each(Array.from({ length: 12 }, (_, i) => i + 1))("preserves entered fencing including rank %i, flat and test-only bonuses", grade =>
  {
    const character = sheet(grade);
    const buff = { ...createDefaultBuffProfile(), id: "profile" };
    buff.attributes.fencing.testBonus = 3;
    const active = { ...character, buffProfiles: [buff], activeBuffProfileIds: [buff.id] };
    const displayed = applyActiveBuffProfile(active).attributes.fencing;
    const snapshot = toCombatantSnapshot(active);
    expect(snapshot.skills.attributes.fencing).toEqual(displayed);
    expect(getStatisticTotalTestValue(displayed)).toBe(grade + 4);
    expect(snapshot.warriorPerks?.greaterFencing).toBe(grade);
    const test = { pool: [{ anyOf: [{ group: "attributes" as const, key: "fencing" }] }] };
    expect(rollTestSide(snapshot.skills, test, () => 0)).toBe(executeRoll(statisticPreset("F", displayed), () => 0).total);
    const rhythm = createDefaultBuffProfile();
    rhythm.attributes.fencing.testBonus = -2;
    expect(rollTestSide(effectiveSkills(snapshot.skills, [rhythm]), test, () => 0)).toBe(grade + 3);
    expect(character.attributes.fencing.value).toBe(grade);
  });

  it("keeps a manually entered base independent of the perk rank, including an incomplete sheet", () =>
  {
    const character = sheet();
    for (const value of [0, 4, 12])
    {
      character.attributes.fencing.value = value;
      expect(toCombatantSnapshot(character).skills.attributes.fencing.value).toBe(value);
    }
  });

  it.each([1, 2, 3])("counts Focus %i per actual weapon die, independently of flat damage pools", grade =>
  {
    const character = sheet(8, grade);
    const original = JSON.stringify(character);
    const normal = toCombatantSnapshot(character);
    const selected = toCombatantSnapshot(character, { focusOffenseId: "sword" });
    const base = selectDefaultOffense(normal)!;
    const effective = selectDefaultOffense(selected)!;
    expect(normal.offenses).toEqual(character.offenses);
    expect(effective).toEqual(withWeaponFocus(character.offenses[0]!, grade));
    expect(selected.offenses[1]).toEqual(normal.offenses[1]);
    expect(effective.damageBonus).toEqual(base.damageBonus);
    expect(effective.additionalDamageBonus).toEqual(base.additionalDamageBonus);
    expect(expectedOffenseDamage(effective) - expectedOffenseDamage(base)).toBeCloseTo(3 * grade);
    for (const face of [0, 0.75, 0.99])
    {
      const dice = executeRoll(offensePreset(effective), () => face);
      const rolled = rollOffense(effective, () => face);
      expect(rolled.total).toBe(dice.total);
      expect(rolled.total - rollOffense(base, () => face).total).toBe(3 * grade);
      expect(rolled.critical).toBe(face === 0.99);
    }
    for (const immunity of [0, 1, 2, 20])
    {
      const target = makeSnapshot("B", { defense: makeDefense("d", { immunity }) });
      const hit = (attacker: typeof normal) => resolveAttack(attacker, target, () => 0, {
        rollMods: [{ type: "roll", modifier: "meleeDamage", bonus: 2 }],
      }).raw;
      expect(resolveAttack(selected, target, () => 0).weaponFocus).toEqual({ grade, dice: immunity === 20 ? 1 : 3, added: true });
      expect(resolveAttack(normal, target, () => 0).weaponFocus?.added).toBe(false);
      // Focus makes the k8 worth keeping over the ordinary k12. At face one,
      // dropping the k12 instead of the k8 also preserves its +1 weapon bonus.
      expect(hit(selected) - hit(normal)).toBe(immunity === 20 ? grade : 3 * grade + immunity);
    }
    const staggered = (attacker: typeof normal) => resolveAttack(attacker, makeSnapshot("B"), () => 0, { attackerStaggered: true }).raw;
    expect(staggered(selected) - staggered(normal)).toBe(2 * grade);
    expect(JSON.stringify(character)).toBe(original);
  });

  it("binds the comparison to a held rank, a valid selected physical profile and a successful shot", () =>
  {
    const character = sheet();
    const options = { focusOffenseId: "sword", attackKind: "rangedPhysical" as const };
    const aimed = toCombatantSnapshot(character, options);
    const plain = toCombatantSnapshot(character, { attackKind: "rangedPhysical" });
    const shot = (a: typeof aimed, distanceST: number) =>
      resolveRangedAttack(a, makeSnapshot("B"), () => 0, { distanceST, category: "bezpośrednie" }).raw;
    expect(shot(aimed, 3) - shot(plain, 3)).toBe(6);
    expect(shot(aimed, 100)).toBe(0);
    const target = makeSnapshot("B", { defense: makeDefense("d", { immunity: 2 }) });
    const physical = { distanceST: 3, category: "bezpośrednie" as const };
    expect(resolveRangedAttack(aimed, target, () => 0, physical).weaponFocus).toEqual({ grade: 2, dice: 3, added: true });
    expect(resolveRangedAttack(aimed, target, () => 0, { ...physical, distanceST: 100 }).weaponFocus).toBeUndefined();
    const spell = makeOffense("spell", 2, 3, 5);
    expect(resolveRangedAttack(aimed, target, () => 0, { ...physical, offenseOverride: spell }))
      .toEqual(resolveRangedAttack(plain, target, () => 0, { ...physical, offenseOverride: spell }));
    for (const inactive of [
      toCombatantSnapshot({ ...character, perks: [] }, options),
      toCombatantSnapshot(character, { ...options, attackKind: "rangedMagic" }),
      toCombatantSnapshot(character, { ...options, offenseId: "other" }),
      toCombatantSnapshot(character, { ...options, offenseId: "invalid" }),
      toCombatantSnapshot(character, { ...options, focusOffenseId: "stale" }),
    ]) expect(inactive.offenses).toEqual(plain.offenses);
  });

  it("does not apply Focus to duplicate profile IDs even if a stale selection requests it", () =>
  {
    const character = sheet();
    character.offenses[1] = { ...character.offenses[1]!, id: "sword" };
    const snapshot = toCombatantSnapshot(character, { focusOffenseId: "sword" });
    expect(snapshot.offenses).toEqual(character.offenses);
    expect(snapshot.warriorPerks?.focusOffenseId).toBeUndefined();
  });

  it("keeps the die modifier once after a buff changes the count and during replay", () =>
  {
    const character = sheet();
    const temp = createDefaultBuffProfile();
    temp.offense.leadingWeapon.amount = 2;
    const a = toCombatantSnapshot(character, { focusOffenseId: "sword", extraBuffProfiles: [temp] });
    const b = makeSnapshot("B", { maxHp: 200, initiativeValue: -30 });
    const config: SavedSimulationConfiguration = { rulesVersion: COMBAT_RULES_VERSION, a, b, count: 1, seedStart: 2, maxRounds: 1 };
    const replay = reproduceFight(JSON.parse(JSON.stringify(config)), 2);
    expect(replay).toEqual(reproduceFight(config, 2));
    const baseline = reproduceFight({ ...config, a: toCombatantSnapshot(character, { extraBuffProfiles: [temp] }) }, 2);
    const hit = (log: typeof replay) => log.events.find(e => e.kind === "attack" && e.actorId === a.id);
    expect(hit(replay)).toMatchObject({ raw: expect.any(Number) });
    const before = hit(baseline);
    if (before?.kind !== "attack") throw new Error("Missing baseline hit");
    expect(hit(replay)).toMatchObject({ raw: before.raw + 10, weaponFocus: { dice: 5, grade: 2, added: true } });
    expect(describeEvent(hit(replay)!, id => id)).toContain("5 × 2 = +10");
    expect(describeEvent(before, id => id)).toContain("Skupienie na Broni w profilu");
  });

  it("matches the exact expected weapon damage across every pair of k4 results", () =>
  {
    const weapon = makeOffense("both", 2, 2, 3);
    weapon.leadingWeapon.critical = { range: 1, power: 4 };
    weapon.damageBonus.bonus = 7;
    let sum = 0;
    for (let a = 0; a < 4; a++)
      for (let b = 0; b < 4; b++)
      {
        const draws = [a / 4, b / 4];
        sum += rollOffense(weapon, () => draws.shift()!).total;
      }
    expect(expectedOffenseDamage(weapon)).toBe(sum / 16);
    weapon.leadingWeapon.amount = 0;
    expect(expectedOffenseDamage(weapon)).toBe(7);
  });
});
