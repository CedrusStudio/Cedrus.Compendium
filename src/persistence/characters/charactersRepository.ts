'use server';

//Tip: mark your repository as server-only so it can't be imported in client components by mistake.
import 'server-only';
import prisma from '@/lib/prisma';
import { adminApiKeys } from '@/lib/env';
import { toCharacterCombatPersistenceModel, toCharacterDetailsPersistenceModel, toCharacterEquipmentPersistenceModel, toCharacterFromCopyPersistenceModel, toCharacterHeaderPersistenceModel } from '@/persistence/mappings/characterMapping';
import { DetailsEditorDto, HeaderDto } from '@/persistence/schemas/characters/headerSchema';
import { StatisticsDto } from '@/persistence/schemas/characters/statistics/statisticsSchema';
import { TalentsDto } from '@/persistence/schemas/characters/talentSchema';
import { EquipmentDto } from '@/persistence/schemas/characters/equipment/equipmentSchema';
import { CombatEditorDto } from '@/persistence/schemas/characters/combat/combatSchema';
import { CopyCreateCharacterDto } from '@/persistence/schemas/characters/copyCharacterSchema';
import { Character } from '@/domain/characters/Character';
import { toCharacter, toCharacterBuffsPersistenceModel } from '@/persistence/mappings/characterMapping';
import { includeAllRelations } from '@/infrastructure/searchQueries/characters/allCharacterRelations';
import { hasProfileLinks, validProfileLinks } from '@/domain/characters/profileLinks';
import { CharacterMembershipError } from './characterMembershipErrors';
import { BuffsDto } from '@/persistence/schemas/characters/buffs/buffsSchema';
import { CharacterValidationError } from '@/persistence/characters/characterErrors';
import { characterVisibilityWhere } from '@/persistence/characterVisibility';
import { membershipSnapshot, referencedPowerSpecifications, type CharacterMembershipSnapshot, type EquipmentMembership } from '@/domain/characters/characterMembership';
import { rethrowMembershipConflict, withMembershipSnapshot, membershipSnapshotSelect, type GuardedCharacter } from './membershipSnapshot';
import { perkHasChanges, perkSaveSelect } from './unchangedPerks';
import type { Prisma } from '@prisma/client';
import type { RelationPayload } from '@/persistence/mappings/createUpsertPayload';
import { writePowerSpecificationProjection } from './characterPowerRepository';
import { assertRaceExists, lockRaceForAssignment } from './characterRaceRepository';
import { withCharacterAccess } from './withCharacterAccess';
import { changedRelations, type RelationOperationCounts } from './changedRelations';
import { toCastablePersistenceModel } from '@/persistence/mappings/castableMapping';
import { planCombatSpellRelations } from './characterPowerSpellRepository';

//Queries
/**
 * Loads full characters selected as AI references, but only when they are
 * visible to the caller's API key. The visibility rule stays in MongoDB so
 * hidden character data is never hydrated only to be discarded afterwards.
 */
export async function getCharactersVisibleToApiKeyByIds(ids: string[], apiKey: string)
  : Promise<Character[]>
{
  if (ids.length === 0) return [];

  const characters = await prisma.character.findMany
  ({
    where:
    {
      AND:
      [
        { id: { in: ids } },
        characterVisibilityWhere(apiKey),
      ],
    },
    include: includeAllRelations,
  });

  return characters.map(toCharacter);
}

//Commands
export async function addCharacter(characterHeader: HeaderDto)
  : Promise<string>
{
  const characterHeaderPersistenceModel = toCharacterHeaderPersistenceModel(characterHeader);
  const character = await prisma.character.create
  ({
    data: characterHeaderPersistenceModel
  });

  return character.id;
}

export async function copyCreateCharacter(copyCreateCharacterData: CopyCreateCharacterDto)
  : Promise<string>
{
  const characterHeaderPersistenceModel = toCharacterFromCopyPersistenceModel(copyCreateCharacterData);
  const character = await prisma.character.create
  ({
    data: characterHeaderPersistenceModel
  });

  return character.id;
}

export async function deleteCharacter(id: string, apiKey: string)
  : Promise<void>
{
  await withCharacterAccess(id, apiKey, async tx => {
    await tx.character.delete({ where: { id } });
  });
}

export async function updateCharacterStatistics(id: string, characterStatistics: StatisticsDto, apiKey: string)
  : Promise<boolean>
{
  return withCharacterAccess(id, apiKey, async tx => {
    await tx.character.update({ where: { id }, data: characterStatistics });
    return true;
  });
}

export async function updateCharacterTalents(id: string, characterTalents: TalentsDto, apiKey: string)
  : Promise<boolean>
{
  return withCharacterAccess(id, apiKey, async tx => {
    await tx.character.update({ where: { id }, data: characterTalents });
    return true;
  });
}

export async function updateCharacterEquipment(id: string, characterEquipment: EquipmentDto, guard: { expectedMembership: EquipmentMembership; apiKey: string })
{
  return withMembershipSnapshot(id, guard.expectedMembership, guard.apiKey, async (tx, character) => {
    const characterToUpdate = membershipSnapshot(character);

    const existingWeaponIds = await fetchExistingEntityIds(tx.weapon, characterEquipment.weapons, characterToUpdate.weaponsIds);
    const existingArmorIds = await fetchExistingEntityIds(tx.armor, characterEquipment.armors, characterToUpdate.armorsIds);
    const existingShieldIds = await fetchExistingEntityIds(tx.shield, characterEquipment.shields, characterToUpdate.shieldsIds);
    const existingInventoryIds = await fetchExistingEntityIds(tx.inventoryItem, characterEquipment.inventory, characterToUpdate.inventoryIds);
    const existingMountIds = await fetchExistingEntityIds(tx.mount, characterEquipment.mounts, characterToUpdate.mountsIds);

    const characterEquipmentPersistenceModel = toCharacterEquipmentPersistenceModel
    (
      characterEquipment,
      characterToUpdate.weaponsIds,
      existingWeaponIds,
      characterToUpdate.armorsIds,
      existingArmorIds,
      characterToUpdate.shieldsIds,
      existingShieldIds,
      characterToUpdate.inventoryIds,
      existingInventoryIds,
      characterToUpdate.mountsIds,
      existingMountIds
    );

    const updatedCharacter = await tx.character.update
    ({
      where: { id },
      data: characterEquipmentPersistenceModel,
      select: membershipSnapshotSelect,
    });

    return membershipSnapshot(updatedCharacter);
  });
}

export async function updateCharacterDetails(id: string, characterDetails: DetailsEditorDto, guard: { expectedMembership: Pick<CharacterMembershipSnapshot, 'raceId'> & Partial<CharacterMembershipSnapshot>; apiKey: string })
{
  const timing: DetailsSaveTiming = { startedAt: performance.now() };
  try {
    return await withMembershipSnapshot(id, guard.expectedMembership, guard.apiKey,
      (tx, character) => saveCharacterDetails(id, characterDetails, tx, timing, character));
  } finally {
    const elapsedMs = Math.round(performance.now() - timing.startedAt);
    if (elapsedMs >= 1_000) console.info('Character details save timing', {
      elapsedMs, writeMs: timing.writeStartedAt === undefined ? undefined : Math.round(performance.now() - timing.writeStartedAt),
      submittedPerks: characterDetails.perks.length, operations: timing.operations,
    });
  }
}

function rejectDeletedImports(created: readonly { id: string }[], imported?: readonly string[]) {
  if (!created.length || !imported?.length) return;
  const ids = new Set(imported);
  if (created.some(item => ids.has(item.id))) {
    throw new CharacterMembershipError(409, 'Zaimportowany wpis został usunięty z katalogu. Odśwież kartę przed zapisem.');
  }
}

type DetailsSaveTiming = { startedAt: number; writeStartedAt?: number; operations?: Record<string, number> };

async function saveCharacterDetails(id: string, characterDetails: DetailsEditorDto, db: Prisma.TransactionClient,
  timing: DetailsSaveTiming, guardedCharacter: Pick<GuardedCharacter, 'perksIds' | 'raceId'>)
{
  const existingOnCharacterPerkIdsResponse = guardedCharacter;

  // Character apiKeys must come from the same pool as the configured admin
  // API keys (NEXT_API_KEYS) — see features-to-implement/visible-only-to-api-keys.md.
  // Enforced here (server-only) rather than in the Zod schema, since that
  // schema also runs client-side and adminApiKeys is a server-only secret.
  if (characterDetails.apiKeys && characterDetails.apiKeys.length > 0) {
    const invalidApiKeys = characterDetails.apiKeys.filter(apiKey => !adminApiKeys.includes(apiKey));

    if (invalidApiKeys.length > 0) {
      throw new CharacterValidationError('Invalid API keys, not part of the configured admin keys.');
    }
  }

  if (characterDetails.raceId && characterDetails.raceId !== existingOnCharacterPerkIdsResponse.raceId) {
    await assertRaceExists(db, characterDetails.raceId);
    await lockRaceForAssignment(db, characterDetails.raceId);
  }

  // One batch read avoids issuing nested updates for every unchanged perk on a
  // large sheet. Keep genuine edits, additions and removals transactional.
  const currentPerkIds = existingOnCharacterPerkIdsResponse.perksIds ?? [];
  const storedPerks = characterDetails.perks.length === 0 ? [] : await db.perk.findMany({
    where: { id: { in: [...new Set(characterDetails.perks.map(perk => perk.id))] } },
    select: perkSaveSelect,
  });
  const storedById = new Map(storedPerks.map(perk => [perk.id, perk]));
  const currentIds = new Set(currentPerkIds);
  const existingPerkIds = storedPerks.filter(perk => !currentIds.has(perk.id)).map(perk => perk.id);

  const characterDetailsPersistenceModel = toCharacterDetailsPersistenceModel
  (
    characterDetails, 
    currentPerkIds,
    existingPerkIds
  );

  const incomingById = new Map(characterDetails.perks.map(perk => [perk.id, perk]));
  const perks = characterDetailsPersistenceModel.perks as RelationPayload<DetailsEditorDto['perks'][number]>;
  rejectDeletedImports(perks.create, characterDetails.catalogImports?.perks);
  perks.update = perks.update.filter(update => {
    const stored = storedById.get(update.where.id);
    return !stored || perkHasChanges(incomingById.get(update.where.id)!, stored);
  });
  timing.operations = { create: perks.create.length, update: perks.update.length, connect: perks.connect.length, disconnect: perks.disconnect.length };
  if (Object.values(timing.operations).every(count => count === 0)) delete characterDetailsPersistenceModel.perks;
  if (characterDetails.raceId === existingOnCharacterPerkIdsResponse.raceId) delete characterDetailsPersistenceModel.race;

  try {
    timing.writeStartedAt = performance.now();
    const updatedCharacter = await db.character.update({
      where: { id },
      data: characterDetailsPersistenceModel,
      select: membershipSnapshotSelect,
    });
    return membershipSnapshot(updatedCharacter);
  } catch (error) { return rethrowMembershipConflict(error); }
}

export async function updateCharacterCombat(id: string, characterCombat: CombatEditorDto, guard: { expectedMembership: Pick<CharacterMembershipSnapshot, 'powers'> & Partial<CharacterMembershipSnapshot>; apiKey: string })
{
  const timing: CombatSaveTiming = { startedAt: performance.now() };
  try {
    return await withMembershipSnapshot(id, guard.expectedMembership, guard.apiKey,
      (tx, character) => saveCharacterCombat(id, characterCombat, tx, timing, character));
  } finally {
    const elapsedMs = Math.round(performance.now() - timing.startedAt);
    if (elapsedMs >= 1_000) console.info('Character combat save timing', {
      elapsedMs, writeMs: timing.writeStartedAt === undefined ? undefined : Math.round(performance.now() - timing.writeStartedAt),
      submittedManeuvers: characterCombat.maneuvers.length, operations: timing.operations,
    });
  }
}

type CombatSaveTiming = { startedAt: number; writeStartedAt?: number; operations?: Record<string, RelationOperationCounts> };

async function saveCharacterCombat(id: string, characterCombat: CombatEditorDto, db: Prisma.TransactionClient,
  timing: CombatSaveTiming, guardedCharacter: CharacterMembershipSnapshot)
{
  const idsOnCharacter = guardedCharacter;
  const ids = characterCombat.powers.map(power => power.id);
  if (new Set(ids).size !== ids.length) {
    throw new CharacterValidationError('Każda instancja mocy musi mieć osobny identyfikator.');
  }

  const modesSelect = { ...perkSaveSelect, effects: true, simulatable: true, unsupportedReason: true } as const;
  const idsWhere = (items: { id: string }[]) => ({ id: { in: [...new Set(items.map(item => item.id))] } });
  const storedManeuvers = characterCombat.maneuvers.length === 0 ? [] : await db.maneuver.findMany({
    where: idsWhere(characterCombat.maneuvers), select: { ...modesSelect, castTime: true, cooldown: true },
  });
  const storedStances = characterCombat.stances.length === 0 ? [] : await db.stance.findMany({ where: idsWhere(characterCombat.stances), select: modesSelect });
  const storedStates = characterCombat.states.length === 0 ? [] : await db.state.findMany({ where: idsWhere(characterCombat.states), select: modesSelect });
  const spells = await planCombatSpellRelations(db, id, idsOnCharacter, characterCombat.powers);
  const plans = {
    maneuvers: changedRelations(idsOnCharacter.maneuversIds ?? [], characterCombat.maneuvers.map(toCastablePersistenceModel), storedManeuvers),
    stances: changedRelations(idsOnCharacter.stancesIds ?? [], characterCombat.stances, storedStances),
    states: changedRelations(idsOnCharacter.statesIds ?? [], characterCombat.states, storedStates),
    spells,
  };
  
  const powerSpecificationIds = referencedPowerSpecifications(characterCombat.powers);

  const characterCombatPersistenceModel = toCharacterCombatPersistenceModel
  (
    characterCombat, 
    idsOnCharacter.stancesIds ?? [], [], idsOnCharacter.statesIds ?? [], [],
    idsOnCharacter.maneuversIds ?? [], [], idsOnCharacter.spellsIds ?? [], [],
    idsOnCharacter.powerSpecificationsIds ?? [], []
  );

  for (const kind of ['maneuvers', 'stances', 'states', 'spells'] as const) {
    rejectDeletedImports(plans[kind].payload?.create ?? [], characterCombat.catalogImports?.[kind]);
    if (plans[kind].payload) Object.assign(characterCombatPersistenceModel, { [kind]: plans[kind].payload });
    else delete characterCombatPersistenceModel[kind];
  }
  timing.operations = Object.fromEntries(Object.entries(plans).map(([kind, plan]) => [kind, plan.counts]));
  timing.writeStartedAt = performance.now();
  return writePowerSpecificationProjection(
    db, id, idsOnCharacter, powerSpecificationIds, powerSpecificationIds, characterCombatPersistenceModel,
  );
}

export async function updateCharacterBuffs(id: string, characterBuffs: BuffsDto, apiKey: string)
  : Promise<boolean>
{
  return withCharacterAccess(id, apiKey, async tx => {
    if (hasProfileLinks(characterBuffs)) {
      // Detaching a mode and saving a profile both write this same card in a transaction.
      const link = { select: { id: true, linkedEntityId: true } } as const;
      const modes = { select: { id: true } } as const;
      const current = await tx.character.findUniqueOrThrow({ where: { id }, select: {
        stances: modes, states: modes, buffProfiles: link, stanceModifierProfiles: link,
        stateModifierProfiles: link, otherModifierProfiles: link,
      } });
      if (!validProfileLinks(characterBuffs, {
        stancesIds: current.stances.map(item => item.id), statesIds: current.states.map(item => item.id),
      }, current)) {
        throw new CharacterMembershipError(409, 'Profil wskazuje niedostępną postawę lub stan. Odśwież kartę i sprawdź powiązanie.');
      }
    }
    await tx.character.update({ where: { id }, data: toCharacterBuffsPersistenceModel(characterBuffs) });
    return true;
  });
}

//Private functions

/**
 * Fetches existing entity IDs that are not already present in the existingIds array.
 * @param entities - Array of entities to check.
 * @param existingIds - Array of existing entity IDs.
 * @param prismaModel - Prisma model with a findMany method.
 * @returns Promise resolving to an array of existing entity IDs.
 */
async function fetchExistingEntityIds<T extends { id: string }>
(
  prismaModel: { findMany: (args: { where: { id: { in: string[] } }; select: { id: true } }) => Promise<{ id: string }[]> },
  entities: T[],
  existingIds: string[]
)
  : Promise<string[]>
{
  const idsToCheck = entities.map(entity => entity.id).filter(id => !existingIds.includes(id));
  
  if (idsToCheck.length === 0) return [];

  const existingEntitiesResponse = await prismaModel.findMany
  ({
    where: { id: { in: idsToCheck } },
    select: { id: true }
  });

  return existingEntitiesResponse.map((entity: { id: string }) => entity.id);
}
