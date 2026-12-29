import type { Offense } from "@/domain/characters/combat/Offense";
import { knightWeapon } from "../warriorTactics";
import { prepareMeleeOffense } from "../resolveAttack";
import { prepareChessSwap } from "../chessSwap";
import { gloveGuardReduction } from "../bestiaryRounds";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { activeBuffProfiles, canAct, isStaggered, suppressCriticals, type CombatantRuntime } from "../CombatState";
import { selectDefaultOffense } from "../CombatantSnapshot";
import { defenseForHit, effectiveOffense } from "../buffs";
import { applyImmunity } from "../rollOffense";
import { reduceDamage } from "../damage";
import { prepareRangedHitTest, rangedCategory, rangedHitChance } from "../resolveRangedAttack";
import { adrenalineBonus, expectedBestiaryAttackBonus } from "../bestiaryTraits";
import { expectedBestiarySaveDamage } from "../bestiarySaves";
import { antiCleaveReduction, impaleDamage, rendBonus, selectDevilDamageDie, withDevilDamageDie } from "../bestiaryDamage";
import { expectedDamageSpec, expectedOffenseDamage } from "./expectedDamage";
import { expectedDissonanceValue, expectedStanceManeuverValue } from "./stanceProjection";

export function projectMeleeOffense(actor: CombatantRuntime, target: CombatantRuntime, knightlyMove = false)
{
  return prepareMeleeOffense(actor.snapshot, target.snapshot, {
    attackerBuffs: activeBuffProfiles(actor, "melee"), knightWeapon: knightlyMove ? knightWeapon(actor) : undefined,
    defenderProne: target.prone, defenderIncapacitated: !canAct(target),
    attackerStaggered: isStaggered(actor), suppressCrit: suppressCriticals(actor),
  })?.offense;
}

/** Immunity acts on the converted weapon dice. Their spectral partners always survive. */
export function expectedSwapGain(profile: Offense, immunity: number): number
{
  const { offense, additions } = prepareChessSwap(profile);
  const spectral = additions.reduce((sum, die) => sum + expectedDamageSpec(die), 0);
  return expectedOffenseDamage(applyImmunity(offense, immunity)) + spectral
    - expectedOffenseDamage(applyImmunity(profile, immunity));
}

/** Estimate the marginal gain without rolling, spending defenses or revealing the opponent's choice. */
export function bestiaryValue(
  self: CombatantRuntime, opponent: CombatantRuntime, maneuver: ManeuverDefinition,
  includeDefense: boolean, distanceST: number, shotReflex?: number,
): number
{
  const { warrior, grade } = maneuver;
  if (warrior === "flash" || warrior === "perfection")
    return expectedStanceManeuverValue(self, opponent, warrior, includeDefense, distanceST);
  if (warrior === "dissonanceShot")
    return includeDefense ? expectedDissonanceValue(self, opponent, distanceST, shotReflex) : 0;
  if (warrior === "gloveGuard") return includeDefense ? gloveGuardReduction(self) : 0;
  if (warrior === "adrenaline") return includeDefense ? adrenalineBonus(self) : 0;
  if (warrior === "bansheeCry") return expectedBestiarySaveDamage(opponent, warrior, grade);
  if (warrior === "antiCleave")
  {
    const incoming = selectDefaultOffense(opponent.snapshot);
    return includeDefense && incoming ? antiCleaveReduction(expectedOffenseDamage(incoming)) : 0;
  }
  const base = selectDefaultOffense(self.snapshot);
  if (!base) return 0;
  const attackerBuffs = activeBuffProfiles(self, self.snapshot.attackKind);
  const defenderBuffs = activeBuffProfiles(opponent);
  const shot = self.snapshot.attackKind === "rangedPhysical";
  const chance = shot ? rangedHitChance(prepareRangedHitTest(self.snapshot, opponent.snapshot, {
    distanceST, shotReflex, attackerBuffs, defenderBuffs,
  })) : 1;
  // Score only the immediate opportunity, without assuming later attacks will happen.
  if (warrior === "gatherStrength") return chance;
  if (warrior === "foulBreath") return chance * expectedBestiarySaveDamage(opponent, warrior, grade);
  if (warrior === "ferocity" || warrior === "ambush")
    return chance * expectedBestiaryAttackBonus(self, opponent, maneuver);

  const profile = effectiveOffense(base, attackerBuffs);
  const defense = defenseForHit(opponent.snapshot, defenderBuffs, isStaggered(opponent));
  const immunity = defense?.immunity ?? 0;
  if (warrior === "chessSwap")
  {
    const melee = projectMeleeOffense(self, opponent);
    return melee ? expectedSwapGain(melee, immunity) : 0;
  }
  const raw = expectedOffenseDamage(applyImmunity(profile, immunity));
  if (warrior === "rend") return rendBonus(raw);
  if (warrior === "devilPunishment")
  {
    const die = selectDevilDamageDie(profile, self.snapshot.devilPool);
    if (!die) return 0;
    const adjusted = applyImmunity(withDevilDamageDie(profile, die), immunity);
    return chance * Math.max(0, expectedOffenseDamage(adjusted) - raw);
  }
  if (warrior === "impale")
  {
    const dealt = reduceDamage(raw, defense, shot ? rangedCategory("rangedPhysical") : "zwyczajne", { ...opponent.defenseSpent });
    return chance * impaleDamage(dealt - opponent.barrier);
  }
  return 0;
}
