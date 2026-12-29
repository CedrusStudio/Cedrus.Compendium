/**
 * Resolve a contested test (T2c): two opposed skill-pool rolls. Pure and
 * deterministic (injected rng). Confirmed mechanic (see contested-test plan §7):
 *   - stat contribution = value + bonus + testBonus (getStatisticTotalTestValue);
 *   - a summed pool rolls ONE die k(maxGrade×2) from the highest-rank chosen stat,
 *     plus the sum of all chosen stats' contributions, plus a flat modifier;
 *   - "/" alternatives pick the stat maximising (contribution + grade);
 *   - advantage/disadvantage roll the die twice, keep higher/lower;
 *   - margin = attacker − defender; win when margin > 0 (tie → defender).
 */

import type { Statistic } from "@/domain/characters/statistics/Statistic";
import { getStatisticTotalTestValue } from "@/domain/characters/statistics/Statistic";
import { roll } from "@/domain/characters/combat/Offense";
import type { RandomSource } from "@/domain/combat-lab/rng/Rng";
import type { ContestedTestEffect, SaveTestEffect, PoolTerm, TestSide, SkillRef } from "@/domain/combat-lab/effects/Effect";
import type { CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";

type Skills = CombatantSnapshot["skills"];

const ZERO: Statistic = { grade: 0, value: 0, bonus: 0, testBonus: 0 };

function statOf(skills: Skills, ref: SkillRef): Statistic
{
  const group = skills[ref.group] as unknown as Record<string, Statistic> | undefined;
  return (group && group[ref.key]) || ZERO;
}

/** Alternatives: pick the stat maximising (total test value + grade). */
function pickTerm(skills: Skills, term: PoolTerm, selected?: SkillRef[]): Statistic
{
  let best = ZERO;
  let bestRef: SkillRef | undefined;
  let bestScore = -Infinity;
  for (const ref of term.anyOf)
  {
    const stat = statOf(skills, ref);
    const score = getStatisticTotalTestValue(stat) + stat.grade;
    if (score > bestScore)
    {
      bestScore = score;
      best = stat;
      bestRef = ref;
    }
  }
  if (bestRef) selected?.push(bestRef);
  return best;
}

/** Roll a full test side (die from max chosen grade + summed contributions +
 * modifier, with optional advantage/disadvantage). Exported for save tests. */
export function rollTestSide(skills: Skills, side: TestSide, random: RandomSource): number
{
  return rollSide(prepareTestRoll(skills, side), random);
}

export function prepareTestRoll(skills: Skills, side: TestSide, selected?: SkillRef[])
{
  const chosen = side.pool.map(term => pickTerm(skills, term, selected));
  const value = chosen.reduce((sum, s) => sum + getStatisticTotalTestValue(s), 0) + (side.modifier ?? 0);
  const maxGrade = chosen.reduce((g, s) => Math.max(g, s.grade), 1) + (side.dieGradeDelta ?? 0);
  return { grade: Math.max(1, maxGrade), value, rollMod: side.rollMod };
}

function rollSide({ grade, value, rollMod }: ReturnType<typeof prepareTestRoll>, random: RandomSource): number
{
  const first = roll(grade, random);
  let dieRoll = first;
  if (rollMod === "advantage" || rollMod === "disadvantage")
  {
    const second = roll(grade, random);
    dieRoll = rollMod === "advantage" ? Math.max(first, second) : Math.min(first, second);
  }

  return dieRoll + value;
}

export type ContestedResolution =
{
  attackerResult: number;
  defenderResult: number;
  margin: number;
  win: boolean;
};

/** Expected (mean) result of a side — deterministic pool value + mean die. Used
 * by the AI valuation to estimate win probability without rolling. */
export function expectedSideResult(skills: Skills, side: TestSide): number
{
  const { grade, value } = prepareTestRoll(skills, side);
  return value + (grade * 2 + 1) / 2;
}

/** Estimate a margin-based value over ordinary dice. Use evenly spaced faces on oversized dice. */
export function expectedContestValue(
  attack: Pick<ReturnType<typeof prepareTestRoll>, "grade" | "value">,
  defense: Pick<ReturnType<typeof prepareTestRoll>, "grade" | "value">,
  valueOfMargin: (margin: number) => number,
): number
{
  const attackFaces = 2 * attack.grade;
  const defenseFaces = 2 * defense.grade;
  const attackSamples = Math.min(32, attackFaces);
  const defenseSamples = Math.min(32, defenseFaces);
  let total = 0;
  for (let i = 0; i < attackSamples; i++)
  {
    const attackResult = attack.value + Math.floor((i + 0.5) * attackFaces / attackSamples) + 1;
    for (let j = 0; j < defenseSamples; j++)
    {
      const defenseResult = defense.value + Math.floor((j + 0.5) * defenseFaces / defenseSamples) + 1;
      total += valueOfMargin(attackResult - defenseResult);
    }
  }
  return total / (attackSamples * defenseSamples);
}

export function resolveContestedTest(
  attackerSkills: Skills,
  defenderSkills: Skills,
  effect: ContestedTestEffect,
  random: RandomSource,
  selectedDefenderSkills?: SkillRef[],
): ContestedResolution
{
  // Both participants choose their skills before either sees a die.
  const attack = prepareTestRoll(attackerSkills, effect.attacker);
  const defense = prepareTestRoll(defenderSkills, effect.defender, selectedDefenderSkills);
  return resolvePreparedContest(attack, defense, random);
}

export function resolvePreparedContest(
  attack: ReturnType<typeof prepareTestRoll>,
  defense: ReturnType<typeof prepareTestRoll>,
  random: RandomSource,
): ContestedResolution
{
  const attackerResult = rollSide(attack, random);
  const defenderResult = rollSide(defense, random);
  const margin = attackerResult - defenderResult;
  return { attackerResult, defenderResult, margin, win: margin > 0 };
}

export type SaveResolution = { roll: number; st: number; failMargin: number; failed: boolean };

/** Resolve a save vs a fixed ST. Fails when roll < st; failMargin = st − roll. */
export function resolveSaveTest(
  saverSkills: Skills,
  effect: SaveTestEffect,
  random: RandomSource,
  selectedSkills?: SkillRef[],
): SaveResolution
{
  const roll = rollSide(prepareTestRoll(saverSkills, effect.pool, selectedSkills), random);
  const failMargin = Math.max(0, effect.st - roll);
  return { roll, st: effect.st, failMargin, failed: roll < effect.st };
}
