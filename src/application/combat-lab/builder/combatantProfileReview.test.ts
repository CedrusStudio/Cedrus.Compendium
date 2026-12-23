import { expect, it } from "vitest";
import { CreateEmptyCharacter, type Character } from "@/domain/characters/Character";
import { membershipSnapshot } from "@/domain/characters/characterMembership";
import { defaultManeuver } from "@/domain/characters/combat/Maneuver";
import { defaultPerk } from "@/domain/characters/Perk";
import { CreateDefaultShield } from "@/domain/characters/equipment/Shield";
import { CreateDefaultWeapon } from "@/domain/characters/equipment/Weapon";
import { makeDefense, makeOffense } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import { w10WarriorManeuverReviews, w12WarriorManeuverReviews } from "@/domain/combat-lab/engine/warriorManeuvers";
import { buildSnapshotFromSelection, createSelection, type CombatantSelection } from "./combatantSelection";
import { reviewCombatantProfile } from "./combatantProfileReview";

const shieldAttack = w10WarriorManeuverReviews.find(rank => rank.rule === "shieldAttack")!;
const steelClad = w10WarriorManeuverReviews.find(rank => rank.rule === "steelClad")!;
const steadyShot = w12WarriorManeuverReviews.find(rank => rank.rule === "steadyShot")!;

function maneuver(rank: typeof steelClad)
{
  return {
    ...defaultManeuver, id: rank.rule, name: rank.name, grade: rank.grade, cooldown: rank.cooldown,
    castTime: rank.castTime, description: rank.original, structuredRequirements: [...rank.structuredRequirements],
  };
}

function card(changes: Partial<Character> = {}): Character
{
  return {
    ...CreateEmptyCharacter({ name: "Profil testowy", shortName: "Profil", tags: [], description: "" }),
    id: "review-card", equipment: { weapons: [], armors: [], shields: [], inventory: [], mounts: [] },
    offenses: [makeOffense("base", 2, 4, 3)], defenses: [makeDefense("base")], ...changes,
  };
}

function inspect(source: Character, changes: Partial<CombatantSelection> = {})
{
  const selection = { ...createSelection(source.id, source.name), ...changes };
  const snapshot = buildSnapshotFromSelection(source, selection);
  return { snapshot, ...reviewCombatantProfile(source, snapshot, selection) };
}

it("suggests the named shooting variant or the lone generic profile without changing entered attack data", () => {
  const crossbow = { ...makeOffense("crossbow", 2, 4, 3), name: "Kusza · 2k8", description: "Strzał raz na 2 tury" };
  const source = card({
    tags: ["kusznik"], maneuvers: [maneuver(steadyShot)],
    offenses: [makeOffense("sword", 1, 2), crossbow], defaultOffenseId: "sword",
  });
  const initial = inspect(source);
  expect(initial.snapshot.attackKind).toBe("melee");
  expect(initial.snapshot.defaultOffenseId).toBe("sword");
  expect(initial.suggestions).toEqual([{ kind: "rangedPhysical", offenseId: "crossbow", offenseName: crossbow.name }]);
  expect(initial.warnings.join(" ")).toContain("Stabilny Strzał");
  const confirmed = inspect(source, { attackKind: "rangedPhysical", offenseId: "crossbow" });
  expect(confirmed.suggestions).toEqual([]);
  expect(confirmed.snapshot.offenses.find(profile => profile.id === "crossbow")).toEqual(crossbow);
  expect(initial.warnings.join(" ")).not.toContain("opis warunkowy");
  expect(confirmed.snapshot.reloadAfterShot).toBe(true);
  expect(confirmed.details.join(" ")).toContain("Po strzale, także niecelnym");
  for (const name of ["", "Podstawowa"])
    expect(inspect(card({ tags: ["łucznik"], offenses: [{ ...makeOffense("base", 2, 4), name }] })).suggestions[0]?.offenseId).toBe("base");
});

it("keeps ambiguous styles and generic melee defaults user-controlled", () => {
  const ambiguous = card({ tags: ["łucznik"], offenses: [makeOffense("one", 2, 4), makeOffense("two", 2, 4)] });
  expect(inspect(ambiguous).warnings.join(" ")).toContain("fizyczny strzał");
  expect(inspect(ambiguous).suggestions).toEqual([]);
  const sword = { ...makeOffense("sword", 2, 4), name: "Miecz" };
  for (const [tag, warning] of [["łucznik", "fizyczny strzał"], ["walczący-wręcz", "atak bez broni"]])
  {
    const single = inspect(card({ tags: [tag], offenses: [sword] }));
    expect(single.warnings.join(" ")).toContain(warning);
    expect(single.suggestions).toEqual([]);
  }
  const spear = { ...CreateDefaultWeapon(), name: "Włócznia", range: 2 };
  expect(inspect(card({ equipment: { ...ambiguous.equipment, weapons: [spear] } })).suggestions).toEqual([]);
});

it("shows explicit unarmed assumptions without applying another Martial Arts bonus", () => {
  const fists = { ...makeOffense("fists", 2, 3), name: "Pięści", damageBonus: { amount: 0, grade: 0, bonus: 7, isPhantom: false } };
  const source = card({
    tags: ["walczący-wręcz"], offenses: [fists], defenses: [makeDefense("base", { parry: 5 })],
    perks: [
      { ...defaultPerk, id: "martial-dice", name: "Sztuka Walki" },
      { ...defaultPerk, id: "defensive-martial", name: "Defensywna walka wręcz", grade: 2,
        description: "Dodaje 2 redukcji z parowania walcząc wręcz przeciwko przeciwnikowi używającemu walki wręcz." },
    ],
  });
  source.attributes.martialArt = { grade: 3, value: 3, bonus: 0, testBonus: 2 };
  expect(inspect(source).suggestions).toEqual([{ kind: "unarmed", offenseId: "fists", offenseName: "Pięści" }]);
  const accepted = inspect(source, { offenseId: "fists", unarmedOffenseId: "fists" });
  expect(accepted.snapshot.defenses[0].parry).toBe(5);
  expect(accepted.snapshot.offenses[0].damageBonus.bonus).toBe(7);
  expect(accepted.snapshot.addMartialParry).toBeUndefined();
  expect(accepted.snapshot.addMartialDamage).toBeUndefined();
  expect(accepted.details.join(" ")).toContain("Walka Wręcz 3 · zapisane parowanie 5");
  expect(accepted.details.join(" ")).toContain("Sztuka Walki");
});

it("qualifies shield links, manual pools, Steel Clad and incomplete cards independently", () => {
  const source = card({
    maneuvers: [maneuver(shieldAttack), maneuver(steelClad)],
    defenses: [makeDefense("base", { protection: 5, block: 11 })],
    membershipSnapshot: membershipSnapshot({ shieldsIds: ["missing-shield"] }),
    duelMembership: { perks: { resolved: 0, unresolved: 2, duplicates: 0, reverseChecked: 0, directWithoutReverse: 0, outsideDirect: 0 } },
  });
  const base = inspect(source);
  expect(base.warnings.join(" ")).toContain("zdolności 2 · wyposażenie 1");
  expect(base.warnings.join(" ")).toContain("blok (11)");
  expect(base.warnings.join(" ")).toContain("Ochrona na start · 5");
  expect(base.details.join(" ")).toContain("Pancerz 5");
  const declared = inspect(source, { usesShield: true, usesHeavyArmor: true });
  expect(declared.warnings.join(" ")).not.toContain("Ustal, czy postać używa tarczy");
  expect(declared.warnings.join(" ")).toContain("Ochrona na start · 5");
  expect(declared.snapshot.defenses[0]).toEqual(source.defenses[0]);
  expect(inspect(source, { usesShield: false }).warnings.join(" ")).toContain("Lab zachowuje blok 11");

  const linked = card({ equipment: { ...source.equipment, shields: [{ ...CreateDefaultShield(), name: "Mała Tarcza", block: 7 }] } });
  const noBlock = inspect(linked, { usesShield: true });
  expect(noBlock.warnings.join(" ")).toContain("Wybrana obrona ma blok 0");
  expect(noBlock.details.join(" ")).toContain("Mała Tarcza");
  expect(inspect(card({ offenses: [], defenses: [] })).warnings.join(" ")).toContain("Brakuje profilu ataku i obrony");
  expect(inspect(card(), { offenseId: "removed" }).warnings.join(" ")).toContain("profil zastępczy");
});

it("flags the loss-based perk separately from any declared critical reduction", () => {
  const source = card({ perks: [
    { ...defaultPerk, id: "undead", name: "Nieumarły", description: "Redukcja na krytyki 3" },
    { ...defaultPerk, id: "loss", name: "Czyrakownik", grade: 1 },
  ] });
  const result = inspect(source, { criticalReduction: 3 });
  expect(result.warnings.join(" ")).toContain("Czyrakownik");
  expect(result.warnings.join(" ")).not.toContain("redukcję krytyków");
  expect(inspect(card({ perks: [] })).warnings.join(" ")).not.toContain("Czyrakownik");
});

it("keeps the undead perk in manual review even after the stated critical reduction is declared", () => {
  const source = card({ perks: [{ ...defaultPerk, id: "undead", name: "Nieumarły", description: "Redukcja na krytyki 3" }] });
  expect(inspect(source).warnings.join(" ")).toContain("w tej walce wpisano 0");
  const declared = inspect(source, { criticalReduction: 3 });
  expect(declared.warnings.join(" ")).not.toContain("redukcję krytyków");
  expect(declared.details.join(" ")).toContain("Sprawdź ręczne rozliczenie atutów · Nieumarły.");
});
