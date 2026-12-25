import type { ManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import type { ActionPolicy } from "@/domain/combat-lab/engine/ai/policy";
import { isDuel6CompatibleSnapshot } from "@/domain/combat-lab/persistence/reproduceFight";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";
import { fighter, study as baseline } from "../warrior-balance/scenario";

export const study = {
  ...baseline, id: "W7-SOURCES-1",
  phases: { screening: 200001, confirmation: 900001 },
  stances: ["none", "defensive"], variants: ["joined", "split"], cooldowns: [1, 3],
} as const;

export type Variant = typeof study.variants[number];
export type Cooldown = typeof study.cooldowns[number];

const policy: ActionPolicy = {
  name: "Use the only action offered",
  chooseAction: (_self, _opponent, options) => options.find(o => o.kind !== "pass") ?? { kind: "pass" },
};

// The split is a deliberate counterfactual. Neither arm depends on a live catalog record.
function source(variant: Variant, cooldown: Cooldown): ManeuverDefinition
{
  return {
    id: variant, name: variant, grade: 1, price: 1, tags: [], hardRequirements: [], description: "",
    castTime: "Standardowa", cost: { castTime: "Standardowa" }, cooldown,
    effects: [variant === "joined" ? { type: "roll", modifier: "meleeDamage", bonus: 6 }
      : { type: "damage", damage: { amount: 0, grade: 0, bonus: 6 }, damageType: "zwyczajne" }],
  };
}

export function configurations(cooldown: Cooldown)
{
  return study.protections.flatMap(armor => study.stances.flatMap(stance => {
    const focal = fighter("focal", armor, stance);
    return study.roles.flatMap(role => study.variants.map(variant => {
      const opponent = fighter("opponent", 5, "none");
      opponent.offenses[0]!.damageBonus.bonus -= 6;
      opponent.maneuvers = [source(variant, cooldown)];
      if (!isDuel6CompatibleSnapshot(opponent)) throw new Error("W7 requires duel-6 inputs");
      return {
        armor, stance, role, variant, cooldown,
        fight: (seed: number) => runCombat(role === "A" ? focal : opponent, role === "A" ? opponent : focal, {
          seed, legacyDuel: true, legacyInitiative: true, legacyReactionWindows: true, legacyFollowUpStrike: true,
          maxRounds: study.rounds, policyA: policy, policyB: policy,
        }),
      };
    }));
  }));
}
export type Assignment = ReturnType<typeof configurations>[number];
