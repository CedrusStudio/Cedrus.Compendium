import { Prisma } from '@prisma/client';
import type { CharacterMembershipSnapshot } from '@/domain/characters/characterMembership';
import { CharacterMembershipConflictError, CharacterMembershipError } from './characterMembershipErrors';
import { isCharacterVisible } from '@/persistence/characterVisibility';
import prisma from '@/lib/prisma';
import { characterTransactionOptions } from './characterTransactionOptions';

export const membershipSnapshotSelect = {
  raceId: true, perksIds: true, maneuversIds: true, stancesIds: true, statesIds: true,
  spellsIds: true, powerSpecificationsIds: true,
  weaponsIds: true, armorsIds: true, shieldsIds: true, inventoryIds: true, mountsIds: true,
} as const;
const guardedCharacterSelect = { ...membershipSnapshotSelect, apiKeys: true } as const;
export type GuardedCharacter = Prisma.CharacterGetPayload<{ select: typeof guardedCharacterSelect }>;

export function equalMembershipIds(current: string[], expected: string[]): boolean {
  return current.length === expected.length && current.every((id, index) => id === expected[index]);
}

/** Mongo transaction snapshots also handle legacy records whose ID arrays are missing. */
export async function withMembershipSnapshot<T>(
  id: string, expected: Partial<CharacterMembershipSnapshot>, apiKey: string,
  write: (tx: Prisma.TransactionClient, character: GuardedCharacter) => Promise<T>,
) {
  try {
    return await prisma.$transaction(async tx => {
      const character = await tx.character.findUnique({
        where: { id },
        select: guardedCharacterSelect,
      });
      if (!character || !isCharacterVisible(character.apiKeys, apiKey)) throw new CharacterMembershipError(404, 'Character not found');
      for (const [field, value] of Object.entries(expected)) {
        const matches = field === 'raceId'
          ? (character.raceId ?? null) === value
          : equalMembershipIds(character[field as Exclude<keyof CharacterMembershipSnapshot, 'raceId'>] ?? [], value as string[]);
        if (!matches) throw new CharacterMembershipConflictError();
      }
      return write(tx, character);
    }, characterTransactionOptions);
  } catch (error) { return rethrowMembershipConflict(error); }
}

export function rethrowMembershipConflict(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2025', 'P2034'].includes(error.code)) {
    throw new CharacterMembershipConflictError();
  }
  throw error;
}
