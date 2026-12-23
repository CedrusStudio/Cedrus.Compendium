/** Resolve the same serialized strategy in workers and on replay. */
import type { SavedPolicy } from "@/domain/combat-lab/persistence/SavedSimulation";
import type { ActionPolicy } from "@/domain/combat-lab/engine/ai/policy";
import { greedyDamagePolicy, valuePolicy, basicAttackPolicy, scriptedPolicy } from "@/domain/combat-lab/engine/ai/policy";
import { tacticalPolicy } from "./tacticalPolicy";
import { isTacticalPolicyName } from "./policyNames";
import { getPolicyPlugin } from "@/domain/combat-lab/plugins/registry";

export function resolvePolicy(policy: SavedPolicy | undefined): ActionPolicy | undefined
{
  if (!policy) return undefined;
  if (isTacticalPolicyName(policy.name)) return tacticalPolicy(policy.name);
  switch (policy.name)
  {
    case "greedyDamage":
      return greedyDamagePolicy;
    case "value":
      return valuePolicy;
    case "basicAttack":
      return basicAttackPolicy;
    case "scripted":
      return scriptedPolicy(policy.sequence ?? []);
    default:
    {
      const plugin = getPolicyPlugin(policy.name);
      if (!plugin) throw new Error("Simulation requires an unavailable policy.");
      return plugin.create(policy.config);
    }
  }
}
