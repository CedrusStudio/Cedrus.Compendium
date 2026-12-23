import { describe, expect, it } from 'vitest';
import { applyMembershipResult } from '../characterMembershipResult';
import type { CharacterWithRelations } from '@/persistence/mappings/characterMapping';

describe('confirmed membership response cache merge', () => {
  const original = { id: 'a', description: 'Original', maneuvers: [], maneuversIds: [], perks: [{ id: 'old' }], perksIds: ['old'] } as unknown as CharacterWithRelations;
  it('updates only the confirmed relation and its snapshot, preserving all other form preconditions', () => {
    const result = applyMembershipResult(original, { characterId: 'a', kind: 'maneuvers', entityId: 'new', present: true, changed: true,
      characterPatch: { maneuvers: [{ id: 'new' }] as never, maneuversIds: ['new'], perksIds: ['external'] } });
    expect(result).toMatchObject({ maneuversIds: ['new'], perksIds: ['old'], description: 'Original' });
    expect(original.maneuversIds).toEqual([]);
  });
  it('refreshes duel counts only for the patched category and marks its inverse data unavailable', () => {
    const perks = { resolved: 1, unresolved: 0, duplicates: 0, reverseChecked: 1, directWithoutReverse: 1, outsideDirect: 0 };
    const maneuvers = { ...perks, unresolved: 1 };
    const cached = { ...original, duelMembership: { perks, maneuvers } };
    const result = applyMembershipResult(cached, {
      characterId: 'a', kind: 'maneuvers', entityId: 'old', present: false, changed: true,
      characterPatch: { maneuvers: [{ id: 'rank' } as never], maneuversIds: ['rank', 'rank'] },
    });
    expect(result?.duelMembership).toEqual({
      perks, maneuvers: { resolved: 1, unresolved: 0, duplicates: 1, reverseChecked: 0, directWithoutReverse: 0, outsideDirect: 0 },
    });
    expect(cached.duelMembership.maneuvers).toBe(maneuvers);
  });

  it('does not apply another character or incomplete/old server responses', () => {
    const result = { characterId: 'b', kind: 'maneuvers' as const, entityId: 'new', present: true, changed: true };
    expect(applyMembershipResult(original, result)).toBeUndefined();
    expect(applyMembershipResult(original, { ...result, characterId: 'a', characterPatch: { maneuversIds: ['new'] } })).toBeUndefined();
  });
});
