import { flattenEffects, type Effect, type SkillRef, type TestSide } from "../effects/Effect";
import type { CombatantSnapshot } from "./CombatantSnapshot";
import type { CombatantRuntime } from "./CombatState";
import { warriorMeleeProfile } from "./warriorMeleeOffense";
import { duelContestProfile, duelContestTestsSkill, isDuelContest } from "./duelContestRules";

type ForcedTestStat = "fencing" | "strength";

const forcedTestSkills: Record<ForcedTestStat, SkillRef> = {
  fencing: { group: "attributes", key: "fencing" },
  strength: { group: "characteristics", key: "strength" },
};

function matchesSkill(ref: SkillRef, stat: ForcedTestStat): boolean
{
  const skill = forcedTestSkills[stat];
  return ref.group === skill.group && ref.key === skill.key;
}

export type OpponentPerkSource =
{
  rank: number;
  initiatorId: string;
  wearerId: string;
};

export type OpponentPerkTrigger = OpponentPerkSource &
{
  perk: "riposte" | "steelResistance";
  timing?: "nextOwnTurn" | "nextAttack";
  refreshed?: true;
};

export type OpponentPerkApplication = OpponentPerkSource & { amount: number };

export type OpponentPerkMemory =
{
  pendingRiposte?: Map<string, OpponentPerkSource>;
  activeRiposte?: Map<string, OpponentPerkSource>;
  steelResistance?: Map<string, OpponentPerkSource>;
};

type ForcedTestOutcome = "won" | "lost" | "tie";

/** Positive margin means the wearer beat the opposing roll or save threshold. */
export function forcedTestOutcome(wearerMargin: number): ForcedTestOutcome
{
  return wearerMargin > 0 ? "won" : wearerMargin < 0 ? "lost" : "tie";
}

/** Only a distinct participant can force a test for another combatant's perk. */
export function trackOpponentTestSkills(initiator: CombatantRuntime, wearer: CombatantRuntime): SkillRef[] | undefined
{
  if (initiator.snapshot.id !== wearer.snapshot.id && (wearer.snapshot.riposte || wearer.snapshot.steelResistance))
    return [];
}

export function recordOpponentPerkTrigger(
  initiator: CombatantRuntime,
  wearer: CombatantRuntime,
  skills: SkillRef[] | undefined,
  outcome: ForcedTestOutcome,
): OpponentPerkTrigger | undefined
{
  if (outcome === "tie" && !wearer.legacyW13) return;
  const lost = outcome === "lost";
  const perk = lost ? "riposte" : "steelResistance";
  const stat = lost ? "fencing" : "strength";
  const rank = wearer.snapshot[perk];
  const initiatorId = initiator.snapshot.id;
  const wearerId = wearer.snapshot.id;
  if (!rank || initiatorId === wearerId || !skills?.some(ref => matchesSkill(ref, stat))) return;
  const source = { rank, initiatorId, wearerId };
  if (wearer.legacyW13) return { perk, ...source };

  const memory = wearer.opponentPerks ??= {};
  const riposte = perk === "riposte";
  const pending = riposte ? (memory.pendingRiposte ??= new Map()) : (memory.steelResistance ??= new Map());
  const refreshed = pending.has(initiatorId);
  pending.set(initiatorId, source);
  return {
    perk, ...source,
    timing: riposte ? "nextOwnTurn" : "nextAttack",
    ...(refreshed && { refreshed: true }),
  };
}

export function beginOpponentPerkTurn(wearer: CombatantRuntime): void
{
  const memory = wearer.opponentPerks;
  if (!memory) return;
  memory.activeRiposte = memory.pendingRiposte;
  memory.pendingRiposte = undefined;
}

export function endOpponentPerkTurn(wearer: CombatantRuntime): OpponentPerkSource[] | undefined
{
  const memory = wearer.opponentPerks;
  if (!memory?.activeRiposte) return;
  const expired = [...memory.activeRiposte.values()];
  memory.activeRiposte = undefined;
  return expired;
}

export function riposteAgainst(wearer: CombatantRuntime, opponent: CombatantRuntime): OpponentPerkApplication | undefined
{
  const source = wearer.opponentPerks?.activeRiposte?.get(opponent.snapshot.id);
  if (source) return { ...source, amount: source.rank };
}

export function consumeSteelResistance(
  wearer: CombatantRuntime, opponent: CombatantRuntime,
): OpponentPerkSource | undefined
{
  const memory = wearer.opponentPerks;
  const pending = memory?.steelResistance;
  if (!pending) return;
  const source = pending.get(opponent.snapshot.id);
  if (!source) return;
  pending.delete(opponent.snapshot.id);
  if (pending.size === 0) memory.steelResistance = undefined;
  return source;
}

function forcedPool(effect: Effect): TestSide | undefined
{
  if (effect.type === "contested") return effect.defender;
  if (effect.type === "save" && effect.who !== "self") return effect.pool;
}

function keepsOpponentTarget(effect: Effect): boolean
{
  if (effect.type === "contested") return effect.onWinTarget !== "self";
  if (effect.type === "save") return effect.who !== "self";
  if (effect.type === "chance") return effect.chance > 0;
  return true;
}

/** Inspect authored pools, including alternatives and conditional branches. */
export function hasForcedTest(snapshot: CombatantSnapshot, stat: ForcedTestStat): boolean
{
  const includesTest = (effects: Effect[]) => flattenEffects(effects, keepsOpponentTarget).some(effect =>
    forcedPool(effect)?.pool.some(term => term.anyOf.some(ref => matchesSkill(ref, stat))),
  );

  const melee = snapshot.attackKind === "melee" && snapshot.offenses.length > 0;
  if (snapshot.maneuvers.some(maneuver => maneuver.simulatable !== false &&
    ((stat === "fencing" && melee && (maneuver.warrior === "piercingStrike" || maneuver.warrior === "feint" || maneuver.warrior === "trickKick")) ||
      (stat === "strength" && maneuver.warrior === "shieldAttack" && melee && snapshot.usesShield === true) ||
      (stat === "strength" && maneuver.warrior === "ferocity" &&
        snapshot.attackKind !== "rangedMagic" && snapshot.offenses.length > 0) ||
      (stat === "strength" &&
        (maneuver.warrior === "heavyBlow" || maneuver.warrior === "shatter" ||
          maneuver.warrior === "barrage" || maneuver.warrior === "furiousCharge") &&
        !!warriorMeleeProfile(snapshot, maneuver.warrior)) ||
      maneuver.warrior === "strikeDeflection" || (maneuver.warrior === "falseFeint" && stat === "fencing") ||
      (isDuelContest(maneuver.warrior) && !!duelContestProfile(snapshot, maneuver.warrior) && duelContestTestsSkill(maneuver.warrior, stat)) ||
      includesTest(maneuver.effects)))) return true;
  return [snapshot.stance, snapshot.perfectionStance, snapshot.state, ...(snapshot.stanceOptions ?? [])].some(mode =>
    mode !== undefined && Object.values(mode.variantsByGrade).some(includesTest),
  );
}
