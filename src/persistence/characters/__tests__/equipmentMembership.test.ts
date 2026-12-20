import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';
import { equipmentLimits } from '@/domain/characters/characterMembership';

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(), character: vi.fn(), inventoryItem: vi.fn(), update: vi.fn(), reload: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({ default: { $transaction: mocks.transaction } }));
import { setCharacterMembership } from '../characterMembershipRepository';

const tx = {
  character: { findUnique: mocks.character, update: mocks.update, findUniqueOrThrow: mocks.reload },
  inventoryItem: { findUnique: mocks.inventoryItem },
};
const setInventory = (present: boolean, expectedIds: string[]) =>
  setCharacterMembership('sheet', 'inventory', 'target', present, 'allowed', expectedIds);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.transaction.mockImplementation((write: (db: typeof tx) => unknown) => write(tx));
  mocks.character.mockResolvedValue({ apiKeys: ['allowed'], inventoryIds: [] });
  mocks.inventoryItem.mockResolvedValue({ id: 'target' });
  mocks.reload.mockResolvedValue({ inventory: [], inventoryIds: [] });
  mocks.update.mockResolvedValue({ inventory: [{ id: 'target' }], inventoryIds: ['target'] });
});

describe('equipment membership persistence', () => {
  it('connects an existing target and returns only the confirmed equipment category', async () => {
    await expect(setInventory(true, [])).resolves.toEqual({
      characterId: 'sheet', kind: 'inventory', entityId: 'target', present: true, changed: true,
      characterPatch: { inventory: [{ id: 'target' }], inventoryIds: ['target'] },
    });
    expect(mocks.inventoryItem).toHaveBeenCalledExactlyOnceWith({ where: { id: 'target' }, select: { id: true } });
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: 'sheet' }, data: { inventory: { connect: { id: 'target' } } },
      select: expect.objectContaining({ inventory: { omit: { characterIds: true } } }),
    });
  });

  it('returns 409 for a changing stale request and allows recovery with a fresh baseline', async () => {
    mocks.character.mockResolvedValue({ apiKeys: ['allowed'], inventoryIds: ['new'] });
    await expect(setInventory(true, [])).rejects.toMatchObject({ status: 409 });
    expect(mocks.update).not.toHaveBeenCalled();
    await expect(setInventory(true, ['new'])).resolves.toMatchObject({ changed: true });
  });

  it('preserves an over-limit collection, permits replay, and can detach an orphan', async () => {
    const ids = ['target', ...Array.from({ length: equipmentLimits.inventory }, (_, index) => String(index))];
    mocks.character.mockResolvedValue({ apiKeys: ['allowed'], inventoryIds: ids });
    mocks.reload.mockResolvedValue({ inventory: [{ id: 'target' }], inventoryIds: ids });
    await expect(setInventory(true, [])).resolves.toMatchObject({ changed: false });
    expect(mocks.update).not.toHaveBeenCalled();

    await expect(setCharacterMembership('sheet', 'inventory', 'extra', true, 'allowed', ids)).rejects.toMatchObject({ status: 422 });
    expect(mocks.update).not.toHaveBeenCalled();

    mocks.inventoryItem.mockResolvedValue(null);
    await expect(setInventory(true, ids)).rejects.toMatchObject({ status: 404 });
    await expect(setInventory(false, ids)).resolves.toMatchObject({ changed: true });
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: 'sheet' }, data: { inventoryIds: { set: ids.slice(1) } }, select: expect.anything(),
    });
  });

  it('checks current visibility again after a concurrent write conflict', async () => {
    mocks.character.mockResolvedValueOnce({ apiKeys: ['allowed'], inventoryIds: [] });
    mocks.character.mockResolvedValueOnce({ apiKeys: ['different'], inventoryIds: [] });
    mocks.update.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('write conflict', { code: 'P2034', clientVersion: 'test' }));
    await expect(setInventory(true, [])).rejects.toMatchObject({ status: 404 });
    expect(mocks.transaction).toHaveBeenCalledTimes(2);
    expect(mocks.inventoryItem).toHaveBeenCalledOnce();
    expect(mocks.update).toHaveBeenCalledOnce();
  });

  it('maps a nested write race to a conflict', async () => {
    mocks.update.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('record missing', { code: 'P2025', clientVersion: 'test' }));
    await expect(setInventory(true, [])).rejects.toMatchObject({ status: 409 });
    expect(mocks.transaction).toHaveBeenCalledOnce();
  });
});
