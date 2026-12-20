import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/env', () => ({ adminApiKeys: ['valid'] }));
vi.mock('@/persistence/characters/characterRaceRepository', () => ({ setCharacterRace: vi.fn() }));

import { setCharacterRace } from '@/persistence/characters/characterRaceRepository';
import { CharacterMembershipConflictError, CharacterMembershipError } from '@/persistence/characters/characterMembershipErrors';
import { PUT } from './route';

const write = vi.mocked(setCharacterRace);
const context = { params: Promise.resolve({ id: 'character' }) };
function request(payload: unknown, key: string | null = 'valid') {
  return new Request('http://localhost/api/characters/character/compendium-race', {
    method: 'PUT', headers: { 'Content-Type': 'application/json', ...(key ? { 'x-api-key': key } : {}) },
    body: JSON.stringify(payload),
  });
}

describe('character race command', () => {
  beforeEach(() => { write.mockReset(); });

  it.each([[null, 401], ['bad', 403]] as const)('requires a valid key', async (key, status) => {
    expect((await PUT(request({ raceId: 'target', expectedRaceId: null }, key), context)).status).toBe(status);
    expect(write).not.toHaveBeenCalled();
  });

  it.each([{ raceId: 'target' }, { expectedRaceId: null }, { raceId: '', expectedRaceId: null },
    { raceId: null, expectedRaceId: null, strengthModifier: 1 }])('rejects invalid command %j', async payload => {
    expect((await PUT(request(payload), context)).status).toBe(400);
    expect(write).not.toHaveBeenCalled();
  });

  it('passes null as an explicit detach and returns the confirmed assignment', async () => {
    const result = { characterId: 'character', raceId: null, changed: true };
    write.mockResolvedValue(result);
    const response = await PUT(request({ raceId: null, expectedRaceId: 'old' }), context);
    expect(await response.json()).toEqual(result);
    expect(write).toHaveBeenCalledExactlyOnceWith('character', null, 'old', 'valid');
  });

  it.each([new CharacterMembershipConflictError(), new CharacterMembershipError(404, 'Rasa jest niedostępna.')])(
    'preserves domain error status $status', async error => {
      write.mockRejectedValue(error);
      expect((await PUT(request({ raceId: 'target', expectedRaceId: 'old' }), context)).status).toBe(error.status);
    },
  );
});
