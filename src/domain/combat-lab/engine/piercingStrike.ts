import type { ContestedTestEffect, SkillRef } from "../effects/Effect";
import type { RandomSource } from "../rng/Rng";
import type { CombatLogBuilder } from "./CombatLog";
import { activeBuffProfiles, type CombatantRuntime } from "./CombatState";
import { effectiveSkills } from "./buffs";
import { opponentPerkTrigger } from "./opponentMemory";
import { prepareTestRoll, resolveContestedTest } from "./resolveContestedTest";

const fencing: SkillRef = { group: "attributes", key: "fencing" };
const artifice: SkillRef = { group: "attributes", key: "artifice" };

function contest(grade: number): ContestedTestEffect
{
  return {
    type: "contested",
    attacker: { pool: [{ anyOf: [fencing] }], modifier: grade - 1 },
    defender: { pool: [{ anyOf: grade === 1 ? [fencing] : [fencing, artifice] }] },
    onWin: [],
  };
}

function skills(actor: CombatantRuntime)
{
  return effectiveSkills(actor.snapshot.skills, activeBuffProfiles(actor));
}

function bonus(margin: number): number
{
  return Math.max(0, Math.floor(margin / 2));
}

/** Average across both dice without using combat randomness. Bound work for oversized custom dice. */
export function expectedPiercingBonus(actor: CombatantRuntime, opponent: CombatantRuntime, grade: number): number
{
  const test = contest(grade);
  const a = prepareTestRoll(skills(actor), test.attacker);
  const b = prepareTestRoll(skills(opponent), test.defender);
  const samplesA = Math.min(32, 2 * a.grade);
  const samplesB = Math.min(32, 2 * b.grade);
  let total = 0;
  for (let i = 0; i < samplesA; i++)
  {
    const attack = a.value + Math.floor((i + 0.5) * 2 * a.grade / samplesA);
    for (let j = 0; j < samplesB; j++)
    {
      const defense = b.value + Math.floor((j + 0.5) * 2 * b.grade / samplesB);
      total += bonus(attack - defense);
    }
  }
  return total / (samplesA * samplesB);
}

/** Only the pending blow receives the bonus. The test itself never deals damage. */
export function resolvePiercingStrike(
  actor: CombatantRuntime, opponent: CombatantRuntime, grade: number, random: RandomSource, log: CombatLogBuilder,
): number
{
  const selected: SkillRef[] = [];
  const test = contest(grade);
  const result = resolveContestedTest(skills(actor), skills(opponent), test, random, selected);
  const opponentPerk = opponentPerkTrigger(actor, opponent, selected, result.win);
  const damage = bonus(result.margin);
  log.push({
    kind: "contestedTest", sourceId: actor.snapshot.id, targetId: opponent.snapshot.id,
    ...result,
    piercing: { modifier: grade - 1, defense: selected[0]?.key === "artifice" ? "artifice" : "fencing", damage },
    ...(opponentPerk && { opponentPerk }),
  });
  return damage;
}
