import { DetailsDto, HeaderDto } from '@/persistence/schemas/characters/headerSchema';
import { CombatDto } from '@/persistence/schemas/characters/combat/combatSchema';
import { StatisticsDto } from '@/persistence/schemas/characters/statistics/statisticsSchema';
import { EquipmentDto } from '@/persistence/schemas/characters/equipment/equipmentSchema';
import { TalentsDto } from '@/persistence/schemas/characters/talentSchema';
import { CopyCreateCharacterDto } from '@/persistence/schemas/characters/copyCharacterSchema';
import { BuffsDto } from '@/persistence/schemas/characters/buffs/buffsSchema';
import { type OwningEntity, type OwningCharacter } from '@/common/global/owningEntity';
import client from '@/infrastructure/clients/baseClient';
import { getStoredApiKey } from '@/lib/apiKeyStorage';
import { characterReadConfig, type CharacterRead } from './characterRead';
import type { CharacterMembershipSnapshot, CompendiumMembershipKind, SpellMembership } from '@/domain/characters/characterMembership';
import type { MembershipWriteResult } from '@/persistence/characters/characterMembershipResult';
import { MAX_CHARACTER_IDS_PER_REQUEST } from '@/persistence/schemas/characters/characterIdsSchema';
import type { Character } from '@/domain/characters/Character';

import type { CharacterPowerCommand } from '@/persistence/schemas/characters/characterMembershipSchema';

const characterPathSegment = '/characters';

const charactersClient =
{
    //Queries
    getByIds: async (characterIds: string[], read: CharacterRead = { apiKey: getStoredApiKey() }) =>
    {
        const ids = [...new Set(characterIds)];
        const characters: Character[] = [];
        for (let offset = 0; offset < ids.length; offset += MAX_CHARACTER_IDS_PER_REQUEST) {
            const response = await client.post<Character[]>(`${characterPathSegment}/by-ids`, {
                ids: ids.slice(offset, offset + MAX_CHARACTER_IDS_PER_REQUEST),
            }, characterReadConfig(read));
            characters.push(...response.data);
        }
        return characters;
    },

    /** Reverse lookup: characters that have the given compendium element on their card. */
    getOwningCharacters: async (entity: OwningEntity, id: string, read: CharacterRead): Promise<OwningCharacter[]> =>
    {
        const response = await client.get(`${characterPathSegment}/owning`, { params: { entity, id }, ...characterReadConfig(read) });
        return response.data;
    },

    //Commands
    add: async (characterHeader: HeaderDto): Promise<string> =>
    {
        const response = await client.post(characterPathSegment, characterHeader);
        return response.data;
    },
    copyCreate: async (copyCreateData: CopyCreateCharacterDto): Promise<string> =>
    {
        const response = await client.post(`${characterPathSegment}/copy`, copyCreateData);
        return response.data;
    },
    delete: async (id: string) : Promise<void> =>
    {
        await client.delete(`${characterPathSegment}/${id}`);
    },

    //Updates
    setMembership: async (id: string, kind: CompendiumMembershipKind, entityId: string, present: boolean, expectedIds?: string[]): Promise<MembershipWriteResult> =>
    {
        const response = await client.put(`${characterPathSegment}/${id}/compendium-memberships/${kind}/${encodeURIComponent(entityId)}`, { present, expectedIds });
        return response.data;
    },
    setSpell: async (id: string, powerId: string, spellId: string, present: boolean, expectedMembership: SpellMembership): Promise<void> =>
    {
        await client.put(`${characterPathSegment}/${id}/compendium-powers/${encodeURIComponent(powerId)}/spells/${encodeURIComponent(spellId)}`, {
            present, expectedMembership,
        });
    },
    setPower: async (id: string, powerId: string, command: CharacterPowerCommand): Promise<void> =>
    {
        await client.put(`${characterPathSegment}/${id}/compendium-powers/${encodeURIComponent(powerId)}`, command);
    },
    setRace: async (id: string, raceId: string | null, expectedRaceId: string | null): Promise<void> =>
    {
        await client.put(`${characterPathSegment}/${id}/compendium-race`, { raceId, expectedRaceId });
    },
    updateMembershipSection: async (id: string, section: 'combat' | 'details' | 'equipment', data: CombatDto | DetailsDto | EquipmentDto, expectedMembership: Partial<CharacterMembershipSnapshot>): Promise<CharacterMembershipSnapshot> =>
    {
        const response = await client.put(`${characterPathSegment}/${id}/${section}`, { ...data, expectedMembership });
        return response.data.expectedMembership;
    },
    updateStatistics: async (id: string, characterData: StatisticsDto): Promise<void> =>
    {
        await client.put(`${characterPathSegment}/${id}/statistics`, characterData);
    },
    updateTalents: async (id: string, talent: TalentsDto): Promise<void> =>
    {
        await client.put(`${characterPathSegment}/${id}/talents`, talent);
    },
    updateBuffs: async (id: string, buffs: BuffsDto): Promise<void> =>
    {
        await client.put(`${characterPathSegment}/${id}/buffs`, buffs);
    }
}

export default charactersClient;
