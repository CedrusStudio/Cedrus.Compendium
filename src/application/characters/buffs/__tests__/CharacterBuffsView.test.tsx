import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type Character, CreateEmptyCharacter } from '@/domain/characters/Character';
import { type Mode, CreateDefaultStance, CreateDefaultState } from '@/domain/characters/combat/Mode';
import { createDefaultBuffProfile } from '@/domain/characters/buffs/BuffProfile';
import type { BuffsDto } from '@/persistence/schemas/characters/buffs/buffsSchema';

const { cancelQueries, handleSubmit, invalidateQueries, mutation, setQueryData, updateBuffs } = vi.hoisted(() => ({
  cancelQueries: vi.fn(),
  handleSubmit: vi.fn(),
  invalidateQueries: vi.fn(),
  mutation: vi.fn<(data: BuffsDto) => Promise<void>>(),
  setQueryData: vi.fn(),
  updateBuffs: vi.fn(),
}));

vi.mock('@tanstack/react-query', () => ({
  useIsMutating: () => 0,
  useQueryClient: () => ({ cancelQueries, invalidateQueries, setQueryData }),
}));

vi.mock('@/lib/apiKeyStorage', () => ({ getStoredApiKey: () => 'sheet-key' }));

vi.mock('@/infrastructure/clients/charactersClient', () => ({
  default: { updateBuffs },
}));

vi.mock('@/infrastructure/hooks/useFormMutation', () => ({
  useFormMutation: (save: (data: BuffsDto) => Promise<void>) => {
    mutation.mockImplementation(save);
    return { handleSubmit, isPending: false };
  },
}));

import CharacterBuffsView from '@/application/characters/buffs/CharacterBuffsView';

function createCharacter(overrides?: Partial<Character>): Character
{
  return {
    ...CreateEmptyCharacter({ name: 'Saofie', shortName: 'Saofie', tags: [], description: '' }),
    id: 'character-1',
    ...overrides,
  };
}

function createProfile(name: string, linkedEntityId?: string)
{
  return { ...createDefaultBuffProfile(), id: name, name, linkedEntityId };
}

function savedProfile(name: string)
{
  return within(screen.getByRole('button', { name: `Wycofaj ${name}` }).closest('li')!);
}

describe('CharacterBuffsView', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('puts active profiles first, groups remaining profiles and expands all modifiers on demand', () => {
    const shield = createProfile('Tarcza');
    const fury = createProfile('Furia');
    fury.characteristics.strength.value = 2;
    fury.defense.parry = 1;
    fury.offense.leadingWeapon.bonus = 3;
    const stance = createProfile('Wilczy krok');

    render(<CharacterBuffsView character={createCharacter({
      buffProfiles: [shield, fury],
      activeBuffProfileIds: [fury.id],
      stanceModifierProfiles: [stance],
    })} />);

    expect(screen.getAllByRole('heading').map(heading => heading.textContent)).toEqual([
      'Aktywne profile · 1', 'Dostępne profile', 'Wzmocnienia', 'Postawy',
    ]);
    expect(screen.getAllByRole('button', { name: /^(Zastosuj|Wycofaj) / }).map(button => button.getAttribute('aria-label'))).toEqual([
      'Wycofaj Furia', 'Zastosuj Tarcza', 'Zastosuj Wilczy krok',
    ]);
    expect(screen.getByText('siła +2 · parowanie +1')).toBeVisible();
    expect(screen.getByText('· 1 więcej')).toBeVisible();

    const details = screen.getByRole('button', { name: 'Furia' });
    expect(details).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('ofensywa')).not.toBeInTheDocument();

    fireEvent.click(details);

    expect(details).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('cechy')).toBeVisible();
    expect(screen.getByText('ofensywa')).toBeVisible();
    expect(screen.getByText('Wiodąca · bonus +3')).toBeVisible();
  });

  it('summarizes flat offense and defense bonuses by their effect', () => {
    const profile = createProfile('Ofensywna');
    profile.defense.bonus = -3;
    profile.offense.damageBonus.bonus = 4;
    render(<CharacterBuffsView character={createCharacter({ buffProfiles: [profile] })} />);

    expect(screen.getByText('Redukcja −3 · Obrażenia +4')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Zastosuj Ofensywna' })).toBeEnabled();
  });

  it('adds or removes exactly one profile, preserving other selections in the same and other groups', () => {
    const fury = createProfile('Furia');
    const shield = createProfile('Tarcza');
    const stance = createProfile('Wilczy krok');
    const character = createCharacter({
      buffProfiles: [fury, shield],
      activeBuffProfileIds: [fury.id],
      stanceModifierProfiles: [stance],
      activeStanceModifierProfileIds: [stance.id],
    });

    const { rerender } = render(<CharacterBuffsView character={character} />);

    fireEvent.click(screen.getByRole('button', { name: 'Zastosuj Tarcza' }));

    const savedBuffs = {
      buffProfiles: [fury, shield],
      activeBuffProfileIds: [fury.id, shield.id],
      stanceModifierProfiles: [stance],
      activeStanceModifierProfileIds: [stance.id],
      stateModifierProfiles: [],
      activeStateModifierProfileIds: [],
      otherModifierProfiles: [],
      activeOtherModifierProfileIds: [],
    } satisfies BuffsDto;
    expect(handleSubmit).toHaveBeenNthCalledWith(1, savedBuffs);

    rerender(<CharacterBuffsView character={{ ...character, ...savedBuffs }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Wycofaj Furia' }));

    expect(handleSubmit).toHaveBeenNthCalledWith(2, { ...savedBuffs, activeBuffProfileIds: [shield.id] });
  });

  it('updates the originating cache with confirmed selections before awaiting a refresh', async () => {
    const profile = createProfile('Furia');
    const refresh = Promise.withResolvers<void>();
    invalidateQueries.mockReturnValue(refresh.promise);
    const character = createCharacter({ buffProfiles: [profile] });
    render(<CharacterBuffsView character={character} />);
    fireEvent.click(screen.getByRole('button', { name: 'Zastosuj Furia' }));

    const payload = handleSubmit.mock.calls[0][0];
    const completed = vi.fn();
    const completion = mutation(payload).then(completed);
    await vi.waitFor(() => expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['characters'] }));

    expect(updateBuffs).toHaveBeenCalledWith('character-1', payload);
    const queryKey = ['characters', 'character-1', 'sheet-key'];
    expect(cancelQueries).toHaveBeenCalledWith({ queryKey, exact: true });
    expect(setQueryData).toHaveBeenCalledWith(queryKey, expect.any(Function));
    const updateCachedCharacter = setQueryData.mock.calls[0][1];
    expect(updateCachedCharacter(character)).toEqual({ ...character, activeBuffProfileIds: [profile.id] });
    expect(updateCachedCharacter(undefined)).toBeUndefined();
    expect(completed).not.toHaveBeenCalled();

    refresh.resolve();
    await completion;
    expect(completed).toHaveBeenCalledOnce();
  });

  it('shows a single compact empty state', () => {
    render(<CharacterBuffsView character={createCharacter()} />);

    expect(screen.getByText('Brak profili modyfikacji.')).toBeVisible();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('distinguishes saved stance profiles from the profiles in effect after a mode change, suspension or clearing', () => {
    const wolf = { ...CreateDefaultStance(), id: 'wolf', name: 'Wilk' };
    const hawk = { ...CreateDefaultStance(), id: 'hawk', name: 'Jastrząb' };
    const wolfProfile = createProfile('Wilczy krok', wolf.id);
    const hawkProfile = createProfile('Wzrok jastrzębia', hawk.id);
    const unlinkedProfile = createProfile('Skupienie');
    const character = createCharacter({
      stances: [wolf, hawk],
      stanceModifierProfiles: [wolfProfile, hawkProfile, unlinkedProfile],
      activeStanceModifierProfileIds: [wolfProfile.id, hawkProfile.id, unlinkedProfile.id],
    });

    const { rerender } = render(<CharacterBuffsView character={character} />);
    expect(savedProfile('Wilczy krok').getByText('Działa')).toBeVisible();
    expect(savedProfile('Wzrok jastrzębia').getByText('Oczekuje')).toBeVisible();
    expect(screen.getByText('Jastrząb · Wymaga wyboru postawy')).toBeVisible();

    rerender(<CharacterBuffsView character={character} combatModes={{ stanceId: hawk.id, stanceSuspended: false }} />);
    expect(savedProfile('Wzrok jastrzębia').getByText('Działa')).toBeVisible();
    expect(savedProfile('Wilczy krok').getByText('Oczekuje')).toBeVisible();
    expect(screen.getByText('Wilk · Wymaga wyboru postawy')).toBeVisible();

    rerender(<CharacterBuffsView character={character} combatModes={{ stanceId: hawk.id, stanceSuspended: true }} />);
    expect(screen.getByText('Jastrząb · Postawa zawieszona')).toBeVisible();
    expect(screen.getByText('Postawa zawieszona')).toBeVisible();

    rerender(<CharacterBuffsView character={character} combatModes={{ stanceSuspended: false }} />);
    expect(savedProfile('Wilczy krok').getByText('Oczekuje')).toBeVisible();
    expect(screen.getByText('Wilk · Wymaga wyboru postawy')).toBeVisible();
    expect(savedProfile('Wzrok jastrzębia').getByText('Oczekuje')).toBeVisible();
    expect(screen.getByText('Jastrząb · Wymaga wyboru postawy')).toBeVisible();
    expect(savedProfile('Skupienie').getByText('Działa')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Wycofaj Wilczy krok' })).toBeEnabled();
  });

  it('uses the saved state to show when a saved stance is excluded', () => {
    const guard = { ...CreateDefaultStance(), id: 'guard', name: 'Garda', tags: ['defensywa'] };
    const fury: Mode = {
      ...CreateDefaultState(),
      id: 'fury',
      name: 'Szał',
      effects: [{ type: 'forbidTag', scope: 'stances', tag: 'defensywa', duration: 0 }],
    };
    const guardProfile = createProfile('Osłona', guard.id);
    const furyProfile = createProfile('Wściekłość', fury.id);
    render(<CharacterBuffsView character={createCharacter({
      stances: [guard],
      states: [fury],
      stanceModifierProfiles: [guardProfile],
      activeStanceModifierProfileIds: [guardProfile.id],
      stateModifierProfiles: [furyProfile],
      activeStateModifierProfileIds: [furyProfile.id],
    })} />);

    expect(savedProfile('Osłona').getByText('Oczekuje')).toBeVisible();
    expect(screen.getByText('Garda · Postawa wykluczona przez stan')).toBeVisible();
    expect(savedProfile('Wściekłość').getByText('Działa')).toBeVisible();
  });

  it('identifies an available linked profile for the current mode without marking it active', () => {
    const wolf = { ...CreateDefaultStance(), id: 'wolf', name: 'Wilk' };
    const profile = createProfile('Wilczy krok', wolf.id);
    render(<CharacterBuffsView character={createCharacter({
      stances: [wolf],
      stanceModifierProfiles: [profile],
    })} selectedStanceId={wolf.id} />);

    const row = screen.getByRole('listitem');
    expect(within(row).getByText('Wilk · Wybrano w walce')).toBeVisible();
    expect(within(row).getByRole('button', { name: 'Zastosuj Wilczy krok' })).toBeEnabled();
    expect(within(row).queryByText('Działa')).not.toBeInTheDocument();
  });
});
