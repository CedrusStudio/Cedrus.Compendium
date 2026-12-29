import { canKeepFighting } from "@/domain/characters/combat/FightingAbility";
import { expectedDie, handleDamageOffenseRolls } from "@/domain/characters/combat/Offense";
import type { DamageType, SaveTestEffect } from "../effects/Effect";
import type { ManeuverDefinition } from "../effects/ManeuverDefinition";
import type { RandomSource } from "../rng/Rng";
import { effectiveSkills } from "./buffs";
import type { BestiarySaveMarker, CombatLogBuilder } from "./CombatLog";
import { activeBuffProfiles, type CombatantRuntime } from "./CombatState";
import { bypassesBarrier, dealDamage } from "./damage";
import { barrierAtImpact, defenseTrace } from "./defenseTrace";
import { prepareTestRoll, resolveSaveTest } from "./resolveContestedTest";

type SaveRule = {
  skill: "willpower" | "fortitude";
  damageType: DamageType;
  damageGrade?: number;
  st: (grade: number) => number;
};

const saveRules: Record<BestiarySaveMarker, SaveRule> = {
  bansheeCry: { skill: "willpower", damageType: "śmiertelne", damageGrade: 2, st: () => 8 },
  foulBreath: { skill: "fortitude", damageType: "nieuchronne", st: grade => 10 + 2 * grade },
};

export function bestiarySaveDamageType(marker: BestiarySaveMarker): DamageType
{
  return saveRules[marker].damageType;
}

function saveTest(rule: SaveRule, grade: number): SaveTestEffect
{
  return {
    type: "save", pool: { pool: [{ anyOf: [{ group: "attributes", key: rule.skill }] }] },
    st: rule.st(grade), onFail: [],
  };
}

export function expectedBestiarySaveDamage(target: CombatantRuntime, marker: BestiarySaveMarker, grade: number): number
{
  const rule = saveRules[marker];
  const test = saveTest(rule, grade);
  const skills = effectiveSkills(target.snapshot.skills, activeBuffProfiles(target));
  const pool = prepareTestRoll(skills, test.pool);
  const faces = pool.grade * 2;
  const requiredFace = test.st - pool.value;
  const failingFaces = Math.max(0, Math.min(faces, Math.ceil(requiredFace) - 1));
  // Sum the shortfalls for failing faces 1 through failingFaces. A tie succeeds.
  const expectedMargin = (failingFaces * requiredFace - failingFaces * (failingFaces + 1) / 2) / faces;
  return expectedMargin * (rule.damageGrade === undefined ? 1 : expectedDie(rule.damageGrade));
}

function applyBestiarySave(
  actor: CombatantRuntime, target: CombatantRuntime, maneuver: ManeuverDefinition,
  marker: BestiarySaveMarker, random: RandomSource, log: CombatLogBuilder,
): void
{
  const rule = saveRules[marker];
  const test = saveTest(rule, maneuver.grade);
  const skills = effectiveSkills(target.snapshot.skills, activeBuffProfiles(target));
  const pool = prepareTestRoll(skills, test.pool);
  const result = resolveSaveTest(skills, test, random);
  const sourceId = actor.snapshot.id;
  const targetId = target.snapshot.id;
  const source = { marker, maneuverId: maneuver.id, maneuverName: maneuver.name };
  log.push({
    kind: "saveTest", sourceId, targetId, ...result,
    bestiarySave: { ...source, skill: rule.skill, grade: pool.grade, value: pool.value },
  });
  if (!result.failed) return;

  const grade = rule.damageGrade;
  const dice = grade === undefined ? undefined
    : handleDamageOffenseRolls({ amount: result.failMargin, grade, bonus: 0, isPhantom: false }, random);
  const amount = dice?.total ?? result.failMargin;
  const barrier = barrierAtImpact(target);
  const remainingHp = dealDamage(target, amount, bypassesBarrier(rule.damageType), sourceId);
  log.push({
    kind: "damage", sourceId, targetId, amount, damageType: rule.damageType, remainingHp,
    defense: defenseTrace(target, target.defenseSpent, barrier, 0),
    bestiarySave: { ...source, ...(dice && grade !== undefined && { damageRolls: { grade, faces: dice.rolls } }) },
  });
}

export function applyBansheeCry(
  actor: CombatantRuntime, target: CombatantRuntime, maneuver: ManeuverDefinition, random: RandomSource, log: CombatLogBuilder,
): void
{
  applyBestiarySave(actor, target, maneuver, "bansheeCry", random, log);
}

/** Call once after the physical hit and its normal damage have resolved. */
export function applyFoulBreath(
  actor: CombatantRuntime, target: CombatantRuntime, maneuver: ManeuverDefinition | undefined,
  random: RandomSource, log: CombatLogBuilder,
): void
{
  if (maneuver?.warrior !== "foulBreath" || !target.alive ||
    !canKeepFighting(target.snapshot, target.currentHp, target.roundsDowned)) return;
  applyBestiarySave(actor, target, maneuver, "foulBreath", random, log);
}
