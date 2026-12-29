"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type PropsWithChildren } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useApiKey, getStoredApiKey } from '@/common/hooks/useApiKey';
import { usePersonalization } from '@/common/hooks/usePersonalization';
import { useCharacterById } from '@/application/characters/hooks/useCharacterById';
import type { CharacterPowerCommand } from '@/persistence/schemas/characters/characterMembershipSchema';
import type { Character } from '@/domain/characters/Character';
import { isEquipmentKind, type CompendiumMembershipKind } from '@/domain/characters/characterMembership';
import charactersClient from '@/infrastructure/clients/charactersClient';
import { charactersByIdsKey, createCharacterByIdKey, isCharacterBatchFor, owningCharactersKey } from '@/persistence/cacheKeys';
import { displayedText as t } from '@/common/translations';
import type { CharacterWithRelations } from '@/persistence/mappings/characterMapping';
import { applyMembershipResult, type MembershipWriteResult } from '@/persistence/characters/characterMembershipResult';

type Selection = { id?: string; onlyOwned: boolean; explicitlyCleared?: boolean };
export type CharacterScope = {
  character: Character | null;
  selectedCharacterId?: string;
  onlyOwned: boolean;
  sessionReady: boolean;
  isLoading: boolean;
  isError: boolean;
  isFetching: boolean;
  apiKey: string | null;
  pendingCharacterId?: string;
  selectCharacter: (id?: string) => void;
  setOnlyOwned: (enabled: boolean) => void;
  retry: () => void;
  setSpell: (powerId: string, spellId: string, present: boolean, label: string) => Promise<boolean>;
  setPower: (powerId: string, command: CharacterPowerCommand, label: string) => Promise<boolean>;
  setRace: (raceId: string | null, label: string) => Promise<boolean>;
  setMembership: (kind: CompendiumMembershipKind, entityId: string, present: boolean, label: string) => Promise<void>;
};

const Context = createContext<CharacterScope | null>(null);
export const useOptionalCompendiumCharacterScope = () => useContext(Context);

export async function characterScopeStorageKey(apiKey: string | null) {
  if (!apiKey) return 'compendium-character-scope:public';
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(apiKey));
  return `compendium-character-scope:${Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')}`;
}

export function CompendiumCharacterScopeProvider({ children }: PropsWithChildren) {
  const { apiKey, isLoaded } = useApiKey();
  const access = isLoaded ? apiKey ?? 'public' : undefined;
  const [previousAccess, setPreviousAccess] = useState<string>();
  const [restore, setRestore] = useState(true);
  if (access !== undefined && previousAccess !== access) {
    if (previousAccess !== undefined) setRestore(false);
    setPreviousAccess(access);
  }
  // Remount synchronously on key changes: no render can expose the previous user's selection.
  return <ScopeSession key={isLoaded ? apiKey ?? 'public' : 'loading'} apiKey={apiKey} restore={restore} loaded={isLoaded}>{children}</ScopeSession>;
}

function ScopeSession({ apiKey, restore, loaded, children }: PropsWithChildren<{ apiKey: string | null; restore: boolean; loaded: boolean }>) {
  const [selection, setSelection] = useState<Selection>({ onlyOwned: false });
  const [storageKey, setStorageKey] = useState<string>();
  const [sessionRestored, setSessionRestored] = useState(false);
  const [selectionInitialized, setSelectionInitialized] = useState(false);
  const [unavailableNotice, setUnavailableNotice] = useState(0);
  const { profile, isLoaded: profileLoaded } = usePersonalization();
  const restoreOnMount = useRef(restore);
  const touched = useRef(false);
  const active = useRef(true);
  const selected = useRef(selection.id);
  useLayoutEffect(() => { selected.current = selection.id; }, [selection.id]);
  const locks = useRef(new Set<string>());
  const [pendingIds, setPendingIds] = useState(new Set<string>());
  const [refreshFailures, setRefreshFailures] = useState(new Set<string>());
  const refreshFailed = !!selection.id && refreshFailures.has(selection.id);
  const queryClient = useQueryClient();
  const query = useCharacterById(selection.id);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    let disposed = false;
    characterScopeStorageKey(apiKey).then(key => {
      if (disposed) return;
      try {
        if (restoreOnMount.current && !touched.current) {
          const stored: unknown = JSON.parse(sessionStorage.getItem(key) ?? 'null');
          if (stored && typeof stored === 'object' && 'id' in stored && typeof stored.id === 'string' && stored.id.length > 0) {
            touched.current = true;
            setSelectionInitialized(true);
            setSelection({ id: stored.id, onlyOwned: 'onlyOwned' in stored && stored.onlyOwned === true });
          } else if (stored && typeof stored === 'object' && 'explicitlyCleared' in stored && stored.explicitlyCleared === true) {
            touched.current = true;
            setSelectionInitialized(true);
            setSelection({ onlyOwned: false, explicitlyCleared: true });
          }
        } else sessionStorage.removeItem(key);
      } catch { /* A corrupt or unavailable session store must not break browsing. */ }
      setStorageKey(key);
      setSessionRestored(true);
    }).catch(() => {
      // Storage is optional; the main character can still initialize this mount.
      if (!disposed) setSessionRestored(true);
    });
    return () => { disposed = true; };
  }, [apiKey, loaded]);

  if (loaded && apiKey && sessionRestored && profileLoaded && !selectionInitialized) {
    setSelectionInitialized(true);
    if (profile.mainCharacterId) setSelection({ id: profile.mainCharacterId, onlyOwned: false });
  }

  useEffect(() => {
    if (storageKey) {
      try { sessionStorage.setItem(storageKey, JSON.stringify(selection)); } catch { /* Optional persistence. */ }
    }
  }, [selection, storageKey]);

  if (selection.id && query.isSuccess && !query.isFetching && !query.character) {
    setSelection({ onlyOwned: false, explicitlyCleared: true });
    setUnavailableNotice(previous => previous + 1);
  }
  useEffect(() => {
    if (unavailableNotice > 0) toast.error(t.compendium_character_unavailable);
  }, [unavailableNotice]);

  const selectCharacter = (id?: string) => {
    selected.current = id;
    touched.current = true;
    setSelectionInitialized(true);
    setSelection(previous => ({ id, onlyOwned: id ? previous.onlyOwned : false, explicitlyCleared: !id }));
  };

  async function saveChange(
    write: (character: Character) => Promise<MembershipWriteResult | void>,
    success: string,
    owners: string[],
  ): Promise<boolean> {
    const character = query.character;
    if (!character || !apiKey || locks.current.has(character.id) || refreshFailed || query.isError || query.isFetching) return false;
    const id = character.id;
    const key = createCharacterByIdKey(id, apiKey);
    const current = () => active.current && getStoredApiKey() === apiKey && selected.current === id;
    if (!current()) return false;
    locks.current.add(id);
    setPendingIds(previous => new Set(previous).add(id));
    let saved = false;
    let result: MembershipWriteResult | void = undefined;
    try {
      try {
        result = await write(character);
        saved = true;
      } catch (error) {
        if (current()) toast.error(error instanceof Error ? error.message : t.compendium_save_failed);
      }
      // A lost response may already have committed. Never replay a command.
      // Inactive identities must not fetch with a new key.
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['characters', id], refetchType: 'none' }),
        queryClient.invalidateQueries({ queryKey: [charactersByIdsKey], predicate: cached => isCharacterBatchFor(cached.queryKey, id), refetchType: current() ? 'active' : 'none' }),
        queryClient.invalidateQueries({ queryKey: [owningCharactersKey, ...owners], refetchType: current() ? 'active' : 'none' }),
      ]).catch(() => {});
      if (!current()) return false;
      await queryClient.cancelQueries({ queryKey: key, exact: true });
      if (!current()) return false;
      const cached = queryClient.getQueryData<CharacterWithRelations | null>(key);
      const patch = cached && result?.characterPatch ? applyMembershipResult(cached, result) : undefined;
      if (patch) queryClient.setQueryData(key, patch);
      else await queryClient.refetchQueries({ queryKey: key, exact: true, type: 'all' }, { throwOnError: true });
      if (!current() || !queryClient.getQueryData(key)) return false;
      if (saved) toast.success(success, {
        id: 'compendium-change', position: 'top-center', style: { pointerEvents: 'none' },
      });
      return saved;
    } catch {
      if (current()) {
        setRefreshFailures(previous => new Set(previous).add(id));
        toast.error(saved ? t.compendium_saved_refresh_failed : t.compendium_refresh_failed);
      }
      return false;
    } finally {
      locks.current.delete(id);
      if (active.current) setPendingIds(previous => { const next = new Set(previous); next.delete(id); return next; });
    }
  }

  const setMembership: CharacterScope['setMembership'] = async (kind, entityId, present, label) => {
    await saveChange(character => {
      if (!isEquipmentKind(kind)) return charactersClient.setMembership(character.id, kind, entityId, present);
      const ids = character.membershipSnapshot?.[`${kind}Ids`];
      if (!ids) throw new Error(t.compendium_stale_draft);
      return charactersClient.setMembership(character.id, kind, entityId, present, ids);
    }, `${present ? t.compendium_added : t.compendium_removed}: ${label} → ${query.character?.name}`, [kind, entityId]);
  };

  const value: CharacterScope = {
    character: query.character,
    selectedCharacterId: selection.id,
    onlyOwned: selection.onlyOwned,
    // The initial loading session is replaced once browser storage has been read.
    sessionReady: loaded,
    isLoading: !!selection.id && query.isPending,
    isFetching: query.isFetching,
    isError: query.isError || refreshFailed,
    apiKey,
    pendingCharacterId: selection.id && pendingIds.has(selection.id) ? selection.id : undefined,
    selectCharacter,
    setOnlyOwned: enabled => setSelection(previous => ({ ...previous, onlyOwned: !!previous.id && enabled })),
    retry: () => { const id = selection.id; void query.refetch().then(result => { if (!result.isError && id) setRefreshFailures(previous => { const next = new Set(previous); next.delete(id); return next; }); }); },
    setSpell: (powerId, spellId, present, label) => saveChange(character => {
      if (!character.membershipSnapshot) throw new Error(t.compendium_stale_draft);
      const { powers, spellsIds, powerSpecificationsIds } = character.membershipSnapshot;
      return charactersClient.setSpell(character.id, powerId, spellId, present, { powers, spellsIds, powerSpecificationsIds });
    }, `${present ? t.compendium_added : t.compendium_removed}: ${label} → ${query.character?.name}`, ['spells', spellId]),
    setPower: (powerId, command, label) => saveChange(
      character => charactersClient.setPower(character.id, powerId, command),
      `${command.action === 'create' ? t.compendium_added : t.compendium_removed}: ${label} → ${query.character?.name}`,
      ['powerSpecifications'],
    ),
    setRace: (raceId, label) => saveChange(character => {
      const expected = character.membershipSnapshot?.raceId;
      if (expected === undefined) throw new Error(t.compendium_stale_draft);
      return charactersClient.setRace(character.id, raceId, expected);
    }, `${label} → ${query.character?.name}`, []),
    setMembership,
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
