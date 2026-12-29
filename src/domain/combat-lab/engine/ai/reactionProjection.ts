import { applyGloveGuard } from "../bestiaryRounds";
import { prepareChessSwap } from "../chessSwap";
import { projectMeleeOffense } from "./bestiaryValue";
import { antiCleaveReduction, impaleDamage, selectDevilDamageDie, withDevilDamageDie } from "../bestiaryDamage";
import { canKeepFighting } from "@/domain/characters/combat/FightingAbility";
import { applyStaggerToOffense, stripCritical } from "@/domain/characters/combat/Offense";
import { countOffenseDice } from "../duelDefense";
import { expectedDuelContestGain, expectedDeflectionWin, LOW_KICK_DIE } from "../duelContests";
import { isAdvancedShot, SENSIBLE_SHOT_MARGIN, sensibleWeaponPlacement } from "../advancedShots";
import { selectDefaultOffense } from "../CombatantSnapshot";
import { activeBuffProfiles, isStaggered, suppressCriticals, type CombatantRuntime } from "../CombatState";
import { defenseForHit, effectiveOffense } from "../buffs";
import { bypassesBarrier, reduceDamage, type RoundDefense } from "../damage";
import { prepareRangedHitTest, rangedCategory, rangedHitChance } from "../resolveRangedAttack";
import { attackDefenseProfiles } from "../restoredReactions";
import { applyImmunity, prepareDamageDice } from "../rollOffense";
import type { AssassinAttackModifiers } from "../assassinDice";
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

  function averageAssassinOutcomes(evaluate: (modifiers: AssassinAttackModifiers | undefined) => number)
  {
    const chance = threat?.precisionChance;
    if (chance === 0) return evaluate(undefined);
    const applied = evaluate(threat?.assassinDice);
    if (chance === undefined || chance === 1) return applied;
    return applied * chance + evaluate(undefined) * (1 - chance);
  }

  // The declared estimate is pre-immunity. Removing a die can also create a phantom die.
  function assassinDamage(immunity: number, criticalReduction = 0)
  {
    if (!assassinProfile) return 0;
    const args = [assassinProfile, immunity, opponent.rollMods, !shot, opponent.legacyW16] as const;
    return averageAssassinOutcomes(modifiers =>
      expectedPreparedDamage(prepareDamageDice(...args, undefined, false, undefined, undefined, modifiers), criticalReduction));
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
    const removed = assassinProfile ? assassinDamage(0) - assassinDamage(defense?.immunity ?? 0, defender.snapshot.criticalReduction)
      : surviving ? poolDamage - expectedOffenseDamage(surviving) : 0;
    const damageBonus = test ? expectedShotBonusOnHit(test, opponent.snapshot, attackerProfiles, hit, surviving) : 0;
    const pending = Math.max(0, raw + (poolDamage - baseDamage) + damageBonus - removed);
    const incoming = (antiCleave || context.antiCleaveActive) ? pending - antiCleaveReduction(pending) : pending;
    const ordinaryDefense = { ...defender.defenseSpent };
    const reduced = reduceDamage(incoming, defense, window, ordinaryDefense);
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
    const directDefense = directChance ? { ...defender.defenseSpent } : undefined;
    const direct = directDefense ? reduceDamage(incoming, defense, "bezpośrednie", directDefense) : 0;
    const directImpact = directChance ? consequences(direct) : undefined;
    const dealt = (1 - directChance) * ordinary + directChance * direct;
    const wound = (1 - directChance) * base.wound + directChance * (directImpact?.wound ?? 0);
    const stopChance = (1 - directChance) * Number(base.stopsFighting) + directChance * Number(directImpact?.stopsFighting ?? false);
    // The threat marks possible control, without revealing whether it will trigger.
    const turnLoss = hit * (stopChance + (1 - stopChance) * (threat?.controlRisk ? 0.5 : 0));
    return { hit, dealt, wound, turnLoss, ordinaryDefense, directDefense };
  }

  function expectedFalseFeintGain(maneuver: import("../../effects/ManeuverDefinition").ManeuverDefinition, before: ReturnType<typeof projection>)
  {
    const capacity = expectedDuelContestGain(self, opponent, "falseFeint", maneuver.grade);
    if (!capacity) return 0;
    const defenseSpent = { ...self.defenseSpent, temporaryUnique: (self.defenseSpent.temporaryUnique ?? 0) + capacity };
    const after = projection({ ...self, defenseSpent }, context.aegisActive);
    const immediate = before.hit * (before.dealt - after.dealt);
    const followUp = threat?.possibleFollowUp ?? 0;
    if (!followUp) return immediate;

    const attackKind = opponent.snapshot.attackKind;
    const nextCategory = attackKind === "melee" ? "zwyczajne" : rangedCategory(attackKind);
    const defense = defenseForHit(self.snapshot, activeBuffProfiles(self, undefined, incomingUnarmed),
      isStaggered(self), false, self.prone, incomingUnarmed);
    function savedLater(previous: RoundDefense, granted: RoundDefense)
    {
      return reduceDamage(followUp, defense, nextCategory, { ...previous })
        - reduceDamage(followUp, defense, nextCategory, { ...granted });
    }
    const afterMiss = savedLater(self.defenseSpent, defenseSpent);
    const directChance = threat?.directDamageChance ?? 0;
    const ordinary = savedLater(before.ordinaryDefense, after.ordinaryDefense);
    const direct = before.directDefense && after.directDefense ? savedLater(before.directDefense, after.directDefense) : 0;
    const afterHit = ordinary * (1 - directChance) + direct * directChance;
    const later = (1 - before.hit) * afterMiss + before.hit * afterHit;
    return immediate + later * (1 - after.turnLoss);
  }

  // Forecast each possible defense without reading or consuming a future die face.
  function diceDefenseGain(maneuver: import("../../effects/ManeuverDefinition").ManeuverDefinition, before: ReturnType<typeof projection>)
  {
    if (maneuver.warrior === "falseFeint") return expectedFalseFeintGain(maneuver, before);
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
    const prepare = (deflect: boolean, kick = false, modifiers?: AssassinAttackModifiers) => prepareDamageDice(
      ready, immunity, opponent.rollMods, !shot, opponent.legacyW16, addedDie || undefined, threat?.chessSwap,
      kick ? LOW_KICK_DIE : undefined, deflect ? { preferred: opponent.snapshot.deflectedWeapon } : undefined,
      modifiers,
    );
    if (maneuver.warrior === "sixthSense")
    {
      const sixthSense = { pool: opponent.snapshot.assassinDice?.sixthSensePool };
      const cap = self.snapshot.criticalReduction;
      const lost = averageAssassinOutcomes(modifiers => expectedPreparedDamage(prepare(false, false, modifiers), cap)
        - expectedPreparedDamage(prepare(false, false, { ...modifiers, sixthSense }), cap));
      return before.hit * Math.min(before.dealt, Math.max(0, lost));
    }
    if (maneuver.warrior === "strikeDeflection")
    {
      const cap = threat?.assassinDice ? self.snapshot.criticalReduction : undefined;
      const damage = (pool: ReturnType<typeof prepare>) => expectedPreparedDamage(pool, cap)
        + (test ? expectedShotBonusOnHit(test, opponent.snapshot, attackerProfiles, before.hit, pool.offense) : 0);
      const lost = averageAssassinOutcomes(modifiers => damage(prepare(false, false, modifiers)) - damage(prepare(true, false, modifiers)));
      return before.hit * expectedDeflectionWin(self, opponent) * Math.min(before.dealt, Math.max(0, lost));
    }
    const initial = prepare(false, false, threat?.assassinDice);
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
