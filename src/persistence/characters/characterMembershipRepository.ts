import 'server-only';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { equipmentLimits, isEquipmentKind, membershipLimits, type CompendiumMembershipKind, type EquipmentKind, type MembershipKind } from '@/domain/characters/characterMembership';
import type { MembershipWriteResult, MembershipPatch } from './characterMembershipResult';
import { isCharacterVisible } from '@/persistence/characterVisibility';
import { CharacterMembershipError, CharacterMembershipConflictError } from './characterMembershipErrors';
import { equalMembershipIds, rethrowMembershipConflict } from './membershipSnapshot';
import { characterTransactionOptions } from './characterTransactionOptions';

export function findMembershipEntity(tx: Prisma.TransactionClient, kind: MembershipKind, id: string) {
  const args = { where: { id }, select: { id: true, name: true, grade: true, structuredRequirements: true } } as const;
  switch (kind) {
    case 'maneuvers': return tx.maneuver.findUnique(args);
    case 'perks': return tx.perk.findUnique(args);
    case 'stances': return tx.stance.findUnique(args);
    case 'states': return tx.state.findUnique(args);
  }
}

function findEquipmentEntity(tx: Prisma.TransactionClient, kind: EquipmentKind, id: string) {
  const args = { where: { id }, select: { id: true } } as const;
  switch (kind) {
    case 'weapons': return tx.weapon.findUnique(args);
    case 'armors': return tx.armor.findUnique(args);
    case 'shields': return tx.shield.findUnique(args);
    case 'inventory': return tx.inventoryItem.findUnique(args);
    case 'mounts': return tx.mount.findUnique(args);
  }
}

/** Snapshot reads and nested writes share a transaction, including visibility and limits. */
export async function setCharacterMembership(characterId: string, kind: CompendiumMembershipKind, entityId: string, present: boolean, apiKey: string, expectedIds?: string[]): Promise<MembershipWriteResult> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await prisma.$transaction(tx => setMembershipInTransaction(tx, characterId, kind, entityId, present, apiKey, expectedIds), characterTransactionOptions);
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2034') return rethrowMembershipConflict(error);
      if (attempt === 2) throw new CharacterMembershipConflictError();
    }
  }
  throw new CharacterMembershipConflictError();
}

export async function setMembershipInTransaction(tx: Prisma.TransactionClient, characterId: string, kind: CompendiumMembershipKind, entityId: string, present: boolean, apiKey: string, expectedIds?: string[]): Promise<MembershipWriteResult> {
  const character = await tx.character.findUnique({
    where: { id: characterId },
    select: {
      apiKeys: true, maneuversIds: true, perksIds: true, stancesIds: true, statesIds: true,
      weaponsIds: true, armorsIds: true, shieldsIds: true, inventoryIds: true, mountsIds: true,
    },
  });
  if (!character || !isCharacterVisible(character.apiKeys, apiKey)) throw new CharacterMembershipError(404, 'Postać jest niedostępna.');
  if (isEquipmentKind(kind) && expectedIds === undefined) {
    throw new CharacterMembershipError(400, 'Brak migawki ekwipunku. Odśwież postać przed zapisem.');
  }
  const ids = character[`${kind}Ids`] ?? [];
  const current = ids.includes(entityId);
  // Validate additions even for an existing link, so a dangling link is not a success.
  const entity = present || current
    ? await (isEquipmentKind(kind) ? findEquipmentEntity(tx, kind, entityId) : findMembershipEntity(tx, kind, entityId))
    : null;
  if (present && !entity) throw new CharacterMembershipError(404, 'Element jest niedostępny.');
  const result = { characterId, kind, entityId, present, changed: current !== present };
  if (result.changed && expectedIds && !equalMembershipIds(ids, expectedIds)) {
    throw new CharacterMembershipConflictError();
  }
  const limit = isEquipmentKind(kind) ? equipmentLimits[kind] : membershipLimits[kind];
  if (result.changed && present && ids.length >= limit) {
    throw new CharacterMembershipError(422, 'Osiągnięto limit elementów tej kategorii na postaci.');
  }
  // Prisma disconnect ignores missing target rows. An orphan has no reverse
  // record to maintain, so repair only that scalar ID array in the same transaction.
  const data = !present && !entity
    ? { [`${kind}Ids`]: { set: ids.filter(id => id !== entityId) } } as Prisma.CharacterUncheckedUpdateInput
    : { [kind]: { [present ? 'connect' : 'disconnect']: { id: entityId } } } as Prisma.CharacterUpdateInput;
  // Hydrate only the changed category as part of the authoritative write,
  // avoiding a second HTTP request for all twelve relations afterwards.
  const publicEntry = { omit: { characterIds: true } } as const;
  const select = {
    maneuversIds: true, perksIds: true, stancesIds: true, statesIds: true,
    maneuvers: kind === 'maneuvers' && publicEntry, perks: kind === 'perks' && publicEntry,
    stances: kind === 'stances' && publicEntry, states: kind === 'states' && publicEntry,
    weaponsIds: true, armorsIds: true, shieldsIds: true, inventoryIds: true, mountsIds: true,
    weapons: kind === 'weapons' && publicEntry, armors: kind === 'armors' && publicEntry,
    shields: kind === 'shields' && publicEntry, inventory: kind === 'inventory' && publicEntry,
    mounts: kind === 'mounts' && publicEntry,
  } as const;
  const saved = current === present
    ? await tx.character.findUniqueOrThrow({ where: { id: characterId }, select })
    : await tx.character.update({ where: { id: characterId }, data, select });
  const characterPatch: MembershipPatch = {
    [kind]: saved[kind], [`${kind}Ids`]: saved[`${kind}Ids`],
  };
  return { ...result, characterPatch };
}
