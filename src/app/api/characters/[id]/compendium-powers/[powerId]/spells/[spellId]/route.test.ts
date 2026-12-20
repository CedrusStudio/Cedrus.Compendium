import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/env', () => ({ adminApiKeys: ['valid'] }));
vi.mock('@/persistence/characters/characterPowerSpellRepository', () => ({ setCharacterPowerSpell: vi.fn() }));

import { setCharacterPowerSpell } from '@/persistence/characters/characterPowerSpellRepository';
import { CharacterMembershipError } from '@/persistence/characters/characterMembershipErrors';
import { PUT } from './route';

const write = vi.mocked(setCharacterPowerSpell);
const params = { params: Promise.resolve({ id: 'sheet', powerId: 'P', spellId: 'S' }) };
const expectedMembership = { powers: [], spellsIds: [], powerSpecificationsIds: [] };
const command = { present: true, expectedMembership };

function request(body: unknown = command, key: string | null = 'valid') {
  return new Request('http://localhost/api/characters/sheet/compendium-powers/P/spells/S', {
    method: 'PUT', headers: { 'Content-Type': 'application/json', ...(key ? { 'x-api-key': key } : {}) },
    body: JSON.stringify(body),
  });
}

describe('character power spell command', () => {
  beforeEach(() => { write.mockReset(); });

  it.each([[null, 401], ['bad', 403]] as const)('requires a valid key', async (key, status) => {
    expect((await PUT(request(command, key), params)).status).toBe(status);
    expect(write).not.toHaveBeenCalled();
  });

  it.each([{ present: true }, { present: true, expectedMembership: { spellsIds: [] } }, { ...command, name: 'Unexpected' }])(
    'rejects invalid command %j', async body => {
      expect((await PUT(request(body), params)).status).toBe(400);
      expect(write).not.toHaveBeenCalled();
    },
  );

  it('passes the explicit destination and the complete baseline to persistence', async () => {
    const result = { characterId: 'sheet', powerId: 'P', spellId: 'S', present: true, changed: true };
    write.mockResolvedValue(result);
    expect(await (await PUT(request(), params)).json()).toEqual(result);
    expect(write).toHaveBeenCalledExactlyOnceWith('sheet', 'P', 'S', command, 'valid');
  });

  it.each([404, 409, 422])('preserves expected status %s', async status => {
    write.mockRejectedValue(new CharacterMembershipError(status, 'Expected'));
    expect((await PUT(request(), params)).status).toBe(status);
  });
});
