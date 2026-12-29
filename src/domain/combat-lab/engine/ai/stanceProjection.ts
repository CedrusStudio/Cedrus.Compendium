import { stripCritical } from "@/domain/characters/combat/Offense";
import { isActionForbidden } from "../actionEconomy";
import type { EffectContext } from "../applyEffect";
import { defenseForHit, effectiveOffense } from "../buffs";
import { selectDefaultOffense } from "../CombatantSnapshot";
import { activeBuffProfiles, isStaggered, suppressCriticals, type CombatantRuntime } from "../CombatState";
import { reduceDamage } from "../damage";
import { dissonanceFailureChance } from "../dissonance";
import { leaveAllStances } from "../modeLifecycle";
import { prepareRangedHitTest, rangedCategory, rangedHitChance } from "../resolveRangedAttack";
import { applyImmunity } from "../rollOffense";
import { enterSecondaryStance, flashStances } from "../roundModes";
import { expectedOffenseDamage } from "./expectedDamage";

// Use a representative defense die face without consuming the fight's random stream.
const context: EffectContext = { random: () => 0.5, log: { push() {} } };

function copyStanceRuntime(actor: CombatantRuntime): CombatantRuntime
{
  return {
    ...actor,
    activeStance: actor.activeStance && { ...actor.activeStance },
    secondaryStance: actor.secondaryStance && { ...actor.secondaryStance },
    stanceReentry: actor.stanceReentry && { ...actor.stanceReentry },
    activeBuffs: actor.activeBuffs.map(buff => ({ ...buff })),
    forbiddenActions: actor.forbiddenActions.map(ban => ({ ...ban })),
    forbiddenTags: actor.forbiddenTags.map(ban => ({ ...ban })),
  };
}

export function projectStanceManeuver(
  self: CombatantRuntime, opponent: CombatantRuntime, rule: "flash" | "perfection",
): CombatantRuntime
{
  const projected = copyStanceRuntime(self);
  if (rule === "flash") flashStances(projected, opponent, context);
  else if (projected.snapshot.perfectionStance)
    enterSecondaryStance(projected, opponent, projected.snapshot.perfectionStance, context);
  return projected;
}

function basicAttackProjection(
  attacker: CombatantRuntime, defender: CombatantRuntime, distanceST: number, shotReflex?: number,
)
{
  const base = selectDefaultOffense(attacker.snapshot);
  if (!base || isActionForbidden(attacker, "attack")) return { hit: 0, wound: 0, dealt: 0 };
  const kind = attacker.snapshot.attackKind;
  const attackerBuffs = activeBuffProfiles(attacker, kind);
  const defenderBuffs = activeBuffProfiles(defender);
  const profile = effectiveOffense(base, attackerBuffs);
  const offense = suppressCriticals(attacker) ? stripCritical(profile) : profile;
  const defense = defenseForHit(defender.snapshot, defenderBuffs, isStaggered(defender), false, defender.prone);
  const hit = kind === "melee" ? 1 : rangedHitChance(prepareRangedHitTest(attacker.snapshot, defender.snapshot, {
    distanceST, shotReflex, attackerBuffs, defenderBuffs,
  }));
  const raw = expectedOffenseDamage(applyImmunity(offense, defense?.immunity ?? 0));
  const category = kind === "melee" ? "zwyczajne" : rangedCategory(kind);
  const dealt = reduceDamage(raw, defense, category, { ...defender.defenseSpent });
  return { hit, dealt, wound: Math.max(0, dealt - defender.barrier) };
}

function expectedAttack(attacker: CombatantRuntime, defender: CombatantRuntime, distanceST: number): number
{
  const { hit, dealt } = basicAttackProjection(attacker, defender, distanceST);
  return hit * dealt;
}

export function stanceOffenseGain(
  self: CombatantRuntime, projected: CombatantRuntime, opponent: CombatantRuntime, distanceST: number,
): number
{
  return expectedAttack(projected, opponent, distanceST) - expectedAttack(self, opponent, distanceST);
}

export function expectedStanceManeuverValue(
  self: CombatantRuntime, opponent: CombatantRuntime, rule: "flash" | "perfection",
  includeDefense: boolean, distanceST: number,
): number
{
  const projected = projectStanceManeuver(self, opponent, rule);
  const offense = stanceOffenseGain(self, projected, opponent, distanceST);
  const defense = includeDefense
    ? expectedAttack(opponent, self, distanceST) - expectedAttack(opponent, projected, distanceST)
    : 0;
  return offense + defense;
}

/** Expected change to the exchange after a failed balance test. */
export function expectedDissonanceValue(
  self: CombatantRuntime, opponent: CombatantRuntime, distanceST: number, shotReflex?: number,
): number
{
  if (self.snapshot.attackKind !== "rangedPhysical" || (!opponent.activeStance && !opponent.secondaryStance)) return 0;
  const { hit, wound } = basicAttackProjection(self, opponent, distanceST, shotReflex);
  if (!hit) return 0;
  const projected = copyStanceRuntime(opponent);
  leaveAllStances(projected, context.log, "Strzał Dysonansu I");
  const swing = stanceOffenseGain(projected, opponent, self, distanceST)
    + expectedAttack(self, projected, distanceST) - expectedAttack(self, opponent, distanceST);
  return hit * dissonanceFailureChance(opponent, wound) * swing;
}
