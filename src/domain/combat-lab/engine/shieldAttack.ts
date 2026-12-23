import { roll } from "@/domain/characters/combat/Offense";
import { defaultDiceGrade } from "@/domain/diceDefaults";
import type { ContestedTestEffect, SkillRef } from "../effects/Effect";
import type { RandomSource } from "../rng/Rng";
import type { CombatLogBuilder } from "./CombatLog";
import type { CombatantRuntime } from "./CombatState";
import { forcedTestOutcome, recordOpponentPerkTrigger } from "./opponentMemory";
import { opposedSkills } from "./opposedSkills";
import { expectedContestValue, prepareTestRoll, resolveContestedTest } from "./resolveContestedTest";

const strength: SkillRef = { group: "characteristics", key: "strength" };
const dexterity: SkillRef = { group: "characteristics", key: "dexterity" };
export const knockdownMargin = 8;

function contest(grade: number)
{
  return {
    type: "contested",
    attacker: { pool: [{ anyOf: [strength] }], modifier: grade - 2 },
    defender: { pool: [{ anyOf: [strength, dexterity] }] },
    onWin: [],
  } satisfies ContestedTestEffect;
}

function bonus(margin: number): number
{
  return margin > 0 ? 1 + margin : 0;
}

export function expectedShieldAttackBonus(actor: CombatantRuntime, opponent: CombatantRuntime, grade: number): number
{
  const test = contest(grade);
  const attack = prepareTestRoll(opposedSkills(actor, opponent), test.attacker);
  const defense = prepareTestRoll(opposedSkills(opponent, actor), test.defender);
  return expectedContestValue(attack, defense, bonus);
}

/** Attach damage to the pending hit. The caller resolves the balance test at the appropriate time. */
export function resolveShieldAttack(
  actor: CombatantRuntime, opponent: CombatantRuntime, grade: number, random: RandomSource, log: CombatLogBuilder,
): { damage: number; knockdownSt?: number }
{
  const selected: SkillRef[] = [];
  const test = contest(grade);
  const result = resolveContestedTest(opposedSkills(actor, opponent), opposedSkills(opponent, actor), test, random, selected);
  const opponentPerk = recordOpponentPerkTrigger(actor, opponent, selected, forcedTestOutcome(-result.margin));
  const damage = bonus(result.margin);
  log.push({
    kind: "contestedTest", sourceId: actor.snapshot.id, targetId: opponent.snapshot.id,
    ...result,
    shieldAttack: { modifier: test.attacker.modifier, defense: selected[0]?.key === "dexterity" ? "dexterity" : "strength", damage },
    ...(opponentPerk && { opponentPerk }),
  });
  return result.margin >= knockdownMargin ? { damage, knockdownSt: result.margin } : { damage };
}

/** A balance test must exceed its difficulty. An untrained defender rolls the default k6. */
export function resolveShieldAttackKnockdown(
  actor: CombatantRuntime, opponent: CombatantRuntime, st: number, random: RandomSource, log: CombatLogBuilder,
): boolean
{
  const fallback = !opponent.snapshot.balance;
  const balance = opponent.snapshot.balance ?? { grade: defaultDiceGrade, bonus: 0 };
  const result = roll(balance.grade, random) + balance.bonus;
  const failed = result <= st;
  log.push({
    kind: "saveTest", sourceId: actor.snapshot.id, targetId: opponent.snapshot.id,
    roll: result, st, failMargin: Math.max(0, st - result), failed, shieldAttack: true,
    ...(fallback && { balanceFallback: true }),
    ...(opponent.snapshot.balanceVariant && { balanceVariantBonus: balance.bonus }),
  });
  return failed;
}
