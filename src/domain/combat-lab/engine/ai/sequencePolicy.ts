import { availableReactiveManeuvers, type Action } from "../actionEconomy";
import type { CombatantRuntime } from "../CombatState";
import type { ActionPolicy } from "./policy";
import { HOLD_REACTION } from "./policyNames";
import { decisionPhase, scriptedManeuverPhase } from "./decisionPhase";

function awaitsFlashReaction(actor: CombatantRuntime, wanted: string): boolean
{
  return availableReactiveManeuvers(actor).some(action =>
    action.kind === "maneuver" && action.maneuver.warrior === "flash" && action.maneuver.name === wanted);
}

/** One private cursor per fight. A stance declaration cannot consume a reaction step. */
export function createSequencePolicy(sequence: readonly string[]): ActionPolicy
{
  let step = 0;
  const decide: NonNullable<ActionPolicy["decide"]> = (self, _opponent, available, context) =>
  {
    const phase = decisionPhase(available, context);
    const fallback = available.find(a => a.kind === "attack" || a.kind === "ranged")
      ?? available.find(a => a.kind === "pass") ?? available[0]!;
    if (phase === "stance")
      return { action: fallback, reason: "Sekwencja manewrów pozostawia dotychczasową postawę." };
    if (phase === "attack")
      return { action: fallback, reason: "Po deklaracji wykonaj dostępny atak bez przesuwania sekwencji." };
    if (!sequence.length)
      return { action: fallback, reason: "Pusta sekwencja. Pomiń manewr." };

    const index = step % sequence.length;
    const wanted = sequence[index]!;
    const label = `Krok ${index + 1} z ${sequence.length} · ${wanted}`;
    if (wanted === HOLD_REACTION)
    {
      if (phase !== "reaction") return { action: fallback, reason: `${label} czeka na okazję do obrony.` };
      step++;
      return { action: fallback, reason: `${label}. Zachowaj akcję na później.` };
    }
    const match = available.find(a => a.kind === "maneuver" && a.maneuver.name === wanted);
    if (!match)
    {
      const known = self.snapshot.maneuvers.filter(m => m.name === wanted);
      if ((phase === "beforeAttack" && awaitsFlashReaction(self, wanted)) ||
        (context?.kind === "maneuverChoice" && context.deferred === wanted) ||
        (known.length && !known.some(m => scriptedManeuverPhase(m) === phase)))
        return { action: fallback, reason: `${label} czeka na właściwy moment.` };
    }

    step++;
    if (match) return { action: match, reason: `${label}. Wykonaj manewr.` };
    return { action: fallback, reason: `${label}. Manewr niedostępny, pomiń krok.` };
  };
  return {
    name: "scripted",
    skipUnavailable(actor, phase)
    {
      if (!sequence.length) return;
      const wanted = sequence[step % sequence.length]!;
      if (wanted === HOLD_REACTION) return;
      if (!actor.snapshot.maneuvers.some(m => m.name === wanted && scriptedManeuverPhase(m) === phase)) return;
      if (phase === "beforeAttack" && awaitsFlashReaction(actor, wanted)) return;
      step++;
      return wanted;
    },
    decide,
    chooseAction: (...args): Action => decide(...args).action,
  };
}
