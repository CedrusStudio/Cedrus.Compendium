import type { Character } from "@/domain/characters/Character";
import { buildSnapshotFromSelection, type CombatantSelection } from "../../builder/combatantSelection";

// Membership describes the source card when the roster was frozen. Keep it
// separate from the engine configuration, worker request and portable receipt.
export function captureRoster(roster: CombatantSelection[], byId: ReadonlyMap<string, Character>)
{
  const entries = roster.map(selection => buildSnapshotFromSelection(byId.get(selection.characterId)!, selection));
  const memberships = new Map(entries.map(({ id }) => [id, byId.get(id)?.duelMembership]));
  return { entries, memberships };
}
