import { damageDieGradeForMargin, expectedDie } from "@/domain/characters/combat/Offense";
import type { RandomSource } from "../rng/Rng";
import { expectedOffenseDamage } from "./ai/expectedDamage";
import { defenseForHit, effectiveSkills } from "./buffs";
import type { CombatEvent, CombatLogBuilder } from "./CombatLog";
import { activeBuffProfiles, canAct, isStaggered, suppressCriticals, type CombatantRuntime } from "./CombatState";
import { resolveDamageReduction } from "./damage";
import { canUseDuelContest, deflectionPools, duelContestPools, type DuelContestKind } from "./duelContestRules";
import { forcedTestOutcome, recordOpponentPerkTrigger } from "./opponentMemory";
import { opposedSkills } from "./opposedSkills";
import { prepareMeleeOffense } from "./resolveAttack";
import { expectedContestValue, prepareTestRoll, resolvePreparedContest } from "./resolveContestedTest";
import { applyImmunity, prepareDamageDice, type ContestDamageDie } from "./rollOffense";

const LOW_KICK_DIE: ContestDamageDie = { amount: 1, grade: 2, bonus: -1, isPhantom: false };

function prepareDuelPool(skills: ReturnType<typeof opposedSkills>, side: ReturnType<typeof duelContestPools>["attacker"])
{
  const roll = prepareTestRoll(skills, side);
  // Both composite maneuvers roll the Martial Art die, even when the
  // other stat contributing its value has a higher grade.
  return side.useMartialArtDie ? { ...roll, grade: Math.max(1, skills.attributes.martialArt.grade) } : roll;
}

function prepareDuelContest(
  actor: CombatantRuntime, opponent: CombatantRuntime, { attacker, defender }: ReturnType<typeof duelContestPools>,
)
{
  const attack = prepareDuelPool(opposedSkills(actor, opponent), attacker);
  const defenderSkills = opposedSkills(opponent, actor);
  const defenses = defender.map(side => ({ side, roll: prepareDuelPool(defenderSkills, side) }));
  // Compare complete pools and branch modifiers before consuming any RNG.
  const defense = defenses.reduce((best, candidate) =>
    candidate.roll.value + candidate.roll.grade > best.roll.value + best.roll.grade ? candidate : best,
  );
  return { attacker, attack, defense };
}

function phantomGrade(kind: DuelContestKind, grade: number, margin: number): number
{
  if (kind === "rogueAttack") return grade + 1;
  return kind === "fencerDuel" ? damageDieGradeForMargin(margin) : 0;
}

type DuelContestAddition = { damage: number; die?: ContestDamageDie; damageType?: "bezpośrednie" };

function strengthDamage(opponent: CombatantRuntime): number
{
  const { value, bonus } = effectiveSkills(opponent.snapshot.skills, activeBuffProfiles(opponent)).characteristics.strength;
  return value + bonus;
}

function baseArtifice(actor: CombatantRuntime): number
{
  return actor.snapshot.baseArtifice ?? actor.snapshot.skills.attributes.artifice.value;
}

function contestEvent(
  actor: CombatantRuntime, opponent: CombatantRuntime, kind: DuelContestKind | "strikeDeflection",
  { attacker, attack, defense }: ReturnType<typeof prepareDuelContest>,
  result: ReturnType<typeof resolvePreparedContest>, addition: DuelContestAddition,
): Extract<CombatEvent, { kind: "contestedTest" }>
{
  const defenseRefs = defense.side.pool.flatMap(term => term.anyOf);
  const opponentPerk = recordOpponentPerkTrigger(actor, opponent, defenseRefs, forcedTestOutcome(-result.margin));
  const defenderSkills = defenseRefs.map(ref => ref.key);
  return {
    kind: "contestedTest", sourceId: actor.snapshot.id, targetId: opponent.snapshot.id, ...result,
    warriorContest: {
      kind, modifier: attacker.modifier, defenderModifier: defense.side.modifier,
      defense: defenderSkills.at(-1)!, damage: addition.damage,
      attackerPool: { skills: attacker.pool.map(term => term.anyOf[0]!.key), value: attack.value, grade: attack.grade },
      defenderPool: { skills: defenderSkills, value: defense.roll.value, grade: defense.roll.grade },
      ...(addition.die?.isPhantom && { phantomGrade: addition.die.grade }),
      ...(addition.damageType && { damageType: addition.damageType }),
    },
    ...(opponentPerk && { opponentPerk }),
  };
}

export function resolveDeflection(
  reactor: CombatantRuntime, attacker: CombatantRuntime, random: RandomSource, emit: (event: CombatEvent) => void,
): boolean
{
  const contest = prepareDuelContest(reactor, attacker, deflectionPools());
  const result = resolvePreparedContest(contest.attack, contest.defense.roll, random);
  emit(contestEvent(reactor, attacker, "strikeDeflection", contest, result, { damage: 0 }));
  return result.win;
}

export function expectedDeflectionWin(reactor: CombatantRuntime, attacker: CombatantRuntime): number
{
  const contest = prepareDuelContest(reactor, attacker, deflectionPools());
  return expectedContestValue(contest.attack, contest.defense.roll, margin => Number(margin > 0));
}

export function resolveDuelContest(
  actor: CombatantRuntime, opponent: CombatantRuntime, kind: DuelContestKind, grade: number,
  random: RandomSource, log: CombatLogBuilder,
): DuelContestAddition | undefined
{
  if (!canUseDuelContest(actor.snapshot, kind, opponent.snapshot)) return;
  const contest = prepareDuelContest(actor, opponent, duelContestPools(kind, grade));
  const result = resolvePreparedContest(contest.attack, contest.defense.roll, random);
  const addition: DuelContestAddition = { damage: 0 };
  const die = result.win ? phantomGrade(kind, grade, result.margin) : 0;
  if (die) addition.die = { amount: 1, grade: die, bonus: 0, isPhantom: true };
  if (result.win)
  {
    switch (kind)
    {
      case "moneyChanger": addition.damage = result.margin; break;
      case "lowKick": addition.die = LOW_KICK_DIE; break;
      case "killingArt": addition.damage = baseArtifice(actor); break;
      case "rogueGrip": addition.damage = strengthDamage(opponent); break;
      case "guardBreak": addition.damageType = "bezpośrednie"; break;
    }
  }
  log.push(contestEvent(actor, opponent, kind, contest, result, addition));
  return addition;
}

export function expectedDuelContestWin(actor: CombatantRuntime, opponent: CombatantRuntime, kind: DuelContestKind, grade: number): number
{
  if (!canUseDuelContest(actor.snapshot, kind, opponent.snapshot)) return 0;
  const { attack, defense } = prepareDuelContest(actor, opponent, duelContestPools(kind, grade));
  return expectedContestValue(attack, defense.roll, margin => Number(margin > 0));
}

function contestDamageProfile(actor: CombatantRuntime, opponent: CombatantRuntime)
{
  const prepared = prepareMeleeOffense(actor.snapshot, opponent.snapshot, {
    attackerBuffs: activeBuffProfiles(actor, "melee"), attackerStaggered: isStaggered(actor),
    suppressCrit: suppressCriticals(actor), defenderProne: opponent.prone, defenderIncapacitated: !canAct(opponent),
  });
  if (!prepared) return;
  const { offense, unarmed } = prepared;
  const defense = defenseForHit(opponent.snapshot, activeBuffProfiles(opponent, undefined, unarmed),
    isStaggered(opponent), !canAct(opponent), opponent.prone, unarmed);
  return { offense, defense };
}

function expectedGuardBreakGain(actor: CombatantRuntime, opponent: CombatantRuntime): number
{
  const profile = contestDamageProfile(actor, opponent);
  if (!profile) return 0;
  const { offense, defense } = profile;
  const raw = expectedOffenseDamage(applyImmunity(offense, defense?.immunity ?? 0));
  const direct = resolveDamageReduction(raw, defense, "bezpośrednie", { ...opponent.defenseSpent }).dealt;
  const ordinary = resolveDamageReduction(raw, defense, "zwyczajne", { ...opponent.defenseSpent }).dealt;
  return direct - ordinary;
}

function expectedLowKickGain(actor: CombatantRuntime, opponent: CombatantRuntime): number
{
  const profile = contestDamageProfile(actor, opponent);
  if (!profile) return 0;
  const { offense, defense } = profile;
  const immunity = defense?.immunity ?? 0;
  function expectedWithDie(die?: ContestDamageDie)
  {
    const prepared = prepareDamageDice(offense, immunity, actor.rollMods, true, actor.legacyW16, undefined, false, die);
    return expectedOffenseDamage(prepared.offense)
      + prepared.additions.reduce((sum, item) => sum + item.amount * expectedDie(item.grade) + item.bonus, 0)
      + prepared.survivors.reduce((sum, mod) => sum + (mod.modifier === "extraDie" ? expectedDie(Math.max(1, mod.grade ?? 3)) : 0), 0);
  }
  return expectedWithDie(LOW_KICK_DIE) - expectedWithDie();
}

export function expectedDuelContestGain(actor: CombatantRuntime, opponent: CombatantRuntime, kind: DuelContestKind, grade: number): number
{
  if (!canUseDuelContest(actor.snapshot, kind, opponent.snapshot)) return 0;
  const { attack, defense } = prepareDuelContest(actor, opponent, duelContestPools(kind, grade));
  const guardGain = kind === "guardBreak" ? expectedGuardBreakGain(actor, opponent) : 0;
  const kickGain = kind === "lowKick" ? expectedLowKickGain(actor, opponent) : 0;
  return expectedContestValue(attack, defense.roll, margin => {
    if (margin <= 0) return 0;
    const die = phantomGrade(kind, grade, margin);
    if (die) return expectedDie(die);
    switch (kind)
    {
      case "moneyChanger": return margin;
      case "lowKick": return kickGain;
      case "killingArt": return baseArtifice(actor);
      case "rogueGrip": return strengthDamage(opponent);
      case "guardBreak": return guardGain;
      default: return 0;
    }
  });
}
