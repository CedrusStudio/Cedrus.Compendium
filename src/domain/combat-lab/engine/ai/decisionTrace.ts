import { DEVIL_AEGIS_COST } from "../restoredRules";
import { canSpendCombatAction, currentRoundActions } from "@/domain/characters/combat/CombatActions";
import type { CombatLogBuilder } from "../CombatLog";
import { canAct, isStaggered, type CombatantRuntime } from "../CombatState";
import { isActionForbidden, isReactiveManeuver } from "../actionEconomy";
import type { ActionPolicy, AttackThreat } from "./policy";
import { decisionPhase, type DecisionPhase } from "./decisionPhase";
import { actionLabel } from "./actionLabel";

export type DecisionEvent = {
  kind: "decision";
  actorId: string;
  targetId: string;
  policy: string;
  phase: DecisionPhase;
  hp: number;
  immediate: boolean;
  instant: boolean;
  choice: string;
  declined: boolean;
  reason: string;
  alternative?: string;
  threat?: AttackThreat;
  unavailable?: true;
};

/** A round budget can remain open even if a particular maneuver is on cooldown. */
function budget(actor: CombatantRuntime)
{
  const open = (castTime: "Natychmiastowa" | "Nadnatychmiastowa") =>
    canSpendCombatAction({ kind: "maneuver", castTime }, currentRoundActions(actor.actions));
  return { immediate: open("Natychmiastowa"), instant: open("Nadnatychmiastowa") };
}

export function policyForFight(policy: ActionPolicy, log: CombatLogBuilder, legacy: boolean): ActionPolicy
{
  const strategy = policy.forFight?.(legacy) ?? policy;
  const decide = strategy.decide;
  if (legacy && decide) return { name: strategy.name, chooseAction: strategy.chooseAction.bind(strategy) };
  if (!decide) return strategy;
  return {
    ...strategy,
    chooseAction(actor, target, actions, context)
    {
      const decision = decide(actor, target, actions, context);
      const phase = decisionPhase(actions, context);
      const declined = decision.action.kind === "pass";
      const threat = context?.kind === "reaction" || context?.kind === "shotReaction" ? context.threat : undefined;
      log.push({
        kind: "decision", actorId: actor.snapshot.id, targetId: target.snapshot.id, policy: strategy.name, phase,
        hp: actor.currentHp, ...budget(actor), declined,
        choice: declined ? "Rezygnacja" : actionLabel(decision.action),
        reason: decision.reason,
        ...(decision.alternative && { alternative: decision.alternative }),
        ...(threat && { threat }),
      });
      return decision.action;
    },
  };
}

export function skipUnavailableManeuver(
  actor: CombatantRuntime, target: CombatantRuntime, policy: ActionPolicy, log: CombatLogBuilder,
  phase: "maneuver" | "beforeAttack" = "maneuver",
): void
{
  const skipped = policy.skipUnavailable?.(actor, phase);
  if (skipped) log.push({
    kind: "decision", actorId: actor.snapshot.id, targetId: target.snapshot.id, policy: policy.name, phase,
    hp: actor.currentHp, ...budget(actor), choice: "Brak dostępnego manewru", declined: true, unavailable: true,
    reason: `Pominięty krok · ${skipped}. Brak dostępnego manewru w tej fazie.`,
  });
}

/** A missing opportunity is distinct from a deliberate refusal. */
export function explainBlockedReaction(
  actor: CombatantRuntime, target: CombatantRuntime, policy: ActionPolicy, threat: AttackThreat, log: CombatLogBuilder,
): void
{
  const reactions = actor.snapshot.maneuvers.filter(isReactiveManeuver);
  if (!reactions.length) return;
  const skipped = policy.skipUnavailable?.(actor, "reaction");
  const slots = budget(actor);
  const reason = !canAct(actor) ? "Postać nie może działać."
    : isStaggered(actor) ? "Oszołomienie wyklucza manewry."
    : isActionForbidden(actor, "maneuvers") ? "Obowiązuje zakaz manewrów."
    : reactions.every(m => m.castTime === "Natychmiastowa" ? !slots.immediate : !slots.instant)
      ? "Brak wolnej akcji wymaganego typu w tej rundzie."
    : reactions.every(m => m.warrior === "devilAegis") && threat.source !== "maneuver" && actor.resources.essence < DEVIL_AEGIS_COST
      ? `Diabelska Egida wymaga ${DEVIL_AEGIS_COST} esencji. Pozostało ${actor.resources.essence}.`
      : "Żadna reakcja nie spełnia warunków tego ataku, wyposażenia lub odnowienia.";
  log.push({
    kind: "decision", actorId: actor.snapshot.id, targetId: target.snapshot.id, policy: policy.name, phase: "reaction",
    hp: actor.currentHp, ...slots, choice: "Brak dostępnej reakcji", declined: true, unavailable: true, threat,
    reason: skipped ? `${reason} Pominięty krok · ${skipped}.` : reason,
  });
}
