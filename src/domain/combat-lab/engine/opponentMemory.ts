import { flattenEffects, type Effect, type SkillRef, type TestSide } from "../effects/Effect";
import type { CombatantSnapshot } from "./CombatantSnapshot";
import type { CombatantRuntime } from "./CombatState";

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

export type OpponentPerkTrigger =
{
  perk: "riposte" | "steelResistance";
  rank: number;
  initiatorId: string;
  wearerId: string;
};

/** Only a distinct participant can force a test for another combatant's perk. */
export function trackOpponentTestSkills(initiator: CombatantRuntime, wearer: CombatantRuntime): SkillRef[] | undefined
{
  if (initiator.snapshot.id !== wearer.snapshot.id && (wearer.snapshot.riposte || wearer.snapshot.steelResistance))
    return [];
}

export function opponentPerkTrigger(
  initiator: CombatantRuntime,
  wearer: CombatantRuntime,
  skills: SkillRef[] | undefined,
  lost: boolean,
): OpponentPerkTrigger | undefined
{
  const perk = lost ? "riposte" : "steelResistance";
  const stat = lost ? "fencing" : "strength";
  const rank = wearer.snapshot[perk];
  if (rank && skills?.some(ref => matchesSkill(ref, stat)))
    return { perk, rank, initiatorId: initiator.snapshot.id, wearerId: wearer.snapshot.id };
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
      includesTest(maneuver.effects)))) return true;
  return [snapshot.stance, snapshot.state, ...(snapshot.stanceOptions ?? [])].some(mode =>
    mode !== undefined && Object.values(mode.variantsByGrade).some(includesTest),
  );
}
