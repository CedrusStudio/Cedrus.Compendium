import type { ManeuverDefinition } from "../effects/ManeuverDefinition";
import type { RandomSource } from "../rng/Rng";
import type { ActionPolicy } from "./ai/policy";
import type { CombatLogBuilder } from "./CombatLog";
import { isStaggered, type CombatantRuntime } from "./CombatState";
import { availableProactiveManeuvers, isActionForbidden, isTagForbidden, recordAction } from "./actionEconomy";
import { relentlessBlowsBonus, resolveWarriorContest } from "./warriorContests";
import { resolvePiercingStrike } from "./piercingStrike";
import { resolveShieldAttack } from "./shieldAttack";
import { isWarriorMelee, resolveWarriorMelee } from "./warriorMelee";
import { isDuelContest } from "./duelContestRules";
import { resolveDuelContest } from "./duelContests";

/** Spend the physical immediate slot only when a melee blow is actually declared. */
export function declareKick(actor: CombatantRuntime, opponent: CombatantRuntime, policy: ActionPolicy, log: CombatLogBuilder)
{
  const kicks = availableProactiveManeuvers(actor, opponent)
    .filter(a => a.kind === "maneuver" && a.maneuver.warrior === "trickKick");
  if (!kicks.length) return;
  const pick = policy.chooseAction(actor, opponent, [{ kind: "pass" }, ...kicks], { kind: "beforeMelee" });
  if (pick.kind !== "maneuver" || !kicks.some(a => a.kind === "maneuver" && a.maneuver === pick.maneuver)) return;
  const { maneuver } = pick;
  recordAction(actor, pick);
  log.push({
    kind: "maneuver", actorId: actor.snapshot.id, targetId: opponent.snapshot.id,
    maneuverId: maneuver.id, maneuverName: maneuver.name, castTime: maneuver.castTime, cooldown: maneuver.cooldown,
  });
  return maneuver;
}

/** One reaction precedes all contests. Each maneuver keeps its own test, costs and restrictions. */
export function resolveBlowAdditions(
  actor: CombatantRuntime, opponent: CombatantRuntime, supplement: ManeuverDefinition | undefined,
  kick: ManeuverDefinition | undefined, random: RandomSource, log: CombatLogBuilder,
)
{
  const allowed = (m?: ManeuverDefinition) => m && !isStaggered(actor) && !isActionForbidden(actor, "maneuvers")
    && !isTagForbidden(actor, m.tags, "maneuvers") ? m : undefined;
  const pending = allowed(supplement);
  const marker = pending?.warrior;
  const piercingBonus = pending && marker === "piercingStrike"
    ? resolvePiercingStrike(actor, opponent, pending.grade, random, log) : undefined;
  const shield = pending && marker === "shieldAttack"
    ? resolveShieldAttack(actor, opponent, pending.grade, random, log) : undefined;
  const contest = pending && (marker === "feint" || marker === "relentlessBlows")
    ? resolveWarriorContest(actor, opponent, marker, pending.grade, random, log) : 0;
  const melee = pending && isWarriorMelee(marker)
    ? resolveWarriorMelee(actor, opponent, marker, pending.grade, random, log) : undefined;
  const duelContest = pending && isDuelContest(marker)
    ? resolveDuelContest(actor, opponent, marker, pending.grade, random, log) : undefined;
  const kickBonus = kick && allowed(kick) ? resolveWarriorContest(actor, opponent, "trickKick", kick.grade, random, log) : 0;
  const relentlessBonus = relentlessBlowsBonus(actor, opponent);
  return {
    marker, piercingBonus, shield, relentlessBonus, meleeManeuver: melee?.modifier, duelContest,
    damage: (piercingBonus ?? shield?.damage ?? melee?.damage ?? 0) + contest + kickBonus + relentlessBonus + (duelContest?.damage ?? 0),
  };
}
