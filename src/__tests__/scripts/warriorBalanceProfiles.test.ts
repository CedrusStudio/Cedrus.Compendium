import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CreateEmptyCharacter } from "@/domain/characters/Character";
import { createDefaultBuffProfile } from "@/domain/characters/buffs/BuffProfile";
import { comparisonManeuvers } from "@/domain/combat-lab/analysis/designer/variants";
import { selectDefaultDefense, selectDefaultOffense } from "@/domain/combat-lab/engine/CombatantSnapshot";
import { w9WarriorManeuverReviews, w10WarriorManeuverReviews, w12WarriorManeuverReviews } from "@/domain/combat-lab/engine/warriorManeuvers";
import { loadBalanceProfiles, pricePairs } from "../../../scripts/warrior-balance/profiles";

function card(id: string, tags: string[])
{
  const sheet = CreateEmptyCharacter({ name: id, shortName: id, description: "", tags });
  const first = { ...sheet.offenses[0], id: "fixture-first-offense" };
  const second = {
    ...first,
    id: "fixture-second-offense",
    leadingWeapon: { ...first.leadingWeapon, bonus: 3 },
    damageBonus: { amount: 2, grade: 3, bonus: 7, isPhantom: false },
  };
  return {
    ...sheet,
    id,
    apiKeys: ["fixture-private-field"],
    talents: [],
    powers: [],
    offenses: [first, second],
    defaultOffenseId: second.id,
    defenses: [{ ...sheet.defenses[0], id: "fixture-defense", block: 5, parry: 9, protection: 8 }],
    defaultDefenseId: "fixture-stale-defense",
    maneuversIds: [] as string[],
    perksIds: [] as string[],
    statesIds: [],
    stancesIds: [],
    spellsIds: [],
    powerSpecificationsIds: [],
    weaponsIds: [] as string[],
    shieldsIds: [] as string[],
    armorsIds: [] as string[],
    mountsIds: [],
    inventoryIds: [],
  };
}

function fixtureManeuver(id: string, price: number, characterIds: string[] = [])
{
  return {
    id,
    name: id,
    description: "",
    tags: [],
    price,
    grade: 1,
    castTime: "Standardowa",
    cooldown: null,
    characterIds,
    effects: [{ type: "stat", mode: "self", duration: 1, physicalDamage: 2 }],
  };
}

const directories: string[] = [];
function writeCollections(overrides: Record<string, unknown[]>)
{
  const directory = mkdtempSync(join(tmpdir(), "warrior-profiles-test-"));
  directories.push(directory);
  const models = {
    Character: [], Weapon: [], Armor: [], Shield: [], Maneuver: [], Perk: [],
    Stance: [], State: [], Spell: [], PowerSpecification: [], ...overrides,
  };
  const hashes = Object.fromEntries(Object.entries(models).map(([model, records]) => {
    const bytes = JSON.stringify(records);
    writeFileSync(join(directory, model + ".json"), bytes);
    return [model, createHash("sha256").update(bytes).digest("hex")];
  }));
  return { directory, hashes };
}

afterEach(() => {
  for (const directory of directories.splice(0))
  {
    for (const file of readdirSync(directory)) unlinkSync(join(directory, file));
    rmdirSync(directory);
  }
});

describe("offline warrior balance profiles", () => {
  it("preserves export and direct maneuver order while flagging written equipment assumptions", () => {
    const focal = card("fixture-focal", ["  WoJak ", "łucznik"]);
    focal.maneuversIds = ["fixture-move-b", "fixture-missing", "fixture-move-a", "fixture-move-b", "fixture-other-price"];
    focal.weaponsIds = ["fixture-bow"];
    focal.shieldsIds = ["fixture-shield"];
    focal.armorsIds = ["fixture-unresolved-armor"];
    focal.perksIds = ["fixture-focus"];
    const { directory, hashes } = writeCollections({
      Character: [card("fixture-other", ["mag"]), focal, card("fixture-second", ["rycerz"])],
      Maneuver: [
        fixtureManeuver("fixture-move-a", 5),
        fixtureManeuver("fixture-move-b", 5, [focal.id]),
        fixtureManeuver("fixture-other-price", 6, [focal.id]),
        fixtureManeuver("fixture-reverse-only", 5, [focal.id]),
      ],
      Perk: [{
        id: "fixture-focus", name: "Skupienie na Broni", grade: 2, description: "",
        price: 5, tags: [], characterIds: [focal.id],
      }],
      Weapon: [{
        ...focal.equipment.weapons[0], id: "fixture-bow", range: 6, tags: ["dystansowe"],
        offense: focal.offenses[1].leadingWeapon, characterIds: [focal.id],
      }],
      Shield: [{ ...focal.equipment.shields[0], id: "fixture-shield", block: 5, characterIds: [focal.id] }],
    });

    const profiles = loadBalanceProfiles(directory, hashes);
    expect(profiles.map(profile => [profile.position, profile.snapshot.id])).toEqual([[1, focal.id], [2, "fixture-second"]]);
    const [first, second] = profiles;
    expect(first.pairs).toEqual([{ firstId: "fixture-move-b", secondId: "fixture-move-a", price: 5 }]);
    expect(first.snapshot.maneuvers.map(maneuver => maneuver.id)).toEqual([
      "fixture-move-b", "fixture-move-a", "fixture-other-price",
    ]);
    expect(first).toMatchObject({ unresolved: 1, missingReverse: 1 });
    expect(first.audit).toMatchObject({
      offenseChoice: "stored-default",
      defenseChoice: "stale-default",
      equipment: {
        matchingWeaponPools: 1,
        matchingShieldBlock: 1,
        armors: { linked: 1, resolved: 0, unresolved: 1 },
      },
      bonuses: { storedWeaponBonuses: [3], storedDamageBonuses: [7], storedBlock: 5, weaponFocus: 2 },
    });
    expect(first.flags).toEqual(expect.arrayContaining([
      "duplicate-ability-links", "unresolved-ability-links", "missing-reverse-ability-links", "equipment-link-review",
      "ranged-card-projected-as-melee", "linked-weapon-use-undeclared", "shield-use-undeclared",
      "protection-without-linked-armor", "weapon-focus-not-added",
    ]));
    expect(first.snapshot.attackKind).toBe("melee");
    expect(first.snapshot.usesShield).toBeUndefined();
    expect(first.snapshot.usesHeavyArmor).toBeUndefined();
    expect(first.snapshot.unarmedOffenseId).toBeUndefined();
    expect(selectDefaultOffense(first.snapshot)?.leadingWeapon.bonus).toBe(3);
    expect(selectDefaultDefense(first.snapshot)?.protection).toBe(8);
    expect(JSON.stringify(first)).not.toContain("fixture-private-field");
    expect(second.pairs).toEqual([]);
  });

  it("prepares a separate unarmed choice without adding martial bonuses or changing the default run", () => {
    const focal = card("fixture-boxer", ["walczący-wręcz"]);
    focal.attributes.martialArt = { grade: 3, value: 5, bonus: 2, testBonus: 4 };
    focal.maneuversIds = ["fixture-boxer-guard"];
    focal.perksIds = ["fixture-martial-parry"];
    const guard = w10WarriorManeuverReviews.find(rank => rank.rule === "boxerGuard" && rank.grade === 1)!;
    const { directory } = writeCollections({
      Character: [focal],
      Maneuver: [{
        ...fixtureManeuver("fixture-boxer-guard", 5, [focal.id]), name: guard.name, grade: guard.grade,
        description: guard.original, castTime: guard.castTime, cooldown: guard.cooldown, effects: [],
      }],
      Perk: [{
        id: "fixture-martial-parry", name: "Defensywna walka wręcz", grade: 2,
        description: "Dodaje 2 redukcji z parowania walcząc wręcz przeciwko przeciwnikowi używającemu walki wręcz.",
        price: 5, tags: [], characterIds: [focal.id],
      }],
    });
    const [profile] = loadBalanceProfiles(directory);
    expect(profile.snapshot.unarmedOffenseId).toBeUndefined();
    expect(profile.snapshot.defensiveMartialRank).toBeUndefined();
    expect(selectDefaultOffense(profile.snapshot)?.damageBonus.amount).toBe(2);
    expect(profile.unarmed).toMatchObject({
      unarmedOffenseId: focal.defaultOffenseId, defensiveMartialRank: 2, unarmedDamageDiceOmitted: 2,
    });
    const unarmed = profile.unarmed!;
    expect(unarmed.addMartialDamage).toBeUndefined();
    expect(unarmed.addMartialParry).toBeUndefined();
    expect(unarmed.defensiveMartialMissing).toBeUndefined();
    expect(selectDefaultOffense(unarmed)?.damageBonus).toMatchObject({ amount: 0, bonus: 7 });
    expect(selectDefaultDefense(unarmed)?.parry).toBe(9);
    expect(profile.audit.bonuses).toMatchObject({ martial: 7, defensiveMartial: 2, storedParry: 9 });
    expect(pricePairs(unarmed)).toEqual([]);
  });

  it("uses a single tagged shooting offense and a corroborated shield only in qualified runs", () => {
    const shooter = card("fixture-shooter", ["wojak", "kusznik"]);
    const shooting = { ...shooter.offenses[1], name: "Podstawowa", description: "Strzał raz na 2 tury" };
    shooter.offenses = [shooting];
    const guard = card("fixture-guard", ["wojak"]);
    guard.defenses[0].name = "Obrona z tarczą";
    guard.shieldsIds = ["fixture-matching-shield"];
    shooter.maneuversIds = ["fixture-sure-shot", "fixture-steady-shot"];
    guard.maneuversIds = ["fixture-cover", "fixture-shield-attack"];
    const reviewed = (id: string, characterId: string, rank: typeof w12WarriorManeuverReviews[number]) => ({
      ...fixtureManeuver(id, 5, [characterId]), name: rank.name, description: rank.original, grade: rank.grade,
      castTime: rank.castTime, cooldown: rank.cooldown, structuredRequirements: rank.structuredRequirements, effects: [],
    });
    const { directory, hashes } = writeCollections({
      Character: [shooter, guard],
      Maneuver: [
        reviewed("fixture-sure-shot", shooter.id, w12WarriorManeuverReviews.find(rank => rank.rule === "sureShot")!),
        reviewed("fixture-steady-shot", shooter.id, w12WarriorManeuverReviews.find(rank => rank.rule === "steadyShot")!),
        reviewed("fixture-cover", guard.id, w9WarriorManeuverReviews.find(rank => rank.rule === "suddenCover")!),
        reviewed("fixture-shield-attack", guard.id, w10WarriorManeuverReviews.find(rank => rank.rule === "shieldAttack")!),
      ],
      Shield: [{ ...guard.equipment.shields[0], id: guard.shieldsIds[0], name: "Mała Tarcza", block: 5 }],
    });

    const baseline = loadBalanceProfiles(directory, hashes);
    expect(baseline.map(profile => comparisonManeuvers(profile.snapshot).length)).toEqual([0, 0]);
    expect(baseline.map(profile => profile.projection)).toEqual([undefined, undefined]);
    const [qualifiedShooter, qualifiedGuard] = loadBalanceProfiles(directory, hashes, { projection: "qualified" });
    expect(qualifiedShooter.snapshot).toMatchObject({ attackKind: "rangedPhysical", reloadAfterShot: true });
    expect(selectDefaultOffense(qualifiedShooter.snapshot)).toEqual(shooting);
    expect(qualifiedShooter.projection).toMatchObject({
      attack: { kind: "rangedPhysical", offenseId: shooting.id, basis: "card-tag" },
      conditionalProfiles: [shooting.description],
      unresolvedAttacks: [],
    });
    expect(qualifiedShooter.flags).not.toContain("ranged-card-projected-as-melee");
    expect(qualifiedGuard.snapshot.usesShield).toBe(true);
    expect(qualifiedGuard.projection?.shield?.evidence).toEqual(["Obrona z tarczą", "Mała Tarcza"]);
    expect(selectDefaultDefense(qualifiedGuard.snapshot)).toEqual(guard.defenses[0]);
    expect(qualifiedGuard.flags).not.toContain("shield-use-undeclared");
    expect([qualifiedShooter, qualifiedGuard].map(profile => comparisonManeuvers(profile.snapshot).length)).toEqual([2, 2]);
  });

  it("preserves confirmed unarmed totals and identifies choices that need profile evidence", () => {
    const unarmed = card("fixture-unarmed", ["wojak", "walczący-wręcz"]);
    const fists = {
      ...unarmed.offenses[1], name: "Podstawowa", damageBonus: { ...unarmed.offenses[1].damageBonus, amount: 0 },
    };
    unarmed.offenses = [fists];
    const damageDice = { ...unarmed, id: "fixture-damage-dice", offenses: [{ ...fists, damageBonus: { ...fists.damageBonus, amount: 2 } }] };
    const conflicting = { ...unarmed, id: "fixture-conflicting", tags: [...unarmed.tags, "łucznik"] };
    const withDefault = card("fixture-stored-default", ["wojak", "łucznik"]);
    withDefault.offenses[0].name = "Kusza";
    withDefault.offenses[1].name = "Miecz";
    const { directory } = writeCollections({ Character: [unarmed, damageDice, conflicting, withDefault] });

    const [boxer, uncertainDice, uncertainType, stored] = loadBalanceProfiles(directory, undefined, { projection: "qualified" });
    expect(boxer.snapshot.unarmedOffenseId).toBe(fists.id);
    expect(selectDefaultOffense(boxer.snapshot)).toEqual(fists);
    expect(selectDefaultDefense(boxer.snapshot)).toEqual(unarmed.defenses[0]);
    expect(boxer.snapshot.addMartialDamage).toBeUndefined();
    expect(boxer.snapshot.addMartialParry).toBeUndefined();
    expect(uncertainDice.snapshot.unarmedOffenseId).toBeUndefined();
    expect(uncertainDice.projection?.unresolvedAttacks).toMatchObject([{ kind: "unarmed", reason: "unarmed-damage-dice" }]);
    expect(uncertainType.snapshot.unarmedOffenseId).toBeUndefined();
    expect(uncertainType.projection?.unresolvedAttacks).toMatchObject([
      { kind: "rangedPhysical", reason: "conflicting-kinds" }, { kind: "unarmed", reason: "conflicting-kinds" },
    ]);
    expect(stored.snapshot.defaultOffenseId).toBe(withDefault.defaultOffenseId);
    expect(stored.snapshot.attackKind).toBe("melee");
    expect(stored.projection?.unresolvedAttacks).toMatchObject([{ kind: "rangedPhysical", reason: "stored-offense-conflict" }]);
  });

  it("preserves W17 modifier selection and rejects changed collection bytes after verification", () => {
    const focal = card("fixture-modifiers", ["wojak"]);
    const buff = { ...createDefaultBuffProfile(), id: "fixture-buff" };
    buff.defense.parry = 3;
    focal.buffProfiles = focal.stanceModifierProfiles = focal.stateModifierProfiles = [buff];
    focal.activeBuffProfileIds = focal.activeStanceModifierProfileIds = focal.activeStateModifierProfileIds = [buff.id];
    const other = { ...createDefaultBuffProfile(), id: "fixture-other-modifier" };
    other.defense.parry = 1;
    focal.otherModifierProfiles = [other];
    focal.activeOtherModifierProfileIds = [other.id];
    const { directory, hashes } = writeCollections({ Character: [focal] });
    const [profile] = loadBalanceProfiles(directory, hashes);
    expect(selectDefaultDefense(profile.snapshot)?.parry).toBe(10);
    expect(profile.audit.bonuses.storedParry).toBe(9);
    expect(profile.audit.modifiers).toEqual({ suppressedBuffs: 1, suppressedModes: 2, activeOtherModifiers: 1 });
    writeFileSync(join(directory, "Shield.json"), "[]\n");
    expect(() => loadBalanceProfiles(directory, hashes)).toThrow("Profile collection differs from verified export: Shield");
  });
});
