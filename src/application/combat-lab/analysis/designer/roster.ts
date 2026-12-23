import type { Character } from "@/domain/characters/Character";
import { buildSnapshotFromSelection, duelCardAbilities, type CombatantSelection } from "../../builder/combatantSelection";
import { reviewCombatantProfile } from "../../builder/combatantProfileReview";

// Freeze source-card evidence alongside the snapshots for the Designer UI.
export function captureRoster(roster: CombatantSelection[], byId: ReadonlyMap<string, Character>)
{
  const cards = roster.flatMap(selection => {
    const character = byId.get(selection.characterId);
    if (!character) return [];
    const snapshot = buildSnapshotFromSelection(character, selection);
    const profileReview = reviewCombatantProfile(duelCardAbilities(character), snapshot, selection);
    return [{ snapshot, membership: character.duelMembership, profileReview }];
  });
  return {
    entries: cards.map(({ snapshot }) => snapshot),
    memberships: new Map(cards.map(({ snapshot, membership }) => [snapshot.id, membership])),
    profileReviews: new Map(cards.map(({ snapshot, profileReview }) => [snapshot.id, profileReview])),
  };
}
