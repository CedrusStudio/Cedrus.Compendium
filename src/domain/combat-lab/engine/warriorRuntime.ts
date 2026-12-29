import type { ManeuverDefinition } from "../effects/ManeuverDefinition";
import type { ActionPolicy } from "./ai/policy";
import type { CombatLogBuilder } from "./CombatLog";
import type { CombatantRuntime } from "./CombatState";
import { bestiaryValue } from "./ai/bestiaryValue";
import { isBestiaryRule } from "./bestiaryRules";
import { VAMPIRE_BARRIER_POINTS } from "./restoredRules";
import { withSnakeMove } from "./snakeMove";
import { WING_SPREAD_RESISTANCE } from "./wingSpread";
import { attributeAddition, changeRoundDefense, isAttributeBlow, powerParryValue } from "./attributeBlows";
import { expectedWarriorShotGain, isWarriorShot } from "./warriorShots";
import { expectedWarriorMeleeValue, isWarriorMelee } from "./warriorMelee";
import { isDuelContest } from "./duelContestRules";
import { isAssassinAttack } from "./assassinDice";
import { expectedAssassinGain } from "./ai/assassinValue";
import { expectedDeflectionWin, expectedDuelContestGain } from "./duelContests";
import { activeBuffProfiles, isStaggered, suppressCriticals } from "./CombatState";
import { isUnarmedAttack } from "./unarmed";
import { selectDefaultOffense } from "./CombatantSnapshot";
import { availableRerolls, recordAction, type Action } from "./actionEconomy";
import { defenseForHit, effectiveOffense, effectiveSkills } from "./buffs";
import { deflectWeapon, countOffenseDice } from "./duelDefense";
import { applyStaggerToOffense, stripCritical } from "@/domain/characters/combat/Offense";
import { applyImmunity } from "./rollOffense";
import { expectedEchoGain, type PreciseStrikeRank, type WarriorDiceDetails, type WarriorDiceModifiers } from "./warriorDice";
import { expectedShieldAttackBonus } from "./shieldAttack";
import { expectedTacticGain, STEEL_PROTECTION_COST, tailBlock } from "./warriorTactics";
import { expectedWarriorContestValue, cunningValue } from "./warriorContests";
import { expectedPiercingBonus } from "./piercingStrike";
import { statEffectToProfile } from "../effects/statBuff";
import { DISTANCE_ST, prepareRangedHitTest, rangedHitChance } from "./resolveRangedAttack";
import { expectedOffenseDamage } from "./ai/expectedDamage";
import { estimatedInstinctiveAttackGain, estimatedSureBlowGain } from "./sureBlow";
import { declareElusiveness, elusivenessValue } from "./elusiveness";

type ManeuverAction = Extract<Action, { kind: "maneuver" }>;

export function prepareStrike(
  actor: CombatantRuntime, opponent: CombatantRuntime, policy: ActionPolicy, supplement?: ManeuverDefinition, contestBonus = 0,
)
{
  const rerolls = actor.snapshot.maneuvers.some(m => m.warrior === "preciseStrike")
    ? availableRerolls(actor) : [];
  let reroll: ManeuverAction | undefined;
  let consulted = false;
  function chooseReroll(damageEligible: boolean): PreciseStrikeRank | undefined
  {
    if (consulted) return;
    const eligible = rerolls.filter(action => action.maneuver.grade !== 1 || damageEligible);
    if (!eligible.length) return;
    consulted = true;
    const pick = policy.chooseAction(actor, opponent, [{ kind: "pass" }, ...eligible]);
    if (pick.kind !== "maneuver" || !eligible.some(a => a.maneuver === pick.maneuver)) return;
    const rank = pick.maneuver.grade;
    if (rank === 1 || rank === 2 || rank === 3 || rank === 4)
    {
      reroll = pick;
      return rank;
    }
  }

  const revenge = supplement?.warrior === "revenge" ? supplement.grade : 0;
  const guardPenalty = actor.guardPenalty ?? 0;
  const dice: WarriorDiceModifiers = {};
  if (supplement?.warrior === "echo") dice.echo = true;
  if (supplement?.warrior === "zeal") dice.zeal = true;
  if (supplement?.warrior === "sureBlow" && actor.snapshot.attackKind === "melee") dice.sureBlow = true;
  if (supplement?.warrior === "instinctiveAttack" && actor.snapshot.attackKind !== "rangedMagic") dice.instinctiveAttack = supplement.grade;
  if (rerolls.length) dice.preciseStrike = chooseReroll;
  const warriorDice = dice.zeal || dice.echo || dice.preciseStrike || dice.sureBlow || dice.instinctiveAttack ? dice : undefined;
  const boxerPenalty = actor.boxerPenalty ?? 0;
  if (!guardPenalty && !boxerPenalty && !revenge && !contestBonus && !warriorDice) return;
  return { selectedReroll: () => reroll, revenge, guardPenalty, boxerPenalty,
    modifiers: { warriorDice, damageDelta: revenge + contestBonus - guardPenalty - boxerPenalty } };
}

/** A policy can authorize a reroll. The actual choice to reroll is made after seeing the faces. */
export function finishStrike(
  strike: ReturnType<typeof prepareStrike>, actor: CombatantRuntime, opponent: CombatantRuntime,
  dice: WarriorDiceDetails | undefined, hit: boolean, log: CombatLogBuilder,
)
{
  if (!strike) return dice?.discardedWeapon ? { warriorDice: dice } : {};
  const selected = strike.selectedReroll();
  if (selected && dice?.preciseStrike)
  {
    const { maneuver } = selected;
    recordAction(actor, selected);
    log.push({
      kind: "maneuver", actorId: actor.snapshot.id, targetId: opponent.snapshot.id,
      maneuverId: maneuver.id, maneuverName: maneuver.name, castTime: maneuver.castTime, cooldown: maneuver.cooldown,
    });
  }
  if (strike.guardPenalty) actor.guardPenalty = undefined;
  if (strike.boxerPenalty) actor.boxerPenalty = undefined;
  return {
    ...(dice && { warriorDice: dice }),
    ...(hit && strike.revenge && { revenge: strike.revenge }),
    ...(strike.guardPenalty && { guardPenalty: strike.guardPenalty }),
    ...(strike.boxerPenalty && { boxerPenalty: strike.boxerPenalty }),
  };
}

/** A pre-reaction estimate. The resolved attack uses the surviving dice after the response. */
export function warriorScore(
  self: CombatantRuntime, opponent: CombatantRuntime, maneuver: ManeuverDefinition, includeDefense: boolean,
  distanceST: number = DISTANCE_ST.normalny,
): number
{
  if (isBestiaryRule(maneuver.warrior))
    return bestiaryValue(self, opponent, maneuver, includeDefense, distanceST, activeShotReflex(opponent));
  if (isAttributeBlow(maneuver.warrior))
  {
    const { damage, reduction } = attributeAddition(self, maneuver.warrior);
    return damage + (includeDefense ? reduction : 0);
  }
  if (maneuver.warrior === "vampireBarrier") return includeDefense ? VAMPIRE_BARRIER_POINTS : 0;
  if (maneuver.warrior === "wingSpread") return includeDefense ? WING_SPREAD_RESISTANCE : 0;
  if (maneuver.warrior === "powerParry") return includeDefense ? powerParryValue(self) : 0;
  if (maneuver.warrior === "awareness" || maneuver.warrior === "devilAegis") return includeDefense ? expectedTacticGain(self, opponent, "awareness") : 0;
  if (maneuver.warrior === "elusiveness") return includeDefense ? elusivenessValue(self) : 0;
  if (isWarriorMelee(maneuver.warrior)) return expectedWarriorMeleeValue(self, opponent, maneuver.warrior, maneuver.grade);
  if (isAssassinAttack(maneuver.warrior)) return expectedAssassinGain(self, opponent, maneuver, distanceST, activeShotReflex(opponent));
  if (maneuver.warrior === "falseFeint")
    return includeDefense ? expectedDuelContestGain(self, opponent, "falseFeint", maneuver.grade) : 0;
  if (isDuelContest(maneuver.warrior)) return expectedDuelContestGain(self, opponent, maneuver.warrior, maneuver.grade, distanceST, activeShotReflex(opponent));
  if (maneuver.warrior === "cunningMove") return includeDefense ? cunningValue(self) : 0;
  if (maneuver.warrior === "relentlessBlows" || maneuver.warrior === "feint" || maneuver.warrior === "trickKick")
    return expectedWarriorContestValue(self, opponent, maneuver.warrior, maneuver.grade);
  if (maneuver.warrior === "steelClad") return includeDefense ? expectedTacticGain(self, opponent, "steelClad") : 0;
  if (maneuver.warrior === "boxerGuard") return includeDefense && !self.boxerPenalty ? guardValue(self, true) : 0;
  if (maneuver.warrior === "shieldAttack") return expectedShieldAttackBonus(self, opponent, maneuver.grade);
  if (maneuver.warrior === "knightlyMove") return expectedTacticGain(self, opponent, "knightlyMove");
  if (maneuver.warrior === "tailTuck") return includeDefense ? tailBlock(maneuver.grade) : 0;
  if (maneuver.warrior === "suddenCover") return includeDefense ? maneuver.grade : 0;
  if (maneuver.warrior === "nimbleFeint") return includeDefense ? maneuver.grade : 0;
  if (maneuver.warrior === "survivalInstinct") return includeDefense ? dodgeValue(self) : 0;
  if (maneuver.warrior === "strikeDeflection" || maneuver.warrior === "antiZeal")
  {
    const base = selectDefaultOffense(opponent.snapshot);
    if (!base || !includeDefense) return 0;
    const current = effectiveOffense(base, activeBuffProfiles(opponent));
    const offense = isStaggered(opponent) ? applyStaggerToOffense(current) : suppressCriticals(opponent) ? stripCritical(current) : current;
    const immunity = defenseForHit(self.snapshot, activeBuffProfiles(self), false)?.immunity ?? 0;
    const remaining = applyImmunity(offense, immunity);
    if (maneuver.warrior === "antiZeal") return countOffenseDice(remaining);
    const after = deflectWeapon(offense, opponent.snapshot.deflectedWeapon);
    const gain = expectedOffenseDamage(remaining) - expectedOffenseDamage(applyImmunity(after.offense, immunity));
    return expectedDeflectionWin(self, opponent) * Math.max(0, gain);
  }
  if (maneuver.warrior === "secretGuard") return includeDefense ? parryValue(self, isUnarmedAttack(opponent.snapshot)) : 0;
  if (maneuver.warrior === "sweepingStrike") return 0;
  if (maneuver.warrior === "guard") return includeDefense && !self.guardPenalty ? guardValue(self) : 0;
  if (maneuver.warrior === "piercingStrike") return expectedPiercingBonus(self, opponent, maneuver.grade);
  if (maneuver.warrior === "revenge") return maneuver.grade;
  if (maneuver.warrior === "preciseStrike") return maneuver.grade;
  if (maneuver.warrior === "sureBlow") return estimatedSureBlowGain(self, opponent) ?? 0;
  if (maneuver.warrior === "instinctiveAttack")
  {
    const gain = estimatedInstinctiveAttackGain(self, opponent, maneuver.grade) ?? 0;
    if (self.snapshot.attackKind !== "rangedPhysical") return gain;
    const test = prepareRangedHitTest(self.snapshot, opponent.snapshot, {
      distanceST, shotReflex: activeShotReflex(opponent),
      attackerBuffs: activeBuffProfiles(self, "rangedPhysical"), defenderBuffs: activeBuffProfiles(opponent),
    });
    return gain * rangedHitChance(test);
  }
  const base = selectDefaultOffense(self.snapshot);
  if (!base) return 0;
  const attackerBuffs = activeBuffProfiles(self, self.snapshot.attackKind);
  const defenderBuffs = activeBuffProfiles(opponent);
  const current = effectiveOffense(base, attackerBuffs);
  const guard = defenseForHit(opponent.snapshot, defenderBuffs, isStaggered(opponent));
  if (isWarriorShot(maneuver.warrior))
    return expectedWarriorShotGain(self.snapshot, opponent.snapshot, current, {
      distanceST, shotReflex: activeShotReflex(opponent), attackerBuffs, defenderBuffs,
      shotManeuver: maneuver.warrior, shotGrade: maneuver.grade, immunity: guard?.immunity,
      attackerStaggered: isStaggered(self), suppressCrit: suppressCriticals(self),
      damageDelta: -(self.guardPenalty ?? 0) - (self.boxerPenalty ?? 0),
      rollMods: self.rollMods, legacyW16: self.legacyW16,
    });
  const pools = applyImmunity(current, guard?.immunity ?? 0);
  if (maneuver.warrior === "snakeMove")
  {
    if (suppressCriticals(self) || isStaggered(self)) return 0;
    const gain = expectedOffenseDamage(applyImmunity(withSnakeMove(current), guard?.immunity ?? 0)) - expectedOffenseDamage(pools);
    if (self.snapshot.attackKind !== "rangedPhysical") return gain;
    return gain * rangedHitChance(prepareRangedHitTest(self.snapshot, opponent.snapshot, {
      distanceST, shotReflex: activeShotReflex(opponent), attackerBuffs, defenderBuffs,
    }));
  }
  if (maneuver.warrior === "sureShot" || maneuver.warrior === "steadyShot")
  {
    const options = { distanceST, shotReflex: activeShotReflex(opponent), attackerBuffs, defenderBuffs };
    const basicTest = prepareRangedHitTest(self.snapshot, opponent.snapshot, options);
    const maneuverTest = prepareRangedHitTest(self.snapshot, opponent.snapshot, { ...options, shotManeuver: maneuver.warrior });
    return (rangedHitChance(maneuverTest) - rangedHitChance(basicTest)) * expectedOffenseDamage(pools);
  }
  // A pre-roll heuristic. Actual Cleave floors 10% of the complete blow once.
  if (maneuver.warrior === "cleave") return Math.floor(Math.max(0, expectedOffenseDamage(pools)) / 10);
  const weapons = [pools.leadingWeapon, pools.secondaryWeapon];
  const damage = [pools.damageBonus, pools.additionalDamageBonus];
  if (maneuver.warrior === "zeal")
    return [...weapons, ...damage].reduce((sum, p) => sum + (p?.amount ?? 0), 0);
  return Math.max(
    ...weapons.map(p => p?.amount ? expectedEchoGain(p.grade, p) : 0),
    ...damage.map(p => p?.amount ? expectedEchoGain(p.grade) : 0),
  );
}

function parryValue(actor: CombatantRuntime, incomingUnarmed = false): number
{
  return Math.max(0, defenseForHit(actor.snapshot, activeBuffProfiles(actor), isStaggered(actor), false, actor.prone, incomingUnarmed)?.parry ?? 0);
}

function dodgeValue(actor: CombatantRuntime)
{
  return Math.max(0, defenseForHit(actor.snapshot, activeBuffProfiles(actor), isStaggered(actor), false, actor.prone)?.dodge ?? 0);
}

export const SUDDEN_COVER_SHOT_REFLEX = 1;

export function activeShotReflex(runtime: CombatantRuntime): number | undefined
{
  return runtime.activeBuffs.find(buff => buff.shotReflex)?.shotReflex;
}

export function declareTailTuck(actor: CombatantRuntime, grade: number)
{
  const block = tailBlock(grade);
  const profile = statEffectToProfile({ type: "stat", mode: "self", block, duration: 1, roundEnd: true });
  actor.activeBuffs.push({ profile, remaining: 1, roundEnd: true });
  return { tailBlock: block };
}

/** Grow capacity without resetting the amounts already spent in the round. */
export function declareDefense(actor: CombatantRuntime, maneuver: ManeuverDefinition, incomingUnarmed = false)
{
  if (maneuver.warrior === "elusiveness") return { elusiveness: declareElusiveness(actor) };
  if (maneuver.warrior === "powerParry")
  {
    const powerReduction = powerParryValue(actor);
    changeRoundDefense(actor, powerReduction);
    return { powerReduction };
  }
  if (maneuver.warrior === "awareness")
  {
    changeRoundDefense(actor, 0, 1);
    return { awareness: true as const };
  }
  if (maneuver.warrior === "cunningMove")
  {
    const cunningReduction = cunningValue(actor);
    const profile = statEffectToProfile({ type: "stat", mode: "self", reductionBonus: cunningReduction, duration: 1, roundEnd: true });
    actor.activeBuffs.push({ profile, remaining: 1, roundEnd: true });
    return { cunningReduction };
  }
  if (maneuver.warrior === "steelClad")
  {
    const profile = statEffectToProfile({
      type: "stat", mode: "self", protection: -STEEL_PROTECTION_COST, immunity: 1, duration: 1, roundEnd: true,
    });
    actor.activeBuffs.push({ profile, remaining: 1, roundEnd: true });
    return { steelCost: STEEL_PROTECTION_COST };
  }
  if (maneuver.warrior === "boxerGuard") return { boxerParry: declareGuard(actor, true) };
  if (maneuver.warrior === "guard") return { guardParry: declareGuard(actor) };
  if (maneuver.warrior === "nimbleFeint" || maneuver.warrior === "survivalInstinct")
  {
    const before = dodgeValue(actor);
    const dodge = maneuver.warrior === "nimbleFeint" ? maneuver.grade : before * (actor.prone ? 2 : 1);
    const profile = statEffectToProfile({ type: "stat", mode: "self", dodge, duration: 1, roundEnd: true });
    actor.activeBuffs.push({ profile, remaining: 1, roundEnd: true });
    return { dodgeGrant: dodgeValue(actor) - before };
  }
  if (maneuver.warrior === "secretGuard")
  {
    const parry = parryValue(actor, incomingUnarmed);
    // Double the current whole points. The profile is applied before the prone divisor.
    const extra = actor.prone ? parry * 2 : parry;
    const profile = statEffectToProfile({ type: "stat", mode: "self", parry: extra, duration: 1, roundEnd: true });
    actor.activeBuffs.push({ profile, remaining: 1, roundEnd: true });
    return { secretParry: parry };
  }
  if (maneuver.warrior === "suddenCover")
  {
    const profile = statEffectToProfile({ type: "stat", mode: "self", block: maneuver.grade, duration: 1, roundEnd: true });
    actor.activeBuffs.push({ profile, remaining: 1, roundEnd: true, shotReflex: SUDDEN_COVER_SHOT_REFLEX });
    return { coverBlock: maneuver.grade };
  }
  return {};
}

// Preserve the amount at declaration. Later changes to the statistic cannot change the cost.
function guardValue(actor: CombatantRuntime, boxer = false): number
{
  const { fencing, martialArt } = effectiveSkills(actor.snapshot.skills, activeBuffProfiles(actor)).attributes;
  const stat = boxer ? martialArt : fencing;
  return Math.max(0, stat.value + stat.bonus);
}

export function declareGuard(actor: CombatantRuntime, boxer = false): number
{
  const amount = guardValue(actor, boxer);
  const profile = statEffectToProfile({ type: "stat", mode: "self", parry: amount, duration: 1, roundEnd: true });
  actor.activeBuffs.push({ profile, remaining: 1, roundEnd: true, ...(boxer && { unarmedOnly: true }) });
  if (boxer) actor.boxerPenalty = (actor.boxerPenalty ?? 0) + amount;
  else actor.guardPenalty = (actor.guardPenalty ?? 0) + amount;
  return amount;
}
