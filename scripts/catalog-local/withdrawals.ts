import { flattenEffects } from "@/domain/combat-lab/effects/Effect";
import { effectsAuthoringSchema } from "@/domain/combat-lab/effects/effectAuthoringSchema";
import { canonicalJson, reviewSnapshot } from "@/domain/data-quality/dataChangeSet";
import { maneuverProjection, readCatalogManeuver, reviewCatalogManeuver } from "./maneuvers";
import { withdrawalDecision } from "./withdrawals-decisions";

/** Qualify one reviewed true-to-false transition against the original and the rehearsal. */
export function reviewWithdrawal(
  before: Record<string, unknown>,
  row: Record<string, unknown>,
): { category: string; reason: string; patch: Record<string, unknown> }
{
  if (typeof before.id !== "string" || !before.id || before.id !== row.id ||
    typeof before.name !== "string" || typeof before.grade !== "number" ||
    before.simulatable !== true || row.simulatable !== false)
    throw new Error("Expected matching maneuver records with a true-to-false transition.");

  const reviewed = withdrawalDecision(before.name, before.grade);
  const original = reviewSnapshot(before);
  if (!reviewed || original.hash !== reviewed.sourceHash)
    throw new Error("The withdrawn maneuver does not match the reviewed original rank.");

  const expected = reviewSnapshot({ ...before, ...reviewCatalogManeuver(before).patch });
  if (expected.hash !== reviewSnapshot(row).hash || expected.content.simulatable !== false ||
    canonicalJson(expected.content.effects) !== "[]")
    throw new Error("The withdrawn maneuver does not match the reviewed rehearsal.");

  const { decision } = reviewed;
  const { category, reason } = decision;
  if (category !== "supported")
    return { category, reason, patch: {
      ...(decision.description && { description: decision.description }),
      unsupportedReason: reason,
    } };

  const effects = effectsAuthoringSchema.parse(decision.effects);
  if (flattenEffects(effects).some(effect => effect.type === "damage"))
    throw new Error("A proposal for a withdrawn maneuver would create a separate damage source.");

  const patch = { description: decision.description, effects, simulatable: true, unsupportedReason: null };
  const proposal = readCatalogManeuver({ ...row, ...patch });
  const projection = maneuverProjection(proposal.definition);
  if (!proposal.valid || projection.unsupported || projection.marker ||
    canonicalJson(projection.effects) !== canonicalJson(effects))
    throw new Error("The current duel projection rejected or changed the proposed mapping.");

  return { category, reason, patch };
}
