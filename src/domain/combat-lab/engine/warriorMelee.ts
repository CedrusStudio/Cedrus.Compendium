import { calculateCriticalDamage, expectedDie, type WeaponOffense } from "@/domain/characters/combat/Offense";
import type { ContestedTestEffect, SkillRef } from "../effects/Effect";
import type { RandomSource } from "../rng/Rng";
import { expectedDamageSpec, expectedOffenseDamage } from "./ai/expectedDamage";
import { defenseForHit, effectiveOffense } from "./buffs";
import type { CombatLogBuilder } from "./CombatLog";
import { activeBuffProfiles, canAct, isStaggered, suppressCriticals, type CombatantRuntime } from "./CombatState";
import { forcedTestOutcome, recordOpponentPerkTrigger } from "./opponentMemory";
import { opposedSkills } from "./opposedSkills";
import { prepareMeleeOffense } from "./resolveAttack";
import { expectedContestValue, prepareTestRoll, resolveContestedTest } from "./resolveContestedTest";
import { prepareDamageDice } from "./rollOffense";
import { extraWeapon } from "./warriorTactics";
import {
  prepareWarriorMeleeOffense, warriorMeleeProfile,
  type MeleeContestKind, type WarriorMeleeKind, type WarriorMeleeModifier,
} from "./warriorMeleeOffense";

export { isWarriorMelee } from "./warriorMeleeOffense";

const strength = { group: "characteristics", key: "strength" } as const;
const dexterity = { group: "characteristics", key: "dexterity" } as const;
const artifice = { group: "attributes", key: "artifice" } as const;
const martialArt = { group: "attributes", key: "martialArt" } as const;

const testRules = {
  heavyBlow: { attack: strength, defense: [strength, artifice], attackRankOffset: 2, defenseModifier: -2 },
  shatter: { attack: strength, defense: [strength, dexterity], attackRankOffset: 3, defenseModifier: 0 },
  barrage: { attack: martialArt, defense: [martialArt, artifice, strength], attackRankOffset: 3, defenseModifier: 0 },
  furiousCharge: { attack: strength, defense: [dexterity, strength], attackRankOffset: 2, defenseModifier: 0 },
} satisfies Record<MeleeContestKind, { attack: SkillRef; defense: SkillRef[]; attackRankOffset: number; defenseModifier: number }>;

function contest(kind: MeleeContestKind, grade: number)
{
  const { attack, defense, attackRankOffset, defenseModifier } = testRules[kind];
  return {
    type: "contested",
    attacker: { pool: [{ anyOf: [attack] }], modifier: grade - attackRankOffset },
    defender: { pool: [{ anyOf: defense }], modifier: defenseModifier },
    onWin: [],
  } satisfies ContestedTestEffect;
}

function damageBonus(kind: MeleeContestKind, margin: number): number
{
  if (margin <= 0) return 0;
  if (kind === "heavyBlow") return 3 * Math.floor(margin / 2);
  return kind === "shatter" ? margin : 0;
}

type MeleeAddition = { damage: number; modifier?: WarriorMeleeModifier };

export function canUseWarriorMelee(actor: CombatantRuntime, kind: WarriorMeleeKind): boolean
{
  const profile = warriorMeleeProfile(actor.snapshot, kind);
  if (!profile) return false;
  if (kind === "shatter" || kind === "heavyBlow") return true;
  return !!extraWeapon(effectiveOffense(profile, activeBuffProfiles(actor, "melee")));
}

/** A winning dice contest changes the same pending hit as the damage contests. */
export function resolveWarriorMelee(
  actor: CombatantRuntime, opponent: CombatantRuntime, kind: WarriorMeleeKind, grade: number,
  random: RandomSource, log: CombatLogBuilder,
): MeleeAddition
{
  if (!canUseWarriorMelee(actor, kind)) return { damage: 0 };
  if (kind === "professionalStrike" || kind === "splitStrike") return { damage: 0, modifier: { kind, grade } };
  const test = contest(kind, grade);
  const selected: SkillRef[] = [];
  const result = resolveContestedTest(opposedSkills(actor, opponent), opposedSkills(opponent, actor), test, random, selected);
  const opponentPerk = recordOpponentPerkTrigger(actor, opponent, selected, forcedTestOutcome(-result.margin));
  const damage = damageBonus(kind, result.margin);
  const defense = test.defender.pool[0]!.anyOf.find(ref => ref.key === selected[0]?.key) ?? test.defender.pool[0]!.anyOf[0]!;
  log.push({
    kind: "contestedTest", sourceId: actor.snapshot.id, targetId: opponent.snapshot.id, ...result,
    warriorContest: {
      kind, modifier: test.attacker.modifier, defense: defense.key, damage,
      ...(test.defender.modifier && { defenderModifier: test.defender.modifier }),
    },
    ...(opponentPerk && { opponentPerk }),
  });
  if (result.win && (kind === "barrage" || kind === "furiousCharge")) return { damage, modifier: { kind } };
  return { damage };
}

/** Removed minimum of independent same-grade weapon faces, with its normal critical. */
function expectedLowestWeaponDamage(weapon: WeaponOffense): number
{
  const faces = weapon.grade * 2;
  let mean = weapon.bonus;
  for (let face = 1; face <= faces; face++)
  {
    const probability = ((faces - face + 1) / faces) ** weapon.amount - ((faces - face) / faces) ** weapon.amount;
    mean += probability * (face + calculateCriticalDamage(weapon, face));
  }
  return mean;
}

function expectedPreparedDamage({ offense, additions, survivors }: ReturnType<typeof prepareDamageDice>): number
{
  let total = expectedOffenseDamage(offense);
  for (const addition of additions) total += expectedDamageSpec(addition);
  for (const mod of survivors)
    if (mod.modifier === "extraDie") total += expectedDie(Math.max(1, mod.grade ?? 3));
  return total;
}

function expectedDiceGain(actor: CombatantRuntime, opponent: CombatantRuntime, modifier: WarriorMeleeModifier): number
{
  const attackerBuffs = activeBuffProfiles(actor, "melee");
  const modifiers = {
    attackerBuffs, attackerStaggered: isStaggered(actor), defenderProne: opponent.prone,
    defenderIncapacitated: !canAct(opponent), suppressCrit: suppressCriticals(actor),
  };
  const prepared = prepareMeleeOffense(actor.snapshot, opponent.snapshot, modifiers);
  if (!prepared) return 0;
  const { offense, unarmed } = prepared;
  const defense = defenseForHit(
    opponent.snapshot, activeBuffProfiles(opponent, undefined, unarmed), isStaggered(opponent), !canAct(opponent), opponent.prone, unarmed,
  );
  const immunity = defense?.immunity ?? 0;
  const current = prepareDamageDice(offense, immunity, actor.rollMods, true, actor.legacyW16);
  const changed = prepareWarriorMeleeOffense(offense, modifier);
  const effective = prepareDamageDice(changed.offense, immunity, actor.rollMods, true, actor.legacyW16);
  const discarded = changed.discardLowestWeapon && effective.offense[changed.discardLowestWeapon];
  const discardedDamage = discarded && discarded.amount > 0 ? expectedLowestWeaponDamage(discarded) : 0;
  return expectedPreparedDamage(effective) - discardedDamage - expectedPreparedDamage(current);
}

/** Score the gain of one blow, weighting the dice rules by the test's win probability. */
export function expectedWarriorMeleeValue(
  actor: CombatantRuntime, opponent: CombatantRuntime, kind: WarriorMeleeKind, grade: number,
): number
{
  if (!canUseWarriorMelee(actor, kind)) return 0;
  if (kind === "professionalStrike" || kind === "splitStrike") return expectedDiceGain(actor, opponent, { kind, grade });
  const test = contest(kind, grade);
  const attack = prepareTestRoll(opposedSkills(actor, opponent), test.attacker);
  const defense = prepareTestRoll(opposedSkills(opponent, actor), test.defender);
  if (kind === "heavyBlow" || kind === "shatter")
    return expectedContestValue(attack, defense, margin => damageBonus(kind, margin));
  const gain = expectedDiceGain(actor, opponent, { kind });
  return gain * expectedContestValue(attack, defense, margin => Number(margin > 0));
}
