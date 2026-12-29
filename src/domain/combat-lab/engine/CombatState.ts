/**
 * Mutable in-memory state of a single fight. Mutation is local to one
 * simulation run (see plan, Otwarte pytania #2: local mutation is chosen over
 * immutability for speed at 100k+ fights); the durable, shareable artifact is
 * the `CombatLog`, not this object.
 */

import { createRoundDefense, type RoundDefense } from "@/domain/characters/combat/DefenseResolution";
import type { AttackKind, CombatantSnapshot, SnapshotMode } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { StatusId, DamageTick, RollModifierEffect, MultiplierEffect, ForbiddenActionKind } from "@/domain/combat-lab/effects/Effect";
import type { EndTurn } from "@/domain/characters/Castable";
import type { CombatAction } from "@/domain/characters/combat/CombatActions";
import { canKeepFighting } from "@/domain/characters/combat/FightingAbility";
import type { BuffProfile } from "@/domain/characters/buffs/BuffProfile";
import type { ModeSlot, ModeSource } from "./modeProvenance";
import type { GatherStrengthReceipt } from "./bestiaryRounds";
import type { OpponentPerkMemory } from "./opponentMemory";

/** An active, ticking status on a combatant. */
export type ActiveStatus =
{
  status: StatusId;
  remaining: number;
  stacks: number;
  /** The source responsible for a damaging status in a duel. */
  sourceId?: string;
  /** The reviewed Krwawiący Cios clock is refreshed independently of authored status effects. */
  bleedingStrike?: true;
  /** Per-round damage, copied from the applying `StatusEffect` if any. */
  tick?: DamageTick;
};

/** An active control (stun/root/…) that may prevent acting. */
export type ActiveControl =
{
  control: string;
  remaining: number;
};

/**
 * A buff/debuff profile currently affecting the combatant, with rounds left.
 * Applied to offense/defense at resolve time (a maneuver self-buff raises the
 * next attack), so nothing is baked destructively into the snapshot.
 */
export type ActiveBuff =
{
  profile: BuffProfile;
  modeSlot?: "stance" | "state";
  modeSource?: ModeSource;
  suppressCrit?: boolean;
  roundEnd?: boolean;
  roundsIncludingCurrent?: boolean;
  refreshGroup?: string;
  physicalDamage?: number;
  /** Nieuchwytność expires at the end of one of the wearer's own turns. */
  elusiveness?: true;
  /** Nagła Zasłona changes only the threshold for physical shots. */
  shotReflex?: number;
  /** Podstępny Zwrot expires at the end of the wearer's current turn. */
  cunningTurn?: number;
  unarmedOnly?: boolean;
  remaining: number;
};

/** A damage multiplier in effect (procent / mnożnik), with rounds left. */
export type ActiveMultiplier =
{
  target: MultiplierEffect["target"];
  factor: number;
  rounding: "up" | "down" | "nearest";
  remaining: number;
};

/**
 * A live ban on everything carrying a library tag (Amok forbids „defensywne").
 * `remaining` counts rounds; a ban seeded with duration 0 lives exactly as long
 * as the mode that keeps re-applying it, and is cleared at the start of each
 * round before the new declarations.
 */
export type ActiveForbiddenTag =
{
  modeSlot?: "stance" | "state";
  modeSource?: ModeSource;
  tag: string;
  scope: "maneuvers" | "stances" | "all";
  remaining: number;
};

/** A live `forbidAction` ban. Ages exactly like `ActiveForbiddenTag`. */
export type ActiveForbiddenAction =
{
  modeSlot?: "stance" | "state";
  modeSource?: ModeSource;
  action: ForbiddenActionKind;
  remaining: number;
};

/** An active stance/state with its temporary rank bump (from "podnieś rangę"). */
export type ActiveMode =
{
  mode: SnapshotMode;
  /** Authored grades of this mode's family, ascending (for clamping). */
  grades: number[];
  /** Temporary rank bonus (rounds tracked separately); resets when it expires. */
  rankBonus: number;
  /** Rounds the rank bonus lasts (0 = none active). */
  rankBonusRemaining: number;
  suspended?: boolean;
  flash?: boolean;
};

export type ModeRankEffect =
{
  slot: ModeSlot;
  delta: number;
  remaining: number;
  pending: boolean;
};

export type CombatantRuntime =
{
  snapshot: CombatantSnapshot;
  /** Frozen duel-6 through duel-11 use the original mode and opponent-perk behavior. */
  legacyW13?: boolean;
  /** Frozen duel-6 through duel-13 keep the original claw counts and attack bans. */
  legacyW16?: boolean;
  /** Frozen duel-6 through duel-14 keep the original threat forecast and spell consumption. */
  legacyS1?: boolean;
  legacyTargetPenalties?: boolean;
  opponentPerks?: OpponentPerkMemory;
  currentHp: number;
  /** Temporary maximum HP from Zryw Adrenaliny, fixed at activation. */
  adrenaline?: { bonus: number; ownTurns: number; maneuverId: string };
  /** Damage bonus anchored to duel rounds, including the activating hit. */
  gatherStrength?: GatherStrengthReceipt;
  /** Amount of Fortel scheduled for the wearer's next turn. */
  pendingCunningTurn?: number;
  defenseSpent: RoundDefense;
  barrier: number;
  /** Temporary points included in the total barrier. Damage spends them first. */
  temporaryBarrier?: number;
  statuses: ActiveStatus[];
  controls: ActiveControl[];
  /** Buff/debuff profiles in effect, applied to offense/defense at resolve time. */
  activeBuffs: ActiveBuff[];
  /** Damage multipliers in effect (procent / mnożnik), applied post-reduction. */
  activeMultipliers: ActiveMultiplier[];
  /**
   * Roll modifiers (T2b) queued by a `roll` effect for this turn.
   * A spell leaves melee-only modifiers available for the weapon attack.
   */
  rollMods: RollModifierEffect[];
  /** The next physical attack pays this debt, even across a round boundary. */
  guardPenalty?: number;
  /** Cleared at the end of the next own turn, even if the actor cannot act. */
  reloadTurns?: number;
  boxerPenalty?: number;
  prone?: boolean;
  /** Combatant IDs are duel identities, including mirror matches. */
  hurtBy?: Set<string>;
  relentlessBlows?: { targetId: string; remaining: number };
  /** Outcome of this combatant's most recent attack (for onCritical / onDamageDealt conditions). */
  lastAttack?: { critical: boolean; dealt: number };
  /** Spendable resource pool (essence), seeded from the snapshot. */
  resources: { essence: number };
  /** Rounds remaining during which THIS combatant's attacks cannot land a crit
   * ("nie można zadać krytycznych obrażeń"). 0 = crits allowed. */
  critSuppressedRemaining: number;
  /** Independent modes selected before the first turn of a round. */
  activeStance?: ActiveMode;
  secondaryStance?: ActiveMode;
  perfection?: { maneuverId: string; ownTurns: number };
  stanceLock?: boolean;
  stanceReentry?: { primary: boolean; secondary: boolean };
  activeState?: ActiveMode;
  modeRankEffects?: ModeRankEffect[];
  /** Library tags this combatant is currently locked out of (Amok: „defensywne"). */
  forbiddenTags: ActiveForbiddenTag[];
  /** Kinds of action locked out (Pełna Defensywna: „attack"). */
  forbiddenActions: ActiveForbiddenAction[];
  /** Own turns finished while using Determination. */
  roundsDowned: number;
  /** Shared history, including reactions before and after the actor's own turn. */
  actions: (CombatAction | EndTurn)[];
  initiativeRoll: number;
  /** Fight-long penalty carried into any later established initiative. */
  legacyWingSpreadPenalty?: number;
  alive: boolean;
};

export type CombatState =
{
  combatants: CombatantRuntime[];
  round: number;
};

export function createRuntime(snapshot: CombatantSnapshot, legacyW13?: boolean, legacyW16?: boolean, legacyS1?: boolean, legacyTargetPenalties?: boolean): CombatantRuntime
{
  return {
    snapshot,
    ...(legacyW13 && { legacyW13 }),
    ...(legacyW16 && { legacyW16 }),
    ...((legacyW16 || legacyS1) && { legacyS1: true }),
    ...((legacyW16 || legacyS1 || legacyTargetPenalties) && { legacyTargetPenalties: true }),
    currentHp: snapshot.maxHp,
    defenseSpent: createRoundDefense(),
    barrier: snapshot.barrier,
    statuses: [],
    controls: [],
    activeBuffs: [],
    activeMultipliers: [],
    rollMods: [],
    resources: { essence: snapshot.startingResources?.essence ?? 0 },
    critSuppressedRemaining: 0,
    activeStance: toActiveMode(snapshot.stance),
    activeState: toActiveMode(snapshot.state),
    forbiddenTags: [],
    forbiddenActions: [],
    roundsDowned: 0,
    actions: [],
    initiativeRoll: 0,
    alive: true,
  };
}

/** Build the runtime active-mode wrapper from a snapshot stance/state (if any). */
export function toActiveMode(mode: SnapshotMode | undefined): ActiveMode | undefined
{
  if (!mode) return undefined;
  const grades = Object.keys(mode.variantsByGrade).map(Number).sort((a, b) => a - b);
  return { mode, grades, rankBonus: 0, rankBonusRemaining: 0 };
}

export function findRuntime(state: CombatState, id: string): CombatantRuntime | undefined
{
  return state.combatants.find(c => c.snapshot.id === id);
}

export function livingCombatants(state: CombatState): CombatantRuntime[]
{
  return state.combatants.filter(c => c.alive);
}

export function effectiveMaxHp(runtime: CombatantRuntime): number
{
  return runtime.snapshot.maxHp + (runtime.adrenaline?.bonus ?? 0);
}

export function suppressCriticals(runtime: CombatantRuntime): boolean
{
  return runtime.critSuppressedRemaining > 0 ||
    runtime.activeBuffs.some(b => (b.modeSlot || b.roundEnd) && b.suppressCrit && modeApplies(runtime, b));
}

/** A combatant can act while conscious and free from hard control. */
export function canAct(runtime: CombatantRuntime): boolean
{
  if (!runtime.alive || !canKeepFighting(runtime.snapshot, runtime.currentHp, runtime.roundsDowned)) return false;
  return !runtime.controls.some(c => c.control === "stun") && !runtime.statuses.some(s => s.status === "stun");
}

/**
 * Oszołomienie (stagger). Rulebook (podstawy.json): a staggered combatant loses
 * maneuvers and postures, has half parry/dodge/block, and attacks with one fewer
 * weapon die. Wired into actionEconomy (no maneuvers), resolveAttack (−1 die /
 * halved guards) and applyEffect (halved guards).
 */
export function isStaggered(runtime: CombatantRuntime): boolean
{
  return runtime.statuses.some(s => s.status === "stagger");
}

/** Stagger suppresses a stance, including bans, without cancelling a separate state. */
export function modeApplies(runtime: CombatantRuntime, entry: { modeSlot?: "stance" | "state" }): boolean
{
  return entry.modeSlot !== "stance" || (canAct(runtime) && !isStaggered(runtime));
}

export function activeBuffProfiles(runtime: CombatantRuntime, attackKind?: AttackKind, incomingUnarmed = false): BuffProfile[]
{
  const profiles: BuffProfile[] = [];
  for (const buff of runtime.activeBuffs)
  {
    if (!modeApplies(runtime, buff) || (buff.unarmedOnly && !incomingUnarmed)) continue;
    const profile = buff.profile;
    if (attackKind === "rangedMagic" && buff.physicalDamage)
    {
      const { damageBonus } = profile.offense;
      profiles.push({ ...profile, offense: {
        ...profile.offense, damageBonus: { ...damageBonus, bonus: damageBonus.bonus - buff.physicalDamage },
      } });
    }
    else profiles.push(profile);
  }
  return profiles;
}

export function rollModifiersAfterSpell(runtime: CombatantRuntime, rollMods = runtime.rollMods): RollModifierEffect[]
{
  return runtime.legacyS1 ? [] : rollMods.filter(mod => mod.modifier === "meleeDamage");
}

/** Timed bans age on the recipient's turn. A declaration owns its bans
 * until the next round and never extends an independent ban. */
export function tickForbiddenTags(runtime: CombatantRuntime): void
{
  runtime.forbiddenTags = runtime.forbiddenTags.filter(ban => ban.modeSlot || --ban.remaining > 0);
}

export function tickForbiddenActions(runtime: CombatantRuntime): void
{
  runtime.forbiddenActions = runtime.forbiddenActions.filter(ban => ban.modeSlot || --ban.remaining > 0);
}
