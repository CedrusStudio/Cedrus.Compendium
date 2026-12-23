import { describe, expect, it, vi } from "vitest";
import { createDefaultBuffProfile } from "@/domain/characters/buffs/BuffProfile";
import { toManeuverDefinition, type ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { valuePolicy, scriptedPolicy } from "../ai/policy";
import { canCoverChangeShot } from "../ai/suddenCover";
import { reactionEvaluation } from "../ai/tacticalReaction";
import { createRuntime } from "../CombatState";
import { resolveRangedAttack } from "../resolveRangedAttack";
import { runCombat } from "../runCombat";
import { canUseShotManeuver, expectedWarriorShotGain, type WarriorShot } from "../warriorShots";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

const shotOptions = { category: "bezpośrednie", distanceST: 4 } as const;

function sequence(...draws: number[])
{
  return vi.fn(() => {
    const next = draws.shift();
    if (next === undefined) throw new Error("Unexpected draw");
    return next;
  });
}

describe("warrior one-shot maneuvers", () =>
{
  const bow = makeOffense("bow", 1, 3);
  const archer = makeSnapshot("archer", { attackKind: "rangedPhysical", offense: bow });
  const target = makeSnapshot("target");

  it.each([
    { shotManeuver: "preciseShot", precisionGrade: 3, precisionBonus: 1, attackRoll: 7 },
    { shotManeuver: "excellentShot", precisionGrade: 4, precisionBonus: 0, attackRoll: 8 },
  ] as const)("uses $shotManeuver in one test and keeps the original damage pool", test =>
  {
    const { shotManeuver, precisionGrade, precisionBonus, attackRoll } = test;
    const random = sequence(0.99, 0.99);
    const result = resolveRangedAttack(archer, target, random, { ...shotOptions, shotManeuver });
    expect(result).toMatchObject({
      hit: true, attackRoll, raw: 6,
      shotTest: { maneuver: shotManeuver, precisionGrade, precisionBonus, rolls: [attackRoll] },
    });
    expect(random).toHaveBeenCalledTimes(2);
  });

  it.each([[1, 3], [2, 6], [3, 9]])("caps piercing rank %i at +%i damage", (shotGrade, damageBonus) =>
  {
    const attacker = { ...archer, precision: { ...archer.precision, value: 12 } };
    const defender = makeSnapshot("target", { reflexValue: 6 });
    const result = resolveRangedAttack(attacker, defender, sequence(0.99, 0), {
      ...shotOptions, shotManeuver: "piercingShot", shotGrade, shotReflex: 1, damageDelta: -1,
    });
    expect(result).toMatchObject({
      hit: true, attackRoll: 18, st: 7, stWithoutCover: 6, raw: damageBonus,
      warriorShot: { maneuver: "piercingShot", grade: shotGrade, damageBonus },
    });
  });

  it("uses the covered threshold for the piercing margin and spends no damage roll on a tie", () =>
  {
    const defender = makeSnapshot("target", { reflexValue: 4 });
    const options = { ...shotOptions, shotManeuver: "piercingShot", shotGrade: 3, shotReflex: 1 } as const;
    expect(resolveRangedAttack(archer, defender, sequence(0.99, 0), options)).toMatchObject({
      hit: true, attackRoll: 6, st: 5, raw: 2, warriorShot: { damageBonus: 1 },
    });
    const miss = resolveRangedAttack(archer, defender, sequence(0.7), options);
    expect(miss).toMatchObject({ hit: false, attackRoll: 5, st: 5, raw: 0 });
    expect(miss.warriorShot).toBeUndefined();
  });

  it("compares the margin-weighted expected damage with a basic shot", () =>
  {
    const expected = expectedWarriorShotGain(archer, target, bow, {
      distanceST: 4, shotManeuver: "piercingShot", shotGrade: 1,
    });
    expect(expected).toBeCloseTo((1 + 2) / 6);
  });

  it("allows cover to reduce a guaranteed piercing hit and scores the gain in the reaction window", () =>
  {
    const piercing: ManeuverDefinition = {
      ...toManeuverDefinition({
        id: "pierce-II", name: "Przeszywający Strzał", grade: 2, castTime: "Standardowa", cooldown: 5,
        description: "", price: 1, tags: [],
      }),
      warrior: "piercingShot",
    };
    const cover: ManeuverDefinition = {
      ...toManeuverDefinition({
        id: "cover-I", name: "Nagła Zasłona", grade: 1, castTime: "Natychmiastowa", cooldown: 0,
        description: "", price: 1, tags: [],
      }),
      warrior: "suddenCover",
    };
    const shooter = makeSnapshot("A", {
      attackKind: "rangedPhysical", offense: bow, initiativeValue: 30, precisionValue: 6, maneuvers: [piercing],
    });
    const defender = { ...makeSnapshot("B", { reflexValue: 4, maneuvers: [cover] }), usesShield: true };
    const self = createRuntime(defender);
    const opponent = createRuntime(shooter);
    const action = { kind: "maneuver", maneuver: cover } as const;

    expect(canCoverChangeShot(self, opponent, 4)).toBe(false);
    expect(canCoverChangeShot(self, opponent, 4, "piercingShot", 2)).toBe(true);
    const evaluation = reactionEvaluation(self, opponent, {
      kind: "shotReaction", distanceST: 4, shotManeuver: "piercingShot", shotGrade: 2,
    }, [action]);
    expect(evaluation.hit).toBe(1);
    expect(evaluation.score(action, 1, 0, 0, 0)).toBeGreaterThan(0);

    const events = runCombat(shooter, defender, {
      seed: 1, maxRounds: 1, distanceST: 4, policyA: scriptedPolicy([piercing.name]), policyB: valuePolicy,
    }).events;
    expect(events).toContainEqual(expect.objectContaining({ kind: "reaction", maneuverId: cover.id }));
    const shot = events.find(event => event.kind === "rangedAttack");
    expect(shot).toMatchObject({
      hit: true, st: 5, stWithoutCover: 4, warriorShot: { maneuver: "piercingShot", grade: 2 },
    });
  });

  it.each([
    { shotManeuver: "aimedShot", shotGrade: 2, firstFace: 0.55, secondFace: 0.25, raw: 12, extra: { criticalRangeBonus: 2 } },
    { shotManeuver: "criticalArrow", shotGrade: 3, firstFace: 0.99, secondFace: 0.99, raw: 22, extra: { criticalPowerBonus: 3 } },
    { shotManeuver: "seasonedArcher", shotGrade: 4, firstFace: 0.55, secondFace: 0.25, raw: 16, extra: { criticalPowerBonus: 2, criticalRangeBonus: 2 } },
  ] as const)("applies $shotManeuver to all selected weapon dice and keeps ordinary damage dice", test =>
  {
    const offense = {
      ...bow,
      leadingWeapon: { ...bow.leadingWeapon, critical: { power: 2, range: 0 } },
      secondaryWeapon: { ...bow.leadingWeapon, grade: 2, isPhantom: true, critical: { power: 1, range: 0 } },
      damageBonus: { ...bow.damageBonus, grade: 2, amount: 1 },
    };
    const attacker = { ...archer, offenses: [offense] };
    const defender = { ...target, criticalReduction: 3 };
    const { shotManeuver, shotGrade, firstFace, secondFace, raw, extra } = test;
    const random = sequence(0.99, firstFace, secondFace, 0.6);
    const shot = resolveRangedAttack(attacker, defender, random, { ...shotOptions, shotManeuver, shotGrade });
    expect(shot).toMatchObject({
      raw, critical: true, dealt: raw - 3, breakdown: { criticalReduction: 3 },
      warriorShot: { maneuver: shotManeuver, grade: shotGrade, ...extra },
    });
    expect(random).toHaveBeenCalledTimes(4);
    expect(offense.leadingWeapon.critical).toEqual({ power: 2, range: 0 });
    expect(offense.secondaryWeapon.critical).toEqual({ power: 1, range: 0 });
  });

  it("does not restore criticals suppressed by another rule, and honors range zero on a valid critical", () =>
  {
    const options = { ...shotOptions, shotManeuver: "criticalArrow" } as const;
    const shot = resolveRangedAttack(archer, target, sequence(0.99, 0.99), options);
    expect(shot).toMatchObject({ raw: 7, critical: true, warriorShot: { criticalPowerBonus: 1 } });
    const suppressed = resolveRangedAttack(archer, target, sequence(0.99, 0.99), { ...options, suppressCrit: true });
    expect(suppressed).toMatchObject({ raw: 6, critical: false });
    expect(suppressed.warriorShot).not.toHaveProperty("criticalPowerBonus");
  });

  it("exchanges two Precision modifier points for two test die grades on a Scatter Shot", () =>
  {
    const offense = {
      ...bow,
      leadingWeapon: { ...bow.leadingWeapon, grade: 2 },
      damageBonus: { ...bow.damageBonus, grade: 3, amount: 1 },
    };
    const attacker = { ...archer, offenses: [offense], precision: { ...archer.precision, value: 5 } };
    const defender = makeSnapshot("defender", { defense: makeDefense("guard", { immunity: 1 }) });
    const result = resolveRangedAttack(attacker, defender, sequence(0.4, 0.99), { ...shotOptions, shotManeuver: "scatterShot" });
    expect(result).toMatchObject({
      hit: true, attackRoll: 8, raw: 6, breakdown: { immunityDice: 1 },
      shotTest: { precisionBonus: 3, precisionGrade: 5 },
    });
    const estimate = { shotManeuver: "scatterShot", immunity: 1 } as const;
    expect(expectedWarriorShotGain(attacker, defender, offense, { ...estimate, distanceST: 4 })).toBeLessThan(0);
    expect(expectedWarriorShotGain(attacker, defender, offense, { ...estimate, distanceST: 10 })).toBeGreaterThan(0);
  });

  it("uses the Veteran Shot grade before determining the expanded critical window", () =>
  {
    const offense = { ...bow, leadingWeapon: { ...bow.leadingWeapon, critical: { power: 2, range: 0 } } };
    const result = resolveRangedAttack({ ...archer, offenses: [offense] }, target, sequence(0.99, 0.8), {
      ...shotOptions, shotManeuver: "veteranShot",
    });
    expect(result).toMatchObject({
      raw: 9, critical: true, warriorShot: { weaponGradeBonus: 1, criticalRangeBonus: 1 },
    });
  });

  it.each([
    { value: 2, bonus: 3, damageBonus: 3 },
    { value: -5, bonus: 0, damageBonus: -2 },
  ])("halves current Dexterity without the test bonus and rounds signed values down", ({ value, bonus, damageBonus }) =>
  {
    const attacker = makeSnapshot("archer", {
      attackKind: "rangedPhysical",
      offense: bow,
      characteristics: { dexterity: { grade: 10, value, bonus, testBonus: 11 } },
    });
    const buff = createDefaultBuffProfile();
    buff.characteristics.dexterity.value = 2;
    const result = resolveRangedAttack(attacker, target, sequence(0.99, 0.99), {
      ...shotOptions, shotManeuver: "longDraw", attackerBuffs: [buff],
    });
    expect(result).toMatchObject({ raw: 6 + damageBonus, warriorShot: { damageBonus } });
  });

  it.each(["piercingShot", "preciseShot", "excellentShot", "aimedShot", "criticalArrow", "seasonedArcher", "scatterShot", "veteranShot", "longDraw"] satisfies WarriorShot[])(
    "keeps %s off spells and non-shooting profiles",
    shotManeuver =>
    {
      for (const [attackKind, offenseOverride] of [["melee", undefined], ["rangedMagic", undefined], ["rangedPhysical", bow]] as const)
      {
        const result = resolveRangedAttack({ ...archer, attackKind }, target, sequence(0.99, 0.99), {
          ...shotOptions, shotManeuver, offenseOverride,
        });
        expect(result).toMatchObject({ raw: 6, attackRoll: 6 });
        expect(result.shotTest).toBeUndefined();
        expect(result.warriorShot).toBeUndefined();
      }
    },
  );

  it("rejects ranks outside the registered family", () =>
  {
    expect(canUseShotManeuver("piercingShot", 3, 0)).toBe(false);
    expect(canUseShotManeuver("piercingShot", 3, 3)).toBe(true);
    expect(canUseShotManeuver("piercingShot", 3, 4)).toBe(false);
  });
});
