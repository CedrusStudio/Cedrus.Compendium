import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { deleteCatalogRoute } from '@/app/api/deleteCatalogRoute';
import { createDefaultStanceModifierProfile, createDefaultStateModifierProfile } from '@/domain/characters/buffs/BuffProfile';
import { defaultRace } from '@/domain/Race';
import { defaultWeapon } from '@/domain/characters/equipment/Weapon';
import { defaultArmor } from '@/domain/characters/equipment/Armor';
import { defaultShield } from '@/domain/characters/equipment/Shield';
import { defaultInventoryItem } from '@/domain/characters/equipment/Item';
import { defaultMount } from '@/domain/characters/equipment/Mount';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const testUrl = vi.hoisted(() => {
  const value = process.env.MEMBERSHIP_TEST_DATABASE_URL;
  if (value) {
    const url = new URL(value);
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || !url.pathname.startsWith('/cedrus_membership_test')) {
      throw new Error('Membership integration tests require a dedicated local cedrus_membership_test database.');
    }
    process.env.DATABASE_CONNECTION_STRING = value;
  }
  return value;
});
vi.mock('@/lib/env', () => ({
  adminApiKeys: ['test-key', 'other-owner'],
  aiCharacterGenerationSettings: { draftTtlHours: 24 },
}));

import prisma from '@/lib/prisma';
import { setCharacterMembership, setMembershipInTransaction } from '../characterMembershipRepository';
import {
  updateCharacterCombat, updateCharacterDetails, updateCharacterStatistics, updateCharacterTalents,
  updateCharacterBuffs, updateCharacterEquipment, deleteCharacter, getCharactersVisibleToApiKeyByIds,
} from '../charactersRepository';
import { withCharacterAccess } from '../withCharacterAccess';
import { createPendingDraft } from '@/__tests__/fixtures/aiCharacterDraft';
import { toCharacterHeaderPersistenceModel, toCharacter } from '@/persistence/mappings/characterMapping';
import { includeAllRelations } from '@/infrastructure/searchQueries/characters/allCharacterRelations';
import { equipmentKinds, equipmentLimits, membershipSnapshot, type EquipmentKind } from '@/domain/characters/characterMembership';
import { CharacterMembershipConflictError } from '../characterMembershipErrors';
import { defaultSpell, defaultPower } from '@/domain/characters/combat/Power';
import { toSpellPersistenceModel } from '@/persistence/mappings/spellMappings';

describe.skipIf(!testUrl)('character membership against real MongoDB', () => {
  const characterIds: string[] = [];
  const entityIds: string[] = [];
  const equipmentIds: string[] = [];
  const raceIds: string[] = [];
  const key = 'test-key';
  async function expectConflict(promise: Promise<unknown>) {
    try { await promise; throw new Error('Expected conflict'); } catch (error) {
      if (!(error instanceof CharacterMembershipConflictError)) throw error;
    }
  }

  async function createCharacter(apiKeys: string[] = []) {
    const id = `membership-test-${randomUUID()}`;
    const data = toCharacterHeaderPersistenceModel({ name: id, shortName: id, description: 'Test', tags: [] });
    const character = await prisma.character.create({ data: { ...data, id, apiKeys } });
    characterIds.push(id);
    return character;
  }
  async function createEntry(kind: 'maneuver' | 'perk' | 'stance' | 'state') {
    const id = `membership-test-${randomUUID()}`;
    const common = { id, name: id, grade: 1, description: 'Test', price: 1, tags: [], characterIds: [] };
    if (kind === 'maneuver') await prisma.maneuver.create({ data: { ...common, castTime: 'Standardowa', cooldown: 0 } });
    else if (kind === 'perk') await prisma.perk.create({ data: common });
    else if (kind === 'stance') await prisma.stance.create({ data: common });
    else await prisma.state.create({ data: common });
    entityIds.push(id);
    return id;
  }


  async function createRace() {
    const id = randomUUID();
    raceIds.push(id);
    return prisma.race.create({ data: { ...defaultRace, id, name: id, strengthModifier: 3 } });
  }


  async function createPowerSpecification() {
    const id = randomUUID();
    entityIds.push(id);
    return prisma.powerSpecification.create({
      data: { id, name: id, description: 'Syntetyczna specyfikacja', tags: [], offenses: [], characterIds: [] },
    });
  }

  async function fixtureUlid() {
    const { ulid } = await vi.importActual<typeof import('ulid')>('ulid');
    return ulid();
  }

  function powerFixtureFields(powerSpecificationId: string) {
    const { name, type, level, bonus, essence, description } = defaultPower;
    return { name, type, level, bonus, essence, description, powerSpecificationId };
  }

  function combatGuard(character: Parameters<typeof membershipSnapshot>[0]) {
    const { maneuversIds, stancesIds, statesIds, spellsIds, powerSpecificationsIds, powers } = membershipSnapshot(character);
    return { maneuversIds, stancesIds, statesIds, spellsIds, powerSpecificationsIds, powers };
  }
  async function createEquipmentEntry(kind: EquipmentKind) {
    const id = await fixtureUlid();
    const base = { id, name: 'Fikcyjny wpis', tags: [], characterIds: [] };
    const args = { where: { id } };
    equipmentIds.push(id);
    switch (kind) {
      case 'weapons': return { id, original: await prisma.weapon.create({ data: { ...defaultWeapon, ...base } }), read: () => prisma.weapon.findUniqueOrThrow(args) };
      case 'armors': return { id, original: await prisma.armor.create({ data: { ...defaultArmor, ...base } }), read: () => prisma.armor.findUniqueOrThrow(args) };
      case 'shields': return { id, original: await prisma.shield.create({ data: { ...defaultShield, ...base } }), read: () => prisma.shield.findUniqueOrThrow(args) };
      case 'inventory': return { id, original: await prisma.inventoryItem.create({ data: { ...defaultInventoryItem, ...base } }), read: () => prisma.inventoryItem.findUniqueOrThrow(args) };
      case 'mounts': return { id, original: await prisma.mount.create({ data: { ...defaultMount, ...base } }), read: () => prisma.mount.findUniqueOrThrow(args) };
    }
  }

  beforeAll(async () => { await prisma.$connect(); });
  afterAll(async () => {
    await prisma.mcpCharacterEdit.deleteMany({ where: { characterId: { in: characterIds } } });
    await prisma.character.deleteMany({ where: { id: { in: characterIds } } });
    const where = { id: { in: entityIds } };
    await Promise.all([prisma.maneuver.deleteMany({ where }), prisma.perk.deleteMany({ where }), prisma.stance.deleteMany({ where }), prisma.state.deleteMany({ where }),
      prisma.spell.deleteMany({ where }), prisma.powerSpecification.deleteMany({ where })]);
    const equipmentWhere = { id: { in: equipmentIds } };
    await Promise.all([
      prisma.weapon.deleteMany({ where: equipmentWhere }), prisma.armor.deleteMany({ where: equipmentWhere }),
      prisma.shield.deleteMany({ where: equipmentWhere }), prisma.inventoryItem.deleteMany({ where: equipmentWhere }),
      prisma.mount.deleteMany({ where: equipmentWhere }),
      prisma.race.deleteMany({ where: { id: { in: raceIds } } }),
    ]);
    await prisma.$disconnect();
  });

  it('filters private records in batch reads and rejects cross-key writes/deletion', async () => {
    const hidden = await createCharacter(['owner-key']);
    const visible = await createCharacter();
    const result = await getCharactersVisibleToApiKeyByIds([hidden.id, visible.id], key);
    expect(result.map(character => character.id)).toEqual([visible.id]);
    const data = createPendingDraft().proposal!;
    const operations = [
      () => updateCharacterStatistics(hidden.id, data.statistics, key),
      () => updateCharacterTalents(hidden.id, data.talents, key),
      () => updateCharacterBuffs(hidden.id, data.buffs, key),
      () => updateCharacterEquipment(hidden.id, data.equipment, { expectedMembership: membershipSnapshot(hidden), apiKey: key }),
      () => deleteCharacter(hidden.id, key),
    ];
    for (const operation of operations) {
      await expect(operation()).rejects.toMatchObject({ status: 404, message: 'Character not found' });
    }
    expect(await prisma.character.findUniqueOrThrow({ where: { id: hidden.id } })).toEqual(hidden);
  });

  it('allows public and matching-key writes', async () => {
    const data = createPendingDraft().proposal!;
    for (const keys of [[], [key]]) {
      const character = await createCharacter(keys);
      await updateCharacterStatistics(character.id, data.statistics, key);
      await updateCharacterTalents(character.id, data.talents, key);
      await updateCharacterBuffs(character.id, data.buffs, key);
      await updateCharacterEquipment(character.id, data.equipment, { expectedMembership: membershipSnapshot(character), apiKey: key });
      await deleteCharacter(character.id, key);
      expect(await prisma.character.findUnique({ where: { id: character.id } })).toBeNull();
    }
  });

  it('rolls back a failed guarded write', async () => {
    const character = await createCharacter();
    await expect(withCharacterAccess(character.id, key, async tx => {
      await tx.character.update({ where: { id: character.id }, data: { description: 'Must roll back' } });
      throw new Error('Simulated failure');
    })).rejects.toThrow('Simulated failure');
    expect((await prisma.character.findUniqueOrThrow({ where: { id: character.id } })).description).toBe('Test');
  });

  it('does not commit a write after concurrent access revocation', async () => {
    const character = await createCharacter([key]);
    let accessed!: () => void;
    let resume!: () => void;
    const accessRead = new Promise<void>(resolve => { accessed = resolve; });
    const revoked = new Promise<void>(resolve => { resume = resolve; });
    const write = withCharacterAccess(character.id, key, async tx => {
      accessed();
      await revoked;
      return tx.character.update({ where: { id: character.id }, data: { description: 'Must not commit' } });
    });
    const rejected = expect(write).rejects.toBeInstanceOf(CharacterMembershipConflictError);
    await accessRead;
    try {
      await prisma.character.update({ where: { id: character.id }, data: { apiKeys: ['other-owner'] } });
    } finally {
      resume();
    }
    await rejected;
    expect((await prisma.character.findUniqueOrThrow({ where: { id: character.id } })).description).toBe('Test');
  });

  it.each([['maneuvers', 'maneuver'], ['perks', 'perk'], ['stances', 'stance'], ['states', 'state']] as const)('connects/disconnects %s idempotently and maintains both sides', async (kind, model) => {
    const character = await createCharacter();
    const other = await createCharacter();
    const id = await createEntry(model);
    const response = await setCharacterMembership(character.id, kind, id, true, key);
    expect(response).toMatchObject({ changed: true, characterPatch: { [`${kind}Ids`]: [id], [kind]: [expect.objectContaining({ id })] } });
    expect(Object.keys(response.characterPatch!).sort()).toEqual([kind, `${kind}Ids`].sort());
    expect(await setCharacterMembership(character.id, kind, id, true, key)).toMatchObject({ changed: false });
    const saved = await prisma.character.findUniqueOrThrow({ where: { id: character.id } });
    expect(saved[`${kind}Ids`]).toEqual([id]);
    const entity = await (prisma[model] as typeof prisma.perk).findUniqueOrThrow({ where: { id } });
    expect(entity.characterIds).toEqual([character.id]);
    expect(entity.description).toBe('Test');
    expect((await prisma.character.findUniqueOrThrow({ where: { id: other.id } }))[`${kind}Ids`]).toEqual([]);
    expect(await setCharacterMembership(character.id, kind, id, false, key)).toMatchObject({ characterPatch: { [`${kind}Ids`]: [], [kind]: [] } });
    expect(await setCharacterMembership(character.id, kind, id, false, key)).toMatchObject({ changed: false });
    expect((await (prisma[model] as typeof prisma.perk).findUniqueOrThrow({ where: { id } })).characterIds).toEqual([]);
  });

  it('preserves two simultaneous additions and has no duplicates for simultaneous identical additions', async () => {
    const character = await createCharacter();
    const a = await createEntry('maneuver'), b = await createEntry('maneuver');
    await Promise.all([setCharacterMembership(character.id, 'maneuvers', a, true, key), setCharacterMembership(character.id, 'maneuvers', b, true, key)]);
    expect((await prisma.character.findUniqueOrThrow({ where: { id: character.id } })).maneuversIds.sort()).toEqual([a, b].sort());
    await Promise.all([setCharacterMembership(character.id, 'maneuvers', a, true, key), setCharacterMembership(character.id, 'maneuvers', a, true, key)]);
    expect((await prisma.character.findUniqueOrThrow({ where: { id: character.id } })).maneuversIds).toHaveLength(2);
  });

  it('does not let an old details form undo a new perk, including on legacy missing ID arrays', async () => {
    const character = await createCharacter();
    const snapshot = membershipSnapshot(character);
    const perk = await createEntry('perk');
    await setCharacterMembership(character.id, 'perks', perk, true, key);
    const data = { name: character.name, shortName: character.shortName, description: 'Changed', tags: [], perks: [] };
    await expectConflict(updateCharacterDetails(character.id, data, { expectedMembership: { perksIds: snapshot.perksIds, raceId: snapshot.raceId }, apiKey: key }));
    const after = await prisma.character.findUniqueOrThrow({ where: { id: character.id } });
    expect(after.perksIds).toEqual([perk]);
    expect(after.description).toBe('Test');
    const raw = await prisma.character.findUniqueOrThrow({ where: { id: character.id }, include: includeAllRelations });
    const parsed = toCharacter(raw);
    await updateCharacterDetails(character.id, { ...data, perks: parsed.perks }, { expectedMembership: { perksIds: raw.perksIds, raceId: raw.raceId }, apiKey: key });
    expect((await prisma.character.findUniqueOrThrow({ where: { id: character.id } })).description).toBe('Changed');
  });

  it.each(['perk', 'maneuver', 'stance', 'state'] as const)('protects a %s even with a missing reverse link', async kind => {
    const { id } = await createCharacter(['other-owner']);
    const entry = await createEntry(kind);
    const remove = () => deleteCatalogRoute(kind)(new Request('http://localhost'), { params: Promise.resolve({ id: entry }) });
    const field = `${kind}sIds`;
    await prisma.character.update({ where: { id }, data: { [field]: [entry] } });
    const conflict = await remove();
    expect(conflict.status).toBe(409);
    expect(await conflict.text()).not.toContain(id);
    await prisma.character.update({ where: { id }, data: { [field]: [] } });
    if (kind === 'stance' || kind === 'state') {
      const field = `${kind}ModifierProfiles`;
      const profile = kind === 'stance' ? createDefaultStanceModifierProfile() : createDefaultStateModifierProfile();
      await prisma.character.update({ where: { id }, data: { [field]: [{ ...profile, linkedEntityId: entry }] } });
      expect((await remove()).status).toBe(409);
      await prisma.character.update({ where: { id }, data: { [field]: [] } });
    }
    expect((await remove()).status).toBe(204);
    const gone = await remove();
    expect(gone.status).toBe(404);
    expect(await gone.json()).toMatchObject({ code: 'CATALOG_ENTRY_MISSING' });
  });

  it.each(['stance', 'state'] as const)('rejects stale new %s links without dropping existing profiles', async kind => {
    const { id } = await createCharacter();
    const entry = await createEntry(kind);
    const field = kind === 'stance' ? 'stanceModifierProfiles' : 'stateModifierProfiles';
    const group = kind === 'stance' ? 'stances' : 'states';
    const buffs = createPendingDraft().proposal!.buffs;
    const profile = { ...createDefaultStanceModifierProfile(), linkedEntityId: entry };
    const form = { ...buffs, [field]: [profile] };
    const remove = () => deleteCatalogRoute(kind)(new Request('http://localhost'), { params: Promise.resolve({ id: entry }) });
    await setCharacterMembership(id, group, entry, true, key);
    await updateCharacterBuffs(id, form, key);
    await setCharacterMembership(id, group, entry, false, key);
    await updateCharacterBuffs(id, { ...form, [field]: [{ ...profile, name: 'Renamed' }] }, key);
    expect((await remove()).status).toBe(409);
    await updateCharacterBuffs(id, buffs, key);
    expect((await remove()).status).toBe(204);
    await expect(updateCharacterBuffs(id, form, key)).rejects.toMatchObject({ status: 409 });
    const saved = await prisma.character.findUniqueOrThrow({ where: { id } });
    expect(saved[field].some(row => row.linkedEntityId === entry)).toBe(false);
  });

  it.each(['buffProfiles', 'otherModifierProfiles'] as const)('checks links in %s before deleting a mode', async group => {
    const { id } = await createCharacter();
    const entry = await createEntry('state');
    const profile = { ...createDefaultStateModifierProfile(), linkedEntityId: entry };
    await prisma.character.update({ where: { id }, data: { [group]: [profile] } });
    const response = await deleteCatalogRoute('state')(new Request('http://localhost'), { params: Promise.resolve({ id: entry }) });
    expect(response.status).toBe(409);
  });

  it('blocks deletion on reverse evidence alone', async () => {
    const id = await createEntry('perk');
    await prisma.perk.update({ where: { id }, data: { characterIds: [randomUUID()] } });
    const remove = deleteCatalogRoute('perk');
    expect((await remove(new Request('http://localhost'), { params: Promise.resolve({ id }) })).status).toBe(409);
  });

  it('preserves hidden assignments on ordinary edits and rejects both forms after their retirement', async () => {
    const { id } = await createCharacter();
    const perk = await createEntry('perk'), maneuver = await createEntry('maneuver');
    await setCharacterMembership(id, 'perks', perk, true, key);
    await setCharacterMembership(id, 'maneuvers', maneuver, true, key);
    const hidden = {
      perksIds: [randomUUID(), perk], maneuversIds: [maneuver, randomUUID()],
      stancesIds: [randomUUID()], statesIds: [randomUUID()], spellsIds: [randomUUID()],
    };
    const read = () => prisma.character.findUniqueOrThrow({ where: { id }, include: includeAllRelations });
    await prisma.character.update({ where: { id }, data: hidden });
    const raw = await read();
    const parsed = toCharacter(raw);
    const details = { name: raw.name, shortName: raw.shortName, description: 'Edited', tags: [], perks: parsed.perks };
    const saveDetails = () => updateCharacterDetails(id, details, {
      expectedMembership: { perksIds: raw.perksIds, raceId: raw.raceId }, apiKey: key,
    });
    const saveCombat = () => updateCharacterCombat(id, parsed, { expectedMembership: combatGuard(raw), apiKey: key });
    await saveDetails();
    await saveCombat();
    const after = await read();
    expect(after).toMatchObject({ ...hidden, description: 'Edited' });
    expect(after.maneuvers[0].characterIds).toEqual([id]);
    expect(after.perks[0].characterIds).toEqual([id]);
    const retired = { perksIds: [perk], maneuversIds: [maneuver] };
    await prisma.character.update({ where: { id }, data: retired });
    await expectConflict(saveDetails());
    await expectConflict(saveCombat());
    expect(await read()).toMatchObject({ ...hidden, ...retired });
  });

  it.each(['perks', 'maneuvers', 'stances', 'states', 'spells'] as const)(
    'refuses a deleted %s import while still allowing a new local entry', async kind => {
      const { PUT: saveDetails } = await import('@/app/api/characters/[id]/details/route');
      const { PUT: saveCombat } = await import('@/app/api/characters/[id]/combat/route');
      const { id } = await createCharacter();
      const raw = await prisma.character.findUniqueOrThrow({ where: { id }, include: includeAllRelations });
      const entry = await fixtureUlid();
      entityIds.push(entry);
      const item = { id: entry, name: 'Test', grade: 1, description: 'Test', price: 1, tags: [], castTime: 'Standardowa', cooldown: 0 };
      const data = kind === 'perks'
        ? { name: 'Test', shortName: 'Test', description: 'Changed', tags: [], perks: [item],
          expectedMembership: { raceId: null, perksIds: [] } }
        : { ...toCharacter(raw), expectedMembership: combatGuard(raw), ...(kind === 'spells' ? {
          powers: [{ ...powerFixtureFields((await createPowerSpecification()).id), id: await fixtureUlid(),
            spells: [{ ...defaultSpell, id: entry, name: 'Test' }] }],
        } : { [kind]: [item] }) };
      const put = (imports: string[]) => (kind === 'perks' ? saveDetails : saveCombat)(
        new Request('http://localhost', { method: 'PUT', headers: { 'x-api-key': key },
          body: JSON.stringify({ ...data, catalogImports: { [kind]: imports } }) }),
        { params: Promise.resolve({ id }) });
      expect((await put([entry])).status).toBe(409);
      expect(await prisma.character.findUniqueOrThrow({ where: { id } })).toEqual(
        expect.objectContaining({ description: 'Test', [`${kind}Ids`]: [] }));
      // A discarded import must not block an unrelated new item.
      expect((await put([await fixtureUlid()])).status).toBe(200);
      expect((await prisma.character.findUniqueOrThrow({ where: { id } }))[`${kind}Ids`]).toEqual([entry]);
    });

  it('returns HTTP 409 for details and flat spell forms opened before retirement', async () => {
    const { PUT: saveDetails } = await import('@/app/api/characters/[id]/details/route');
    const { PUT: saveCombat } = await import('@/app/api/characters/[id]/combat/route');
    const { id } = await createCharacter();
    const where = { id };
    const previous = { perksIds: [await fixtureUlid()], spellsIds: [await fixtureUlid()] };
    const raw = await prisma.character.update({ where, data: previous, include: includeAllRelations });
    const details = {
      name: raw.name, shortName: 'Test', description: 'Stale', tags: [], perks: [], apiKeys: [],
      expectedMembership: { raceId: null, perksIds: previous.perksIds },
    };
    const combat = { ...toCharacter(raw), expectedMembership: combatGuard(raw) };
    const request = (section: string, form: unknown) => new Request('http://localhost/api/characters/' + id + '/' + section, {
      method: 'PUT', headers: { 'x-api-key': key }, body: JSON.stringify(form),
    });
    const ctx = { params: Promise.resolve({ id }) };
    await prisma.character.update({ where, data: { perksIds: [], spellsIds: [] } });
    expect((await saveDetails(request('details', details), ctx)).status).toBe(409);
    expect((await saveCombat(request('combat', combat), ctx)).status).toBe(409);
    expect(await prisma.character.findUniqueOrThrow({ where })).toMatchObject({ description: 'Test', perksIds: [], spellsIds: [] });
  });

  it('rejects a stale combat form and rolls back nested entity edits', async () => {
    const character = await createCharacter();
    const a = await createEntry('maneuver'), b = await createEntry('maneuver');
    await setCharacterMembership(character.id, 'maneuvers', a, true, key);
    const raw = await prisma.character.findUniqueOrThrow({ where: { id: character.id }, include: includeAllRelations });
    const parsed = toCharacter(raw);
    const { perksIds: _perks, ...expectedMembership } = membershipSnapshot(raw);
    await setCharacterMembership(character.id, 'maneuvers', b, true, key);
    const combat = { ...parsed, maneuvers: parsed.maneuvers.map(item => ({ ...item, description: 'Should roll back' })) };
    await expectConflict(updateCharacterCombat(character.id, combat, { expectedMembership, apiKey: key }));
    expect((await prisma.maneuver.findUniqueOrThrow({ where: { id: a } })).description).toBe('Test');
    expect((await prisma.character.findUniqueOrThrow({ where: { id: character.id } })).maneuversIds).toHaveLength(2);
  });

  it('removes one grade-eight perk from 100, reattaches it and adds another without changing the other perks', async () => {
    const character = await createCharacter();
    const original = Array.from({ length: 100 }, (_, index) => ({
      id: `membership-test-${randomUUID()}`, name: index === 0 ? 'Większy Fechtunek' : `Atut ${randomUUID()}`,
      grade: 8, price: 1, description: 'Pozostaw bez zmian', tags: [], replaces: [], characterIds: [],
    }));
    const fortel = { ...original[0], id: `membership-test-${randomUUID()}`, name: 'Większy Fortel' };
    entityIds.push(...original.map(perk => perk.id), fortel.id);
    await prisma.perk.createMany({ data: [...original, fortel] });
    await prisma.character.update({ where: { id: character.id }, data: { perks: { connect: original.map(({ id }) => ({ id })) } } });

    const raw = await prisma.character.findUniqueOrThrow({ where: { id: character.id }, include: includeAllRelations });
    const remaining = toCharacter(raw).perks.filter(perk => perk.id !== original[0].id);
    const details = { name: character.name, shortName: character.shortName, description: 'Changed', tags: [], perks: remaining };
    await updateCharacterDetails(character.id, details, { expectedMembership: { perksIds: raw.perksIds, raceId: raw.raceId }, apiKey: key });
    const afterRemoval = await prisma.character.findUniqueOrThrow({ where: { id: character.id } });
    expect(afterRemoval.perksIds).toHaveLength(99);
    expect(afterRemoval.perksIds).not.toContain(original[0].id);
    expect((await prisma.perk.findUniqueOrThrow({ where: { id: original[0].id } })).characterIds).not.toContain(character.id);

    await updateCharacterDetails(character.id, { ...details, perks: [...remaining, original[0], fortel] }, {
      expectedMembership: { perksIds: afterRemoval.perksIds, raceId: afterRemoval.raceId }, apiKey: key,
    });
    const afterAddition = await prisma.character.findUniqueOrThrow({ where: { id: character.id } });
    expect(afterAddition.perksIds).toHaveLength(101);
    expect(afterAddition.perksIds).toEqual(expect.arrayContaining([original[0].id, fortel.id]));
    const savedPerks = await prisma.perk.findMany({ where: { id: { in: [...original.map(perk => perk.id), fortel.id] } } });
    for (const perk of savedPerks) {
      expect(perk.description).toBe('Pozostaw bez zmian');
      expect(perk.characterIds).toContain(character.id);
    }

    const edited = remaining.map((perk, index) => index === 0 ? { ...perk, description: 'Rzeczywista edycja' } : perk);
    await updateCharacterDetails(character.id, { ...details, perks: [...edited, original[0], fortel] }, {
      expectedMembership: { perksIds: afterAddition.perksIds, raceId: afterAddition.raceId }, apiKey: key,
    });
    expect((await prisma.perk.findUniqueOrThrow({ where: { id: remaining[0].id } })).description).toBe('Rzeczywista edycja');
    expect((await prisma.perk.findUniqueOrThrow({ where: { id: remaining[1].id } })).description).toBe('Pozostaw bez zmian');
  });

  it('enforces visibility and does not turn unknown additions into dangling links', async () => {
    const hidden = await createCharacter(['another-key']);
    const id = await createEntry('perk');
    await expect(setCharacterMembership(hidden.id, 'perks', id, true, key)).rejects.toMatchObject({ status: 404 });
    await expect(setCharacterMembership(hidden.id, 'perks', id, true, 'another-key')).resolves.toMatchObject({ changed: true });
    const visible = await createCharacter();
    await expect(setCharacterMembership(visible.id, 'perks', 'missing', true, key)).rejects.toMatchObject({ status: 404 });
    await expect(setCharacterMembership(visible.id, 'perks', 'missing', false, key)).resolves.toMatchObject({ changed: false });
  });

  it.each(['maneuvers', 'stances', 'states'] as const)('removes one of many %s and preserves a genuine edit and simulation fields', async kind => {
    const character = await createCharacter();
    const entries = Array.from({ length: kind === 'maneuvers' ? 100 : 20 }, () => ({
      id: `membership-test-${randomUUID()}`, name: `Test ${randomUUID()}`, grade: 1, price: 1, description: 'Test',
      tags: [], replaces: [], characterIds: [], effects: [{ type: 'test' }], simulatable: false, unsupportedReason: 'Keep',
    }));
    entityIds.push(...entries.map(entry => entry.id));
    if (kind === 'maneuvers') await prisma.maneuver.createMany({ data: entries.map(entry => ({ ...entry, castTime: 'Standardowa', cooldown: 0 })) });
    else if (kind === 'stances') await prisma.stance.createMany({ data: entries });
    else await prisma.state.createMany({ data: entries });
    await prisma.character.update({ where: { id: character.id }, data: { [kind]: { connect: entries.map(({ id }) => ({ id })) } } });
    const raw = await prisma.character.findUniqueOrThrow({ where: { id: character.id }, include: includeAllRelations });
    const { perksIds: _perks, ...expectedMembership } = membershipSnapshot(raw);
    // The real character form strips Combat Lab metadata from its DTO.
    const parsed = toCharacter(raw);
    const incoming = parsed[kind].filter(entry => entry.id !== entries[0].id).map(({ effects: _effects, simulatable: _sim, unsupportedReason: _reason, ...entry }) => entry);
    await updateCharacterCombat(character.id, { ...parsed, [kind]: incoming }, { expectedMembership, apiKey: key });
    const after = await prisma.character.findUniqueOrThrow({ where: { id: character.id }, include: includeAllRelations });
    expect(after[`${kind}Ids`]).toHaveLength(entries.length - 1);
    expect(after[`${kind}Ids`]).not.toContain(entries[0].id);
    const getEntry = (id: string) => kind === 'maneuvers' ? prisma.maneuver.findUniqueOrThrow({ where: { id } })
      : kind === 'stances' ? prisma.stance.findUniqueOrThrow({ where: { id } }) : prisma.state.findUniqueOrThrow({ where: { id } });
    const removed = await getEntry(entries[0].id);
    expect(removed.characterIds).not.toContain(character.id);
    const { perksIds: _afterPerks, ...nextExpected } = membershipSnapshot(after);
    const edited = incoming.map((entry, index) => index === 0 ? { ...entry, description: 'Changed' } : entry);
    await updateCharacterCombat(character.id, { ...toCharacter(after), [kind]: edited }, { expectedMembership: nextExpected, apiKey: key });
    const saved = await getEntry(incoming[0].id);
    expect(saved.description).toBe('Changed');
    expect(saved.effects).toEqual([{ type: 'test' }]);
    expect(saved.simulatable).toBe(false);
    expect(saved.unsupportedReason).toBe('Keep');
  });

  it('preserves a spell in another power, saves its cost edit, and detaches it only after the final reference', async () => {
    const character = await createCharacter();
    const spell = { ...defaultSpell, id: `membership-test-${randomUUID()}`, name: `Spell ${randomUUID()}` };
    const specId = `membership-test-${randomUUID()}`;
    entityIds.push(spell.id, specId);
    await prisma.spell.create({ data: { ...toSpellPersistenceModel(spell), replaces: [], characterIds: [] } });
    await prisma.powerSpecification.create({ data: { id: specId, name: `Spec ${randomUUID()}`, description: '', tags: [], offenses: [], characterIds: [] } });
    const powers = [1, 2].map(index => ({ ...defaultPower, id: `power-${index}`, powerSpecificationId: specId, spells: [spell] }));
    const raw = await prisma.character.findUniqueOrThrow({ where: { id: character.id }, include: includeAllRelations });
    const { perksIds: _perks, ...expectedMembership } = membershipSnapshot(raw);
    await updateCharacterCombat(character.id, { ...toCharacter(raw), powers }, { expectedMembership, apiKey: key });
    const connected = await prisma.character.findUniqueOrThrow({ where: { id: character.id }, include: includeAllRelations });
    expect(connected.spellsIds).toEqual([spell.id]);
    expect(connected.powerSpecificationsIds).toEqual([specId]);
    const { perksIds: _sharedPerks, ...sharedExpected } = membershipSnapshot(connected);
    const shared = toCharacter(connected);
    await updateCharacterCombat(character.id, { ...shared, powers: shared.powers.map((power, index) => ({ ...power,
      spells: power.spells.map(item => index === 0 ? { ...item, cost: { ...item.cost, baseCost: 27 } } : item),
    })) }, { expectedMembership: sharedExpected, apiKey: key });
    expect((await prisma.spell.findUniqueOrThrow({ where: { id: spell.id } })).costBase).toBe(27);
    const next = toCharacter(connected);
    const updatedPowers = next.powers.map((power, index) => ({ ...power, spells: index === 0 ? []
      : power.spells.map(item => ({ ...item, cost: { ...item.cost, baseCost: 31 } })) }));
    const { perksIds: _nextPerks, ...nextExpected } = membershipSnapshot(connected);
    await updateCharacterCombat(character.id, { ...next, powers: updatedPowers }, { expectedMembership: nextExpected, apiKey: key });
    const partial = await prisma.character.findUniqueOrThrow({ where: { id: character.id }, include: includeAllRelations });
    expect(partial.spellsIds).toEqual([spell.id]);
    expect(partial.powers.map(power => power.spellsIds)).toEqual([[], [spell.id]]);
    expect((await prisma.spell.findUniqueOrThrow({ where: { id: spell.id } })).costBase).toBe(31);
    const { perksIds: _finalPerks, ...finalExpected } = membershipSnapshot(partial);
    await updateCharacterCombat(character.id, { ...toCharacter(partial), powers: updatedPowers.map(power => ({ ...power, spells: [] })) }, { expectedMembership: finalExpected, apiKey: key });
    expect((await prisma.character.findUniqueOrThrow({ where: { id: character.id } })).spellsIds).toEqual([]);
    expect((await prisma.spell.findUniqueOrThrow({ where: { id: spell.id } })).characterIds).not.toContain(character.id);
  });

  it('removes a dangling relation even when its compendium record no longer exists', async () => {
    const character = await createCharacter();
    await prisma.character.update({ where: { id: character.id }, data: { maneuversIds: ['deleted-entry'] } });
    await setCharacterMembership(character.id, 'maneuvers', 'deleted-entry', false, key);
    expect((await prisma.character.findUniqueOrThrow({ where: { id: character.id } })).maneuversIds).toEqual([]);
  });

  it('persists cleared optional maneuver and spell cooldowns after reloading the character', async () => {
    const character = await createCharacter();
    const maneuverId = await createEntry('maneuver');
    await prisma.maneuver.update({ where: { id: maneuverId }, data: { cooldown: 3 } });
    await setCharacterMembership(character.id, 'maneuvers', maneuverId, true, key);
    const spellId = `membership-test-${randomUUID()}`, specId = `membership-test-${randomUUID()}`;
    entityIds.push(spellId, specId);
    const spell = { ...defaultSpell, id: spellId, name: `Spell ${randomUUID()}`, cooldown: 3 };
    await prisma.spell.create({ data: { ...toSpellPersistenceModel(spell), structuredRequirements: [], replaces: [], characterIds: [] } });
    await prisma.powerSpecification.create({ data: { id: specId, name: 'Spec testowa', description: '', tags: [], offenses: [], characterIds: [] } });
    const before = await prisma.character.findUniqueOrThrow({ where: { id: character.id }, include: includeAllRelations });
    const { perksIds: _beforePerks, ...beforeSnapshot } = membershipSnapshot(before);
    await updateCharacterCombat(character.id, { ...toCharacter(before), powers: [{ ...defaultPower, id: 'power', powerSpecificationId: specId, spells: [spell] }] }, { expectedMembership: beforeSnapshot, apiKey: key });
    const loaded = await prisma.character.findUniqueOrThrow({ where: { id: character.id }, include: includeAllRelations });
    const current = toCharacter(loaded);
    const { perksIds: _perks, ...expectedMembership } = membershipSnapshot(loaded);
    await updateCharacterCombat(character.id, { ...current,
      maneuvers: current.maneuvers.map(item => ({ ...item, cooldown: undefined })),
      powers: current.powers.map(power => ({ ...power, spells: power.spells.map(item => ({ ...item, cooldown: undefined })) })),
    }, { expectedMembership, apiKey: key });
    const reloaded = toCharacter(await prisma.character.findUniqueOrThrow({ where: { id: character.id }, include: includeAllRelations }));
    expect(reloaded.maneuvers[0].cooldown).toBe(0);
    expect(reloaded.powers[0].spells[0].cooldown).toBe(0);
    expect((await prisma.maneuver.findUniqueOrThrow({ where: { id: maneuverId } })).cooldown).toBe(0);
    expect((await prisma.spell.findUniqueOrThrow({ where: { id: spellId } })).cooldown).toBe(0);
  });

  it('validates direct compendium requests and persists explicit zero through the real API handler', async () => {
    const { NextRequest } = await import('next/server');
    const { POST } = await import('@/app/api/maneuvers/route');
    const { PUT } = await import('@/app/api/maneuvers/[id]/route');
    const id = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
    entityIds.push(id);
    const body = { id, name: 'Test walidacji liczb', description: '', grade: 0, price: 0, castTime: 'Standardowa', tags: [], replaces: [],
      structuredRequirements: [{ kind: 'ranked', group: 'characteristics', targetKey: 'strength', value: 0 }] };
    const request = (method: string, data: unknown) => new NextRequest(`http://localhost/api/maneuvers/${id}`, { method,
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    const created = await POST(request('POST', body));
    expect(created.status).toBe(201);
    expect(await prisma.maneuver.findUniqueOrThrow({ where: { id } })).toMatchObject({ grade: 0, price: 0, cooldown: 0 });
    const context = { params: Promise.resolve({ id }) };
    const invalid = await PUT(request('PUT', { ...body, price: '' }), context);
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({ message: 'Uzupełnij pole' });
    await prisma.maneuver.update({ where: { id }, data: { cooldown: 3 } });
    const valid = await PUT(request('PUT', { ...body, price: '0' }), context);
    expect(valid.status).toBe(200);
    expect(await prisma.maneuver.findUniqueOrThrow({ where: { id } })).toMatchObject({ grade: 0, price: 0, cooldown: 0 });
  });

  it('enforces the limit atomically for two requests competing for the last slot', async () => {
    const character = await createCharacter();
    // Existing scalar IDs need not have hydrated relation rows to count towards capacity.
    await prisma.character.update({ where: { id: character.id }, data: { stancesIds: Array.from({ length: 19 }, (_, i) => `existing-${i}`) } });
    const a = await createEntry('stance'), b = await createEntry('stance');
    const results = await Promise.allSettled([setCharacterMembership(character.id, 'stances', a, true, key), setCharacterMembership(character.id, 'stances', b, true, key)]);
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.find(result => result.status === 'rejected')).toMatchObject({ reason: { status: 422 } });
    expect((await prisma.character.findUniqueOrThrow({ where: { id: character.id } })).stancesIds).toHaveLength(20);
  });

  describe('equipment membership and full forms', () => {
    it.each(equipmentKinds)('updates both sides for %s and reconciles a replay after a lost response', async (kind) => {
      const character = await createCharacter();
      const entry = await createEquipmentEntry(kind);
      const idsField = `${kind}Ids` as const;

      // The write committed, but only the replay response is available to the caller.
      await setCharacterMembership(character.id, kind, entry.id, true, key, []);
      const result = await setCharacterMembership(character.id, kind, entry.id, true, key, []);
      expect(result).toMatchObject({
        changed: false,
        characterPatch: { [idsField]: [entry.id], [kind]: [{ id: entry.id }] },
      });
      const reconnect = new PrismaClient({ datasourceUrl: testUrl });
      try {
        expect(await reconnect.character.findUniqueOrThrow({ where: { id: character.id } }))
          .toEqual({ ...character, [idsField]: [entry.id] });
      } finally {
        await reconnect.$disconnect();
      }
      expect(await entry.read()).toEqual({ ...entry.original, characterIds: [character.id] });
      const [fullCharacter] = await getCharactersVisibleToApiKeyByIds([character.id], key);
      expect(fullCharacter.equipment[kind]).toEqual([expect.objectContaining({ id: entry.id })]);

      await expect(setCharacterMembership(character.id, kind, entry.id, false, key, [entry.id]))
        .resolves.toMatchObject({ changed: true, characterPatch: { [idsField]: [], [kind]: [] } });
      await expect(setCharacterMembership(character.id, kind, entry.id, false, key, [entry.id]))
        .resolves.toMatchObject({ changed: false });
      expect(await entry.read()).toEqual(entry.original);
      expect(await prisma.character.findUniqueOrThrow({ where: { id: character.id } })).toEqual(character);
    });

    it('uses the item ID for duplicate names and preserves the other character sharing the item', async () => {
      const first = await createCharacter();
      const second = await createCharacter(['other-owner']);
      const item = await createEquipmentEntry('inventory');
      const duplicate = await createEquipmentEntry('inventory');
      expect(item.original.name).toBe(duplicate.original.name);
      await setCharacterMembership(second.id, 'inventory', item.id, true, 'other-owner', []);
      const result = await setCharacterMembership(first.id, 'inventory', item.id, true, key, []);
      expect(result.characterPatch?.inventory?.[0]).not.toHaveProperty('characterIds');
      expect(JSON.stringify(result.characterPatch)).not.toContain(second.id);
      const otherBefore = await prisma.character.findUniqueOrThrow({ where: { id: second.id } });
      await setCharacterMembership(first.id, 'inventory', item.id, false, key, [item.id]);
      expect(await item.read()).toEqual({ ...item.original, characterIds: [second.id] });
      expect(await duplicate.read()).toEqual(duplicate.original);
      expect(await prisma.character.findUniqueOrThrow({ where: { id: second.id } })).toEqual(otherBefore);
    });

    it('rejects a missing target and detaches its orphaned legacy ID', async () => {
      const character = await createCharacter();
      const missing = randomUUID();
      await prisma.character.update({ where: { id: character.id }, data: { inventoryIds: [missing] } });
      await expect(setCharacterMembership(character.id, 'inventory', missing, true, key, [missing]))
        .rejects.toMatchObject({ status: 404 });
      expect((await prisma.character.findUniqueOrThrow({ where: { id: character.id } })).inventoryIds).toEqual([missing]);
      await setCharacterMembership(character.id, 'inventory', missing, false, key, [missing]);
      expect(await prisma.character.findUniqueOrThrow({ where: { id: character.id } })).toEqual(character);
    });

    it('enforces capacity across concurrent requests, replays at capacity and preserves over-limit records', async () => {
      const character = await createCharacter();
      const existing = Array.from({ length: equipmentLimits.weapons - 1 }, () => randomUUID());
      await prisma.character.update({ where: { id: character.id }, data: { weaponsIds: existing } });
      const a = await createEquipmentEntry('weapons');
      const b = await createEquipmentEntry('weapons');
      const results = await Promise.allSettled([
        setCharacterMembership(character.id, 'weapons', a.id, true, key, existing),
        setCharacterMembership(character.id, 'weapons', b.id, true, key, existing),
      ]);
      expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
      expect(results.find(result => result.status === 'rejected')).toMatchObject({ reason: { status: 409 } });
      const atCapacity = (await prisma.character.findUniqueOrThrow({ where: { id: character.id } })).weaponsIds;
      const [added, rejected] = atCapacity.includes(a.id) ? [a, b] : [b, a];
      expect(atCapacity).toEqual([...existing, added.id]);
      expect(await added.read()).toEqual({ ...added.original, characterIds: [character.id] });
      expect(await rejected.read()).toEqual(rejected.original);
      await expect(setCharacterMembership(character.id, 'weapons', added.id, true, key, existing))
        .resolves.toMatchObject({ changed: false });
      await expect(setCharacterMembership(character.id, 'weapons', rejected.id, true, key, atCapacity))
        .rejects.toMatchObject({ status: 422 });

      const legacy = [...atCapacity, randomUUID(), randomUUID()];
      await prisma.character.update({ where: { id: character.id }, data: { weaponsIds: legacy } });
      await setCharacterMembership(character.id, 'weapons', added.id, false, key, legacy);
      expect((await prisma.character.findUniqueOrThrow({ where: { id: character.id } })).weaponsIds)
        .toEqual(legacy.filter(id => id !== added.id));
      expect(await added.read()).toEqual(added.original);
    });

    it('rolls back both sides if a transaction fails after assigning an item', async () => {
      const character = await createCharacter();
      const item = await createEquipmentEntry('inventory');
      await expect(prisma.$transaction(async tx => {
        await setMembershipInTransaction(tx, character.id, 'inventory', item.id, true, key, []);
        throw new Error('Abort synthetic equipment transaction');
      })).rejects.toThrow('Abort synthetic equipment transaction');
      expect(await prisma.character.findUniqueOrThrow({ where: { id: character.id } })).toEqual(character);
      expect(await item.read()).toEqual(item.original);
    });

    it('rejects the MongoDB write conflict when access changes after the transaction read', async () => {
      const character = await createCharacter([key]);
      const item = await createEquipmentEntry('inventory');
      let accessed!: () => void;
      let resume!: () => void;
      const accessRead = new Promise<void>(resolve => { accessed = resolve; });
      const revoked = new Promise<void>(resolve => { resume = resolve; });
      const transaction = prisma.$transaction(async tx => {
        await tx.character.findUniqueOrThrow({ where: { id: character.id } });
        accessed();
        await revoked;
        await setMembershipInTransaction(tx, character.id, 'inventory', item.id, true, key, []);
      });
      const rejected = expect(transaction).rejects.toMatchObject({ code: 'P2034' });
      await accessRead;
      try {
        await prisma.character.update({ where: { id: character.id }, data: { apiKeys: ['other-owner'] } });
      } finally {
        resume();
      }
      await rejected;
      await expect(setCharacterMembership(character.id, 'inventory', item.id, true, key, []))
        .rejects.toMatchObject({ status: 404 });
      expect(await prisma.character.findUniqueOrThrow({ where: { id: character.id } }))
        .toEqual({ ...character, apiKeys: ['other-owner'] });
      expect(await item.read()).toEqual(item.original);
    });

    it('checks route authorization, rejects legacy and stale forms, and saves after reloading', async () => {
      const { NextRequest } = await import('next/server');
      const { PUT: saveEquipment } = await import('@/app/api/characters/[id]/equipment/route');
      const { PUT: saveMembership } = await import('@/app/api/characters/[id]/compendium-memberships/[kind]/[entityId]/route');
      const character = await createCharacter([key]);
      const hidden = await createCharacter(['other-owner']);
      const item = await createEquipmentEntry('inventory');
      const weapon = await createEquipmentEntry('weapons');
      const route = 'http://localhost/api/characters/' + character.id;
      const narrow = (id: string, apiKey: string, body: unknown) =>
        saveMembership(new Request(route + '/compendium-memberships/inventory/' + item.id, {
          method: 'PUT', headers: { 'x-api-key': apiKey }, body: JSON.stringify(body),
        }), { params: Promise.resolve({ id, kind: 'inventory', entityId: item.id }) });
      const full = (body: unknown) =>
        saveEquipment(new NextRequest(route + '/equipment', {
          method: 'PUT', headers: { 'x-api-key': key }, body: JSON.stringify(body),
        }), { params: Promise.resolve({ id: character.id }) });
      const form = { weapons: [weapon.original], armors: [], shields: [], inventory: [], mounts: [] };
      const baseline = membershipSnapshot(character);
      const expectedMembership = {
        weaponsIds: baseline.weaponsIds, armorsIds: baseline.armorsIds, shieldsIds: baseline.shieldsIds,
        inventoryIds: baseline.inventoryIds, mountsIds: baseline.mountsIds,
      };
      const assign = { present: true, expectedIds: [] };
      expect((await narrow(character.id, '', assign)).status).toBe(401);
      expect((await narrow(character.id, 'wrong-key', assign)).status).toBe(403);
      expect((await narrow(hidden.id, key, assign)).status).toBe(404);
      expect((await narrow(character.id, key, { present: true })).status).toBe(400);
      expect((await narrow(character.id, key, assign)).status).toBe(200);
      expect((await full(form)).status).toBe(400);
      expect((await full({ ...form, expectedMembership })).status).toBe(409);
      expect(await prisma.character.findUniqueOrThrow({ where: { id: character.id } }))
        .toEqual({ ...character, inventoryIds: [item.id] });
      expect(await weapon.read()).toEqual(weapon.original);

      const [fresh] = await getCharactersVisibleToApiKeyByIds([character.id], key);
      const saved = await full({
        ...form, inventory: fresh.equipment.inventory, expectedMembership: { ...expectedMembership, inventoryIds: [item.id] },
      });
      expect(saved.status).toBe(200);
      expect(await saved.json()).toMatchObject({ expectedMembership: { inventoryIds: [item.id], weaponsIds: [weapon.id] } });
      expect(await prisma.character.findUniqueOrThrow({ where: { id: character.id } }))
        .toEqual({ ...character, inventoryIds: [item.id], weaponsIds: [weapon.id] });
      expect(await prisma.character.findUniqueOrThrow({ where: { id: hidden.id } })).toEqual(hidden);
      expect(await item.read()).toEqual({ ...item.original, characterIds: [character.id] });
      expect(await weapon.read()).toEqual({ ...weapon.original, characterIds: [character.id] });
    });
  });

  describe('race assignment and character details', () => {
    it('sets, replaces and clears a race without recalculating character statistics', async () => {
      const { setCharacterRace } = await import('../characterRaceRepository');
      const character = await createCharacter([key]);
      const first = await createRace();
      const second = await createRace();
      const other = await createCharacter();
      const races = { filter: { _id: { $in: [first.id, second.id] } } };
      const catalogBefore = await prisma.race.findRaw(races);
      await expect(setCharacterRace(character.id, first.id, null, key)).resolves.toMatchObject({
        changed: true, raceId: first.id,
      });
      await expect(setCharacterRace(character.id, second.id, first.id, key)).resolves.toMatchObject({
        changed: true, raceId: second.id,
      });
      await expect(setCharacterRace(character.id, second.id, first.id, key)).resolves.toMatchObject({
        changed: false, raceId: second.id,
      });
      await expect(setCharacterRace(character.id, first.id, null, key)).rejects.toMatchObject({ status: 409 });

      expect(await prisma.character.findUniqueOrThrow({ where: { id: character.id } }))
        .toEqual({ ...character, raceId: second.id });
      const [assigned] = await getCharactersVisibleToApiKeyByIds([character.id], key);
      expect(assigned.race?.id).toBe(second.id);
      expect(assigned.membershipSnapshot?.raceId).toBe(second.id);

      await expect(setCharacterRace(character.id, null, second.id, key)).resolves.toMatchObject({
        changed: true, raceId: null,
      });
      await expect(setCharacterRace(character.id, null, second.id, key)).resolves.toMatchObject({
        changed: false, raceId: null,
      });
      const [cleared] = await getCharactersVisibleToApiKeyByIds([character.id], key);
      expect(cleared.race).toBeUndefined();
      expect(cleared.membershipSnapshot?.raceId).toBeNull();
      expect(await prisma.character.findUniqueOrThrow({ where: { id: character.id } })).toEqual(character);
      expect(await prisma.character.findUniqueOrThrow({ where: { id: other.id } })).toEqual(other);
      expect(await prisma.race.findRaw(races)).toEqual(catalogBefore);
    });

    it('rejects a race removed before saving and preserves the current assignment', async () => {
      const { setCharacterRace } = await import('../characterRaceRepository');
      const character = await createCharacter();
      const current = await createRace();
      const removed = await createRace();
      await setCharacterRace(character.id, current.id, null, key);
      await prisma.race.delete({ where: { id: removed.id } });
      await expect(setCharacterRace(character.id, removed.id, current.id, key))
        .rejects.toMatchObject({ status: 404 });
      expect(await prisma.character.findUniqueOrThrow({ where: { id: character.id } }))
        .toEqual({ ...character, raceId: current.id });
    });

    it('does not assign a race deleted after the transaction reads the target', async () => {
      const { assertRaceExists, lockRaceForAssignment } = await import('../characterRaceRepository');
      const { withMembershipSnapshot } = await import('../membershipSnapshot');
      const character = await createCharacter();
      const race = await createRace();
      let accessed!: () => void;
      let resume!: () => void;
      const accessRead = new Promise<void>(resolve => { accessed = resolve; });
      const removed = new Promise<void>(resolve => { resume = resolve; });
      const write = withMembershipSnapshot(character.id, {}, key, async tx => {
        await assertRaceExists(tx, race.id);
        accessed();
        await removed;
        await lockRaceForAssignment(tx, race.id);
        return tx.character.update({ where: { id: character.id }, data: { raceId: race.id } });
      });
      const rejected = expect(write).rejects.toMatchObject({ status: 409 });
      await accessRead;
      try {
        await prisma.race.delete({ where: { id: race.id } });
      } finally {
        resume();
      }
      await rejected;
      expect(await prisma.character.findUniqueOrThrow({ where: { id: character.id } })).toEqual(character);
    });

    it('guards narrow and full routes against unauthorized access and older details payloads', async () => {
      const { PUT: saveRace } = await import('@/app/api/characters/[id]/compendium-race/route');
      const { PUT: saveDetails } = await import('@/app/api/characters/[id]/details/route');
      const character = await createCharacter([key]);
      const hidden = await createCharacter(['other-owner']);
      const first = await createRace();
      const second = await createRace();
      const request = (id: string, section: string, body: unknown, apiKey: string) =>
        new Request('http://localhost/api/characters/' + id + '/' + section, {
          method: 'PUT', headers: { 'x-api-key': apiKey }, body: JSON.stringify(body),
        });
      const narrow = (id: string, body: unknown, apiKey = key) =>
        saveRace(request(id, 'compendium-race', body, apiKey), { params: Promise.resolve({ id }) });
      const full = (id: string, body: unknown) =>
        saveDetails(request(id, 'details', body, key), { params: Promise.resolve({ id }) });
      const form = {
        name: character.name, shortName: 'FikcyjnaRasa', description: 'Zmieniony opis', tags: [], perks: [], apiKeys: [key],
      };

      expect((await narrow(character.id, { raceId: first.id, expectedRaceId: null }, '')).status).toBe(401);
      expect((await narrow(character.id, { raceId: first.id, expectedRaceId: null }, 'invalid-key')).status).toBe(403);
      expect((await narrow(hidden.id, { raceId: first.id, expectedRaceId: null })).status).toBe(404);
      expect((await narrow(character.id, { raceId: first.id })).status).toBe(400);
      expect((await narrow(character.id, { raceId: first.id, expectedRaceId: null })).status).toBe(200);
      const old = { ...form, raceId: first.id, expectedMembership: { raceId: first.id, perksIds: [] } };
      expect((await narrow(character.id, { raceId: second.id, expectedRaceId: first.id })).status).toBe(200);
      expect((await full(character.id, { ...old, expectedMembership: { perksIds: [] } })).status).toBe(400);
      expect((await full(character.id, old)).status).toBe(409);
      expect((await full(hidden.id, { ...old, expectedMembership: { raceId: null, perksIds: [] } })).status).toBe(404);
      expect(await prisma.character.findUniqueOrThrow({ where: { id: character.id } }))
        .toEqual({ ...character, raceId: second.id });

      const reopened = { ...form, raceId: second.id, expectedMembership: { raceId: second.id, perksIds: [] } };
      const recovered = await full(character.id, reopened);
      expect(recovered.status).toBe(200);
      expect(await recovered.json()).toMatchObject({ expectedMembership: { raceId: second.id, perksIds: [] } });
      expect(await prisma.character.findUniqueOrThrow({ where: { id: character.id } }))
        .toEqual({ ...character, raceId: second.id, description: form.description, shortName: form.shortName });
      expect(await prisma.character.findUniqueOrThrow({ where: { id: hidden.id } })).toEqual(hidden);
    });
  });

  describe('power instances and combat forms', () => {
    it('replays a committed create, supports two instances and detaches only the final use', async () => {
      const { changeCharacterPower } = await import('../characterPowerRepository');
      const character = await createCharacter();
      const other = await createCharacter(['other-owner']);
      const specification = await createPowerSpecification();
      const legacy = await createPowerSpecification();
      const firstId = await fixtureUlid();
      const secondId = await fixtureUlid();
      const otherId = await fixtureUlid();
      const power = powerFixtureFields(specification.id);
      const create = { action: 'create' as const, power, expectedPowers: [] };
      await prisma.character.update({ where: { id: character.id }, data: { powerSpecifications: { connect: { id: legacy.id } } } });
      await changeCharacterPower(other.id, otherId, create, 'other-owner');
      const otherBefore = await prisma.character.findUniqueOrThrow({ where: { id: other.id } });

      const simultaneous = await Promise.allSettled([
        changeCharacterPower(character.id, firstId, create, key),
        changeCharacterPower(character.id, secondId, create, key),
      ]);
      expect(simultaneous.filter(result => result.status === 'fulfilled')).toHaveLength(1);
      expect(simultaneous.find(result => result.status === 'rejected')).toMatchObject({ reason: { status: 409 } });
      const read = () => prisma.character.findUniqueOrThrow({ where: { id: character.id } });
      const [created] = (await read()).powers;
      const remainingId = created.id === firstId ? secondId : firstId;
      expect(created).toEqual({ ...power, id: created.id, spellsIds: [] });

      // The response for the create above was lost. Resend the identical request.
      await expect(changeCharacterPower(character.id, created.id, create, key))
        .resolves.toMatchObject({ powerId: created.id, changed: false });
      await expect(changeCharacterPower(character.id, created.id, { ...create, power: { ...power, name: 'Inna moc' } }, key))
        .rejects.toMatchObject({ status: 409 });
      await changeCharacterPower(character.id, remainingId, { ...create, expectedPowers: combatGuard(await read()).powers }, key);
      const both = await read();
      expect(both.powers).toEqual([created, { ...created, id: remainingId }]);
      const specificationWithBoth = await prisma.powerSpecification.findUniqueOrThrow({ where: { id: specification.id } });
      expect([...specificationWithBoth.characterIds].sort()).toEqual([character.id, other.id].sort());

      const remove = { action: 'remove' as const, expectedPowers: combatGuard(both).powers };
      await changeCharacterPower(character.id, created.id, remove, key);
      await expect(changeCharacterPower(character.id, created.id, remove, key))
        .resolves.toMatchObject({ changed: false });
      expect(await prisma.powerSpecification.findUniqueOrThrow({ where: { id: specification.id } }))
        .toEqual(specificationWithBoth);
      await changeCharacterPower(character.id, remainingId, { action: 'remove', expectedPowers: combatGuard(await read()).powers }, key);
      expect(await read()).toEqual({ ...character, powerSpecificationsIds: [legacy.id] });
      expect(await prisma.powerSpecification.findUniqueOrThrow({ where: { id: specification.id } }))
        .toEqual({ ...specification, characterIds: [other.id] });
      expect(await prisma.powerSpecification.findUniqueOrThrow({ where: { id: legacy.id } }))
        .toEqual({ ...legacy, characterIds: [character.id] });
      expect(await prisma.character.findUniqueOrThrow({ where: { id: other.id } })).toEqual(otherBefore);
    });

    it('accepts a legacy power snapshot without normalizing untouched instance storage', async () => {
      const { PUT: savePower } = await import('@/app/api/characters/[id]/compendium-powers/[powerId]/route');
      const character = await createCharacter();
      const specification = await createPowerSpecification();
      const powerId = await fixtureUlid();
      const power = powerFixtureFields(specification.id);
      const old = { ...power, id: await fixtureUlid(), type: 'arkana', description: null, spellsIds: [] };
      const baseline = await prisma.character.update({
        where: { id: character.id },
        data: { powers: [old], powerSpecifications: { connect: { id: specification.id } } },
      });
      const response = await savePower(new Request('http://localhost/api/characters/' + character.id + '/compendium-powers/' + powerId, {
        method: 'PUT', headers: { 'x-api-key': key },
        body: JSON.stringify({ action: 'create', power, expectedPowers: combatGuard(baseline).powers }),
      }), { params: Promise.resolve({ id: character.id, powerId }) });
      expect(response.status).toBe(200);
      const saved = await prisma.character.findUniqueOrThrow({ where: { id: character.id } });
      expect(saved).toEqual({ ...baseline, powers: [old, { ...power, id: powerId, spellsIds: [] }] });
    });

    it('protects the full combat route against changes within the same specification and allows a refreshed save', async () => {
      const { changeCharacterPower } = await import('../characterPowerRepository');
      const { PUT: saveCombat } = await import('@/app/api/characters/[id]/combat/route');
      const character = await createCharacter([key]);
      const specification = await createPowerSpecification();
      const firstId = await fixtureUlid();
      const secondId = await fixtureUlid();
      const power = powerFixtureFields(specification.id);
      const read = () => prisma.character.findUniqueOrThrow({ where: { id: character.id }, include: includeAllRelations });
      await changeCharacterPower(character.id, firstId, { action: 'create', power, expectedPowers: [] }, key);
      const opened = await read();
      await changeCharacterPower(character.id, secondId, { action: 'create', power, expectedPowers: combatGuard(opened).powers }, key);
      const changed = await read();
      expect(changed.powerSpecificationsIds).toEqual(opened.powerSpecificationsIds);

      const put = (body: unknown) =>
        saveCombat(new Request('http://localhost/api/characters/' + character.id + '/combat', {
          method: 'PUT', headers: { 'x-api-key': key }, body: JSON.stringify(body),
        }), { params: Promise.resolve({ id: character.id }) });
      const { powers, ...legacySnapshot } = combatGuard(opened);
      expect(powers).toHaveLength(1);
      const openForm = toCharacter(opened);
      expect((await put({ ...openForm, expectedMembership: legacySnapshot })).status).toBe(400);
      expect((await put({ ...openForm, expectedMembership: combatGuard(opened) })).status).toBe(409);
      expect(await read()).toEqual(changed);

      const fresh = toCharacter(changed);
      const duplicate = { ...fresh, powers: [fresh.powers[0], { ...fresh.powers[1], id: firstId }] };
      expect((await put({ ...duplicate, expectedMembership: combatGuard(changed) })).status).toBe(400);
      expect(await read()).toEqual(changed);

      const renamed = fresh.powers.map(item => item.id === firstId ? { ...item, name: 'Zmieniona moc', level: 2 } : item);
      const saved = await put({ ...fresh, powers: renamed, expectedMembership: combatGuard(changed) });
      expect(saved.status).toBe(200);
      const current = await read();
      expect(current.powers).toEqual([
        { ...changed.powers[0], name: 'Zmieniona moc', level: 2 },
        changed.powers[1],
      ]);
      expect(await saved.json()).toMatchObject({ expectedMembership: { powers: combatGuard(current).powers } });
      await expect(changeCharacterPower(character.id, firstId, {
        action: 'remove', expectedPowers: combatGuard(changed).powers,
      }, key)).rejects.toMatchObject({ status: 409 });
      expect(await read()).toEqual(current);

      const cleared = await put({ ...toCharacter(current), powers: [], expectedMembership: combatGuard(current) });
      expect(cleared.status).toBe(200);
      const reloaded = await read();
      expect(reloaded.powers).toEqual([]);
      expect(reloaded.powerSpecificationsIds).toEqual([]);
      expect(await prisma.powerSpecification.findUniqueOrThrow({ where: { id: specification.id } })).toEqual(specification);
    });

    it('rejects unauthorized and malformed commands, missing specifications and removing a nonempty instance', async () => {
      const { PUT: savePower } = await import('@/app/api/characters/[id]/compendium-powers/[powerId]/route');
      const character = await createCharacter([key]);
      const hidden = await createCharacter(['other-owner']);
      const specification = await createPowerSpecification();
      const powerId = await fixtureUlid();
      const power = powerFixtureFields(specification.id);
      const spell = { ...defaultSpell, id: await fixtureUlid(), name: `Spell ${randomUUID()}` };
      entityIds.push(spell.id);
      await prisma.spell.create({ data: { ...toSpellPersistenceModel(spell), replaces: [], characterIds: [] } });
      const put = (id: string, body: unknown, apiKey = key) =>
        savePower(new Request('http://localhost/api/characters/' + id + '/compendium-powers/' + powerId, {
          method: 'PUT', headers: { 'x-api-key': apiKey }, body: JSON.stringify(body),
        }), { params: Promise.resolve({ id, powerId }) });
      const create = { action: 'create', power, expectedPowers: [] };
      expect((await put(character.id, create, '')).status).toBe(401);
      expect((await put(character.id, create, 'invalid-key')).status).toBe(403);
      expect((await put(hidden.id, create)).status).toBe(404);
      expect((await put(character.id, { ...create, power: { ...power, spells: [spell] } })).status).toBe(400);
      expect((await put(character.id, { ...create, power: { ...power, level: 21 } })).status).toBe(400);
      expect((await put(character.id, { ...create, power: { ...power, powerSpecificationId: randomUUID() } })).status).toBe(404);
      expect(await prisma.character.findUniqueOrThrow({ where: { id: character.id } })).toEqual(character);

      const draft = createPendingDraft().proposal!.combat;
      await updateCharacterCombat(character.id, { ...draft, powers: [{ ...power, id: powerId, spells: [spell] }] }, {
        expectedMembership: combatGuard(character), apiKey: key,
      });
      const occupied = await prisma.character.findUniqueOrThrow({ where: { id: character.id } });
      const specBefore = await prisma.powerSpecification.findUniqueOrThrow({ where: { id: specification.id } });
      const spellBefore = await prisma.spell.findUniqueOrThrow({ where: { id: spell.id } });
      const rejected = await put(character.id, { action: 'remove', expectedPowers: combatGuard(occupied).powers });
      expect(rejected.status).toBe(422);
      expect(await prisma.character.findUniqueOrThrow({ where: { id: character.id } })).toEqual(occupied);
      expect(await prisma.character.findUniqueOrThrow({ where: { id: hidden.id } })).toEqual(hidden);
      expect(await prisma.powerSpecification.findUniqueOrThrow({ where: { id: specification.id } })).toEqual(specBefore);
      expect(await prisma.spell.findUniqueOrThrow({ where: { id: spell.id } })).toEqual(spellBefore);
    });
  });

  describe('spell assignments to specific power instances', () => {
    function spellGuard(character: Parameters<typeof membershipSnapshot>[0]) {
      const { powers, spellsIds, powerSpecificationsIds } = membershipSnapshot(character);
      return { powers, spellsIds, powerSpecificationsIds };
    }

    async function createCatalogSpell() {
      const id = await fixtureUlid();
      entityIds.push(id);
      return prisma.spell.create({
        data: { ...toSpellPersistenceModel({ ...defaultSpell, id, name: id }), replaces: [], characterIds: [] },
      });
    }

    async function createSpellPowers(apiKeys: string[] = []) {
      const { changeCharacterPower } = await import('../characterPowerRepository');
      const character = await createCharacter(apiKeys);
      const spec = await createPowerSpecification();
      const p = await fixtureUlid();
      const q = await fixtureUlid();
      const power = powerFixtureFields(spec.id);
      const owner = apiKeys[0] ?? key;
      const read = () => prisma.character.findUniqueOrThrow({ where: { id: character.id }, include: includeAllRelations });
      await changeCharacterPower(character.id, p, { action: 'create', power, expectedPowers: [] }, owner);
      await changeCharacterPower(character.id, q, {
        action: 'create', power: { ...power, name: 'Druga instancja' },
        expectedPowers: spellGuard(await read()).powers,
      }, owner);
      return { character, spec, p, q, read };
    }

    async function saveSpell(characterId: string, powerId: string, spellId: string, body: unknown, apiKey = key) {
      const { PUT } = await import('@/app/api/characters/[id]/compendium-powers/[powerId]/spells/[spellId]/route');
      const path = ['http://localhost/api/characters', characterId, 'compendium-powers', powerId, 'spells', spellId].join('/');
      return PUT(new Request(path, { method: 'PUT', headers: { 'x-api-key': apiKey }, body: JSON.stringify(body) }),
        { params: Promise.resolve({ id: characterId, powerId, spellId }) });
    }

    it('checks spell lists and embedded powers independently before deletion', async () => {
      const { id } = await createCatalogSpell();
      const { character, read } = await createSpellPowers();
      const where = { id: character.id };
      const remove = () => deleteCatalogRoute('spell')(new Request('http://localhost'), { params: Promise.resolve({ id }) });
      await prisma.character.update({ where, data: { spellsIds: [id] } });
      expect((await remove()).status).toBe(409);
      const { powers } = await read();
      await prisma.character.update({ where, data: { spellsIds: [], powers: powers.map(p => ({ ...p, spellsIds: [id] })) } });
      expect((await remove()).status).toBe(409);
      await prisma.character.update({ where, data: { powers } });
      expect((await remove()).status).toBe(204);
    });

    it('keeps the union and reverse links until the final assignment and preserves another character', async () => {
      const { character, spec, p, q, read } = await createSpellPowers();
      const other = await createSpellPowers(['other-owner']);
      const spell = await createCatalogSpell();
      const otherStart = await other.read();
      expect((await saveSpell(other.character.id, other.p, spell.id, {
        present: true, expectedMembership: spellGuard(otherStart),
      }, 'other-owner')).status).toBe(200);
      const otherBefore = await other.read();
      const initial = await read();
      const add = { present: true, expectedMembership: spellGuard(initial) };
      expect((await saveSpell(character.id, p, spell.id, add)).status).toBe(200);
      const replay = await saveSpell(character.id, p, spell.id, add);
      expect(replay.status).toBe(200);
      expect(await replay.json()).toMatchObject({ changed: false });
      const first = await read();
      expect(first.spellsIds).toEqual([spell.id]);
      expect(first.powers.map(power => power.spellsIds)).toEqual([[spell.id], []]);
      expect((await saveSpell(character.id, q, spell.id, {
        present: true, expectedMembership: spellGuard(first),
      })).status).toBe(200);
      const both = await read();
      expect(both.spellsIds).toEqual([spell.id]);
      expect(both.powers).toEqual(initial.powers.map(power => ({ ...power, spellsIds: [spell.id] })));
      expect((await prisma.spell.findUniqueOrThrow({ where: { id: spell.id } })).characterIds.sort())
        .toEqual([character.id, other.character.id].sort());

      const remove = { present: false, expectedMembership: spellGuard(both) };
      expect((await saveSpell(character.id, p, spell.id, remove)).status).toBe(200);
      const partial = await read();
      expect(partial.powers.map(power => power.spellsIds)).toEqual([[], [spell.id]]);
      expect(partial.spellsIds).toEqual([spell.id]);
      expect((await prisma.spell.findUniqueOrThrow({ where: { id: spell.id } })).characterIds.sort())
        .toEqual([character.id, other.character.id].sort());
      const detachLast = { present: false, expectedMembership: spellGuard(partial) };
      expect((await saveSpell(character.id, q, spell.id, detachLast)).status).toBe(200);
      const detachReplay = await saveSpell(character.id, q, spell.id, detachLast);
      expect(detachReplay.status).toBe(200);
      expect(await detachReplay.json()).toMatchObject({ changed: false });

      expect(await read()).toEqual(initial);
      expect(await other.read()).toEqual(otherBefore);
      expect(await prisma.spell.findUniqueOrThrow({ where: { id: spell.id } }))
        .toEqual({ ...spell, characterIds: [other.character.id] });
      expect(await prisma.powerSpecification.findUniqueOrThrow({ where: { id: spec.id } }))
        .toEqual({ ...spec, characterIds: [character.id] });
    });

    it('rejects a stale full form when the spell moves but the global set stays the same', async () => {
      const { PUT: saveCombat } = await import('@/app/api/characters/[id]/combat/route');
      const { character, p, q, read } = await createSpellPowers([key]);
      const spell = await createCatalogSpell();
      const before = await read();
      expect((await saveSpell(character.id, p, spell.id, { present: true, expectedMembership: spellGuard(before) })).status).toBe(200);
      const opened = await read();

      expect((await saveSpell(character.id, q, spell.id, { present: true, expectedMembership: spellGuard(opened) })).status).toBe(200);
      const shared = await read();
      expect((await saveSpell(character.id, p, spell.id, { present: false, expectedMembership: spellGuard(shared) })).status).toBe(200);
      const relocated = await read();
      expect(relocated.spellsIds).toEqual(opened.spellsIds);
      expect(relocated.powerSpecificationsIds).toEqual(opened.powerSpecificationsIds);
      expect(relocated.powers.map(power => power.spellsIds)).toEqual([[], [spell.id]]);
      const old = {
        ...toCharacter(opened),
        expectedMembership: combatGuard(opened),
      };
      const put = (body: unknown) =>
        saveCombat(new Request('http://localhost/api/characters/' + character.id + '/combat', {
          method: 'PUT', headers: { 'x-api-key': key }, body: JSON.stringify(body),
        }), { params: Promise.resolve({ id: character.id }) });
      expect((await put(old)).status).toBe(409);
      expect(await read()).toEqual(relocated);

      const refreshed = toCharacter(relocated);
      const powers = refreshed.powers.map(power => power.id === p ? { ...power, name: 'Poprawiona moc', level: 2 } : power);
      expect((await put({ ...refreshed, powers, expectedMembership: combatGuard(relocated) })).status).toBe(200);
      const current = await read();
      expect(current.powers).toEqual([{ ...relocated.powers[0], name: 'Poprawiona moc', level: 2 }, relocated.powers[1]]);
      expect((await saveSpell(character.id, p, spell.id, {
        present: true, expectedMembership: spellGuard(relocated),
      })).status).toBe(409);
      const { changeCharacterPower } = await import('../characterPowerRepository');
      await changeCharacterPower(character.id, p, { action: 'remove', expectedPowers: spellGuard(current).powers }, key);
      const removed = await read();
      expect((await saveSpell(character.id, p, spell.id, {
        present: true, expectedMembership: spellGuard(current),
      })).status).toBe(404);
      expect(await read()).toEqual(removed);
    });

    it('rejects unsafe inputs and preserves older unrelated spell links on narrow and full writes', async () => {
      const { PUT: saveCombat } = await import('@/app/api/characters/[id]/combat/route');
      const { character, p, read } = await createSpellPowers([key]);
      const hidden = await createSpellPowers(['other-owner']);
      const legacy = await createCatalogSpell();
      const spell = await createCatalogSpell();
      await prisma.character.update({
        where: { id: character.id }, data: { spells: { connect: { id: legacy.id } } },
      });
      const before = await read();
      const hiddenBefore = await hidden.read();
      const command = { present: true, expectedMembership: spellGuard(before) };
      expect((await saveSpell(character.id, p, spell.id, command, '')).status).toBe(401);
      expect((await saveSpell(character.id, p, spell.id, command, 'invalid-key')).status).toBe(403);
      expect((await saveSpell(hidden.character.id, hidden.p, spell.id, command)).status).toBe(404);
      expect((await saveSpell(character.id, p, spell.id, { present: true })).status).toBe(400);
      expect((await saveSpell(character.id, p, randomUUID(), command)).status).toBe(404);
      expect((await saveSpell(character.id, p, legacy.id, command)).status).toBe(409);
      expect(await read()).toEqual(before);
      expect(await hidden.read()).toEqual(hiddenBefore);

      expect((await saveSpell(character.id, p, spell.id, command)).status).toBe(200);
      const linked = await read();
      expect(linked.spellsIds).toEqual([legacy.id, spell.id]);
      const safe = await saveCombat(new Request('http://localhost/api/characters/' + character.id + '/combat', {
        method: 'PUT', headers: { 'x-api-key': key },
        body: JSON.stringify({ ...toCharacter(linked), expectedMembership: combatGuard(linked) }),
      }), { params: Promise.resolve({ id: character.id }) });
      expect(safe.status).toBe(200);
      const saved = await read();
      expect(saved.spellsIds).toEqual([legacy.id, spell.id]);
      expect((await saveSpell(character.id, p, spell.id, {
        present: false, expectedMembership: spellGuard(saved),
      })).status).toBe(200);
      expect((await read()).spellsIds).toEqual([legacy.id]);
      expect(await prisma.spell.findUniqueOrThrow({ where: { id: legacy.id } }))
        .toEqual({ ...legacy, characterIds: [character.id] });
    });

    it('serializes competing writes and accepts the missing assignment from an updated snapshot', async () => {
      const { character, p, q, read } = await createSpellPowers();
      const spell = await createCatalogSpell();
      const command = { present: true, expectedMembership: spellGuard(await read()) };
      const responses = await Promise.all([
        saveSpell(character.id, p, spell.id, command),
        saveSpell(character.id, q, spell.id, command),
      ]);
      expect(responses.map(response => response.status).sort()).toEqual([200, 409]);
      const first = await read();
      expect(first.spellsIds).toEqual([spell.id]);
      expect(first.powers.filter(power => power.spellsIds.includes(spell.id))).toHaveLength(1);
      const pending = first.powers.find(power => !power.spellsIds.includes(spell.id))!;
      expect((await saveSpell(character.id, pending.id, spell.id, {
        present: true, expectedMembership: spellGuard(first),
      })).status).toBe(200);
      const saved = await read();
      expect(saved.spellsIds).toEqual([spell.id]);
      expect(saved.powers.map(power => power.spellsIds)).toEqual([[spell.id], [spell.id]]);
      expect((await prisma.spell.findUniqueOrThrow({ where: { id: spell.id } })).characterIds).toEqual([character.id]);
    });

    it('rolls back assignment when a concurrent combat PUT renames the target after the transaction read', async () => {
      const { setPowerSpellInTransaction } = await import('../characterPowerSpellRepository');
      const { withMembershipSnapshot } = await import('../membershipSnapshot');
      const { PUT: saveCombat } = await import('@/app/api/characters/[id]/combat/route');
      const { character, p, q, read } = await createSpellPowers([key]);
      const spell = await createCatalogSpell();
      expect((await saveSpell(character.id, p, spell.id, {
        present: true, expectedMembership: spellGuard(await read()),
      })).status).toBe(200);
      const older = await read();
      const catalogBefore = await prisma.spell.findRaw({ filter: { _id: spell.id } });
      let accessed!: () => void;
      let resume!: () => void;
      const accessRead = new Promise<void>(resolve => { accessed = resolve; });
      const renamed = new Promise<void>(resolve => { resume = resolve; });
      const write = withMembershipSnapshot(character.id, {}, key, async (tx, current) => {
        accessed();
        await renamed;
        return setPowerSpellInTransaction(tx, character.id, q, spell.id, {
          present: true, expectedMembership: spellGuard(older),
        }, current);
      });
      const rejected = expect(write).rejects.toMatchObject({ status: 409 });
      await accessRead;
      try {
        const form = toCharacter(older);
        const powers = form.powers.map(power => power.id === q ? { ...power, name: 'Nowsza nazwa', level: 2 } : power);
        const save = await saveCombat(new Request('http://localhost/api/characters/' + character.id + '/combat', {
          method: 'PUT', headers: { 'x-api-key': key },
          body: JSON.stringify({ ...form, powers, expectedMembership: combatGuard(older) }),
        }), { params: Promise.resolve({ id: character.id }) });
        expect(save.status).toBe(200);
      } finally {
        resume();
      }
      await rejected;
      const result = await read();
      expect(result.powers).toEqual([older.powers[0], { ...older.powers[1], name: 'Nowsza nazwa', level: 2 }]);
      expect(result.spellsIds).toEqual([spell.id]);
      expect(await prisma.spell.findRaw({ filter: { _id: spell.id } })).toEqual(catalogBefore);
    });

    it('rejects adding a spell with a missing reverse link through either write path', async () => {
      const { PUT: saveCombat } = await import('@/app/api/characters/[id]/combat/route');
      const { character, p, q, read } = await createSpellPowers();
      const spell = await createCatalogSpell();
      expect((await saveSpell(character.id, p, spell.id, {
        present: true, expectedMembership: spellGuard(await read()),
      })).status).toBe(200);
      await prisma.spell.update({ where: { id: spell.id }, data: { characterIds: [] } });
      const broken = await read();

      expect((await saveSpell(character.id, q, spell.id, {
        present: true, expectedMembership: spellGuard(broken),
      })).status).toBe(409);
      const old = toCharacter(broken);
      const spells = old.powers.find(power => power.id === p)!.spells;
      const powers = old.powers.map(power => power.id === q ? { ...power, spells } : power);
      const full = await saveCombat(new Request('http://localhost/api/characters/' + character.id + '/combat', {
        method: 'PUT', headers: { 'x-api-key': key },
        body: JSON.stringify({ ...old, powers, expectedMembership: combatGuard(broken) }),
      }), { params: Promise.resolve({ id: character.id }) });
      expect(full.status).toBe(409);
      expect(await read()).toEqual(broken);
      expect(await prisma.spell.findUniqueOrThrow({ where: { id: spell.id } })).toEqual(spell);
    });

    it('supports a reviewed MCP assignment to another instance of a globally linked spell', async () => {
      const { editInput } = await import('@/domain/mcp/writeContracts');
      const { previewEdit, applyEdit } = await import('@/application/mcp/edit');
      const { character, p, q, read } = await createSpellPowers([key]);
      const spell = await createCatalogSpell();
      expect((await saveSpell(character.id, p, spell.id, {
        present: true, expectedMembership: spellGuard(await read()),
      })).status).toBe(200);
      const catalogBefore = await prisma.spell.findRaw({ filter: { _id: spell.id } });
      const reviewed = await previewEdit(editInput.parse({
        requestId: randomUUID(), characterId: character.id,
        operations: [{ op: 'powerSpell', powerId: q, spellId: spell.id, present: true }],
      }), key);
      await expect(applyEdit(reviewed.changeId, reviewed.revision, key)).resolves.toMatchObject({ status: 'accepted' });
      await expect(applyEdit(reviewed.changeId, reviewed.revision, key)).resolves.toMatchObject({ status: 'accepted' });
      const persisted = await read();
      expect(persisted.powers.map(power => power.spellsIds)).toEqual([[spell.id], [spell.id]]);
      expect(persisted.spellsIds).toEqual([spell.id]);
      expect(await prisma.spell.findRaw({ filter: { _id: spell.id } })).toEqual(catalogBefore);
    });

    it('requires explicit removal of a dangling spell and clears both stored assignments', async () => {
      const { PUT: saveCombat } = await import('@/app/api/characters/[id]/combat/route');
      const { character, p, read } = await createSpellPowers();
      const missing = randomUUID();
      const initialized = await read();
      await prisma.character.update({
        where: { id: character.id },
        data: { spellsIds: [missing], powers: initialized.powers.map(power => power.id === p ? { ...power, spellsIds: [missing] } : power) },
      });
      const dangling = await read();
      const old = await saveCombat(new Request('http://localhost/api/characters/' + character.id + '/combat', {
        method: 'PUT', headers: { 'x-api-key': key },
        body: JSON.stringify({ ...toCharacter(dangling), expectedMembership: combatGuard(dangling) }),
      }), { params: Promise.resolve({ id: character.id }) });
      expect(old.status).toBe(409);
      expect(await read()).toEqual(dangling);
      expect((await saveSpell(character.id, p, missing, {
        present: false, expectedMembership: spellGuard(dangling),
      })).status).toBe(200);
      expect(await read()).toEqual(initialized);
    });
  });
});
