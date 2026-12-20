import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateDefaultPower } from '@/domain/characters/combat/Power';

vi.mock('@/lib/env', () => ({ adminApiKeys: ['valid'] }));
vi.mock('@/persistence/characters/characterPowerRepository', () => ({ changeCharacterPower: vi.fn() }));

import { changeCharacterPower } from '@/persistence/characters/characterPowerRepository';
import { PUT } from './route';

const write = vi.mocked(changeCharacterPower);
const { id: powerId, spells, ...power } = { ...CreateDefaultPower(), powerSpecificationId: 'spec' };
const create = { action: 'create', power, expectedPowers: [] } as const;
const remove = { action: 'remove', expectedPowers: [] } as const;
const segment = (id = powerId) => ({ params: Promise.resolve({ id: 'sheet', powerId: id }) });
function request(body: unknown, key: string | null = 'valid') {
  return new Request('http://localhost/api/characters/sheet/compendium-powers/power', {
    method: 'PUT', headers: { 'Content-Type': 'application/json', ...(key ? { 'x-api-key': key } : {}) },
    body: JSON.stringify(body),
  });
}

describe('character power instance command', () => {
  beforeEach(() => { write.mockReset(); });

  it.each([[null, 401], ['bad', 403]] as const)('requires a valid key', async (key, status) => {
    expect((await PUT(request(create, key), segment())).status).toBe(status);
    expect(write).not.toHaveBeenCalled();
  });

  it.each([create, remove])('passes the original instances and explicit $action target to persistence', async body => {
    const result = { characterId: 'sheet', powerId, changed: true };
    write.mockResolvedValue(result);
    const response = await PUT(request(body), segment());
    expect(await response.json()).toEqual(result);
    expect(write).toHaveBeenCalledExactlyOnceWith('sheet', powerId, body, 'valid');
  });

  it.each([{ ...create, expectedPowers: undefined }, { ...create, power: { ...power, spells } },
    { ...create, power: { ...power, level: 21 } }, { action: 'delete', expectedPowers: [] }])(
    'rejects malformed, over-specified or invalid commands (%j)', async body => {
      expect((await PUT(request(body), segment())).status).toBe(400);
      expect(write).not.toHaveBeenCalled();
    },
  );

  it('rejects a non-ULID new instance ID while accepting historical removal IDs', async () => {
    expect((await PUT(request(create), segment('historical'))).status).toBe(400);
    expect(write).not.toHaveBeenCalled();
    write.mockResolvedValue({ characterId: 'sheet', powerId: 'historical', changed: true });
    expect((await PUT(request(remove), segment('historical'))).status).toBe(200);
    expect(write).toHaveBeenCalledExactlyOnceWith('sheet', 'historical', remove, 'valid');
  });
});
