import { applyGloveGuard } from "../bestiaryRounds";
import { prepareChessSwap } from "../chessSwap";
import { projectMeleeOffense } from "./bestiaryValue";
import { antiCleaveReduction, impaleDamage, selectDevilDamageDie, withDevilDamageDie } from "../bestiaryDamage";
import { canKeepFighting } from "@/domain/characters/combat/FightingAbility";
import { applyStaggerToOffense, stripCritical } from "@/domain/characters/combat/Offense";
import { countOffenseDice } from "../duelDefense";
import { reactionDefenseApplies } from "../actionEconomy";
import { expectedDuelContestGain, expectedDeflectionWin, LOW_KICK_DIE } from "../duelContests";
import { isAdvancedShot, SENSIBLE_SHOT_MARGIN, sensibleWeaponPlacement } from "../advancedShots";
import { selectDefaultOffense } from "../CombatantSnapshot";
import { activeBuffProfiles, isStaggered, suppressCriticals, type CombatantRuntime } from "../CombatState";
import { defenseForHit, effectiveOffense } from "../buffs";
import { bypassesBarrier, reduceDamage } from "../damage";
import { prepareRangedHitTest, rangedCategory, rangedHitChance } from "../resolveRangedAttack";
import { attackDefenseProfiles } from "../restoredReactions";
import { applyImmunity, prepareDamageDice } from "../rollOffense";
import { isUnarmedAttack } from "../unarmed";
import { activeShotReflex } from "../warriorRuntime";
import { expectedShotBonusOnHit, modifyShotWeapons } from "../warriorShots";
import { expectedOffenseDamage, expectedPreparedDamage } from "./expectedDamage";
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
  const swapped = threat?.chessSwap && projectMeleeOffense(opponent, self);
  const offense = swapped ? prepareChessSwap(swapped).offense
    : profile && addedDie ? withDevilDamageDie(profile, addedDie) : profile;
  const assassinProfile = threat?.assassinDice && (shot ? profile : projectMeleeOffense(opponent, self));
  // The declared estimate is pre-immunity. Removing a die can also create a phantom die.
  function assassinDamage(immunity: number)
  {
    if (!assassinProfile) return 0;
    const args = [assassinProfile, immunity, opponent.rollMods, !shot, opponent.legacyW16] as const;
    const modified = expectedPreparedDamage(prepareDamageDice(...args, undefined, false, undefined, undefined, threat?.assassinDice));
    if (threat?.precisionChance === undefined) return modified;
    const ordinary = expectedPreparedDamage(prepareDamageDice(...args));
    return ordinary + threat.precisionChance * (modified - ordinary);
  }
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
    const pools = shotOffense && isAdvancedShot(test?.shotManeuver) && isStaggered(opponent)
      ? applyStaggerToOffense(shotOffense)
      : shotOffense && suppressCriticals(opponent) ? stripCritical(shotOffense) : shotOffense ?? offense;
    const poolDamage = pools ? expectedOffenseDamage(pools) : 0;
    const surviving = pools && (isAdvancedShot(test?.shotManeuver)
      ? prepareDamageDice(pools, defense?.immunity ?? 0, opponent.rollMods, false, opponent.legacyW16).offense
      : applyImmunity(pools, defense?.immunity ?? 0));
    const removed = assassinProfile ? assassinDamage(0) - assassinDamage(defense?.immunity ?? 0)
      : surviving ? poolDamage - expectedOffenseDamage(surviving) : 0;
    const damageBonus = test ? expectedShotBonusOnHit(test, opponent.snapshot, attackerProfiles, hit, surviving) : 0;
    const pending = Math.max(0, raw + (poolDamage - baseDamage) + damageBonus - removed);
    const incoming = (antiCleave || context.antiCleaveActive) ? pending - antiCleaveReduction(pending) : pending;
    const reduced = reduceDamage(incoming, defense, window, { ...defender.defenseSpent });
    const barrier = bypassesBarrier(window) ? 0 : defender.barrier;
    // A hit can cause a second loss without repeating the weapon defense.
    const extra = threat?.impale ? impaleDamage(reduced - barrier) : threat?.expectedBreath ?? 0;
    function consequences(dealt: number)
    {
      const wound = Math.max(0, dealt - barrier);
      const stopsFighting = !canKeepFighting(defender.snapshot, defender.currentHp - wound, defender.roundsDowned);
      return { wound, stopsFighting };
    }
    const ordinary = reduced + extra;
    const base = consequences(ordinary);
    const directChance = threat?.directDamageChance ?? 0;
    const direct = directChance ? reduceDamage(incoming, defense, "bezpośrednie", { ...defender.defenseSpent }) : 0;
    const directImpact = directChance ? consequences(direct) : undefined;
    const dealt = (1 - directChance) * ordinary + directChance * direct;
    const wound = (1 - directChance) * base.wound + directChance * (directImpact?.wound ?? 0);
    const stopChance = (1 - directChance) * Number(base.stopsFighting) + directChance * Number(directImpact?.stopsFighting ?? false);
    // The threat marks possible control, without revealing whether it will trigger.
    const turnLoss = hit * (stopChance + (1 - stopChance) * (threat?.controlRisk ? 0.5 : 0));
    return { hit, dealt, wound, turnLoss };
  }

  // Forecast surviving dice only. Never read or consume a future die face.
  function diceDefenseGain(maneuver: import("../../effects/ManeuverDefinition").ManeuverDefinition, before: ReturnType<typeof projection>)
  {
    if (maneuver.warrior === "falseFeint")
    {
      const capacity = expectedDuelContestGain(self, opponent, "falseFeint", maneuver.grade);
      const immediate = reactionDefenseApplies(maneuver, window) ? before.hit * Math.min(before.dealt, capacity) : 0;
      const later = Math.min(capacity - immediate, threat?.possibleFollowUp ?? 0);
      return immediate + later * (1 - before.turnLoss);
    }
    if (!before.hit || !before.dealt || !physicalAttack || !profile) return 0;
    const profiles = attackDefenseProfiles(self, context.aegisActive, incomingUnarmed);
    const test = shot && ranged ? prepareRangedHitTest(opponent.snapshot, self.snapshot, {
      ...ranged, shotReflex: activeShotReflex(self), defenderBuffs: profiles, attackerBuffs: attackerProfiles,
    }) : undefined;
    const bow = test && modifyShotWeapons(profile, test.modifiers);
    const ready = bow
      ? isStaggered(opponent) ? applyStaggerToOffense(bow) : suppressCriticals(opponent) ? stripCritical(bow) : bow
      : swapped || projectMeleeOffense(opponent, self, threat?.knightlyMove);
    if (!ready) return 0;
    const immunity = defenseForHit(self.snapshot, profiles, isStaggered(self), false, self.prone, incomingUnarmed)?.immunity ?? 0;
    const prepare = (deflect: boolean, kick = false, sixthSense = false) => prepareDamageDice(
      ready, immunity, opponent.rollMods, !shot, opponent.legacyW16, addedDie || undefined, threat?.chessSwap,
      kick ? LOW_KICK_DIE : undefined, deflect ? { preferred: opponent.snapshot.deflectedWeapon } : undefined,
      sixthSense ? { ...threat?.assassinDice, sixthSense: { pool: opponent.snapshot.assassinDice?.sixthSensePool } } : threat?.assassinDice,
    );
    const initial = prepare(false);
    if (maneuver.warrior === "sixthSense")
    {
      const after = prepare(false, false, true);
      const lost = expectedPreparedDamage(initial) - expectedPreparedDamage(after);
      return before.hit * Math.min(before.dealt, Math.max(0, lost));
    }
    if (maneuver.warrior === "strikeDeflection")
    {
      const damage = (pool: typeof initial) => expectedPreparedDamage(pool)
        + (test ? expectedShotBonusOnHit(test, opponent.snapshot, attackerProfiles, before.hit, pool.offense) : 0);
      const lost = damage(initial) - damage(prepare(true));
      return before.hit * expectedDeflectionWin(self, opponent) * Math.min(before.dealt, Math.max(0, lost));
    }
    const dice = (pool: typeof initial) => countOffenseDice(pool.offense)
      + (pool.assassinRolls?.weakPointDice ?? 0)
      + pool.survivors.filter(mod => mod.modifier === "extraDie").length
      + pool.additions.reduce((sum, die) => sum + die.amount, 0)
      + (pool.chessSwap?.additions.reduce((sum, die) => sum + die.amount, 0) ?? 0);
    const count = dice(initial);
    if (!test || !isAdvancedShot(test.shotManeuver))
    {
      // Only a won contest adds a die. The ordinary kick die still competes for immunity.
      const contest = threat?.contestDie;
      const bonus = contest ? contest.chance * (contest.lowKick ? dice(prepare(false, true)) - count : 1) : 0;
      return before.hit * Math.min(before.dealt, count + bonus);
    }
    const placed = test.shotManeuver === "sensibleShot" && sensibleWeaponPlacement(initial.offense);
    const chanceAtMargin = (margin: number) => {
      const faces = Math.max(1, test.precisionGrade * 2);
      const minimum = Math.ceil(test.st + margin - test.precisionBonus);
      return Math.max(0, Math.min(faces, faces - minimum + 1)) / faces;
    };
    const total = test.chosenDie ? before.hit * (count + 1)
      : test.shotManeuver === "masterShot" ? before.hit * count + chanceAtMargin(1)
      : before.hit * count - (placed ? chanceAtMargin(SENSIBLE_SHOT_MARGIN) : 0);
    return Math.max(0, Math.min(before.hit * before.dealt, total));
  }

  return { projection, incomingUnarmed, diceDefenseGain };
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
