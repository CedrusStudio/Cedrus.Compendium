import 'server-only';

import type { Prisma } from '@prisma/client';
import { referencedPowerSpells, type CharacterPowerSpellResult, type SpellMembership } from '@/domain/characters/characterMembership';
import type { Power } from '@/domain/characters/combat/Power';
import { fromSpellCostPersistence, toSpellCostPersistence } from '@/domain/characters/combat/SpellCost';
import { toSpellPersistenceModel } from '@/persistence/mappings/spellMappings';
import type { CharacterPowerSpellCommand } from '@/persistence/schemas/characters/characterMembershipSchema';
import { powerSpellLimit } from '@/persistence/schemas/characters/combat/powerSchema';
import { lockCatalogAssignment } from './catalogAssignmentLock';
import { changedRelations } from './changedRelations';
import { CharacterMembershipConflictError, CharacterMembershipError } from './characterMembershipErrors';
import { equalMembershipIds, equalPowerSnapshots, withMembershipSnapshot } from './membershipSnapshot';
import { perkSaveSelect } from './unchangedPerks';

const missingPower = 'Moc jest niedostępna.';
const missingSpell = 'Zaklęcie jest niedostępne.';
const inconsistentSpells = 'Przypisania zaklęć na postaci są niespójne. Wczytaj ponownie postać przed zapisem.';

export function spellReverseLinkMatches(characterId: string, linked: boolean, characterIds: string[] | null | undefined): boolean {
  return (characterIds ?? []).filter(id => id === characterId).length === (linked ? 1 : 0);
}

export async function setCharacterPowerSpell(
  characterId: string, powerId: string, spellId: string, command: CharacterPowerSpellCommand, apiKey: string,
): Promise<CharacterPowerSpellResult> {
  return withMembershipSnapshot(characterId, {}, apiKey, (tx, character) =>
    setPowerSpellInTransaction(tx, characterId, powerId, spellId, command, character));
}

export async function setPowerSpellInTransaction(
  tx: Prisma.TransactionClient, characterId: string, powerId: string, spellId: string,
  command: CharacterPowerSpellCommand, character: SpellMembership,
): Promise<CharacterPowerSpellResult> {
  const { present, expectedMembership } = command;
  const powers = character.powers ?? [];
  const matching = powers.filter(power => power.id === powerId);
  if (matching.length > 1) throw new CharacterMembershipConflictError();
  const [instance] = matching;
  if (!instance) throw new CharacterMembershipError(404, missingPower);

  const instanceIds = instance.spellsIds ?? [];
  const globalIds = character.spellsIds ?? [];
  const current = instanceIds.includes(spellId);
  const globalCount = globalIds.filter(id => id === spellId).length;
  const projected = globalCount > 0;
  if (globalCount > 1 || projected !== referencedPowerSpells(powers).has(spellId)) {
    throw new CharacterMembershipError(409, inconsistentSpells);
  }

  const spell = present || current ? await tx.spell.findUnique({
    where: { id: spellId }, select: { id: true, characterIds: true },
  }) : null;
  if (present && !spell) throw new CharacterMembershipError(404, missingSpell);
  if (spell && !spellReverseLinkMatches(characterId, projected, spell.characterIds)) {
    throw new CharacterMembershipError(409, inconsistentSpells);
  }
  const result = { characterId, powerId, spellId, present, changed: current !== present };
  if (!result.changed) return result;
  if (!equalPowerSnapshots(powers, expectedMembership.powers)
    || !equalMembershipIds(globalIds, expectedMembership.spellsIds)
    || !equalMembershipIds(character.powerSpecificationsIds ?? [], expectedMembership.powerSpecificationsIds)) {
    throw new CharacterMembershipConflictError();
  }
  if (present && instanceIds.length >= powerSpellLimit) {
    throw new CharacterMembershipError(422, 'Osiągnięto limit zaklęć tej mocy.');
  }

  const spellsIds = present ? [...instanceIds, spellId] : instanceIds.filter(id => id !== spellId);
  const next = powers.map(power => power.id === powerId ? { ...power, spellsIds } : power);
  const shouldProject = referencedPowerSpells(next).has(spellId);
  let data: Prisma.CharacterUpdateInput | Prisma.CharacterUncheckedUpdateInput = { powers: next };
  if (projected !== shouldProject) {
    data = shouldProject ? { powers: next, spells: { connect: { id: spellId } } }
      : spell ? { powers: next, spells: { disconnect: { id: spellId } } }
        : { powers: next, spellsIds: { set: globalIds.filter(id => id !== spellId) } };
  } else if (spell) {
    // The global reference is unchanged, so there is no reverse write to lock the spell.
    await lockCatalogAssignment(tx, 'spells', spellId);
  }
  await tx.character.update({ where: { id: characterId }, data, select: { id: true } });
  return result;
}

/** Plan editable spell writes while preserving independent catalog links from older sheets. */
export async function planCombatSpellRelations(tx: Prisma.TransactionClient, characterId: string, before: SpellMembership, incoming: Power[]) {
  const previous = before.powers ?? [];
  const globalIds = before.spellsIds ?? [];
  const global = new Set(globalIds);
  const inherited = referencedPowerSpells(previous);
  const independent = new Set(globalIds.filter(id => !inherited.has(id)));
  const oldByPower = new Map(previous.map(power => [power.id, new Set(power.spellsIds ?? [])]));
  const nextByPower = new Map(incoming.map(power => [power.id, new Set(power.spells.map(spell => spell.id))]));

  const added = new Set<string>();
  for (const [powerId, spells] of nextByPower) {
    for (const id of spells) {
      if (!oldByPower.get(powerId)?.has(id)) added.add(id);
    }
  }

  const removed = new Set<string>();
  for (const power of previous) {
    for (const id of power.spellsIds ?? []) {
      if (!nextByPower.get(power.id)?.has(id)) removed.add(id);
    }
  }
  // An ID absent from the global links was never hydrated in the full editor.
  if (Array.from(removed).some(id => !global.has(id))) {
    throw new CharacterMembershipError(409, inconsistentSpells);
  }

  const items = incoming.flatMap(power => power.spells).map(toSpellPersistenceModel);
  const checkIds = [...new Set([...items.map(item => item.id), ...removed])];
  const stored = checkIds.length === 0 ? [] : await tx.spell.findMany({
    where: { id: { in: checkIds } },
    select: {
      ...perkSaveSelect, characterIds: true, castTime: true, cooldown: true,
      costBase: true, costScalingMode: true, costScalingValue: true, costRounding: true,
    },
  });
  const hydrated = new Set(stored.map(item => item.id));
  if (Array.from(removed).some(id => !hydrated.has(id))) throw new CharacterMembershipError(409, inconsistentSpells);

  for (const spell of stored) {
    if ((added.has(spell.id) || removed.has(spell.id)) && !spellReverseLinkMatches(characterId, global.has(spell.id), spell.characterIds)) {
      throw new CharacterMembershipError(409, inconsistentSpells);
    }
  }
  for (const id of added) {
    if (global.has(id)) {
      if (!hydrated.has(id)) throw new CharacterMembershipError(404, missingSpell);
      await lockCatalogAssignment(tx, 'spells', id);
    }
  }

  return changedRelations(globalIds, items,
    stored.map(spell => ({ ...spell, ...toSpellCostPersistence(fromSpellCostPersistence(spell)) })), independent);
}
