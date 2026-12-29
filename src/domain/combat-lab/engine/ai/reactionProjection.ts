import { applyGloveGuard } from "../bestiaryRounds";
import { prepareChessSwap } from "../chessSwap";
import { meleeProfileForSwap } from "./bestiaryValue";
import { antiCleaveReduction, impaleDamage, selectDevilDamageDie, withDevilDamageDie } from "../bestiaryDamage";
import { canKeepFighting } from "@/domain/characters/combat/FightingAbility";
import { stripCritical } from "@/domain/characters/combat/Offense";
import { selectDefaultOffense } from "../CombatantSnapshot";
import { activeBuffProfiles, isStaggered, suppressCriticals, type CombatantRuntime } from "../CombatState";
import { defenseForHit, effectiveOffense } from "../buffs";
import { bypassesBarrier, reduceDamage } from "../damage";
import { prepareRangedHitTest, rangedCategory, rangedHitChance } from "../resolveRangedAttack";
import { attackDefenseProfiles } from "../restoredReactions";
import { applyImmunity } from "../rollOffense";
import { isUnarmedAttack } from "../unarmed";
import { activeShotReflex } from "../warriorRuntime";
import { expectedShotBonusOnHit, modifyShotWeapons } from "../warriorShots";
import { expectedOffenseDamage } from "./expectedDamage";
import type { ActionContext } from "./policy";

export type ReactionContext = Extract<ActionContext, { kind: "reaction" | "shotReaction" }>;

/** Compare defenses against the same declared threat, without using dice or spending defense. */
export function reactionProjection(
  self: CombatantRuntime, opponent: CombatantRuntime, context: ReactionContext, raw: number,
)
{
  const threat = context.threat;
  const shot = context.kind === "shotReaction";
  const magicAttack = context.kind === "reaction" ? context.magicAttack : undefined;
  const spell = magicAttack?.spell;
  const window = shot ? rangedCategory("rangedPhysical") : context.threat.window === "shot" ? rangedCategory("rangedPhysical") : context.threat.window;
  const incomingUnarmed = !shot && threat?.source === "attack" && isUnarmedAttack(opponent.snapshot);
  const physicalAttack = shot || (threat?.source === "attack" && opponent.snapshot.attackKind !== "rangedMagic");
  const baseOffense = spell?.offense ?? (physicalAttack || magicAttack ? selectDefaultOffense(opponent.snapshot) : undefined);
  const attackerProfiles = baseOffense || shot ? activeBuffProfiles(opponent, spell ? "rangedMagic" : opponent.snapshot.attackKind) : [];
  const profile = baseOffense && effectiveOffense(baseOffense, attackerProfiles);
  const addedDie = profile && threat?.devilPunishment && selectDevilDamageDie(profile, opponent.snapshot.devilPool);
  const swapped = threat?.chessSwap && meleeProfileForSwap(opponent, self);
  const offense = swapped ? prepareChessSwap(swapped).offense
    : profile && addedDie ? withDevilDamageDie(profile, addedDie) : profile;
  const baseDamage = offense ? expectedOffenseDamage(offense) : 0;
  const ranged = shot ? { distanceST: context.distanceST, shotManeuver: context.shotManeuver, shotGrade: context.shotGrade }
    : magicAttack ? { distanceST: magicAttack.distanceST, offenseOverride: spell?.offense } : undefined;

  function projection(defender: CombatantRuntime, aegisActive = false, antiCleave = false)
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
    const pending = Math.max(0, raw + (poolDamage - baseDamage) + damageBonus - removed);
    const reduced = reduceDamage((antiCleave || context.antiCleaveActive) ? pending - antiCleaveReduction(pending) : pending, defense, window, { ...defender.defenseSpent });
    const barrier = bypassesBarrier(window) ? 0 : defender.barrier;
    // A hit can cause a second loss without repeating the weapon defense.
    const extra = threat?.impale ? impaleDamage(reduced - barrier) : threat?.expectedBreath ?? 0;
    const dealt = reduced + extra;
    const wound = Math.max(0, dealt - barrier);
    const stopsFighting = !canKeepFighting(defender.snapshot, defender.currentHp - wound, defender.roundsDowned);
    // The threat marks possible control, without revealing whether it will trigger.
    const turnLoss = stopsFighting ? hit : threat?.controlRisk ? hit * 0.5 : 0;
    return { hit, dealt, wound, turnLoss };
  }

  return { projection, incomingUnarmed };
}

export function expectedBestiaryDefenseGain(
  self: CombatantRuntime, opponent: CombatantRuntime, context: ReactionContext, rule: "antiCleave" | "gloveGuard",
): number
{
  if (!context.threat) return 0;
  const { projection } = reactionProjection(self, opponent, context, context.threat.expectedDamage);
  const before = projection(self, context.aegisActive);
  const projected = rule === "gloveGuard" ? { ...self, activeBuffs: [...self.activeBuffs] } : self;
  if (rule === "gloveGuard") applyGloveGuard(projected);
  const after = projection(projected, context.aegisActive, rule === "antiCleave");
  return before.hit * (before.dealt - after.dealt);
}
