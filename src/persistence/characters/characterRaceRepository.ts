import 'server-only';

import type { Prisma } from '@prisma/client';
import type { CharacterRaceResult } from '@/domain/characters/characterMembership';
import { CharacterMembershipConflictError, CharacterMembershipError } from './characterMembershipErrors';
import { rethrowMembershipConflict, withMembershipSnapshot } from './membershipSnapshot';

export async function assertRaceExists(tx: Prisma.TransactionClient, raceId: string): Promise<void> {
  const race = await tx.race.findUnique({ where: { id: raceId }, select: { id: true } });
  if (!race) throw new CharacterMembershipError(404, 'Rasa jest niedostępna.');
}

/**
 * The race foreign key lives on Character, so Prisma connect only reads Race.
 * Make a real write in the same transaction so a concurrent delete conflicts,
 * then remove the marker before commit. No catalog field changes are persisted.
 */
export async function lockRaceForAssignment(tx: Prisma.TransactionClient, raceId: string): Promise<void> {
  const lockField = '_compendiumRaceAssignment';
  const lock = await tx.$runCommandRaw({
    update: 'races',
    updates: [{ q: { _id: raceId, [lockField]: { $exists: false } }, u: { $set: { [lockField]: true } } }],
  }).catch(rethrowMembershipConflict);
  if (lock.ok !== 1 || lock.writeErrors) throw new Error('Race assignment lock failed');
  if (lock.n !== 1) throw new CharacterMembershipConflictError();

  const unlock = await tx.$runCommandRaw({
    update: 'races',
    updates: [{ q: { _id: raceId, [lockField]: true }, u: { $unset: { [lockField]: '' } } }],
  }).catch(rethrowMembershipConflict);
  if (unlock.ok !== 1 || unlock.n !== 1 || unlock.writeErrors) throw new Error('Race assignment lock cleanup failed');
}

export async function setCharacterRace(
  characterId: string, raceId: string | null, expectedRaceId: string | null, apiKey: string,
): Promise<CharacterRaceResult> {
  return withMembershipSnapshot(characterId, {}, apiKey, async (tx, character) => {
    const current = character.raceId ?? null;
    if (raceId !== null) await assertRaceExists(tx, raceId);
    if (raceId === current) return { characterId, raceId, changed: false };
    if (current !== expectedRaceId) throw new CharacterMembershipConflictError();

    if (raceId !== null) await lockRaceForAssignment(tx, raceId);
    const saved = await tx.character.update({
      where: { id: characterId }, data: { raceId }, select: { raceId: true },
    });
    return { characterId, raceId: saved.raceId, changed: true };
  });
}
