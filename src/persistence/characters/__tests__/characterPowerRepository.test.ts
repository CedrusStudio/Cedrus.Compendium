import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateDefaultPower } from '@/domain/characters/combat/Power';
import { membershipSnapshot } from '@/domain/characters/characterMembership';
import { toPowerPersistenceModel } from '@/persistence/mappings/characterMapping';

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(), character: vi.fn(), specification: vi.fn(), specifications: vi.fn(), update: vi.fn(), rawCommand: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({ default: { $transaction: mocks.transaction } }));
import { changeCharacterPower } from '../characterPowerRepository';

const tx = {
  $runCommandRaw: mocks.rawCommand,
  character: { findUnique: mocks.character, update: mocks.update },
  powerSpecification: { findUnique: mocks.specification, findMany: mocks.specifications },
};
const { id, spells, ...power } = { ...CreateDefaultPower(), powerSpecificationId: 'spec' };
const stored = toPowerPersistenceModel({ id, spells, ...power });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.transaction.mockImplementation((write: (db: typeof tx) => unknown) => write(tx));
  mocks.character.mockResolvedValue({ ...membershipSnapshot({ powerSpecificationsIds: ['unrelated'] }), apiKeys: ['allowed'] });
  mocks.update.mockResolvedValue(membershipSnapshot({ powerSpecificationsIds: ['spec', 'unrelated'] }));
  mocks.specification.mockResolvedValue({ id: 'spec' });
  mocks.specifications.mockResolvedValue([{ id: 'spec' }]);
  mocks.rawCommand.mockResolvedValue({ n: 1, nModified: 1, ok: 1 });
});

describe('power instance persistence', () => {
  it('uses the editor power fields and connects only the requested specification', async () => {
    await expect(changeCharacterPower('sheet', id, { action: 'create', power, expectedPowers: [] }, 'allowed'))
      .resolves.toEqual({ characterId: 'sheet', powerId: id, changed: true });
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { powers: [stored], powerSpecifications: { connect: [{ id: 'spec' }] } },
    }));
  });

  it('recognizes replay by instance ID while validating the specification', async () => {
    mocks.character.mockResolvedValue({ powers: [{ ...stored, spellsIds: ['spell'] }], apiKeys: ['allowed'] });
    const create = { action: 'create' as const, power, expectedPowers: [] };
    await expect(changeCharacterPower('sheet', id, create, 'allowed')).resolves.toMatchObject({ changed: false });
    await expect(changeCharacterPower('sheet', id, { ...create, power: { ...power, level: power.level + 1 } }, 'allowed'))
      .rejects.toMatchObject({ status: 409 });
    mocks.specification.mockResolvedValueOnce(null);
    await expect(changeCharacterPower('sheet', id, create, 'allowed')).rejects.toMatchObject({ status: 404 });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('allows another instance with the same specification without rewriting its projection', async () => {
    mocks.character.mockResolvedValue({ powers: [stored], powerSpecificationsIds: ['spec', 'unrelated'], apiKeys: ['allowed'] });
    const second = '01ARZ3NDEKTSV4RRFFQ69G5FAW';
    await expect(changeCharacterPower('sheet', second, { action: 'create', power, expectedPowers: [stored] }, 'allowed'))
      .resolves.toMatchObject({ changed: true });
    expect(mocks.rawCommand).toHaveBeenCalledTimes(2);
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ data: { powers: [stored, { ...stored, id: second }] } }));
  });

  it('disconnects the final use while leaving unrelated catalog links intact', async () => {
    mocks.character.mockResolvedValue({ powers: [stored], powerSpecificationsIds: ['spec', 'unrelated'], apiKeys: ['allowed'] });
    const command = { action: 'remove' as const, expectedPowers: [stored] };
    await expect(changeCharacterPower('sheet', id, command, 'allowed')).resolves.toMatchObject({ changed: true });
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { powers: [], powerSpecifications: { disconnect: [{ id: 'spec' }] } },
    }));
  });

  it('refuses removal of a populated or stale instance', async () => {
    const withSpell = { ...stored, spellsIds: ['spell'] };
    mocks.character.mockResolvedValue({ powers: [withSpell], powerSpecificationsIds: ['spec'], apiKeys: ['allowed'] });
    await expect(changeCharacterPower('sheet', id, { action: 'remove', expectedPowers: [stored] }, 'allowed'))
      .rejects.toMatchObject({ status: 409 });
    await expect(changeCharacterPower('sheet', id, { action: 'remove', expectedPowers: [withSpell] }, 'allowed'))
      .rejects.toMatchObject({ status: 422 });
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
