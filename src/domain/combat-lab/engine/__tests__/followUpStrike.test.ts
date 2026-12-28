import { describe, expect, it, vi } from "vitest";
import { CreateEmptyCharacter } from "@/domain/characters/Character";
import { defaultPerk } from "@/domain/characters/Perk";
import { perkWording } from "@/domain/characters/combat/perkWording";
import { makeDefense, makeOffense, makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import { toCombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { resolveAttack } from "@/domain/combat-lab/engine/resolveAttack";
import { resolveRangedAttack } from "@/domain/combat-lab/engine/resolveRangedAttack";
import { reproduceFight } from "@/domain/combat-lab/persistence/reproduceFight";
import { COMBAT_RULES_VERSION, DUEL_6_RULES_VERSION, DUEL_22_RULES_VERSION } from "@/domain/combat-lab/persistence/SavedSimulation";
import { describeEvent } from "@/domain/combat-lab/replay/describeEvent";

const defender = makeSnapshot("target", { defense: makeDefense("no-armor") });

describe("Cios za ciosem", () =>
{
  it.each([[1, 2], [2, 3], [3, 4]])("rolls the rank %i damage die and applies defense once", (rank, grade) =>
  {
    const attacker = { ...makeSnapshot("fighter", { offense: makeOffense("sword", 2, 4) }), followUpStrike: rank };
    const armoredTarget = makeSnapshot("target", { defense: makeDefense("armor", { resistance: 3 }) });
    const random = vi.fn(() => 0).mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValueOnce(0.99);
    const result = resolveAttack(attacker, armoredTarget, random);

    expect(result).toMatchObject({
      followUpStrike: { grade, roll: grade * 2 },
      raw: 2 + grade * 2,
      reduced: 3,
      dealt: 2 + grade * 2 - 3,
      critical: false,
    });
    expect(random).toHaveBeenCalledTimes(3);
  });

  it.each([
    { title: "a triple", leading: [0, 0, 0], secondary: [], weaponDamage: 3 },
    { title: "two pairs", leading: [0, 0, 0.25, 0.25], secondary: [], weaponDamage: 8 },
    { title: "a pair spanning two weapons", leading: [0], secondary: [0], weaponDamage: 2 },
  ])("rolls one bonus die for $title and preserves the legacy manual result", ({ leading, secondary, weaponDamage }) =>
  {
    const offense = makeOffense("sword", leading.length, 4);
    if (secondary.length) offense.secondaryWeapon = { ...offense.leadingWeapon, amount: secondary.length };
    const attacker = { ...makeSnapshot("fighter", { offense }), followUpStrike: 2 };
    const draws = [...leading, ...secondary, 0.99];
    const random = vi.fn(() => draws.shift()!);
    const result = resolveAttack(attacker, defender, random);

    expect(result).toMatchObject({ raw: weaponDamage + 6, followUpStrike: { grade: 3, roll: 6 } });
    expect(result).not.toHaveProperty("followUpStrikePending");
    expect(random).toHaveBeenCalledTimes(leading.length + secondary.length + 1);

    draws.push(...leading, ...secondary);
    random.mockClear();
    const legacy = resolveAttack(attacker, defender, random, { legacyFollowUpStrike: true });
    expect(legacy).toMatchObject({ raw: weaponDamage, followUpStrikePending: true });
    expect(legacy).not.toHaveProperty("followUpStrike");
    expect(random).toHaveBeenCalledTimes(leading.length + secondary.length);
  });

  it("uses natural faces across weapons with different bonuses and critical damage", () =>
  {
    const offense = makeOffense("sword", 1, 4, 7);
    offense.leadingWeapon.critical.power = 5;
    offense.secondaryWeapon = { ...offense.leadingWeapon, bonus: 0, critical: { power: 0, range: 0 } };
    const attacker = { ...makeSnapshot("fighter", { offense }), followUpStrike: 2 };
    const result = resolveAttack(attacker, defender, () => 0.99);

    expect(result).toMatchObject({ raw: 34, critical: true, followUpStrike: { grade: 3, roll: 6 } });
  });

  it.each(["advantage", "disadvantage"] as const)("checks only the chosen weapon roll with %s", modifier =>
  {
    const attacker = { ...makeSnapshot("fighter", { offense: makeOffense("sword", 2, 4) }), followUpStrike: 1 };
    const draws = [0, 0, 0.375, 0.125, 0.99]; // 1 + 1 and 4 + 2, then the perk die
    const random = vi.fn(() => draws.shift()!);
    const result = resolveAttack(attacker, defender, random, { rollMods: [{ type: "roll", modifier }] });

    expect(result.raw).toBe(6);
    if (modifier === "advantage")
    {
      expect(result).not.toHaveProperty("followUpStrike");
      expect(random).toHaveBeenCalledTimes(4);
    }
    else
    {
      expect(result.followUpStrike).toEqual({ grade: 2, roll: 4 });
      expect(random).toHaveBeenCalledTimes(5);
    }
  });

  it.each([
    { rulesVersion: COMBAT_RULES_VERSION, bonus: true },
    { rulesVersion: DUEL_22_RULES_VERSION, bonus: false },
    { rulesVersion: DUEL_6_RULES_VERSION, bonus: false },
  ])("replays a matching triple under $rulesVersion", ({ rulesVersion, bonus }) =>
  {
    const attacker = {
      ...makeSnapshot("fighter", { offense: makeOffense("sword", 3, 1), initiativeValue: 20 }),
      followUpStrike: 1,
    };
    const saved = JSON.stringify({ rulesVersion, a: attacker, b: defender, seedStart: 0, count: 1, maxRounds: 1 });
    const combat = reproduceFight(JSON.parse(saved), 0);
    const attack = combat.events.find(event => event.kind === "attack" && event.actorId === attacker.id);

    expect(attack?.kind).toBe("attack");
    if (attack?.kind !== "attack") throw new Error("Missing attack in replay.");
    if (bonus)
    {
      expect(attack.followUpStrike).toMatchObject({ grade: 2, roll: expect.any(Number) });
      expect(attack.raw).toBe(3 + (attack.followUpStrike?.roll ?? 0));
      expect(attack).not.toHaveProperty("followUpStrikePending");
      expect(describeEvent(attack, id => id)).toContain("Cios za ciosem k4");
    }
    else
    {
      expect(attack.followUpStrikePending).toBe(true);
      expect(attack.raw).toBe(3);
      expect(attack).not.toHaveProperty("followUpStrike");
      expect(describeEvent(attack, id => id)).toContain("układ kości wymaga ręcznego rozliczenia");
    }
  });

  it("does not match a natural face with an Instinctive Attack die placed at the same value", () =>
  {
    const attacker = { ...makeSnapshot("fighter", { offense: makeOffense("sword", 2, 2) }), followUpStrike: 2 };
    const random = vi.fn(() => 0.5);
    const result = resolveAttack(attacker, defender, random, { warriorDice: { instinctiveAttack: 2 } });

    expect(result).toMatchObject({ raw: 6, warriorDice: { instinctiveAttack: { face: 3 } } });
    expect(result).not.toHaveProperty("followUpStrike");
    expect(result).not.toHaveProperty("followUpStrikePending");
    expect(random).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])("ignores a grade-zero weapon face in current fights with Zeal set to %s", zeal =>
  {
    const offense = makeOffense("sword", 1, 1);
    offense.secondaryWeapon = { ...offense.leadingWeapon, grade: 0 };
    const attacker = { ...makeSnapshot("fighter", { offense }), followUpStrike: 2 };
    const random = vi.fn(() => 0);
    const modifiers = zeal ? { warriorDice: { zeal: true as const } } : {};
    const damage = zeal ? 3 : 2;

    const latest = resolveAttack(attacker, defender, random, modifiers);
    expect(latest.raw).toBe(damage);
    expect(latest).not.toHaveProperty("followUpStrike");
    expect(latest).not.toHaveProperty("followUpStrikePending");
    expect(random).toHaveBeenCalledTimes(2);

    random.mockClear();
    const legacy = resolveAttack(attacker, defender, random, { ...modifiers, legacyFollowUpStrike: true });
    expect(legacy).toMatchObject({ raw: damage, followUpStrikePending: true });
    expect(legacy).not.toHaveProperty("followUpStrike");
    expect(random).toHaveBeenCalledTimes(2);
  });

  it("warns about a grade-zero placeholder in the starting profile without disabling a later pair", () =>
  {
    const offense = makeOffense("sword", 1, 1);
    offense.secondaryWeapon = { ...offense.leadingWeapon, grade: 0 };
    const character = CreateEmptyCharacter({ name: "Fighter", shortName: "Fighter", description: "", tags: [] });
    const name = "Cios za ciosem";
    const perk = { ...defaultPerk, id: "follow-up", name, grade: 1, description: perkWording(name, 1)!.revised };
    const attacker = toCombatantSnapshot({ ...character, offenses: [offense], perks: [perk] }, { attackKind: "melee" });

    expect(attacker.followUpStrike).toBe(1);
    expect(attacker.eventNotes).toMatchObject([
      { name, support: "partial", reason: expect.stringContaining("mniej niż dwie rzucane kości broni") },
    ]);
    expect(resolveAttack(attacker, defender, () => 0)).not.toHaveProperty("followUpStrike");
    const afterExtraDie = resolveAttack(attacker, defender, () => 0, { knightWeapon: "leadingWeapon" });
    expect(afterExtraDie.followUpStrike).toEqual({ grade: 2, roll: 1 });
  });

  it("discards the lowest face before checking for a pair on a Furious Charge", () =>
  {
    const attacker = { ...makeSnapshot("fighter", { offense: makeOffense("sword", 2, 2) }), followUpStrike: 2 };
    const random = vi.fn(() => 0).mockReturnValueOnce(0).mockReturnValueOnce(0.5);
    const result = resolveAttack(attacker, defender, random, { meleeManeuver: { kind: "furiousCharge" } });

    expect(result).toMatchObject({ raw: 4, warriorDice: { discardedWeapon: { face: 1 } } });
    expect(result).not.toHaveProperty("followUpStrike");
    expect(result).not.toHaveProperty("followUpStrikePending");
    expect(random).toHaveBeenCalledTimes(3);
  });

  it("preserves the roll and random draw count without the perk", () =>
  {
    const attacker = makeSnapshot("fighter", { offense: makeOffense("sword", 2, 4) });
    const random = vi.fn(() => 0);
    const result = resolveAttack(attacker, defender, random);

    expect(result.raw).toBe(2);
    expect(result).not.toHaveProperty("followUpStrike");
    expect(random).toHaveBeenCalledTimes(2);
  });

  it("ignores matching damage faces and flat damage modifiers", () =>
  {
    const offense = {
      ...makeOffense("sword", 1, 4, 2),
      damageBonus: { amount: 2, grade: 4, bonus: 2, isPhantom: false },
    };
    const attacker = { ...makeSnapshot("fighter", { offense }), followUpStrike: 2 };
    const random = vi.fn(() => 0);
    const result = resolveAttack(attacker, defender, random);

    expect(result.raw).toBe(7);
    expect(result).not.toHaveProperty("followUpStrike");
    expect(random).toHaveBeenCalledTimes(3);
  });

  it.each(["immunity", "stagger"] as const)("checks only the weapon dice left after %s", reduction =>
  {
    const attacker = { ...makeSnapshot("fighter", { offense: makeOffense("sword", 2, 4) }), followUpStrike: 2 };
    const armoredTarget = makeSnapshot("target", { defense: makeDefense("armor", { immunity: 1 }) });
    const random = vi.fn(() => 0);
    const result = resolveAttack(attacker, reduction === "immunity" ? armoredTarget : defender, random, {
      attackerStaggered: reduction === "stagger",
    });

    expect(result.raw).toBe(1);
    expect(result).not.toHaveProperty("followUpStrike");
    expect(random).toHaveBeenCalledTimes(1);
  });

  it.each(["rangedPhysical", "rangedMagic"] as const)("ignores matching weapon faces with %s", attackKind =>
  {
    const attacker = {
      ...makeSnapshot("shooter", { offense: makeOffense("shot", 2, 4), precisionValue: 30, attackKind }),
      followUpStrike: 3,
    };
    const random = vi.fn(() => 0);
    const result = resolveRangedAttack(attacker, defender, random, { distanceST: 1, category: "bezpośrednie" });

    expect(result).toMatchObject({ hit: true, raw: 2 });
    expect(result).not.toHaveProperty("followUpStrike");
    expect(random).toHaveBeenCalledTimes(3);
  });
});
