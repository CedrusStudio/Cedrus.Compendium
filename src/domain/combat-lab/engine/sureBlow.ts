import { applyStaggerToOffense, stripCritical } from "@/domain/characters/combat/Offense";
import { defenseForHit, effectiveOffense } from "./buffs";
import { selectDefaultOffense } from "./CombatantSnapshot";
import { activeBuffProfiles, canAct, isStaggered, suppressCriticals, type CombatantRuntime } from "./CombatState";
import { prepareMeleeOffense } from "./resolveAttack";
import { expectedInstinctiveAttackGain, expectedSureBlowGain } from "./warriorDice";
import { prepareDamageDice } from "./rollOffense";

function forecastDamageDice(actor: CombatantRuntime, opponent?: CombatantRuntime)
{
  const { snapshot, rollMods, legacyW16 } = actor;
  const kind = snapshot.attackKind;
  if (kind === "rangedMagic") return;
  const attackerBuffs = activeBuffProfiles(actor, kind);
  const staggered = isStaggered(actor);
  const suppressCrit = suppressCriticals(actor);
  if (kind === "melee")
  {
    const prepared = prepareMeleeOffense(snapshot, opponent?.snapshot, {
      attackerBuffs, attackerStaggered: staggered, defenderIncapacitated: opponent && !canAct(opponent),
      defenderProne: opponent?.prone, suppressCrit,
    });
    if (!prepared) return;
    const defense = opponent && defenseForHit(
      opponent.snapshot, activeBuffProfiles(opponent, undefined, prepared.unarmed), isStaggered(opponent),
      !canAct(opponent), opponent.prone, prepared.unarmed,
    );
    return prepareDamageDice(prepared.offense, defense?.immunity ?? 0, rollMods, true, legacyW16);
  }

  const base = selectDefaultOffense(snapshot);
  if (!base) return;
  const buffed = effectiveOffense(base, attackerBuffs);
  const offense = staggered ? applyStaggerToOffense(buffed) : suppressCrit ? stripCritical(buffed) : buffed;
  const defense = opponent && defenseForHit(opponent.snapshot, activeBuffProfiles(opponent), isStaggered(opponent), !canAct(opponent));
  return prepareDamageDice(offense, defense?.immunity ?? 0, rollMods, false, legacyW16);
}

export function estimatedSureBlowGain(actor: CombatantRuntime, opponent?: CombatantRuntime): number | undefined
{
  if (actor.snapshot.attackKind !== "melee") return;
  const dice = forecastDamageDice(actor, opponent);
  return dice && expectedSureBlowGain(dice.offense, dice.additions, dice.survivors);
}

export function estimatedInstinctiveAttackGain(actor: CombatantRuntime, opponent: CombatantRuntime | undefined, rank: number)
{
  if (rank !== 1 && rank !== 2 && rank !== 3) return;
  const dice = forecastDamageDice(actor, opponent);
  return dice && expectedInstinctiveAttackGain(dice.offense, dice.additions, dice.survivors, rank);
}

/** A zero or negative gain can still be declared when there is a die to choose. */
export function canChooseSureBlow(actor: CombatantRuntime, opponent?: CombatantRuntime): boolean
{
  return estimatedSureBlowGain(actor, opponent) !== undefined;
}
