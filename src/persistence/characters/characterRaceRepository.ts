import 'server-only';

import type { Prisma } from '@prisma/client';
import type { CharacterRaceResult } from '@/domain/characters/characterMembership';
import { lockCatalogAssignment } from './catalogAssignmentLock';
import { CharacterMembershipConflictError, CharacterMembershipError } from './characterMembershipErrors';
import { withMembershipSnapshot } from './membershipSnapshot';

export async function assertRaceExists(tx: Prisma.TransactionClient, raceId: string): Promise<void> {
  const race = await tx.race.findUnique({ where: { id: raceId }, select: { id: true } });
  if (!race) throw new CharacterMembershipError(404, 'Rasa jest niedostępna.');
}

export function lockRaceForAssignment(tx: Prisma.TransactionClient, raceId: string): Promise<void> {
  return lockCatalogAssignment(tx, 'races', raceId);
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
