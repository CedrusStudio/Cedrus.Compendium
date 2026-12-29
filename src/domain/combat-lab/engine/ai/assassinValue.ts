import { type Offense } from "@/domain/characters/combat/Offense";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { assassinAttackModifiers } from "../assassinDice";
import { activeBuffProfiles, canAct, isStaggered, suppressCriticals, type CombatantRuntime } from "../CombatState";
import { selectDefaultOffense } from "../CombatantSnapshot";
import { defenseForHit, effectiveOffense } from "../buffs";
import { expectedDuelContestWin } from "../duelContests";
import { opposedSkills } from "../opposedSkills";
import { prepareDamageDice } from "../rollOffense";
import { prepareRangedHitTest, rangedHitChance } from "../resolveRangedAttack";
import { isUnarmedAttack } from "../unarmed";
import { projectMeleeOffense } from "./bestiaryValue";
import { expectedPreparedDamage } from "./expectedDamage";

/** Use the same critical eligibility for maneuver selection and reaction forecasts. */
export function expectedAssassinModifiers(
  actor: CombatantRuntime, opponent: CombatantRuntime, maneuver: ManeuverDefinition | undefined,
)
{
  if (!maneuver || isStaggered(actor)) return;
  const marker = maneuver.warrior;
  if (suppressCriticals(actor) && (marker === "deadlyPrecision" || marker === "throatCut" || marker === "allIn")) return;
  const artifice = marker === "deadlyPrecision" ? opposedSkills(actor, opponent).attributes.artifice : undefined;
  return assassinAttackModifiers(maneuver, actor.snapshot.assassinDice, artifice && artifice.value + artifice.bonus);
}

/** Compare the same offense with and without the declaration, before the opponent reacts. */
export function expectedAssassinHitDelta(
  actor: CombatantRuntime, opponent: CombatantRuntime, maneuver: ManeuverDefinition, offense: Offense,
  preDefense = false,
): number
{
  const melee = actor.snapshot.attackKind === "melee";
  const unarmed = isUnarmedAttack(actor.snapshot);
  const defense = defenseForHit(opponent.snapshot, activeBuffProfiles(opponent, undefined, unarmed),
    isStaggered(opponent), !canAct(opponent), opponent.prone, unarmed);
  const modifiers = expectedAssassinModifiers(actor, opponent, maneuver);
  if (!modifiers) return 0;
  const immunity = preDefense ? 0 : defense?.immunity ?? 0;
  const criticalReduction = preDefense ? 0 : opponent.snapshot.criticalReduction;
  const args = [offense, immunity, actor.rollMods, melee, actor.legacyW16] as const;
  const original = prepareDamageDice(...args);
  const variant = prepareDamageDice(...args, undefined, false, undefined, undefined, modifiers);
  const delta = expectedPreparedDamage(variant, criticalReduction) - expectedPreparedDamage(original, criticalReduction);
  if (maneuver.warrior === "deadlyPrecision") return delta * expectedDuelContestWin(actor, opponent, "deadlyPrecision", maneuver.grade);
  return delta;
}

export function expectedAssassinGain(
  actor: CombatantRuntime, opponent: CombatantRuntime, maneuver: ManeuverDefinition, distanceST: number, shotReflex?: number,
): number
{
  if (actor.snapshot.attackKind === "melee")
  {
    const offense = projectMeleeOffense(actor, opponent);
    return offense ? expectedAssassinHitDelta(actor, opponent, maneuver, offense) : 0;
  }
  const base = selectDefaultOffense(actor.snapshot);
  if (!base || actor.snapshot.attackKind !== "rangedPhysical") return 0;
  const attackerBuffs = activeBuffProfiles(actor, "rangedPhysical");
  const test = prepareRangedHitTest(actor.snapshot, opponent.snapshot, {
    distanceST, attackerBuffs, defenderBuffs: activeBuffProfiles(opponent),
    shotReflex,
  });
  return rangedHitChance(test) * expectedAssassinHitDelta(actor, opponent, maneuver, effectiveOffense(base, attackerBuffs));
}
