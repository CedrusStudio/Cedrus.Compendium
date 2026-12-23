import { defenseForHit } from "./buffs";
import { activeBuffProfiles, canAct, isStaggered, suppressCriticals, type CombatantRuntime } from "./CombatState";
import { prepareMeleeOffense } from "./resolveAttack";
import { expectedMeleeSureBlowGain } from "./rollOffense";

export function estimatedSureBlowGain(actor: CombatantRuntime, opponent?: CombatantRuntime): number | undefined
{
  if (actor.snapshot.attackKind !== "melee") return;
  const prepared = prepareMeleeOffense(actor.snapshot, opponent?.snapshot, {
    attackerBuffs: activeBuffProfiles(actor, "melee"),
    attackerStaggered: isStaggered(actor),
    defenderIncapacitated: opponent && !canAct(opponent),
    defenderProne: opponent?.prone,
    suppressCrit: suppressCriticals(actor),
  });
  if (!prepared) return;

  const defense = opponent && defenseForHit(
    opponent.snapshot, activeBuffProfiles(opponent, undefined, prepared.unarmed), isStaggered(opponent),
    !canAct(opponent), opponent.prone, prepared.unarmed,
  );
  return expectedMeleeSureBlowGain(prepared.offense, defense?.immunity ?? 0, actor.rollMods, actor.legacyW16);
}

/** A zero or negative gain can still be declared when there is a die to choose. */
export function canChooseSureBlow(actor: CombatantRuntime, opponent?: CombatantRuntime): boolean
{
  return estimatedSureBlowGain(actor, opponent) !== undefined;
}
