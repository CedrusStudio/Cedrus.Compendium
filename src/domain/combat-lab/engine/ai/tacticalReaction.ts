import { applyGloveGuard } from "../bestiaryRounds";
import { expectedBestiarySaveDamage } from "../bestiarySaves";
import { canUseCombatAction } from "@/domain/characters/combat/CombatActions";
import { actionCost, availableAttack, recordAction, type Action } from "../actionEconomy";
import { effectiveMaxHp, type CombatantRuntime } from "../CombatState";
import { applyRestoredReaction } from "../restoredReactions";
import { declareDefense } from "../warriorRuntime";
import { DISTANCE_ST } from "../resolveRangedAttack";
import { flattenEffects } from "../../effects/Effect";
import { canApplyStatEffect } from "../../effects/statBuff";
import { expectedManeuverValue, expectedStatProfile } from "./policyValue";
import { valueScore } from "./policy";
import { reactionProjection, type ReactionContext } from "./reactionProjection";
import { flashOffenseGain, projectStanceManeuver } from "./stanceProjection";

type ManeuverAction = Extract<Action, { kind: "maneuver" }>;

export const ESSENCE_COST_WEIGHT = 0.2;

export function reactionEvaluation(
  self: CombatantRuntime, opponent: CombatantRuntime, context: ReactionContext, available: Action[],
)
{
  const threat = context.threat;
  const raw = threat?.expectedDamage ?? valueScore(opponent, self, { kind: "ranged" });
  const { projection, incomingUnarmed, diceDefenseGain } = reactionProjection(self, opponent, context, raw);
  const before = projection(self, context.aegisActive);
  const later = threat?.possibleFollowUp ?? 0;
  const nextAttack = availableAttack(self);
  const turnValue = nextAttack ? Math.max(2, valueScore(self, opponent, nextAttack)) : 3;
  const turnRisk = before.turnLoss;
  const healthWeight = 1 + Math.max(0, 1 - self.currentHp / Math.max(1, effectiveMaxHp(self)));

  return {
    hit: before.hit,
    later,
    turnRisk,
    score(action: ManeuverAction, defenseWeight: number, attackWeight: number, controlWeight: number, reserveWeight: number)
    {
      const { maneuver } = action;
      const modes = maneuver.warrior === "flash" ? projectStanceManeuver(self, opponent, "flash") : self;
      const projected = { ...modes, activeBuffs: [...modes.activeBuffs], actions: [...self.actions], resources: { ...self.resources } };
      recordAction(projected, action);
      declareDefense(projected, maneuver, incomingUnarmed);
      if (maneuver.warrior === "gloveGuard") applyGloveGuard(projected);
      // These reactions change the incoming dice, not the defender's permanent profile.
      // Score only a possible hit, without inspecting its future rolls.
      let extra = maneuver.warrior === "strikeDeflection" || maneuver.warrior === "antiZeal" ||
        maneuver.warrior === "sixthSense" || maneuver.warrior === "falseFeint"
        ? diceDefenseGain(maneuver, before) : 0;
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
      const after = projection(projected, context.aegisActive || !!restored.devilAegis, maneuver.warrior === "antiCleave");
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
      const counter = maneuver.warrior === "bansheeCry" ? expectedBestiarySaveDamage(opponent, "bansheeCry", maneuver.grade) : 0;
      const flash = maneuver.warrior === "flash"
        ? Math.max(0, flashOffenseGain(self, projected, opponent, context.distanceST ?? DISTANCE_ST.normalny))
        : 0;
      return attackWeight * (counter + flash) + defenseWeight * (prevented * healthWeight + savedTurn * turnValue + extra) + controlWeight * control
        - attackWeight * attackCost - reserve - ESSENCE_COST_WEIGHT * (self.resources.essence - projected.resources.essence);
    },
  };
}
