import 'server-only';

import type { Prisma } from '@prisma/client';
import { CharacterMembershipConflictError } from './characterMembershipErrors';
import { rethrowMembershipConflict } from './membershipSnapshot';

const markers = {
  races: '_compendiumRaceAssignment',
  PowerSpecification: '_compendiumCatalogAssignment',
  spells: '_compendiumCatalogAssignment',
} as const;

/**
 * An assignment that only reads its catalog target can race with a delete.
 * Modify that target in the transaction and remove the marker before commit.
 */
export async function lockCatalogAssignment(tx: Prisma.TransactionClient, collection: keyof typeof markers, id: string): Promise<void> {
  const marker = markers[collection];
  const lock = await tx.$runCommandRaw({
    update: collection,
    updates: [{ q: { _id: id, [marker]: { $exists: false } }, u: { $set: { [marker]: true } } }],
  }).catch(rethrowMembershipConflict);
  if (lock.ok !== 1 || lock.writeErrors) throw new Error('Catalog assignment lock failed');
  if (lock.n !== 1) throw new CharacterMembershipConflictError();

  const unlock = await tx.$runCommandRaw({
    update: collection,
    updates: [{ q: { _id: id, [marker]: true }, u: { $unset: { [marker]: '' } } }],
  }).catch(rethrowMembershipConflict);
  if (unlock.ok !== 1 || unlock.n !== 1 || unlock.writeErrors) throw new Error('Catalog assignment lock cleanup failed');
}
