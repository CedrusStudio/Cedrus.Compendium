/**
 * Serializable, turn-by-turn record of a single fight. This is the ONLY durable
 * artifact of a simulation (see plan, Otwarte pytania #2): because the engine is
 * deterministic, Combat Replay renders the log without re-running anything.
 *
 * Every event is a plain, JSON-serializable object (a discriminated union on
 * `kind`) so logs can be persisted (`Json`) and streamed to the replay UI.
 */

import type { DecisionEvent } from "./ai/decisionTrace";
import type { AdvantagePool } from "./warriorTactics";
import type { WeaponSlot } from "@/domain/characters/combat/Offense";
import type { WarriorDiceDetails } from "./warriorDice";
import type { DefenseTrace } from "./defenseTrace";
import type { OpponentPerkApplication, OpponentPerkSource, OpponentPerkTrigger } from "./opponentMemory";
import type { CastTime } from "@/domain/characters/Castable";
import type { FocusContribution } from "@/domain/characters/combat/warriorPerks";
import type { FollowUpStrikeRoll } from "@/domain/characters/combat/followUpStrike";
import type { StatusId, DamageType } from "@/domain/combat-lab/effects/Effect";
import type { StatBuffDefenseRolls } from "@/domain/combat-lab/effects/statBuff";
import type { WarriorContestDetails } from "./warriorContests";
import type { AttributeAddition } from "./attributeBlows";
import type { BestiaryContestDetails } from "./bestiaryTraits";
import type { WarriorShotDetails } from "./warriorShots";
import type { WarriorMeleeModifier } from "./warriorMeleeOffense";
import type { ShotTestDetails } from "./resolveRangedAttack";
import type { ModeContribution, ModeSource } from "./modeProvenance";
import type { AntiCleaveReceipt, DevilDamageReceipt, ImpaleReceipt, RendReceipt } from "./bestiaryDamage";
import type { GatherStrengthReceipt, GloveGuardReceipt } from "./bestiaryRounds";
import type { ChessSwapReceipt } from "./chessSwap";
import type { ContestDieReceipt } from "./rollOffense";
import type { AssassinDiceReceipt, SixthSenseDie, SIXTH_SENSE_IMMUNITY } from "./assassinDice";

export type CombatEndReason = "knockout" | "lethal" | "timeout" | "draw";

export type CombatElimination =
{
  targetId: string;
  /** Index in CombatLog.events of the lethal hit or tick, when recorded. */
  causeEventIndex?: number;
};

type PhysicalReceipt = {
  gatherStrength?: GatherStrengthReceipt;
  rend?: RendReceipt; devilPunishment?: DevilDamageReceipt; impale?: ImpaleReceipt;
  snakeMove?: { criticalPowerBonus: number; criticalRangeBonus: number };
  assassinDice?: AssassinDiceReceipt;
  warriorDice?: WarriorDiceDetails; revenge?: number; guardPenalty?: number; boxerPenalty?: number };
type ActionReceipt = { castTime?: CastTime; cooldown?: number };
type HitReceipt = import("./duelDefense").DuelDefenseReceipt & {
  defense?: DefenseTrace; staggered?: boolean; immunityRemoved?: number;
  riposte?: OpponentPerkApplication; steelResistance?: OpponentPerkApplication;
  antiCleave?: AntiCleaveReceipt;
};

type ModeReceipt = { modeSource?: ModeSource };
type ModeAttackReceipt = { attackModifiers?: ModeContribution[] };

export type BestiarySaveMarker = "bansheeCry" | "foulBreath";
type BestiarySaveSource = { marker: BestiarySaveMarker; maneuverId: string; maneuverName: string };

export type CombatEvent = ModeReceipt & (
  | DecisionEvent
  | { kind: "combatStart"; seed: number; combatants: { id: string; name: string; maxHp: number }[] }
  | { kind: "standUp"; actorId: string; initiative: number }
  | { kind: "initiative"; tieBreakDie?: 6; order: { id: string; roll: number; tieBreaks?: number[] }[] }
  | { kind: "roundStart"; round: number }
  | { kind: "turnStart"; round: number; actorId: string }
  | HitReceipt & PhysicalReceipt & ActionReceipt & ModeAttackReceipt & { kind: "attack"; contestDie?: ContestDieReceipt; chessSwap?: ChessSwapReceipt; attributeHit?: AttributeAddition; meleeManeuver?: WarriorMeleeModifier; cleaveBonus?: number; relentlessBonus?: number; knightWeapon?: WeaponSlot; advantageDie?: AdvantagePool; martialParry?: number; martialDamage?: number; proneWeapon?: WeaponSlot; shieldBonus?: number; piercingBonus?: number; claws?: { own: number; opponent: number }; weaponFocus?: FocusContribution; followUpStrike?: FollowUpStrikeRoll; followUpStrikePending?: true; actorId: string; targetId: string; raw: number; reduced: number; dealt: number; critical: boolean; remainingHp: number; resistance: number; reduction: number; immunityDice: number }
  | HitReceipt & PhysicalReceipt & ActionReceipt & ModeAttackReceipt & { kind: "rangedAttack"; dissonance?: import("./dissonance").DissonanceReceipt; warriorShot?: WarriorShotDetails; shotTest?: ShotTestDetails; stWithoutCover?: number; weaponFocus?: FocusContribution; actorId: string; targetId: string; hit: boolean; attackRoll: number; st: number; raw: number; reduced: number; dealt: number; critical: boolean; remainingHp: number }
  | HitReceipt & ActionReceipt & ModeAttackReceipt & { kind: "spellCast"; actorId: string; targetId: string; spellId: string; spellName: string; hit: boolean; attackRoll: number; st: number; raw: number; reduced: number; dealt: number; critical: boolean; remainingHp: number; costEssence: number; remainingEssence: number; retainedMeleeRolls?: number }
  | ActionReceipt & { kind: "maneuver";
      perfection?: { name: string; grade: number; ownTurns: number };
      flash?: FlashChange[];
      wingSpread?: { resistance: number; initiativeDelta: number; resetsOnStandUp?: true }; reductionChange?: number; tailBlock?: number; actorId: string; targetId: string; maneuverId: string; maneuverName: string }
  | ActionReceipt & { kind: "reaction"; flash?: FlashChange[];
    gloveGuard?: GloveGuardReceipt;
    vampireBarrier?: { gained: number; remaining: number };
    devilAegis?: { immunity: number; costEssence: number; remainingEssence: number };
    sixthSense?: SixthSenseDie & { immunity: typeof SIXTH_SENSE_IMMUNITY };
    dodgeGrant?: number;
    elusiveness?: { dodge: number; ownTurns: number }; awareness?: true; powerReduction?: number; cunningReduction?: number; steelCost?: number; boxerParry?: number; coverBlock?: number; secretParry?: number; guardParry?: number; actorId: string; targetId: string; maneuverId: string; maneuverName: string }
  | HitReceipt & { kind: "damage"; sourceId: string; targetId: string; amount: number; damageType: DamageType; remainingHp: number;
    bestiarySave?: BestiarySaveSource & { damageRolls?: { grade: number; faces: number[] } } }
  | { kind: "heal"; sourceId: string; targetId: string; amount: number; remainingHp: number }
  | { kind: "adrenaline"; change: "applied" | "expired"; targetId: string; maneuverId: string; bonus: number; ownTurns: number; previousHp: number; previousMaxHp: number; remainingHp: number; maxHp: number }
  | { kind: "statusApplied"; sourceId: string; targetId: string; status: StatusId; duration: number; stacks: number;
      bleedingStrike?: { rank: number; hpLoss: number; addedTurns: number } }
  | HitReceipt & { kind: "statusTick"; targetId: string; status: StatusId; amount: number; remainingHp: number; bleedingStrike?: true }
  | { kind: "statusExpired"; targetId: string; status: StatusId; bleedingStrike?: true }
  | { kind: "artificeBonus"; actorId: string; change: "queued" | "active" | "expired"; amount: number }
  | { kind: "falseFeintExpired"; actorId: string; remaining: number }
  | { kind: "control"; sourceId: string; targetId: string; control: string; duration: number }
  | { kind: "move"; sourceId: string; targetId: string; direction: "push" | "pull"; distance: number }
  | { kind: "resource"; targetId: string; resource: string; delta: number }
  | { kind: "buff"; sourceId: string; targetId: string; profileId: string; duration: number; mode: "buff" | "debuff"; roundEnd?: boolean; roundsIncludingCurrent?: boolean; rolledDefense?: StatBuffDefenseRolls }
  | { kind: "multiplier"; sourceId: string; targetId: string; multiplierTarget: "damageDealt" | "damageTaken"; factor: number; duration: number }
  | { kind: "stanceRank"; actorId: string; delta: number; duration: number; target: "stance" | "state"; starts?: "nextRound" }
  | { kind: "stanceChange"; actorId: string; from: string | null; to: string; grade: number; timing: "roundStart" | "beforeAttack" | "afterAttack" }
  | { kind: "modeLifecycle"; actorId: string; modeSource: ModeSource; change: "entered" | "left" | "suppressed" | "resumed" | "rankChanged" | "rankExpired" | "effectExpired"; reason?: string; effect?: string }
  | { kind: "contestedTest"; warriorContest?: WarriorContestDetails; bestiaryContest?: BestiaryContestDetails; shieldAttack?: { modifier: number; defense: "strength" | "dexterity"; damage: number }; piercing?: { modifier: number; defense: "artifice" | "fencing"; damage: number }; sourceId: string; targetId: string; attackerResult: number; defenderResult: number; margin: number; win: boolean; opponentPerk?: OpponentPerkTrigger }
  | { kind: "saveTest"; shieldAttack?: true; balanceFallback?: true; balanceVariantBonus?: number; sourceId?: string; targetId: string;
    roll: number; st: number; failMargin: number; failed: boolean; opponentPerk?: OpponentPerkTrigger;
    bestiarySave?: BestiarySaveSource & { skill: "willpower" | "fortitude"; grade: number; value: number } }
  | { kind: "chanceRolled"; sourceId: string; chance: number; passed: boolean }
  | { kind: "pass"; actorId: string; reason: string }
  | { kind: "turnEnd"; perfectionRemaining?: number; stanceLockEnded?: true; round: number; actorId: string; determinationLeft?: number; expiredRiposte?: OpponentPerkSource[]; elusivenessExpired?: true }
  | { kind: "combatEnd"; reason: CombatEndReason; winnerId: string | null; rounds: number; eliminations?: CombatElimination[] });

export type CombatLog =
{
  seed: number;
  events: CombatEvent[];
  /** Schema version so persisted logs survive future format changes. */
  schemaVersion: 1;
};

/** Small accumulator so the engine can push events without threading an array. */
export class CombatLogBuilder
{
  private readonly events: CombatEvent[] = [];
  private readonly eliminations: CombatElimination[] = [];

  constructor(private readonly seed: number) {}

  push(event: CombatEvent): void
  {
    this.events.push(event);
  }

  recordElimination(targetId: string, lethalHp?: number): void
  {
    const causeEventIndex = lethalHp === undefined ? undefined : this.findLethalDamageEvent(targetId, lethalHp);
    this.eliminations.push(causeEventIndex === undefined ? { targetId } : { targetId, causeEventIndex });
  }

  finish(reason: CombatEndReason, winnerId: string | null, rounds: number): CombatLog
  {
    this.push({ kind: "combatEnd", reason, winnerId, rounds, eliminations: [...this.eliminations] });
    return this.build();
  }

  private findLethalDamageEvent(targetId: string, lethalHp: number): number | undefined
  {
    let causeEventIndex: number | undefined;
    // Find the final crossing of the lethal threshold from higher HP. An
    // earlier recovery starts a new interval. Initial HP can already be lethal.
    for (let index = this.events.length - 1; index >= 0; index--)
    {
      const event = this.events[index]!;
      if (event.kind === "combatStart")
      {
        const target = event.combatants.find(combatant => combatant.id === targetId);
        return target && target.maxHp > lethalHp ? causeEventIndex : undefined;
      }
      if (!("remainingHp" in event) || event.targetId !== targetId) continue;
      if (event.remainingHp > lethalHp) return causeEventIndex;
      if (event.kind !== "heal" && event.kind !== "adrenaline") causeEventIndex = index;
    }
    return undefined;
  }

  build(): CombatLog
  {
    return { seed: this.seed, events: [...this.events], schemaVersion: 1 };
  }
}

export type FlashChange = { name: string; from: number; to: number };
