import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(), character: vi.fn(), race: vi.fn(), update: vi.fn(), rawCommand: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({ default: { $transaction: mocks.transaction } }));
import { setCharacterRace } from '../characterRaceRepository';

const tx = {
  $runCommandRaw: mocks.rawCommand,
  character: { findUnique: mocks.character, update: mocks.update },
  race: { findUnique: mocks.race },
};
const setRace = (raceId: string | null, expectedRaceId: string | null) =>
  setCharacterRace('sheet', raceId, expectedRaceId, 'allowed');

beforeEach(() => {
  vi.resetAllMocks();
  mocks.transaction.mockImplementation((write: (db: typeof tx) => unknown) => write(tx));
  mocks.character.mockResolvedValue({ apiKeys: ['allowed'], raceId: 'A' });
  mocks.race.mockResolvedValue({ id: 'B' });
  mocks.rawCommand.mockResolvedValue({ n: 1, nModified: 1, ok: 1 });
  mocks.update.mockImplementation(async ({ data }) => ({ raceId: data.raceId }));
});

describe('race assignment persistence', () => {
  it('replaces an accessible race without changing other character fields', async () => {
    await expect(setRace('B', 'A')).resolves.toEqual({ characterId: 'sheet', raceId: 'B', changed: true });
    expect(mocks.rawCommand).toHaveBeenCalledTimes(2);
    expect(mocks.rawCommand).toHaveBeenNthCalledWith(1, {
      update: 'races',
      updates: [{ q: { _id: 'B', _compendiumRaceAssignment: { $exists: false } }, u: { $set: { _compendiumRaceAssignment: true } } }],
    });
    expect(mocks.rawCommand).toHaveBeenNthCalledWith(2, {
      update: 'races',
      updates: [{ q: { _id: 'B', _compendiumRaceAssignment: true }, u: { $unset: { _compendiumRaceAssignment: '' } } }],
    });
    expect(mocks.rawCommand).toHaveBeenCalledBefore(mocks.update);
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith({ where: { id: 'sheet' }, data: { raceId: 'B' }, select: { raceId: true } });
  });

  it('detaches an orphan and allows repeated desired states without writes', async () => {
    mocks.character.mockResolvedValueOnce({ apiKeys: ['allowed'], raceId: 'B' });
    await expect(setRace('B', 'A')).resolves.toMatchObject({ changed: false });
    expect(mocks.update).not.toHaveBeenCalled();
    await expect(setRace(null, 'A')).resolves.toMatchObject({ raceId: null, changed: true });
    mocks.character.mockResolvedValueOnce({ apiKeys: ['allowed'] });
    await expect(setRace(null, 'A')).resolves.toMatchObject({ raceId: null, changed: false });
    expect(mocks.update).toHaveBeenCalledOnce();
    expect(mocks.rawCommand).not.toHaveBeenCalled();
  });

  it('rejects stale changes and missing catalog targets before writing', async () => {
    await expect(setRace('B', null)).rejects.toMatchObject({ status: 409 });
    mocks.race.mockResolvedValueOnce(null);
    await expect(setRace('B', 'A')).rejects.toMatchObject({ status: 404 });
    expect(mocks.rawCommand).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('rejects an unavailable character before reading the destination or writing', async () => {
    mocks.character.mockResolvedValueOnce({ apiKeys: ['different'], raceId: 'A' });
    await expect(setRace('B', 'A')).rejects.toMatchObject({ status: 404 });
    expect(mocks.race).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('reports a catalog delete conflict and leaves the character untouched', async () => {
    mocks.rawCommand.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('write conflict', { code: 'P2034', clientVersion: 'test' }));
    await expect(setRace('B', 'A')).rejects.toMatchObject({ status: 409 });
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
