import { describe, expect, it, vi } from "vitest";
import { collectAbilityEvidence } from "../../analysis/abilityEvidence";
import { toManeuverDefinition, type ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { describeEvent } from "../../replay/describeEvent";
import { availableProactiveManeuvers } from "../actionEconomy";
import { canCoverChangeShot } from "../ai/suddenCover";
import { scriptedPolicy, valuePolicy, type ActionPolicy } from "../ai/policy";
import { createRuntime } from "../CombatState";
import { duelRanks } from "../duelRules";
import { resolveRangedAttack } from "../resolveRangedAttack";
import { duelManeuver } from "../ruleCoverage";
import { runCombat } from "../runCombat";
import { isAdvancedShot } from "../advancedShots";
import { expectedWarriorShotGain } from "../warriorShots";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

const options = { category: "bezpośrednie", distanceST: 4 } as const;
const offense = makeOffense("ranged", 1, 3, 1);
const target = makeSnapshot("target");

function draws(...faces: number[])
{
  return vi.fn(() => {
    const face = faces.shift();
    if (face === undefined) throw new Error("Unexpected draw");
    return face;
  });
}

function marker(warrior: NonNullable<ManeuverDefinition["warrior"]>, castTime: ManeuverDefinition["castTime"] = "Standardowa"): ManeuverDefinition
{
  return { id: warrior, name: warrior, warrior, grade: 1, description: "", effects: [], hardRequirements: [],
    price: 1, castTime, cooldown: 0, cost: { castTime }, tags: [] };
}

describe("advanced physical shots", () =>
{
  it.each([[1, 5, 3], [2, 5, 5], [3, 5, 5], [1, 15, 13], [2, 10, 10], [3, 15, 15]] as const)(
    "uses one Jager rank %i die of grade %i with −%i confined to accuracy",
    (shotGrade, dieGrade, hitPenalty) =>
    {
      const shooter = { ...makeSnapshot("shooter", { offense, attackKind: "rangedPhysical", precisionValue: 20 }),
        advancedShots: { jagerDieGrades: { [shotGrade]: dieGrade } } };
      const random = draws(0.99, 0.99, 0.99);
      expect(resolveRangedAttack(shooter, target, random, { ...options, shotManeuver: "jager", shotGrade })).toMatchObject({
        hit: true, attackRoll: 26 - hitPenalty, raw: 7 + 2 * dieGrade,
        warriorShot: { advanced: { hitPenalty, phantomDie: { grade: dieGrade, face: 2 * dieGrade } } },
      });
      expect(random).toHaveBeenCalledTimes(3);
    },
  );

  it.each([[1, 2, 1], [2, 3, 2], [3, 4, 3]] as const)(
    "uses a single rank %i Serial Shot variant with grade %i and penalty %i",
    (shotGrade, dieGrade, hitPenalty) =>
    {
      const shooter = { ...makeSnapshot("shooter", { offense, attackKind: "rangedPhysical", precisionValue: 2 }),
        advancedShots: { serialShotDieGrades: { [shotGrade]: dieGrade } } };
      const random = draws(0.99, 0.99, 0.99);
      expect(resolveRangedAttack(shooter, target, random, { ...options, shotManeuver: "serialShot", shotGrade })).toMatchObject({
        hit: true, attackRoll: 8 - hitPenalty, raw: 7 + 2 * dieGrade,
        warriorShot: { advanced: { hitPenalty, phantomDie: { grade: dieGrade, face: 2 * dieGrade } } },
      });
      expect(random).toHaveBeenCalledTimes(3);
    },
  );

  it("records the selected die on a miss without rolling any damage", () =>
  {
    const shooter = { ...makeSnapshot("shooter", { offense, attackKind: "rangedPhysical" }),
      advancedShots: { jagerDieGrades: { 1: 4 } } };
    const random = draws(0.99);
    const result = resolveRangedAttack(shooter, target, random, { ...options, shotManeuver: "jager" });
    expect(result).toMatchObject({
      hit: false, attackRoll: 4, raw: 0,
      warriorShot: { advanced: { margin: 0, hitPenalty: 2, phantomDie: { grade: 4 } } },
    });
    expect(result.warriorShot?.advanced?.phantomDie).not.toHaveProperty("face");
    expect(random).toHaveBeenCalledTimes(1);
  });

  it("uses the covered margin for Master Shot and caps the phantom die at k30", () =>
  {
    const shooter = makeSnapshot("shooter", { offense, attackKind: "rangedPhysical", precisionValue: 3 });
    const defender = makeSnapshot("target", { reflexValue: 4, defense: makeDefense("guard", { immunity: 3 }) });
    const shot = { ...options, shotManeuver: "masterShot", shotReflex: 1 } as const;
    expect(resolveRangedAttack(shooter, defender, draws(0.99, 0.99), shot)).toMatchObject({
      attackRoll: 9, st: 5, stWithoutCover: 4, hit: true, raw: 8, breakdown: { immunityDice: 1 },
      warriorShot: { advanced: { margin: 4, phantomDie: { grade: 4, face: 8 } } },
    });
    const highPrecision = { ...shooter, precision: { ...shooter.precision, value: 30 } };
    expect(resolveRangedAttack(highPrecision, defender, draws(0.99, 0.99), shot)).toMatchObject({
      raw: 30, warriorShot: { advanced: { margin: 31, phantomDie: { grade: 15, face: 30 } } },
    });
  });

  it.each([[0.5, 0], [1.5, 1]])("uses whole points from a Master Shot margin of %s", (margin, grade) =>
  {
    const shooter = makeSnapshot("shooter", { offense, attackKind: "rangedPhysical", precisionValue: 3 + margin });
    const random = grade ? draws(0, 0, 0.99) : draws(0, 0);
    const result = resolveRangedAttack(shooter, target, random, { ...options, shotManeuver: "masterShot" });
    expect(result).toMatchObject({ hit: true, raw: 2 + grade * 2, warriorShot: { advanced: { margin } } });
    expect(result.warriorShot?.advanced?.phantomDie).toEqual(grade ? { grade, face: grade * 2 } : undefined);
  });

  it("caps one selected surviving weapon die without suppressing the other weapon's critical", () =>
  {
    const twoWeapons = { ...offense,
      leadingWeapon: { ...offense.leadingWeapon, critical: { power: 3, range: 0 } },
      secondaryWeapon: { ...offense.leadingWeapon, grade: 2, critical: { power: 5, range: 0 } } };
    const shooter = { ...makeSnapshot("shooter", { offense: twoWeapons, attackKind: "rangedPhysical", precisionValue: 3 }),
      advancedShots: { sensibleShotWeapon: "secondaryWeapon" as const } };
    const defender = { ...target, criticalReduction: 4 };
    const random = draws(0.99, 0.99);
    expect(resolveRangedAttack(shooter, defender, random, { ...options, shotManeuver: "sensibleShot" })).toMatchObject({
      hit: true, raw: 15, critical: true, dealt: 12, breakdown: { criticalReduction: 3 },
      warriorShot: { advanced: { margin: 5, placedWeapon: { pool: "secondaryWeapon", index: 0, grade: 2, face: 4 } } },
    });
    expect(random).toHaveBeenCalledTimes(2);
    const covered = { ...target, reflex: { ...target.reflex, value: 4 } };
    const noPlacement = resolveRangedAttack(shooter, covered, draws(0.99, 0, 0), {
      ...options, shotManeuver: "sensibleShot", shotReflex: 1,
    });
    expect(noPlacement).toMatchObject({ hit: true, raw: 4, warriorShot: { advanced: { margin: 4 } } });
    expect(noPlacement.warriorShot?.advanced?.placedWeapon).toBeUndefined();
  });

  it("selects only survivors after immunity and keeps a successful hit with no weapon die", () =>
  {
    const twoWeapons = { ...offense, secondaryWeapon: { ...offense.leadingWeapon, grade: 2 } };
    const shooter = { ...makeSnapshot("shooter", { offense: twoWeapons, attackKind: "rangedPhysical", precisionValue: 5 }),
      advancedShots: { sensibleShotWeapon: "secondaryWeapon" as const } };
    const oneRemoval = makeSnapshot("target", { defense: makeDefense("guard", { immunity: 1 }) });
    const shot = { ...options, shotManeuver: "sensibleShot" } as const;
    expect(resolveRangedAttack(shooter, oneRemoval, draws(0.99), shot)).toMatchObject({
      hit: true, raw: 7, warriorShot: { advanced: { placedWeapon: { pool: "leadingWeapon" } } },
    });
    const twoRemovals = makeSnapshot("target", { defense: makeDefense("guard", { immunity: 2 }) });
    const empty = resolveRangedAttack(shooter, twoRemovals, draws(0.99), shot);
    expect(empty).toMatchObject({ hit: true, raw: 0, breakdown: { immunityDice: 2 } });
    expect(empty.warriorShot?.advanced?.placedWeapon).toBeUndefined();
  });

  it("keeps a placed die fixed while a phantom shot die can be rerolled in the same blow", () =>
  {
    const shooter = makeSnapshot("shooter", { offense, attackKind: "rangedPhysical", precisionValue: 6 });
    const reroll = { preciseStrike: 2 } as const;
    const sensible = resolveRangedAttack(shooter, target, draws(0.99), {
      ...options, shotManeuver: "sensibleShot", warriorDice: reroll,
    });
    expect(sensible.raw).toBe(7);
    expect(sensible.warriorDice?.preciseStrike).toBeUndefined();
    const master = resolveRangedAttack(shooter, target, draws(0.99, 0.99, 0, 0.99), {
      ...options, shotManeuver: "masterShot", warriorDice: reroll,
    });
    expect(master).toMatchObject({
      raw: 23, warriorShot: { advanced: { phantomDie: { grade: 8, face: 16 } } },
      warriorDice: { preciseStrike: { rerolls: [{ pool: "shotDamage", before: 1, kept: 16 }] } },
    });
  });

  it("does not offer an out-of-rank die choice or offer the four shots on a spell's attack profile", () =>
  {
    const serialII = { ...marker("serialShot"), grade: 2 };
    const invalid = { ...makeSnapshot("shooter", { offense, attackKind: "rangedPhysical", maneuvers: [serialII] }),
      advancedShots: { serialShotDieGrades: { 2: 4 } } };
    expect(availableProactiveManeuvers(createRuntime(invalid))).toEqual([]);
    const magic = makeSnapshot("caster", { attackKind: "rangedMagic", offense,
      maneuvers: [marker("jager"), marker("serialShot"), marker("sensibleShot"), marker("masterShot")] });
    expect(availableProactiveManeuvers(createRuntime(magic))).toEqual([]);
    const physical = { ...magic, attackKind: "rangedPhysical" } as const;
    const spell = resolveRangedAttack(physical, target, draws(0.99, 0.99), { ...options, shotManeuver: "jager", offenseOverride: offense });
    expect(spell.shotTest).toBeUndefined();
    expect(spell.warriorShot).toBeUndefined();
  });

  it("values damage after the covered margin and can choose cover against a guaranteed hit", () =>
  {
    const shooter = makeSnapshot("shooter", { offense, attackKind: "rangedPhysical", precisionValue: 8 });
    const defender = makeSnapshot("defender", { reflexValue: 4 });
    expect(expectedWarriorShotGain(shooter, defender, offense, { ...options, shotManeuver: "masterShot", shotReflex: 1 })).toBe(7);
    expect(canCoverChangeShot(createRuntime(defender), createRuntime(shooter), 4, "masterShot")).toBe(true);
    expect(canCoverChangeShot(createRuntime(defender), createRuntime(shooter), 10, "masterShot")).toBe(false);
  });

  it("accounts for an extra damage die removed by immunity when forecasting a sensible shot", () =>
  {
    const bow = makeOffense("bow", 1, 5);
    const shooter = makeSnapshot("shooter", { offense: bow, attackKind: "rangedPhysical", precisionValue: 8 });
    const defender = makeSnapshot("defender", { reflexValue: 4, defense: makeDefense("guard", { immunity: 1 }) });
    const shot = { ...options, shotManeuver: "sensibleShot", immunity: 1 } as const;
    const extraDie = { type: "roll", modifier: "extraDie", grade: 1 } as const;
    expect(expectedWarriorShotGain(shooter, defender, bow, shot)).toBe(0);
    expect(expectedWarriorShotGain(shooter, defender, bow, { ...shot, rollMods: [extraDie] })).toBe(4.5);
    const actor = createRuntime(shooter);
    const target = createRuntime(defender);
    expect(canCoverChangeShot(target, actor, 4, "sensibleShot")).toBe(false);
    actor.rollMods.push(extraDie);
    expect(canCoverChangeShot(target, actor, 4, "sensibleShot")).toBe(true);
    expect(resolveRangedAttack(shooter, defender, draws(0), { ...shot, rollMods: [extraDie] })).toMatchObject({
      raw: 10, breakdown: { immunityDice: 1 }, warriorShot: { advanced: { placedWeapon: { face: 10 } } },
    });
  });

  it("links a single shot to its declaration, cover reaction, evidence and replay text", () =>
  {
    const shot = marker("masterShot");
    const cover = marker("suddenCover", "Natychmiastowa");
    const shooter = makeSnapshot("shooter", { offense, attackKind: "rangedPhysical", initiativeValue: 25,
      precisionValue: 6, maneuvers: [shot] });
    const defender = { ...makeSnapshot("target", { reflexValue: 4, maneuvers: [cover] }), usesShield: true };
    const log = runCombat(shooter, defender, { seed: 1, distanceST: 4, maxRounds: 1,
      policyA: scriptedPolicy([shot.name]), policyB: valuePolicy });
    const attacks = log.events.filter(event => event.kind === "rangedAttack");
    expect(attacks).toHaveLength(1);
    expect(attacks[0]).toMatchObject({ hit: true, st: 5, stWithoutCover: 4, warriorShot: { maneuver: "masterShot" } });
    expect(log.events.filter(event => event.kind === "reaction")).toHaveLength(1);
    expect(describeEvent(attacks[0]!, id => id)).toMatch(/Mistrzowski Strzał.+przewaga.+widmowa k\d+ → \d+ obr\./u);
    const evidence = collectAbilityEvidence(log, [shooter, defender]).find(row => row.id === shot.id);
    expect(evidence?.observations).toMatchObject([{ kind: "declared" }, { kind: "effect", detail: "shot-phantom-die" }]);
  });

  it.each(["tag", "action"] as const)("checks a maneuver %s ban again after its reaction window", ban =>
  {
    const shot = { ...marker("jager"), tags: ["dystans"] };
    const reaction = marker("suddenCover", "Natychmiastowa");
    const shooter = makeSnapshot("shooter", { offense, attackKind: "rangedPhysical", initiativeValue: 25,
      precisionValue: 6, maneuvers: [shot] });
    const defender = { ...makeSnapshot("target", { maneuvers: [reaction] }), usesShield: true };
    const banDuringReaction: ActionPolicy = {
      name: "test-ban",
      chooseAction(_self, opponent, available, context) {
        const choice = available.find(action => action.kind === "maneuver" && action.maneuver === reaction);
        if (context?.kind !== "shotReaction" || !choice) return available[0]!;
        // Simulate a change to the live actor at the boundary between declaration and resolution.
        if (ban === "tag") opponent.forbiddenTags.push({ tag: "dystans", scope: "maneuvers", remaining: 1 });
        else opponent.forbiddenActions.push({ action: "maneuvers", remaining: 1 });
        return choice;
      },
    };
    const log = runCombat(shooter, defender, { seed: 1, distanceST: 4, maxRounds: 1,
      policyA: scriptedPolicy([shot.name]), policyB: banDuringReaction });
    expect(log.events.filter(event => event.kind === "maneuver" || event.kind === "reaction")).toMatchObject([
      { kind: "maneuver", maneuverId: shot.id }, { kind: "reaction", maneuverId: reaction.id },
    ]);
    const attack = log.events.find(event => event.kind === "rangedAttack");
    expect(attack).toMatchObject({ hit: true });
    expect(attack).not.toHaveProperty("shotTest");
    expect(attack).not.toHaveProperty("warriorShot");
  });

  it.each(duelRanks.filter(rank => isAdvancedShot(rank.rule)))(
    "admits $name $grade and resolves it on the registered standard action",
    ({ grade, name, rule, castTime, cooldown, tags, description, structuredRequirements, historicalReason }) =>
    {
      const maneuver = duelManeuver(toManeuverDefinition({
        id: `${rule}-${grade}`, name, grade, castTime, cooldown, tags: [...tags], description, price: 1,
        structuredRequirements: structuredRequirements ? [...structuredRequirements] : undefined,
        ...(historicalReason && { simulatable: false, unsupportedReason: historicalReason }),
      }));
      expect(maneuver).toMatchObject({ warrior: rule, grade, effects: [] });
      expect(maneuver.simulatable).toBeUndefined();
      const shooter = makeSnapshot("shooter", { offense, attackKind: "rangedPhysical", initiativeValue: 25,
        precisionValue: 6, maneuvers: [maneuver] });
      const log = runCombat(shooter, target, { seed: 1, distanceST: 4, maxRounds: 1, policyA: scriptedPolicy([name]) });
      expect(log.events.filter(event => event.kind === "maneuver" && event.actorId === shooter.id)).toHaveLength(1);
      expect(log.events.filter(event => event.kind === "rangedAttack")).toMatchObject([
        { hit: true, warriorShot: { maneuver: rule, grade } },
      ]);
    },
  );
});
