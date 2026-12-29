import type { Maneuver } from "@/domain/characters/combat/Maneuver";
import { toManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import { duelManeuver, maneuverOmission } from "@/domain/combat-lab/engine/ruleCoverage";

export function classifyCatalogManeuver(maneuver: Maneuver) {
  const definition = toManeuverDefinition(maneuver);
  const active = duelManeuver(definition);
  const excluded = active.simulatable === false;
  const needsProfile = excluded && definition.simulatable !== false &&
    !maneuverOmission(duelManeuver(definition, true));
  const requiresManualResolution = !needsProfile && !!maneuverOmission(active);

  return { active, excluded, needsProfile, requiresManualResolution };
}
