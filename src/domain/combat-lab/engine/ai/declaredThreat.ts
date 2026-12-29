import { expectedDie, type Offense } from "@/domain/characters/combat/Offense";
import { prepareGatherStrength } from "../bestiaryRounds";
import { assassinAttackModifiers, isAssassinAttack } from "../assassinDice";
import { opposedSkills } from "../opposedSkills";
import { expectedAssassinHitDelta } from "./assassinValue";
import { expectedSwapGain } from "./bestiaryValue";
import { expectedBestiarySaveDamage } from "../bestiarySaves";
import type { DamageSpec } from "../../effects/Effect";
import { flattenEffects } from "../../effects/Effect";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { availableAttack, availableSpells, recordAction, type Action, type ReactionWindow } from "../actionEconomy";
import { effectiveOffense, unarmedDamageAdjustment } from "../buffs";
import { rendBonus, selectDevilDamageDie } from "../bestiaryDamage";
import { expectedBestiaryAttackBonus } from "../bestiaryTraits";
import { selectDefaultOffense } from "../CombatantSnapshot";
import { activeBuffProfiles, canAct, isStaggered, rollModifiersAfterSpell, suppressCriticals, type CombatantRuntime } from "../CombatState";
import { prepareMeleeOffense } from "../resolveAttack";
import { prepareRangedHitTest, rangedHitChance } from "../resolveRangedAttack";
import { attributeAddition, isAttributeBlow } from "../attributeBlows";
import { expectedWarriorMeleeValue, isWarriorMelee } from "../warriorMelee";
import { isDuelContest } from "../duelContestRules";
import { isPhysicalTrickContest } from "../duelContestRules";
import { expectedDuelContestGain, expectedDuelContestWin } from "../duelContests";
import { activeShotReflex } from "../warriorRuntime";
import { knightWeapon } from "../warriorTactics";
import { expectedDamageSpec, expectedOffenseDamage } from "./expectedDamage";
import type { AttackThreat } from "./policy";

type Attack = Extract<Action, { kind: "attack" | "ranged" | "spell" }>;
export type Declaration =
  | { kind: "maneuver"; maneuver: ManeuverDefinition; damage: DamageSpec }
  | { kind: "attack"; action: Attack; supplement?: ManeuverDefinition; last: boolean };

function bestiaryHitBonus(
  actor: CombatantRuntime, target: CombatantRuntime, offense: Offense, raw: number, supplement?: ManeuverDefinition,
): number
{
  if (!supplement || isStaggered(actor)) return 0;
  switch (supplement.warrior)
  {
    case "ferocity":
    case "ambush":
      return expectedBestiaryAttackBonus(actor, target, supplement);
    case "chessSwap":
      return expectedSwapGain(offense, 0);
    case "rend":
      return actor.snapshot.attackKind === "melee" ? rendBonus(raw) : 0;
    case "devilPunishment":
    {
      const die = selectDevilDamageDie(offense, actor.snapshot.devilPool);
      return die ? expectedDie(die.grade) : 0;
    }
    // Impale and Foul Breath resolve after the hit. This forecast feeds normal reduction.
    default:
      return 0;
  }
}

/** A public profile estimate before mitigation. Never resolve a contest or preview a die here. */
function profileDamage(actor: CombatantRuntime, target: CombatantRuntime, action: Attack, supplement?: ManeuverDefinition)
{
  const physical = action.kind === "attack" || (action.kind === "ranged" && actor.snapshot.attackKind === "rangedPhysical");
  const strength = physical ? prepareGatherStrength(actor, supplement)?.damage ?? 0 : 0;
  if (action.kind === "attack")
  {
    const attackerBuffs = activeBuffProfiles(actor, "melee");
    const prepared = prepareMeleeOffense(actor.snapshot, target.snapshot, {
      attackerBuffs,
      knightWeapon: supplement?.warrior === "knightlyMove" ? knightWeapon(actor) : undefined,
      defenderProne: target.prone, defenderIncapacitated: !canAct(target),
      attackerStaggered: isStaggered(actor), suppressCrit: suppressCriticals(actor),
    });
    if (!prepared) return 0;
    const bonus = actor.rollMods.reduce((sum, mod) => mod.modifier !== "meleeDamage" ? sum
      : sum + (mod.grade ? mod.grade + 0.5 : mod.bonus ?? 0), 0);
    const martialDamage = actor.legacyS1 ? 0 : unarmedDamageAdjustment(actor.snapshot, attackerBuffs);
    const marker = supplement?.warrior;
    const addition = isAttributeBlow(marker) ? attributeAddition(actor, marker).damage
      : supplement && isAssassinAttack(marker) ? expectedAssassinHitDelta(actor, target, supplement, prepared.offense, 0)
      : supplement && isWarriorMelee(marker) ? expectedWarriorMeleeValue(actor, target, marker, supplement.grade)
      : supplement && isDuelContest(marker) && !isPhysicalTrickContest(marker) && marker !== "guardBreak" ? expectedDuelContestGain(actor, target, marker, supplement.grade) : 0;
    const raw = expectedOffenseDamage(prepared.offense) + addition + bonus + strength + martialDamage - (actor.guardPenalty ?? 0) - (actor.boxerPenalty ?? 0);
    return Math.max(0, raw + bestiaryHitBonus(actor, target, prepared.offense, raw, supplement));
  }
  const base = action.kind === "spell" ? action.spell.offense : selectDefaultOffense(actor.snapshot);
  const kind = action.kind === "spell" ? "rangedMagic" : actor.snapshot.attackKind;
  if (!base) return 0;
  const offense = effectiveOffense(base, activeBuffProfiles(actor, kind));
  const raw = expectedOffenseDamage(offense) + strength;
  const bonus = action.kind === "ranged" && kind === "rangedPhysical"
    ? supplement && isAssassinAttack(supplement.warrior)
      ? expectedAssassinHitDelta(actor, target, supplement, offense, 0)
      : bestiaryHitBonus(actor, target, offense, raw, supplement) : 0;
  return Math.max(0, raw + bonus);
}

/** Check what could still be paid for, without consulting the opponent's strategy or spending anything. */
function nextOpportunity(actor: CombatantRuntime, target: CombatantRuntime, declaration: Declaration, distanceST: number): number
{
  let after = actor;
  if (declaration.kind === "attack")
  {
    if (declaration.last) return 0;
    const rollMods = declaration.action.kind === "spell" ? rollModifiersAfterSpell(actor) : [];
    after = { ...actor, actions: [...actor.actions], resources: { ...actor.resources }, rollMods };
    recordAction(after, declaration.action);
  }
  function estimate(action: Attack)
  {
    const raw = profileDamage(after, target, action);
    if (action.kind === "attack") return raw;
    const spell = action.kind === "spell" ? action.spell : undefined;
    const test = prepareRangedHitTest(after.snapshot, target.snapshot, {
      distanceST, shotReflex: activeShotReflex(target), offenseOverride: spell?.offense,
      attackerBuffs: activeBuffProfiles(after, spell ? "rangedMagic" : after.snapshot.attackKind),
      defenderBuffs: activeBuffProfiles(target),
    });
    return raw * rangedHitChance(test);
  }
  const attack = availableAttack(after);
  let largest = attack ? estimate(attack) : 0;
  for (const spell of availableSpells(after)) largest = Math.max(largest, estimate(spell));
  return largest;
}

export function declaredThreat(
  actor: CombatantRuntime, target: CombatantRuntime, window: ReactionWindow, declaration: Declaration, distanceST: number,
): AttackThreat
{
  const independent = declaration.kind === "maneuver";
  const attached = !independent && declaration.action.kind !== "spell" && actor.snapshot.attackKind !== "rangedMagic"
    ? declaration.supplement : undefined;
  const controlRisk = independent
    ? flattenEffects(declaration.maneuver.effects, effect => effect.type !== "chance" || effect.chance > 0)
      .some(effect => (effect.type === "control" && effect.control === "stun") ||
        (effect.type === "status" && (effect.status === "stun" || effect.status === "stagger")))
    : declaration.supplement?.warrior === "shieldAttack";
  const precision = attached?.warrior === "deadlyPrecision" && opposedSkills(actor, target).attributes.artifice;
  const assassinDice = assassinAttackModifiers(attached, actor.snapshot.assassinDice,
    precision ? precision.value + precision.bonus : undefined);
  return {
    window, controlRisk,
    ...(assassinDice && { assassinDice }),
    ...(precision && { precisionChance: expectedDuelContestWin(actor, target, "deadlyPrecision", attached.grade) }),
    ...(attached?.warrior === "knightlyMove" && { knightlyMove: true as const }),
    ...((attached?.warrior === "rogueAttack" || attached?.warrior === "fencerDuel" || attached?.warrior === "lowKick") &&
      { contestDie: { chance: expectedDuelContestWin(actor, target, attached.warrior, attached.grade), lowKick: attached.warrior === "lowKick" } }),
    ...(attached?.warrior === "chessSwap" && { chessSwap: true as const }),
    ...(attached?.warrior === "devilPunishment" && { devilPunishment: true as const }),
    ...(attached?.warrior === "guardBreak" && { directDamageChance: expectedDuelContestWin(actor, target, "guardBreak", attached.grade) }),
    ...(attached?.warrior === "impale" && { impale: true as const }),
    ...(attached?.warrior === "foulBreath" && { expectedBreath: expectedBestiarySaveDamage(target, "foulBreath", attached.grade) }),
    source: independent ? "maneuver" : declaration.action.kind === "spell" ? "spell" : "attack",
    expectedDamage: independent ? Math.max(0, expectedDamageSpec(declaration.damage))
      : profileDamage(actor, target, declaration.action, declaration.supplement),
    possibleFollowUp: nextOpportunity(actor, target, declaration, distanceST),
  };
}
