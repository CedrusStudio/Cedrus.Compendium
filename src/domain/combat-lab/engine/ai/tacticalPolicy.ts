import { flattenEffects, type Effect } from "../../effects/Effect";
import { availableAttack, type Action } from "../actionEconomy";
import { effectiveMaxHp, type CombatantRuntime } from "../CombatState";
import { damageScore, stanceChangeScore, valueScore, type ActionContext, type ActionPolicy, type PolicyDecision } from "./policy";
import { secondaryStanceAttackBanDelta } from "./stanceProjection";
import { DISTANCE_ST } from "../resolveRangedAttack";
import type { TacticalPolicyName } from "./policyNames";
import { actionLabel } from "./actionLabel";
import { ESSENCE_COST_WEIGHT, reactionEvaluation } from "./tacticalReaction";

const profiles = {
  aggressive: { damage: 1.6, defense: 0.3, control: 0.3, reserve: 0 },
  tacticalDefense: { damage: 0.75, defense: 1.6, control: 0.95, reserve: 0.4 },
  balanced: { damage: 1, defense: 1, control: 1, reserve: 2 },
  control: { damage: 0.8, defense: 0.65, control: 2.7, reserve: 1.5 },
  conserve: { damage: 1, defense: 0.9, control: 0.8, reserve: 8 },
} satisfies Record<TacticalPolicyName, { damage: number; defense: number; control: number; reserve: number }>;

function hasControl(effects: Effect[]): boolean
{
  return flattenEffects(effects).some(effect => effect.type === "control" ||
    (effect.type === "status" && (effect.status === "stun" || effect.status === "stagger")));
}

/** Conditional control gets its expected value from the shared effect scorer. */
function controlValue(action: Action, opponent: CombatantRuntime, damage: number, support: number): number
{
  if (action.kind !== "maneuver" || opponent.prone || opponent.controls.some(c => c.control === "stun")
    || opponent.statuses.some(s => s.status === "stun" || s.status === "stagger")) return 0;
  if (action.maneuver.warrior === "shieldAttack") return Math.max(0, damage - 2) * 0.5;
  return hasControl(action.maneuver.effects) ? Math.max(0, support) : 0;
}

export function tacticalPolicy(name: TacticalPolicyName): ActionPolicy
{
  const profile = profiles[name];

  function decide(self: CombatantRuntime, opponent: CombatantRuntime, available: Action[], context?: ActionContext): PolicyDecision
  {
    const reaction = context?.kind === "shotReaction" || context?.kind === "reaction"
      ? reactionEvaluation(self, opponent, context, available) : undefined;
    const distance = context?.kind === "maneuverChoice" || context?.kind === "beforeAttack" ? context.distanceST : undefined;
    const healthWeight = 1 + Math.max(0, 1 - self.currentHp / Math.max(1, effectiveMaxHp(self)));
    const attack = availableAttack(self);

    function score(action: Action): { value: number; reason: string }
    {
      if (action.kind === "pass")
      {
        const stance = available.some(option => option.kind === "stanceChange");
        const reason = reaction ? (reaction.hit === 0
          ? "Ten atak nie może trafić przy obecnych modyfikatorach."
          : reaction.later > 0
            ? "Zachowuje reakcję, ponieważ jej korzyść teraz jest zbyt mała wobec możliwego kolejnego zagrożenia."
            : "Spodziewana ochrona nie uzasadnia wydania reakcji.")
          : stance ? "Obecna postawa ma co najmniej taką samą wartość jak dostępne zmiany."
            : "Dostępny manewr ma zbyt małą wartość w stosunku do jego kosztu.";
        return { value: 0, reason };
      }

      if (reaction && action.kind === "maneuver")
      {
        const value = reaction.score(action, profile.defense, profile.damage, profile.control, profile.reserve);
        const reason = hasControl(action.maneuver.effects) && name === "control"
          ? "Reaguje, aby przerwać wrogą akcję."
          : reaction.turnRisk > 0
            ? "Reaguje na zagrożenie utraty możliwości działania."
            : "Spodziewana korzyść uzasadnia wydanie reakcji w tym oknie.";
        return { value, reason };
      }

      const damage = damageScore(self, opponent, action, distance);
      const nonDamage = valueScore(self, opponent, action, distance) - damage;
      const control = controlValue(action, opponent, damage, nonDamage);
      const support = action.kind === "maneuver" && action.maneuver.warrior !== "shieldAttack" ? nonDamage - control : nonDamage;
      let value = profile.damage * damage + profile.defense * support * healthWeight + profile.control * control;
      if (action.kind === "stanceChange")
      {
        if (context?.kind === "stanceChoice")
          value += profile.damage * secondaryStanceAttackBanDelta(
            self, opponent, action.stance, context.primary, context.distanceST ?? DISTANCE_ST.normalny,
          );
        // Test modifiers also matter when the stance changes no flat damage.
        value += stanceChangeScore(self, action.stance, effects =>
          effects.reduce((total, effect) => total + (effect.type === "stat" && effect.mode === "self"
            ? 0.3 * ((effect.fencingTest ?? 0) + (effect.fencing ?? 0) + (effect.martialArt ?? 0)
              + (effect.strength ?? 0) + (effect.dexterity ?? 0))
              + (self.snapshot.attackKind === "rangedPhysical" ? 0.6 * (effect.precision ?? 0) : 0)
              + (opponent.snapshot.attackKind === "rangedPhysical" ? 0.6 * (effect.reflex ?? 0) : 0)
            : 0), 0));
        return { value, reason: "Zmiana postawy daje większą spodziewaną korzyść niż pozostanie w obecnej." };
      }

      // An attack that can finish a wounded target competes with support actions.
      if (opponent.currentHp > 0 && damage >= opponent.currentHp + opponent.barrier)
        value += profile.damage * Math.min(damage, 3) * 0.5;

      if (action.kind === "maneuver")
      {
        if (attack && action.maneuver.castTime === "Pełnorundowa")
          value -= profile.damage * damageScore(self, opponent, attack, distance);
        if (action.maneuver.castTime === "Natychmiastowa" || action.maneuver.castTime === "Nadnatychmiastowa")
          value -= 0.3 * profile.reserve;
      }
      else if (action.kind === "spell" && action.spell.costEssence > 0)
      {
        value -= ESSENCE_COST_WEIGHT * action.spell.costEssence;
      }

      const reason = profile.control * control > Math.max(profile.damage * damage, profile.defense * support * healthWeight)
        ? "Ograniczenie możliwości działania przeciwnika ma największą wartość."
        : profile.defense * support * healthWeight > profile.damage * damage && support > 0
          ? "Ochrona lub odzyskanie PŻ ma większą wartość przy obecnym poziomie zdrowia."
          : "Spodziewane obrażenia po uwzględnieniu kosztu akcji dają najlepszy wynik.";
      return { value, reason };
    }

    let best = { action: available[0]!, ...score(available[0]!) };
    let alternative: typeof best | undefined;
    for (const action of available.slice(1))
    {
      const candidate = { action, ...score(action) };
      if (candidate.value > best.value)
      {
        alternative = best;
        best = candidate;
      }
      else if (!alternative || candidate.value > alternative.value) alternative = candidate;
    }
    return {
      action: best.action,
      reason: best.reason,
      ...(alternative && { alternative: actionLabel(alternative.action) }),
    };
  }

  return { name, decide, chooseAction: (self, opponent, available, context) => decide(self, opponent, available, context).action };
}
