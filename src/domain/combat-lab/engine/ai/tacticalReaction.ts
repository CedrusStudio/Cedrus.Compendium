import { canKeepFighting } from "@/domain/characters/combat/FightingAbility";
import { canUseCombatAction } from "@/domain/characters/combat/CombatActions";
import { stripCritical } from "@/domain/characters/combat/Offense";
import { actionCost, availableAttack, recordAction, type Action } from "../actionEconomy";
import { selectDefaultOffense } from "../CombatantSnapshot";
import { activeBuffProfiles, isStaggered, suppressCriticals, type CombatantRuntime } from "../CombatState";
import { defenseForHit, effectiveOffense } from "../buffs";
import { bypassesBarrier, reduceDamage } from "../damage";
import { prepareRangedHitTest, rangedCategory, rangedHitChance } from "../resolveRangedAttack";
import { applyRestoredReaction, attackDefenseProfiles } from "../restoredReactions";
import { applyImmunity } from "../rollOffense";
import { isUnarmedAttack } from "../unarmed";
import { activeShotReflex, declareDefense } from "../warriorRuntime";
import { expectedShotBonusOnHit, modifyShotWeapons } from "../warriorShots";
import { flattenEffects } from "../../effects/Effect";
import { canApplyStatEffect } from "../../effects/statBuff";
import { expectedManeuverValue, expectedStatProfile } from "./policyValue";
import { expectedOffenseDamage } from "./expectedDamage";
import { valueScore, type ActionContext } from "./policy";

type ReactionContext = Extract<ActionContext, { kind: "reaction" | "shotReaction" }>;
type ManeuverAction = Extract<Action, { kind: "maneuver" }>;

export const ESSENCE_COST_WEIGHT = 0.2;

export function reactionEvaluation(
  self: CombatantRuntime, opponent: CombatantRuntime, context: ReactionContext, available: Action[],
)
{
  const threat = context.threat;
  const shot = context.kind === "shotReaction";
  const magicAttack = context.kind === "reaction" ? context.magicAttack : undefined;
  const spell = magicAttack?.spell;
  const window = shot ? rangedCategory("rangedPhysical") : context.threat.window === "shot" ? rangedCategory("rangedPhysical") : context.threat.window;
  const incomingUnarmed = !shot && threat?.source === "attack" && isUnarmedAttack(opponent.snapshot);
  const raw = threat?.expectedDamage ?? valueScore(opponent, self, { kind: "ranged" });
  const physicalAttack = shot || (threat?.source === "attack" && opponent.snapshot.attackKind !== "rangedMagic");
  const baseOffense = spell?.offense ?? (physicalAttack || magicAttack ? selectDefaultOffense(opponent.snapshot) : undefined);
  const attackerProfiles = baseOffense || shot ? activeBuffProfiles(opponent, spell ? "rangedMagic" : opponent.snapshot.attackKind) : [];
  const offense = baseOffense && effectiveOffense(baseOffense, attackerProfiles);
  const baseDamage = offense ? expectedOffenseDamage(offense) : 0;
  const ranged = shot ? { distanceST: context.distanceST, shotManeuver: context.shotManeuver, shotGrade: context.shotGrade }
    : magicAttack ? { distanceST: magicAttack.distanceST, offenseOverride: spell?.offense } : undefined;

  function projection(defender: CombatantRuntime, aegisActive = false)
  {
    const profiles = attackDefenseProfiles(defender, aegisActive, incomingUnarmed);
    const defense = defenseForHit(defender.snapshot, profiles, isStaggered(defender), false, defender.prone, incomingUnarmed);
    const test = ranged ? prepareRangedHitTest(opponent.snapshot, defender.snapshot, {
      ...ranged,
      shotReflex: activeShotReflex(defender), defenderBuffs: profiles,
      attackerBuffs: attackerProfiles,
    }) : undefined;
    const hit = test ? rangedHitChance(test) : 1;
    const shotOffense = offense && test?.warriorShot ? modifyShotWeapons(offense, test.modifiers) : undefined;
    const pools = shotOffense && suppressCriticals(opponent) ? stripCritical(shotOffense) : shotOffense ?? offense;
    const poolDamage = pools ? expectedOffenseDamage(pools) : 0;
    const removed = pools && defense?.immunity ? poolDamage - expectedOffenseDamage(applyImmunity(pools, defense.immunity)) : 0;
    const damageBonus = test ? expectedShotBonusOnHit(test, opponent.snapshot, attackerProfiles, hit) : 0;
    const dealt = reduceDamage(Math.max(0, raw + (poolDamage - baseDamage) + damageBonus - removed), defense, window, { ...defender.defenseSpent });
    const wound = Math.max(0, dealt - (bypassesBarrier(window) ? 0 : defender.barrier));
    const stopsFighting = !canKeepFighting(defender.snapshot, defender.currentHp - wound, defender.roundsDowned);
    // The threat marks possible control, without revealing whether it will trigger.
    const turnLoss = stopsFighting ? hit : threat?.controlRisk ? hit * 0.5 : 0;
    return { hit, dealt, wound, turnLoss };
  }

  const before = projection(self, context.aegisActive);
  const later = threat?.possibleFollowUp ?? 0;
  const nextAttack = availableAttack(self);
  const turnValue = nextAttack ? Math.max(2, valueScore(self, opponent, nextAttack)) : 3;
  const turnRisk = before.turnLoss;
  const healthWeight = 1 + Math.max(0, 1 - self.currentHp / Math.max(1, self.snapshot.maxHp));

  return {
    hit: before.hit,
    later,
    turnRisk,
    score(action: ManeuverAction, defenseWeight: number, attackWeight: number, controlWeight: number, reserveWeight: number)
    {
      const { maneuver } = action;
      const projected = { ...self, activeBuffs: [...self.activeBuffs], actions: [...self.actions], resources: { ...self.resources } };
      recordAction(projected, action);
      declareDefense(projected, maneuver, incomingUnarmed);
      let extra = 0;
      let control = 0;
      for (const effect of maneuver.effects)
      {
        if (effect.type === "stat" && effect.mode === "self" && canApplyStatEffect(effect, self.snapshot.usesShield))
        {
          projected.activeBuffs.push({ profile: expectedStatProfile(effect, self), remaining: Math.max(1, effect.duration) });
        }
        else
        {
          const value = expectedManeuverValue(self, opponent, [effect]);
          if (flattenEffects([effect]).some(e => e.type === "control" ||
            (e.type === "status" && (e.status === "stun" || e.status === "stagger")))) control += value;
          else extra += value;
        }
      }
      const restored = applyRestoredReaction(projected, maneuver.warrior);
      const after = projection(projected, context.aegisActive || !!restored.devilAegis);
      const prevented = before.hit * (before.wound + 0.25 * (before.dealt - before.wound))
        - after.hit * (after.wound + 0.25 * (after.dealt - after.wound));
      const savedTurn = turnRisk - after.turnLoss;
      const guardDebt = (projected.guardPenalty ?? 0) - (self.guardPenalty ?? 0)
        + (projected.boxerPenalty ?? 0) - (self.boxerPenalty ?? 0);
      const attackCost = nextAttack && !availableAttack(projected) ? turnValue : guardDebt * 0.4;
      const sameSlot = !canUseCombatAction(actionCost(self, action), projected.actions);
      const otherResponse = available.some(option => option.kind === "maneuver" && option !== action &&
        canUseCombatAction(actionCost(self, option), projected.actions));
      const availableLater = later * (1 - 0.85 * turnRisk);
      const reserve = sameSlot && !otherResponse ? reserveWeight * availableLater / (Math.max(1, raw) + later) : 0;
      // The reserve surcharge grows with the later threat. It is discounted when
      // passing now could take the defender out before that opportunity exists.
      return defenseWeight * (prevented * healthWeight + savedTurn * turnValue + extra) + controlWeight * control
        - attackWeight * attackCost - reserve - ESSENCE_COST_WEIGHT * (self.resources.essence - projected.resources.essence);
    },
  };
}
