import type { Action } from "../actionEconomy";
import { isReactiveManeuver } from "../actionEconomy";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import type { ActionPolicy } from "./policy";
import { HOLD_REACTION } from "./policyNames";
import { decisionPhase, type DecisionPhase } from "./decisionPhase";

function maneuverPhase(maneuver: ManeuverDefinition): DecisionPhase
{
  if (maneuver.warrior === "trickKick") return "beforeMelee";
  if (maneuver.warrior === "preciseStrike") return "reroll";
  return isReactiveManeuver(maneuver) ? "reaction" : "maneuver";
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
      if ((context?.kind === "maneuverChoice" && context.deferred === wanted) ||
        (known.length && !known.some(m => maneuverPhase(m) === phase)))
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
      if (!actor.snapshot.maneuvers.some(m => m.name === wanted && maneuverPhase(m) === phase)) return;
      step++;
      return wanted;
    },
    decide,
    chooseAction: (...args): Action => decide(...args).action,
  };
}
