import { beforeEach, describe, expect, it, vi } from 'vitest';
import { membershipSnapshot, type SpellMembership } from '@/domain/characters/characterMembership';
import { defaultPower } from '@/domain/characters/combat/Power';
import { powerSpellLimit } from '@/persistence/schemas/characters/combat/powerSchema';
import { toPowerPersistenceModel } from '@/persistence/mappings/characterMapping';

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(), character: vi.fn(), spell: vi.fn(), update: vi.fn(), rawCommand: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({ default: { $transaction: mocks.transaction } }));
import { setCharacterPowerSpell } from '../characterPowerSpellRepository';

const tx = {
  $runCommandRaw: mocks.rawCommand,
  character: { findUnique: mocks.character, update: mocks.update },
  spell: { findUnique: mocks.spell },
};
const first = toPowerPersistenceModel({ ...defaultPower, id: 'P', powerSpecificationId: 'spec', spells: [] });
const second = { ...first, id: 'Q' };
const initial = membershipSnapshot({ powerSpecificationsIds: ['spec'], powers: [first, second] });
const write = (powerId: string, present: boolean, expectedMembership: SpellMembership = initial) => {
  const { powers, spellsIds, powerSpecificationsIds } = expectedMembership;
  return setCharacterPowerSpell('sheet', powerId, 'S', { present, expectedMembership: { powers, spellsIds, powerSpecificationsIds } }, 'allowed');
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.transaction.mockImplementation((work: (db: typeof tx) => unknown) => work(tx));
  mocks.character.mockResolvedValue({ ...initial, apiKeys: ['allowed'] });
  mocks.update.mockResolvedValue({ id: 'sheet' });
  mocks.spell.mockResolvedValue({ id: 'S' });
  mocks.rawCommand.mockResolvedValue({ n: 1, nModified: 1, ok: 1 });
});

describe('spell membership on a specific power', () => {
  it('connects the first occurrence in both the power and the global relation', async () => {
    await expect(write('P', true)).resolves.toEqual({ characterId: 'sheet', powerId: 'P', spellId: 'S', present: true, changed: true });
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: 'sheet' }, select: { id: true },
      data: { powers: [{ ...first, spellsIds: ['S'] }, second], spells: { connect: { id: 'S' } } },
    });
    expect(mocks.rawCommand).not.toHaveBeenCalled();
  });

  it('locks a spell when adding or detaching it leaves the global relation unchanged', async () => {
    const assigned = { ...first, spellsIds: ['S'] };
    const before = membershipSnapshot({ powers: [assigned, second], spellsIds: ['S'], powerSpecificationsIds: ['spec'] });
    mocks.character.mockResolvedValue({ ...before, apiKeys: ['allowed'] });
    mocks.spell.mockResolvedValue({ id: 'S', characterIds: ['sheet', 'another-sheet'] });
    await expect(write('Q', true, before)).resolves.toMatchObject({ changed: true });
    expect(mocks.rawCommand).toHaveBeenCalledTimes(2);
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: 'sheet' }, select: { id: true },
      data: { powers: [assigned, { ...second, spellsIds: ['S'] }] },
    });
  });

  it('clears only a final orphan link while preserving independent legacy global links', async () => {
    const before = membershipSnapshot({ powers: [{ ...first, spellsIds: ['S'] }, second], spellsIds: ['S', 'legacy'], powerSpecificationsIds: ['spec'] });
    mocks.character.mockResolvedValue({ ...before, apiKeys: ['allowed'] });
    mocks.spell.mockResolvedValue(null);
    await expect(write('P', false, before)).resolves.toMatchObject({ changed: true, present: false });
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: 'sheet' }, select: { id: true }, data: { powers: [first, second], spellsIds: { set: ['legacy'] } },
    });
  });

  it('rejects stale preconditions and inconsistent legacy references without writing', async () => {
    const updated = membershipSnapshot({ ...initial, powers: [{ ...first, level: first.level + 1 }, second] });
    mocks.character.mockResolvedValueOnce(updated);
    await expect(write('P', true)).rejects.toMatchObject({ status: 409 });
    mocks.character.mockResolvedValueOnce({ ...initial, spellsIds: ['S'] });
    await expect(write('P', true)).rejects.toMatchObject({ status: 409 });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('does not silently retain a missing reverse link when assigning an already projected spell', async () => {
    const linked = membershipSnapshot({ powers: [{ ...first, spellsIds: ['S'] }, second], spellsIds: ['S'], powerSpecificationsIds: ['spec'] });
    mocks.character.mockResolvedValueOnce(linked);
    mocks.spell.mockResolvedValueOnce({ id: 'S', characterIds: ['another-sheet'] });
    await expect(write('Q', true, linked)).rejects.toMatchObject({ status: 409 });
    expect(mocks.rawCommand).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('respects the per-instance limit while allowing an idempotent retry at the limit', async () => {
    const spellsIds = ['S', ...Array.from({ length: powerSpellLimit - 1 }, (_, index) => String(index))];
    const powers = [{ ...first, spellsIds }, second];
    const full = membershipSnapshot({ ...initial, powers, spellsIds });
    mocks.character.mockResolvedValueOnce(full);
    mocks.spell.mockResolvedValueOnce({ id: 'S', characterIds: ['sheet'] });
    await expect(write('P', true)).resolves.toMatchObject({ changed: false });
    const without = membershipSnapshot({ ...full, powers: [{ ...first, spellsIds: spellsIds.slice(1).concat('another') }, second],
      spellsIds: spellsIds.slice(1).concat('another') });
    mocks.character.mockResolvedValueOnce(without);
    await expect(write('P', true, without)).rejects.toMatchObject({ status: 422 });
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
