import { describe, expect, it } from "vitest";
import { buildSnapshotFromSelection, createSelection, type CombatantSelection } from "@/application/combat-lab/builder/combatantSelection";
import { createDefaultBuffProfile } from "@/domain/characters/buffs/BuffProfile";
import { CreateEmptyCharacter } from "@/domain/characters/Character";
import { defaultPerk } from "@/domain/characters/Perk";
import { CreateDefaultTalent } from "@/domain/characters/Talent";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { canReplay, reproduceFight } from "../../persistence/reproduceFight";
import {
  COMBAT_RULES_VERSION, DUEL_6_RULES_VERSION, DUEL_7_RULES_VERSION, DUEL_8_RULES_VERSION,
  DUEL_9_RULES_VERSION, type SavedSimulationConfiguration,
} from "../../persistence/SavedSimulation";
import { scriptedPolicy } from "../ai/policy";
import { selectDefaultOffense } from "../CombatantSnapshot";
import { resolveAttack } from "../resolveAttack";
import { duelManeuver } from "../ruleCoverage";
import { runCombat } from "../runCombat";
import { w10WarriorManeuverReviews } from "../warriorManeuvers";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

function fighter()
{
  const sheet = CreateEmptyCharacter({ name: "Fighter", shortName: "F", description: "", tags: [] });
  const fists = makeOffense("fists", 2, 2, 3);
  fists.damageBonus = { amount: 2, grade: 4, bonus: 5, isPhantom: false };
  fists.additionalDamageBonus = { amount: 1, grade: 3, bonus: 2, isPhantom: true };
  const axe = makeOffense("axe", 1, 3, 2);
  axe.damageBonus = { amount: 2, grade: 5, bonus: 1, isPhantom: false };
  const character = {
    ...sheet,
    id: "fighter",
    offenses: [fists, axe],
    defaultOffenseId: fists.id,
    perks: [{ ...defaultPerk, id: "focus", name: "Skupienie na Broni", grade: 2 }],
  };
  return { character, fists, axe, selection: createSelection(character.id, character.name) };
}

describe("W11 unarmed damage", () =>
{
  it("omits only the selected profile's base damage dice and excludes weapon focus", () =>
  {
    const { character, fists, axe, selection } = fighter();
    const before = structuredClone(character);
    const armed = buildSnapshotFromSelection(character, { ...selection, focusOffenseId: fists.id });
    const unarmed = buildSnapshotFromSelection(character, {
      ...selection, focusOffenseId: fists.id, unarmedOffenseId: fists.id,
    });

    expect(unarmed.unarmedDamageDiceOmitted).toBe(3);
    expect(unarmed.offenses).toEqual([{
      ...fists,
      damageBonus: { ...fists.damageBonus, amount: 0 },
      additionalDamageBonus: { ...fists.additionalDamageBonus, amount: 0 },
    }, axe]);
    expect(character).toEqual(before);
    expect(armed.offenses[0]?.leadingWeapon.bonus).toBe(fists.leadingWeapon.bonus + 2);
    expect(armed).not.toHaveProperty("unarmedDamageDiceOmitted");

    const target = makeSnapshot("target");
    const roll = () => 0;
    expect(resolveAttack(armed, target, roll).weaponFocus).toEqual({ dice: 2, grade: 2, added: true });
    const strike = resolveAttack(unarmed, target, roll);
    expect(strike.raw).toBe(15);
    expect(strike.weaponFocus).toBeUndefined();
  });

  it("keeps explicitly added dice from sheet buffs, active combat buffs and roll modifiers", () =>
  {
    const { character, fists, selection } = fighter();
    const buff = { ...createDefaultBuffProfile(), id: "extra-dice" };
    buff.offense.damageBonus.amount = 1;
    buff.offense.additionalDamageBonus.amount = 2;
    const unarmedSelection = { ...selection, unarmedOffenseId: fists.id };
    const unarmed = buildSnapshotFromSelection(character, unarmedSelection);
    const withSheetBuff = buildSnapshotFromSelection({
      ...character, buffProfiles: [buff],
    }, { ...unarmedSelection, activeBuffProfileIds: [buff.id] });

    expect(selectDefaultOffense(withSheetBuff)).toMatchObject({
      damageBonus: { amount: 1, grade: 4, bonus: 5 },
      additionalDamageBonus: { amount: 2, grade: 3, bonus: 2 },
    });
    expect(withSheetBuff.unarmedDamageDiceOmitted).toBe(3);
    const target = makeSnapshot("target");
    const roll = () => 0.99;
    const baseDamage = resolveAttack(unarmed, target, roll).raw;
    const buffedDamage = resolveAttack(withSheetBuff, target, roll).raw;
    const activeBuffDamage = resolveAttack(unarmed, target, roll, { attackerBuffs: [buff] }).raw;
    const modifiedDamage = resolveAttack(withSheetBuff, target, roll, {
      rollMods: [{ type: "roll", modifier: "meleeDamage", grade: 5 }],
    }).raw;
    expect(buffedDamage - baseDamage).toBe(20);
    expect(activeBuffDamage).toBe(buffedDamage);
    expect(modifiedDamage - buffedDamage).toBe(10);
  });

  it("leaves current and other profiles intact when the declaration is stale, foreign or ranged", () =>
  {
    const { character, fists, axe, selection } = fighter();
    const declared: CombatantSelection = { ...selection, unarmedOffenseId: fists.id };
    const cases: CombatantSelection[] = [
      { ...declared, offenseId: axe.id },
      { ...declared, offenseId: "removed" },
      { ...declared, characterId: "replacement" },
      { ...declared, attackKind: "rangedPhysical" },
      { ...declared, attackKind: "rangedMagic" },
    ];
    for (const candidate of cases)
    {
      const snapshot = buildSnapshotFromSelection(character, candidate);
      expect(snapshot.offenses).toEqual([fists, axe]);
      expect(snapshot).not.toHaveProperty("unarmedOffenseId");
      expect(snapshot).not.toHaveProperty("unarmedDamageDiceOmitted");
    }
  });

  it("records no omission for a declared profile whose base damage die counts are already zero", () =>
  {
    const { character, selection } = fighter();
    const fists = makeOffense("empty-fists", 2, 2, 3);
    const unarmed = buildSnapshotFromSelection({
      ...character, offenses: [fists], defaultOffenseId: fists.id,
    }, { ...selection, unarmedOffenseId: fists.id });

    expect(unarmed.unarmedOffenseId).toBe(fists.id);
    expect(unarmed).not.toHaveProperty("unarmedDamageDiceOmitted");
    expect(unarmed.offenses).toEqual([fists]);
  });
});

it("retains the declared Knightly Move slot when a buff provides its first die", () =>
{
  const { character, axe, selection } = fighter();
  axe.secondaryWeapon = { ...axe.leadingWeapon, amount: 0 };
  const buff = createDefaultBuffProfile();
  buff.offense.secondaryWeapon.amount = 1;
  const snapshot = buildSnapshotFromSelection(character, {
    ...selection, offenseId: axe.id, extraBuffProfiles: [buff],
    knightWeapon: { offenseId: axe.id, weapon: "secondaryWeapon" },
  });
  expect(snapshot.knightWeapon).toBe("secondaryWeapon");
  expect(axe.secondaryWeapon.amount).toBe(0);
});

describe("W11 Balance variants", () =>
{
  it.each([1, 3, 5] as const)("uses rank 3 and the opted-in bonus +%i", bonus =>
  {
    const { character, selection } = fighter();
    const recordedTalents = structuredClone(character.talents);
    const variant = buildSnapshotFromSelection(character, { ...selection, balanceBonusOverride: bonus });
    expect(variant.balance).toEqual({ grade: 3, bonus });
    expect(variant.balanceVariant).toBe(true);
    expect(character.talents).toEqual(recordedTalents);
  });

  it("keeps the recorded rank and bonus when a valid talent is present", () =>
  {
    const { character, selection } = fighter();
    const talent = { ...CreateDefaultTalent(), name: "  Zachowanie Równowagi  ", grade: 4, bonus: -1 };
    const variant = buildSnapshotFromSelection({
      ...character, talents: [talent],
    }, { ...selection, balanceBonusOverride: 5 });

    expect(variant.balance).toEqual({ grade: 4, bonus: -1 });
    expect(variant).not.toHaveProperty("balanceVariant");
  });

  it("keeps a valid talent even when an invalid entry precedes it", () =>
  {
    const { character, selection } = fighter();
    const talent = { ...CreateDefaultTalent(), name: "Zachowanie Równowagi", grade: 4, bonus: 2 };
    const snapshot = buildSnapshotFromSelection({
      ...character, talents: [{ ...talent, grade: 0 }, talent],
    }, { ...selection, balanceBonusOverride: 5 });
    expect(snapshot.balance).toEqual({ grade: 4, bonus: 2 });
    expect(snapshot).not.toHaveProperty("balanceVariant");
  });

  it("uses the opted-in bonus when the recorded talent has an invalid rank", () =>
  {
    const { character, selection } = fighter();
    const invalidTalent = { ...CreateDefaultTalent(), name: "zachowanie równowagi", grade: 0 };
    const variant = buildSnapshotFromSelection({
      ...character, talents: [invalidTalent],
    }, { ...selection, balanceBonusOverride: 1 });

    expect(variant.balance).toEqual({ grade: 3, bonus: 1 });
    expect(variant.balanceVariant).toBe(true);
  });

  it("keeps the runtime default implicit for absent, invalid or foreign overrides", () =>
  {
    const { character, selection } = fighter();
    const invalid = 4 as NonNullable<CombatantSelection["balanceBonusOverride"]>;
    const cases: CombatantSelection[] = [
      selection,
      { ...selection, balanceBonusOverride: invalid },
      { ...selection, characterId: "replacement", balanceBonusOverride: 5 },
    ];
    for (const candidate of cases)
    {
      const snapshot = buildSnapshotFromSelection(character, candidate);
      expect(snapshot).not.toHaveProperty("balance");
      expect(snapshot).not.toHaveProperty("balanceVariant");
    }
  });
});

describe("W11 saved duels", () =>
{
  it("preserves both snapshot fields and the resulting fight through JSON round-trip", () =>
  {
    const { character, fists, selection } = fighter();
    const configuration: SavedSimulationConfiguration = {
      a: buildSnapshotFromSelection(character, {
        ...selection, unarmedOffenseId: fists.id, balanceBonusOverride: 5,
      }),
      b: makeSnapshot("opponent"),
      count: 1, seedStart: 31, maxRounds: 2, rulesVersion: COMBAT_RULES_VERSION,
    };
    const restored: SavedSimulationConfiguration = JSON.parse(JSON.stringify(configuration));

    expect(restored.a).toMatchObject({ unarmedDamageDiceOmitted: 3, balance: { grade: 3, bonus: 5 }, balanceVariant: true });
    expect(canReplay(restored)).toBe(true);
    expect(reproduceFight(restored, restored.seedStart)).toEqual(reproduceFight(configuration, configuration.seedStart));
  });

  it.each([DUEL_9_RULES_VERSION, DUEL_8_RULES_VERSION, DUEL_7_RULES_VERSION, DUEL_6_RULES_VERSION])(
    "rejects either W11 snapshot field under %s",
    rulesVersion =>
    {
      const configuration: SavedSimulationConfiguration = {
        a: makeSnapshot("fighter"), b: makeSnapshot("opponent"), count: 1, seedStart: 31, rulesVersion,
      };
      expect(canReplay(configuration)).toBe(true);
      expect(canReplay({ ...configuration, a: { ...configuration.a, unarmedDamageDiceOmitted: 3 } })).toBe(false);
      expect(canReplay({ ...configuration, b: { ...configuration.b, balanceVariant: true } })).toBe(false);
    },
  );
});

describe("W11 initiative after a shield knockdown", () =>
{
  const review = w10WarriorManeuverReviews.find(item => item.rule === "shieldAttack" && item.grade === 2)!;
  const shield = duelManeuver(toManeuverDefinition({
    id: "shield", name: review.name, description: review.original, grade: 2, castTime: review.castTime,
    cooldown: review.cooldown, tags: ["combat"], price: 1, structuredRequirements: [...review.structuredRequirements],
  }));
  const attacker = {
    ...makeSnapshot("attacker", {
      maxHp: 500, offense: makeOffense("sword", 1, 1, 20), maneuvers: [shield],
      characteristics: { strength: { grade: 1, value: 20, bonus: 0, testBonus: 0 } },
    }),
    usesShield: true,
    initiative: { grade: 3, value: 0, bonus: 1, testBonus: 1 },
  };
  const defender = {
    ...makeSnapshot("defender", { maxHp: 500, defense: makeDefense("wall", { protection: 100 }) }),
    initiative: { grade: 4, value: -1, bonus: 2, testBonus: 1 },
  };

  it.each([
    {
      title: "changes the next round's order when the defender rolls higher",
      seed: 1, initial: [{ id: "attacker", roll: 6 }, { id: "defender", roll: 3 }],
      reordered: [{ id: "defender", roll: 7 }, { id: "attacker", roll: 6 }], stoodUp: 7, nextRound: 2,
    },
    {
      title: "breaks a tie without overwriting either established total",
      seed: 9, initial: [{ id: "defender", roll: 9 }, { id: "attacker", roll: 4 }],
      reordered: [{ id: "defender", roll: 4, tieBreaks: [7, 10] }, { id: "attacker", roll: 4, tieBreaks: [7, 4] }],
      stoodUp: 4, nextRound: 3,
    },
  ])("$title", ({ seed, initial, reordered, stoodUp, nextRound }) =>
  {
    const { events } = runCombat(attacker, defender, { seed, maxRounds: 3, policyA: scriptedPolicy([shield.name]) });

    expect(events.filter(event => event.kind === "standUp")).toEqual([
      { kind: "standUp", actorId: defender.id, initiative: stoodUp },
    ]);
    expect(events.filter(event => event.kind === "initiative").map(event => event.order)).toEqual([initial, reordered]);
    expect(events.filter(event => event.kind === "turnStart" && event.round === nextRound)).toEqual([
      { kind: "turnStart", actorId: defender.id, round: nextRound },
      { kind: "turnStart", actorId: attacker.id, round: nextRound },
    ]);
  });
});
