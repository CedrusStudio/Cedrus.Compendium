import type { ActionPolicy, AttackThreat } from "@/domain/combat-lab/engine/ai/policy";

export type Timing = "early" | "reserve";

export function spendGuard(timing: Timing, threat: AttackThreat | undefined, hp: number, maxHp: number)
{
  if (timing === "early") return true;
  const raw = threat?.expectedDamage ?? 0;
  return raw > 0 && (raw * 4 >= maxHp || raw >= hp);
}

/** V3 counterfactual only. Preserve every other choice, including alternative reactions. */
export function guardTiming(base: ActionPolicy, id: string, timing: Timing): ActionPolicy
{
  const fallback = base.decide;
  if (!fallback) throw new Error("Guard timing requires a tactical decision policy.");
  const decide: NonNullable<ActionPolicy["decide"]> = (self, rival, actions, context) =>
  {
    if (context?.kind !== "reaction" && context?.kind !== "shotReaction")
      return fallback(self, rival, actions, context);
    const guard = actions.find(a => a.kind === "maneuver" && a.maneuver.id === id && a.maneuver.warrior === "guard");
    if (!guard) return fallback(self, rival, actions, context);
    if (spendGuard(timing, context.threat, self.currentHp, self.snapshot.maxHp))
      return { action: guard, reason: "V3: " + timing };
    return fallback(self, rival, actions.filter(a => a !== guard), context);
  };
  return { name: base.name + "-" + timing, decide, chooseAction: (...args) => decide(...args).action };
}
