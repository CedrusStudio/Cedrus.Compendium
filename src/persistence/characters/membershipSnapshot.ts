import { Prisma } from '@prisma/client';
import { snapshotPower, type CharacterMembershipSnapshot, type PowerMembershipSnapshot } from '@/domain/characters/characterMembership';
import { CharacterMembershipConflictError, CharacterMembershipError } from './characterMembershipErrors';
import { isCharacterVisible } from '@/persistence/characterVisibility';
import prisma from '@/lib/prisma';
import { characterTransactionOptions } from './characterTransactionOptions';

export const membershipSnapshotSelect = {
  raceId: true, powers: true, perksIds: true, maneuversIds: true, stancesIds: true, statesIds: true,
  spellsIds: true, powerSpecificationsIds: true,
  weaponsIds: true, armorsIds: true, shieldsIds: true, inventoryIds: true, mountsIds: true,
} as const;
const guardedCharacterSelect = { ...membershipSnapshotSelect, apiKeys: true } as const;
export type GuardedCharacter = Prisma.CharacterGetPayload<{ select: typeof guardedCharacterSelect }>;

export function equalMembershipIds(current: string[], expected: string[]): boolean {
  return current.length === expected.length && current.every((id, index) => id === expected[index]);
}

export function equalPowerSnapshots(current: PowerMembershipSnapshot[], expected: PowerMembershipSnapshot[]): boolean {
  return current.length === expected.length
    && current.every((power, index) => JSON.stringify(snapshotPower(power)) === JSON.stringify(snapshotPower(expected[index])));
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
        switch (field) {
          case 'raceId':
            if ((character.raceId ?? null) !== value) throw new CharacterMembershipConflictError();
            break;
          case 'powers':
            if (!equalPowerSnapshots(character.powers ?? [], value as PowerMembershipSnapshot[])) throw new CharacterMembershipConflictError();
            break;
          default:
            if (!equalMembershipIds(character[field as Exclude<keyof CharacterMembershipSnapshot, 'raceId' | 'powers'>] ?? [], value as string[])) {
              throw new CharacterMembershipConflictError();
            }
        }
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
