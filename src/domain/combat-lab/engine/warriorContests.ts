import type { ContestedTestEffect, SkillRef } from "../effects/Effect";
import type { RandomSource } from "../rng/Rng";
import type { CombatLogBuilder } from "./CombatLog";
import { activeBuffProfiles, type CombatantRuntime } from "./CombatState";
import { effectiveSkills } from "./buffs";
import { forcedTestOutcome, recordOpponentPerkTrigger } from "./opponentMemory";
import { expectedContestValue, prepareTestRoll, resolveContestedTest } from "./resolveContestedTest";
import { isUnarmedAttack } from "./unarmed";
import type { MeleeContestKind } from "./warriorMeleeOffense";
import type { DuelContestKind, DuelContestSkill } from "./duelContestRules";
import type { FalseFeintRoll } from "./warriorTricks";

export type WarriorContestKind = "relentlessBlows" | "feint" | "trickKick";

type ContestPoolReceipt = { skills: DuelContestSkill[]; value: number; grade: number };

export type WarriorContestDetails =
{
  kind: WarriorContestKind | MeleeContestKind | DuelContestKind | "strikeDeflection";
  modifier: number;
  defenderModifier?: number;
  defense: DuelContestSkill;
  damage: number;
  duration?: number;
  attackerPool?: ContestPoolReceipt;
  defenderPool?: ContestPoolReceipt;
  phantomGrade?: number;
  damageType?: "bezpośrednie";
  rank?: number;
  criticalPowerOverride?: number;
  falseFeint?: FalseFeintRoll;
};

const martialArt: SkillRef = { group: "attributes", key: "martialArt" };
const artifice: SkillRef = { group: "attributes", key: "artifice" };
const fencing: SkillRef = { group: "attributes", key: "fencing" };

function contest(kind: WarriorContestKind, grade: number)
{
  const unarmed = kind === "relentlessBlows";
  const test = {
    type: "contested",
    attacker: { pool: [{ anyOf: [unarmed ? martialArt : artifice] }], modifier: kind === "feint" ? 2 * grade - 1 : 0 },
    defender: { pool: [{ anyOf: unarmed ? [martialArt] : [fencing, artifice] }] },
    onWin: [],
  } satisfies ContestedTestEffect;
  return { test, duration: unarmed ? grade + 1 : undefined };
}

function skills(actor: CombatantRuntime)
{
  return effectiveSkills(actor.snapshot.skills, activeBuffProfiles(actor));
}

export function cunningValue(actor: CombatantRuntime): number
{
  const { value, bonus } = skills(actor).attributes.artifice;
  return Math.max(0, value + bonus);
}

function contestDamage(kind: WarriorContestKind, margin: number): number
{
  if (margin <= 0) return 0;
  if (kind === "feint") return margin;
  return kind === "trickKick" ? 2 : 1;
}

export function canUseRelentlessBlows(actor: CombatantRuntime, opponent: CombatantRuntime): boolean
{
  return isUnarmedAttack(actor.snapshot) && isUnarmedAttack(opponent.snapshot);
}

function relentlessRounds(actor: CombatantRuntime, opponent: CombatantRuntime): number
{
  const effect = actor.relentlessBlows;
  return effect?.targetId === opponent.snapshot.id ? effect.remaining : 0;
}

export function relentlessBlowsBonus(actor: CombatantRuntime, opponent: CombatantRuntime): number
{
  return relentlessRounds(actor, opponent) > 0 && canUseRelentlessBlows(actor, opponent) ? 1 : 0;
}

/** Called at the next round's start so the application round counts in full. */
export function tickRelentlessBlows(actor: CombatantRuntime): void
{
  if (actor.relentlessBlows && --actor.relentlessBlows.remaining <= 0)
    actor.relentlessBlows = undefined;
}

export function expectedWarriorContestValue(
  actor: CombatantRuntime, opponent: CombatantRuntime, kind: WarriorContestKind, grade: number,
): number
{
  if (kind === "relentlessBlows" && !canUseRelentlessBlows(actor, opponent)) return 0;
  const { test, duration } = contest(kind, grade);
  const a = prepareTestRoll(skills(actor), test.attacker);
  const b = prepareTestRoll(skills(opponent), test.defender);
  const rounds = duration === undefined ? 1 : Math.max(0, duration - relentlessRounds(actor, opponent));
  return rounds * expectedContestValue(a, b, margin => contestDamage(kind, margin));
}

/** Attach the contest to the pending hit. The caller reads any ongoing bonus separately. */
export function resolveWarriorContest(
  actor: CombatantRuntime, opponent: CombatantRuntime, kind: WarriorContestKind, grade: number,
  random: RandomSource, log: CombatLogBuilder,
): number
{
  if (kind === "relentlessBlows" && !canUseRelentlessBlows(actor, opponent)) return 0;

  const selected: SkillRef[] = [];
  const { test, duration } = contest(kind, grade);
  const result = resolveContestedTest(skills(actor), skills(opponent), test, random, selected);
  const damage = contestDamage(kind, result.margin);
  const defense = kind === "relentlessBlows" ? "martialArt" : selected[0]?.key === "artifice" ? "artifice" : "fencing";
  const opponentPerk = recordOpponentPerkTrigger(actor, opponent, selected, forcedTestOutcome(-result.margin));
  const appliedDuration = duration !== undefined && result.win
    ? Math.max(duration, relentlessRounds(actor, opponent)) : undefined;
  if (appliedDuration !== undefined)
    actor.relentlessBlows = { targetId: opponent.snapshot.id, remaining: appliedDuration };

  log.push({
    kind: "contestedTest", sourceId: actor.snapshot.id, targetId: opponent.snapshot.id,
    ...result,
    warriorContest: {
      kind, modifier: test.attacker.modifier, defense, damage,
      ...(appliedDuration !== undefined && { duration: appliedDuration }),
    },
    ...(opponentPerk && { opponentPerk }),
  });
  return kind === "relentlessBlows" ? 0 : damage;
}
