import { searchParamKey } from "@/common/global/httpUtils";
import { DEFAULT_PAGE_SIZE, emptyUlid } from "@/common/global/pagination";
import { CastTime } from "@/domain/characters/Castable";
import { Style } from "@/domain/characters/equipment/Weapon";
import { CharacterVisibilityMode } from "@/common/global/SearchPayloads";

// Characters
const characterKey = 'characters';
export const owningCharactersKey = 'owning-characters';
export const charactersByIdsKey = 'combat-lab-characters-by-ids';

export function isCharacterBatchFor([prefix, ids]: readonly unknown[], characterId: string) {
    return prefix === charactersByIdsKey && Array.isArray(ids) && ids.includes(characterId);
}

// Search keys may end in visibility, pagination or facet filters. Match the access slot.
export function matchesCharacterAccess(key: readonly unknown[], apiKey: string | null) {
    const credential = key[0] === characterKey && key[1] === searchParamKey ? key[7] :
        key[0] === owningCharactersKey ? key[3] : key[2];
    return (credential ?? '') === (apiKey ?? '');
}

export function createSearchCharactersKey
(
    search: string,
    cursor: string,
    includeTags?: string[],
    pageSize?: number,
    excludeTags?: string[],
    apiKey?: string | null,
    visibilityMode?: CharacterVisibilityMode
)
{
    return [
        characterKey,
        searchParamKey,
        search,
        cursor,
        includeTags?.join(',') || '',
        excludeTags?.join(',') || '',
        pageSize,
        apiKey || '',
        visibilityMode || 'all'
    ] as const;
}

export const allCharactersKey = [characterKey, 'all'] as const;
// `apiKey` is included so a client holding a key immediately refetches
// instead of reusing an SSR-hydrated result that was fetched without one
// (SSR has no access to the key, which lives in localStorage).
export const createCharacterByIdKey = (id: string, apiKey?: string | null) => [characterKey, id, apiKey || ''] as const;

// Maneuvers
const maneuverKey = 'maneuvers';
export const createManeuverByIdKey = (id: string) => [maneuverKey, id] as const;

export function createSearchManeuversKey
(
    search: string | undefined, 
    sort: string | undefined, 
    sortDirection: "asc" | "desc" | undefined, 
    pageSize: number | undefined = DEFAULT_PAGE_SIZE
) 
{
    return [maneuverKey, searchParamKey, search, sort, sortDirection, pageSize] as const;
}

export function createKeysetSearchManeuversKey
(
    search: string | undefined, 
    cursor: string = emptyUlid,
    includeTags?: string[],
    pageSize: number = DEFAULT_PAGE_SIZE,
    excludeTags?: string[],
    castTimes?: CastTime[],
    grade?: number
) : readonly [string, string, string | undefined, string, string, string, string, string, number] 
{
    return [
        maneuverKey, 
        searchParamKey, 
        search || '', 
        cursor, 
        includeTags?.join(',') || '', 
        excludeTags?.join(',') || '', 
        castTimes?.join(',') || '',
        grade?.toString() || '',
        pageSize
    ] as const;
}

export function createOffsetSearchManeuversKey
(
    search: string | undefined, 
    pageNumber: number = 1,
    includeTags?: string[],
    pageSize: number = DEFAULT_PAGE_SIZE,
    excludeTags?: string[],
    castTimes?: string[],
    grade?: number
) : readonly [string, string, string | undefined, number, string, string, string, string, number] 
{
    return [
        maneuverKey, 
        searchParamKey, 
        search || '', 
        pageNumber, 
        includeTags?.join(',') || '', 
        excludeTags?.join(',') || '', 
        castTimes?.join(',') || '', 
        grade?.toString() || '',
        pageSize
    ] as const;
}

// Perks
const perkKey = 'perks';
export const createPerkByIdKey = (id: string) => [perkKey, id] as const;
export function createKeysetSearchPerksKey
(
    search: string | undefined, 
    cursor: string = emptyUlid,
    includeTags?: string[],
    pageSize: number = DEFAULT_PAGE_SIZE,
    excludeTags?: string[],
    grade?: number
) : readonly [string, string, string | undefined, string, string, string, string, number] 
{
    return [
        perkKey, 
        searchParamKey, 
        search || '', 
        cursor, 
        includeTags?.join(',') || '', 
        excludeTags?.join(',') || '', 
        grade?.toString() || '',
        pageSize
    ] as const;
}

export function createOffsetSearchPerksKey
(
    search: string | undefined, 
    pageNumber: number = 1,
    includeTags?: string[],
    pageSize: number = DEFAULT_PAGE_SIZE,
    excludeTags?: string[],
    grade?: number
) : readonly [string, string, string | undefined, number, string, string, string, number] 
{
    return [
        perkKey, 
        searchParamKey, 
        search || '', 
        pageNumber, 
        includeTags?.join(',') || '', 
        excludeTags?.join(',') || '', 
        grade?.toString() || '',
        pageSize
    ] as const;
}

// Stances
const stanceKey = 'stances';
export const createStanceByIdKey = (id: string) => [stanceKey, id] as const;
export function createKeysetSearchStancesKey
(
    search: string | undefined, 
    cursor: string = emptyUlid,
    includeTags?: string[],
    pageSize: number = DEFAULT_PAGE_SIZE,
    excludeTags?: string[],
    grade?: number
) : readonly [string, string, string | undefined, string, string, string, string, number] 
{
    return [
        stanceKey, 
        searchParamKey, 
        search || '', 
        cursor, 
        includeTags?.join(',') || '', 
        excludeTags?.join(',') || '', 
        grade?.toString() || '',
        pageSize
    ] as const;
}

export function createOffsetSearchStancesKey
(
    search: string | undefined, 
    pageNumber: number = 1,
    includeTags?: string[],
    pageSize: number = DEFAULT_PAGE_SIZE,
    excludeTags?: string[],
    grade?: number
) : readonly [string, string, string | undefined, number, string, string, string, number] 
{
    return [
        stanceKey, 
        searchParamKey, 
        search || '', 
        pageNumber, 
        includeTags?.join(',') || '', 
        excludeTags?.join(',') || '', 
        grade?.toString() || '',
        pageSize
    ] as const;
}

// States
const stateKey = 'states';
export const createStateByIdKey = (id: string) => [stateKey, id] as const;
export function createKeysetSearchStatesKey
(
    search: string | undefined, 
    cursor: string = emptyUlid,
    includeTags?: string[],
    pageSize: number = DEFAULT_PAGE_SIZE,
    excludeTags?: string[],
    grade?: number
) : readonly [string, string, string | undefined, string, string, string, string, number] 
{
    return [
        stateKey, 
        searchParamKey, 
        search || '', 
        cursor, 
        includeTags?.join(',') || '', 
        excludeTags?.join(',') || '', 
        grade?.toString() || '',
        pageSize
    ] as const;
}

export function createOffsetSearchStatesKey
(
    search: string | undefined, 
    pageNumber: number = 1,
    includeTags?: string[],
    pageSize: number = DEFAULT_PAGE_SIZE,
    excludeTags?: string[],
    grade?: number
) : readonly [string, string, string | undefined, number, string, string, string, number] 
{
    return [
        stateKey, 
        searchParamKey, 
        search || '', 
        pageNumber, 
        includeTags?.join(',') || '', 
        excludeTags?.join(',') || '', 
        grade?.toString() || '',
        pageSize
    ] as const;
}

// Spells
const spellKey = 'spells';
export const createSpellByIdKey = (id: string) => [spellKey, id] as const;
export function createKeysetSearchSpellsKey
(
    search: string | undefined, 
    cursor: string = emptyUlid,
    includeTags?: string[],
    pageSize: number = DEFAULT_PAGE_SIZE,
    excludeTags?: string[],
    castTimes?: CastTime[],
    grade?: number
) : readonly [string, string, string | undefined, string, string, string, string, string, number] 
{
    return [
        spellKey, 
        searchParamKey, 
        search || '', 
        cursor, 
        includeTags?.join(',') || '', 
        excludeTags?.join(',') || '', 
        castTimes?.join(',') || '',
        grade?.toString() || '',
        pageSize
    ] as const;
}

export function createOffsetSearchSpellsKey
(
    search: string | undefined, 
    pageNumber: number = 1,
    includeTags?: string[],
    pageSize: number = DEFAULT_PAGE_SIZE,
    excludeTags?: string[],
    castTimes?: string[],
    grade?: number
) : readonly [string, string, string | undefined, number, string, string, string, string, number] 
{
    return [
        spellKey, 
        searchParamKey, 
        search || '', 
        pageNumber, 
        includeTags?.join(',') || '', 
        excludeTags?.join(',') || '', 
        castTimes?.join(',') || '', 
        grade?.toString() || '',
        pageSize
    ] as const;
}
    
// Power Specifications
const powerSpecificationKey = 'powerSpecifications';
export const createPowerSpecificationByIdKey = (id: string) => [powerSpecificationKey, id] as const;
export function createKeysetSearchPowerSpecificationsKey
(
    search: string | undefined, 
    cursor: string = emptyUlid,
    includeTags?: string[],
    pageSize: number = DEFAULT_PAGE_SIZE,
    excludeTags?: string[]
) : readonly [string, string, string | undefined, string, string, string, number] 
{
    return [
        powerSpecificationKey, 
        searchParamKey, 
        search || '', 
        cursor, 
        includeTags?.join(',') || '', 
        excludeTags?.join(',') || '', 
        pageSize
    ] as const;
}

// Races
const raceKey = 'races';
export const createRaceByIdKey = (id: string) => [raceKey, id] as const;
export function createKeysetSearchRacesKey
(
    search: string | undefined, 
    cursor: string = emptyUlid,
    includeTags?: string[],
    pageSize: number = DEFAULT_PAGE_SIZE,
    excludeTags?: string[]
) : readonly [string, string, string | undefined, string, string, string, number] 
{
    return [
        raceKey, 
        searchParamKey, 
        search || '', 
        cursor, 
        includeTags?.join(',') || '', 
        excludeTags?.join(',') || '', 
        pageSize
    ] as const;
}

// Weapons
const weaponKey = 'weapons';
export const createWeaponByIdKey = (id: string) => [weaponKey, id] as const;
export function createKeysetSearchWeaponsKey
(
    search: string | undefined, 
    cursor: string = emptyUlid, 
    includeTags?: string[],
    pageSize: number = DEFAULT_PAGE_SIZE,
    style?: Style | "All",
    excludeTags?: string[]
) : readonly [string, string, string | undefined, string, string, string, string, number] 
{
    return [
        weaponKey, 
        searchParamKey, 
        search || '', 
        cursor, 
        includeTags?.join(',') || '', 
        style || '', 
        excludeTags?.join(',') || '', 
        pageSize
    ] as const;
}
export function createKeysetSearchWeaponsKeyWithoutStyle
(
    search: string | undefined, 
    cursor: string = emptyUlid, 
    includeTags?: string[],
    pageSize: number = DEFAULT_PAGE_SIZE,
    excludeTags?: string[]
) : readonly [string, string, string | undefined, string, string, string, number] 
{
    return [
        weaponKey, 
        searchParamKey, 
        search || '', 
        cursor, 
        includeTags?.join(',') || '', 
        excludeTags?.join(',') || '', 
        pageSize
    ] as const;
}

// Armors
const armorKey = 'armors';
export const createArmorByIdKey = (id: string) => [armorKey, id] as const;
export function createKeysetSearchArmorsKey
(
    search: string | undefined, 
    cursor: string = emptyUlid,
    includeTags?: string[],
    pageSize: number = DEFAULT_PAGE_SIZE,
    excludeTags?: string[]
) : readonly [string, string, string | undefined, string, string, string, number]  
{
    return [
        armorKey, 
        searchParamKey, 
        search || '', 
        cursor, 
        includeTags?.join(',') || '', 
        excludeTags?.join(',') || '', 
        pageSize
    ] as const;
}

// Shields
const shieldKey = 'shields';
export const createShieldByIdKey = (id: string) => [shieldKey, id] as const;
export function createKeysetSearchShieldsKey
(
    search: string | undefined, 
    cursor: string = emptyUlid,
    includeTags?: string[],
    pageSize: number = DEFAULT_PAGE_SIZE,
    excludeTags?: string[]
) : readonly [string, string, string | undefined, string, string, string, number] 
{
    return [
        shieldKey, 
        searchParamKey, 
        search || '', 
        cursor, 
        includeTags?.join(',') || '', 
        excludeTags?.join(',') || '', 
        pageSize
    ] as const;
}

// Inventory
const inventoryKey = 'inventory';
export const createInventoryItemByIdKey = (id: string) => [inventoryKey, id] as const;
export function createKeysetSearchInventoryKey
(
    search: string | undefined, 
    cursor: string = emptyUlid,
    includeTags?: string[],
    pageSize: number = DEFAULT_PAGE_SIZE,
    excludeTags?: string[]
) : readonly [string, string, string | undefined, string, string, string, number] 
{
    return [
        inventoryKey, 
        searchParamKey, 
        search || '', 
        cursor, 
        includeTags?.join(',') || '', 
        excludeTags?.join(',') || '', 
        pageSize
    ] as const;
}

// Mounts
const mountKey = 'mounts';
export const createMountByIdKey = (id: string) => [mountKey, id] as const;
export function createKeysetSearchMountsKey
(
    search: string | undefined, 
    cursor: string = emptyUlid,
    includeTags?: string[],
    pageSize: number = DEFAULT_PAGE_SIZE,
    excludeTags?: string[]
) : readonly [string, string, string | undefined, string, string, string, number] 
{
    return [
        mountKey, 
        searchParamKey, 
        search || '', 
        cursor, 
        includeTags?.join(',') || '', 
        excludeTags?.join(',') || '', 
        pageSize
    ] as const;
}