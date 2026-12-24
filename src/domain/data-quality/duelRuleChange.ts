import { restoredRanks } from "../combat-lab/engine/restoredManeuvers";
import type { RestoredRule } from "../combat-lab/engine/restoredRules";

// Fingerprints include all reviewed content and context. Only the two
// December 23 bases qualify. An arbitrary manual exclusion must stay manual.
export const duelRuleInputs = {
  snakeMove: {
    original: "ef74ab5ec022b4e070ab3b2acc79c585c25c20e5907e1661bde70f157d53a527",
    qualified: "eac0bc1d4a2477071f57d62beb29a33a84db50cbeaead98d38b0c44feb3f2377",
  },
  wingSpread: {
    original: "d52df4912408140ab12ec204ec9d99ca474740cc0cb0b5162b499c8735e5a4f9",
    qualified: "d913c96e72fbb6faa10dc873613331a366292a8a0909e4f8b131b78ee15939cf",
  },
  vampireBarrier: {
    original: "ed7e128cbc7cced44fd99c90b305bd8bb3f1ee3d79905b95414897f763a0f9c7",
    qualified: "ee47bb5726f24259bba14efa86de660ae3b13f36d34b1f1d644bcbf64ccf09db",
  },
  devilAegis: {
    original: "921419e3746441d9aecf85a5b531e3cb6f87cf1cb43d4491e260740660958323",
    qualified: "2dcb6f8a2b7a97b3f920d6fb54f817d20f0d25c828aed727acbb89e9a6c7b76f",
  },
} as const satisfies Record<RestoredRule, { original: string; qualified: string }>;

export function duelRulePatch(rule: RestoredRule)
{
  const rank = restoredRanks.find(entry => entry.rule === rule);
  if (!rank) throw new Error("Missing reviewed duel rank.");
  return { description: rank.proposal, effects: [], simulatable: null, unsupportedReason: null };
}

/** A dedicated Lab rule has no generic stat. A partial patch is never sufficient. */
export function isDuelRulePatch(collection: string, beforeHash: string, patch: Record<string, unknown>): boolean
{
  if (collection !== "Maneuver" || Object.keys(patch).length !== 4 ||
      !Array.isArray(patch.effects) || patch.effects.length !== 0 ||
      patch.simulatable !== null || patch.unsupportedReason !== null) return false;

  return restoredRanks.some(({ rule, proposal }) => {
    const input = duelRuleInputs[rule];
    return (input.original === beforeHash || input.qualified === beforeHash) && patch.description === proposal;
  });
}
