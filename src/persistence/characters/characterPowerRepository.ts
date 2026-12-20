import 'server-only';

import type { Prisma } from '@prisma/client';
import { membershipSnapshot, referencedPowerSpecifications, type CharacterMembershipSnapshot, type CharacterPowerResult } from '@/domain/characters/characterMembership';
import { toPowerPersistenceModel } from '@/persistence/mappings/characterMapping';
import type { CharacterPowerCommand } from '@/persistence/schemas/characters/characterMembershipSchema';
import { powerLimit } from '@/persistence/schemas/characters/combat/powerSchema';
import { lockCatalogAssignment } from './catalogAssignmentLock';
import { CharacterMembershipConflictError, CharacterMembershipError } from './characterMembershipErrors';
import { equalPowerSnapshots, membershipSnapshotSelect, withMembershipSnapshot } from './membershipSnapshot';

type PowerLinks = Pick<CharacterMembershipSnapshot, 'powers' | 'powerSpecificationsIds'>;

/** Reconcile affected references without dropping unrelated historical projection entries. */
export async function writePowerSpecificationProjection(
  tx: Prisma.TransactionClient, characterId: string, before: PowerLinks,
  remaining: ReadonlySet<string>, ensure: ReadonlySet<string>, data: Prisma.CharacterUpdateInput,
): Promise<CharacterMembershipSnapshot> {
  const currentIds = new Set(before.powerSpecificationsIds ?? []);
  const previous = referencedPowerSpecifications(before.powers ?? []);
  const removed = Array.from(previous).filter(id => currentIds.has(id) && !remaining.has(id));
  const connect = Array.from(ensure).filter(id => !currentIds.has(id)).map(id => ({ id }));
  const existing = removed.length === 0 ? [] : await tx.powerSpecification.findMany({
    where: { id: { in: removed } }, select: { id: true },
  });
  const catalogIds = new Set(existing.map(entry => entry.id));
  const disconnect = removed.filter(id => catalogIds.has(id)).map(id => ({ id }));
  const orphans = new Set(removed.filter(id => !catalogIds.has(id)));

  if (connect.length || disconnect.length) data.powerSpecifications = {
    ...(connect.length > 0 ? { connect } : {}),
    ...(disconnect.length > 0 ? { disconnect } : {}),
  };
  else delete data.powerSpecifications;

  let saved = await tx.character.update({ where: { id: characterId }, data, select: membershipSnapshotSelect });
  if (orphans.size > 0) {
    saved = await tx.character.update({
      where: { id: characterId },
      data: { powerSpecificationsIds: { set: saved.powerSpecificationsIds.filter(id => !orphans.has(id)) } },
      select: membershipSnapshotSelect,
    });
  }
  return membershipSnapshot(saved);
}

export async function changeCharacterPower(
  characterId: string, powerId: string, command: CharacterPowerCommand, apiKey: string,
): Promise<CharacterPowerResult> {
  return withMembershipSnapshot(characterId, {}, apiKey, async (tx, character) => {
    const powers = character.powers ?? [];
    const matching = powers.filter(power => power.id === powerId);
    if (matching.length > 1) throw new CharacterMembershipConflictError();
    const [existing] = matching;

    if (command.action === 'remove') {
      if (!existing) return { characterId, powerId, changed: false };
      if (!equalPowerSnapshots(powers, command.expectedPowers)) throw new CharacterMembershipConflictError();
      if (existing.spellsIds?.length) {
        throw new CharacterMembershipError(422, 'Ta moc ma zaklęcia. Przejdź do edycji mocy, aby nimi zarządzać.');
      }
      const next = powers.filter(power => power.id !== powerId);
      await writePowerSpecificationProjection(tx, characterId, character, referencedPowerSpecifications(next), new Set(), { powers: next });
      return { characterId, powerId, changed: true };
    }

    const instance = toPowerPersistenceModel({ id: powerId, ...command.power, spells: [] });
    if (existing) {
      if (!equalPowerSnapshots([{ ...existing, spellsIds: [] }], [instance])) throw new CharacterMembershipConflictError();
    } else {
      if (!equalPowerSnapshots(powers, command.expectedPowers)) throw new CharacterMembershipConflictError();
      if (powers.length >= powerLimit) throw new CharacterMembershipError(422, 'Osiągnięto limit mocy na postaci.');
    }

    const specification = await tx.powerSpecification.findUnique({
      where: { id: instance.powerSpecificationId }, select: { id: true },
    });
    if (!specification) throw new CharacterMembershipError(404, 'Specyfikacja mocy jest niedostępna.');
    if (existing) return { characterId, powerId, changed: false };
    if (character.powerSpecificationsIds?.includes(specification.id)) {
      // No new reverse connect is needed. Serialize this instance creation with deletion of its specification.
      await lockCatalogAssignment(tx, 'PowerSpecification', specification.id);
    }
    const next = [...powers, instance];
    await writePowerSpecificationProjection(
      tx, characterId, character, referencedPowerSpecifications(next), new Set([specification.id]), { powers: next },
    );
    return { characterId, powerId, changed: true };
  });
}
