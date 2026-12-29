import type { ManeuverDefinition } from "../effects/ManeuverDefinition";
import type { RandomSource } from "../rng/Rng";
import type { CombatLogBuilder } from "./CombatLog";
import { activeBuffProfiles, effectiveMaxHp, type CombatantRuntime } from "./CombatState";
import { effectiveSkills } from "./buffs";
import { forcedTestOutcome, recordOpponentPerkTrigger } from "./opponentMemory";
import { opposedSkills } from "./opposedSkills";
import { expectedContestValue, prepareTestRoll, resolvePreparedContest } from "./resolveContestedTest";

type BestiaryAttack = "ferocity" | "ambush";

export type BestiaryContestDetails = {
  kind: BestiaryAttack;
  maneuverId: string;
  base: number;
  modifier: number;
  defense: "strength" | "dexterity" | "artifice" | "mind";
  damage: number;
};

const strength = { group: "characteristics", key: "strength" } as const;
const dexterity = { group: "characteristics", key: "dexterity" } as const;
const mind = { group: "characteristics", key: "mind" } as const;
const artifice = { group: "attributes", key: "artifice" } as const;
const reflex = { group: "attributes", key: "reflex" } as const;
const ADRENALINE_TURNS = 5;

export function isBestiaryAttackManeuver(
  maneuver?: ManeuverDefinition,
): maneuver is ManeuverDefinition & { warrior: BestiaryAttack }
{
  return maneuver?.warrior === "ferocity" || maneuver?.warrior === "ambush";
}

function prepareBestiaryContest(
  actor: CombatantRuntime, opponent: CombatantRuntime, kind: BestiaryAttack, grade: number,
)
{
  const attackSkills = opposedSkills(actor, opponent);
  const defenseSkills = opposedSkills(opponent, actor);
  const unpenalizedSkills = effectiveSkills(actor.snapshot.skills, activeBuffProfiles(actor));
  const ferocity = kind === "ferocity";
  const attribute = ferocity ? unpenalizedSkills.characteristics.strength : unpenalizedSkills.attributes.reflex;
  const base = attribute.value + attribute.bonus;
  const modifier = ferocity ? grade - 5 : -1;
  const attack = prepareTestRoll(attackSkills, { pool: [{ anyOf: [ferocity ? strength : reflex] }], modifier });

  const defenseRefs = ferocity ? [strength, dexterity] as const : [artifice, mind] as const;
  const mindTrait = defenseSkills.characteristics.mind;
  const candidates = defenseRefs.map(skill => {
    // Mind uses one die and one test bonus. Only its trait value is tripled.
    const defenseModifier = skill === mind ? 2 * (mindTrait.value + mindTrait.bonus) : 0;
    const roll = prepareTestRoll(defenseSkills, { pool: [{ anyOf: [skill] }], modifier: defenseModifier });
    return { skill, roll };
  });
  const defense = candidates.reduce((best, candidate) =>
    candidate.roll.value + candidate.roll.grade > best.roll.value + best.roll.grade ? candidate : best);
  return { attack, defense, base, modifier, bonus: Math.floor(base / 2) };
}

export function expectedBestiaryAttackBonus(
  actor: CombatantRuntime, opponent: CombatantRuntime, maneuver: ManeuverDefinition,
): number
{
  if (!isBestiaryAttackManeuver(maneuver)) return 0;
  const contest = prepareBestiaryContest(actor, opponent, maneuver.warrior, maneuver.grade);
  return expectedContestValue(contest.attack, contest.defense.roll, margin => margin > 0 ? contest.bonus : 0);
}

/** Call once, after the defender's reaction and before consuming Stalowy Opór. */
export function resolveBestiaryAttackBonus(
  actor: CombatantRuntime, opponent: CombatantRuntime, maneuver: ManeuverDefinition | undefined,
  random: RandomSource, log: CombatLogBuilder,
): number | undefined
{
  if (!isBestiaryAttackManeuver(maneuver)) return;
  const { attack, defense, base, modifier, bonus } = prepareBestiaryContest(actor, opponent, maneuver.warrior, maneuver.grade);
  const result = resolvePreparedContest(attack, defense.roll, random);
  const damage = result.win ? bonus : 0;
  const opponentPerk = recordOpponentPerkTrigger(actor, opponent, [defense.skill], forcedTestOutcome(-result.margin));
  log.push({
    kind: "contestedTest", sourceId: actor.snapshot.id, targetId: opponent.snapshot.id, ...result,
    bestiaryContest: { kind: maneuver.warrior, maneuverId: maneuver.id, base, modifier, defense: defense.skill.key, damage },
    ...(opponentPerk && { opponentPerk }),
  });
  return damage;
}

export function adrenalineBonus(actor: CombatantRuntime): number
{
  const endurance = effectiveSkills(actor.snapshot.skills, activeBuffProfiles(actor)).attributes.fortitude;
  return Math.max(0, endurance.value + endurance.bonus);
}

export function canDeclareAdrenaline(actor: CombatantRuntime): boolean
{
  return actor.adrenaline === undefined && adrenalineBonus(actor) > 0;
}

export function declareAdrenaline(actor: CombatantRuntime, maneuver: ManeuverDefinition, log: CombatLogBuilder): void
{
  if (maneuver.warrior !== "adrenaline" || actor.adrenaline) return;
  const bonus = adrenalineBonus(actor);
  if (bonus <= 0) return;
  const previousHp = actor.currentHp;
  const previousMaxHp = effectiveMaxHp(actor);
  actor.adrenaline = { bonus, ownTurns: ADRENALINE_TURNS, maneuverId: maneuver.id };
  actor.currentHp += bonus;
  if (actor.currentHp > 0) actor.roundsDowned = 0;
  log.push({
    kind: "adrenaline", change: "applied", targetId: actor.snapshot.id,
    ...actor.adrenaline, previousHp, previousMaxHp, remainingHp: actor.currentHp, maxHp: effectiveMaxHp(actor),
  });
}

export function finishAdrenalineTurn(actor: CombatantRuntime, log: CombatLogBuilder): void
{
  const adrenaline = actor.adrenaline;
  if (!adrenaline || --adrenaline.ownTurns > 0) return;
  const previousHp = actor.currentHp;
  const previousMaxHp = effectiveMaxHp(actor);
  actor.adrenaline = undefined;
  const maxHp = effectiveMaxHp(actor);
  actor.currentHp = Math.min(actor.currentHp, maxHp);
  log.push({
    kind: "adrenaline", change: "expired", targetId: actor.snapshot.id,
    ...adrenaline, previousHp, previousMaxHp, remainingHp: actor.currentHp, maxHp,
  });
}
