import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useCombatRolls } from '@/application/characters/combat/useCombatRolls';
import DiceRollerProvider, { useDiceRoller } from '@/application/dice-roller/DiceRollerProvider';
import type { Offense } from '@/domain/characters/combat/Offense';

const offense: Offense = {
  id: 'sword',
  name: 'Sword',
  leadingWeapon: { amount: 2, grade: 3, bonus: 0, critical: { range: 0, power: 0 }, isPhantom: false },
  damageBonus: { amount: 0, grade: 0, bonus: 0, isPhantom: false },
};
const offenses = [offense];

afterEach(() => { vi.restoreAllMocks(); });

describe('Cios za ciosem on the character sheet', () =>
{
  it('records the bonus die once, removes it on lost eligibility and restores its value if the pair returns', () =>
  {
    const draws = [0, 0, 0.99, 0, 0.5, 0];
    const random = vi.spyOn(Math, 'random').mockImplementation(() => draws.shift()!);
    const { result } = renderHook(() => ({
      combat: useCombatRolls(offenses, undefined, undefined, undefined, 2),
      history: useDiceRoller().history,
    }), { wrapper: DiceRollerProvider });

    act(() => result.current.combat.handleRoll());
    expect(result.current.combat.followUpStrike).toEqual({ grade: 3, roll: 6 });
    expect(result.current.combat.totalResult()).toBe(8);
    expect(result.current.history.at(0)).toMatchObject({ total: 8 });
    expect(result.current.history.at(0)?.preset.pools.at(-1)).toMatchObject({ label: 'Cios za ciosem', grade: 3 });

    const rerollWeapon = () => {
      const combat = result.current.combat;
      combat.handleWeaponReroll(0, combat.currentLeadingOffense, combat.setLeadingRolls, 'leadingWeapon');
    };
    act(rerollWeapon);
    expect(result.current.combat.totalResult()).toBe(8);
    expect(random).toHaveBeenCalledTimes(4);
    act(rerollWeapon);
    expect(result.current.combat.followUpStrike).toBeUndefined();
    expect(result.current.combat.totalResult()).toBe(5);
    act(rerollWeapon);
    expect(result.current.combat.totalResult()).toBe(8);
    expect(random).toHaveBeenCalledTimes(6);
  });

  it.each([
    { count: 1, total: 14 }, // one cross-weapon pair
    { count: 2, total: 20 }, // four matching dice
  ])('adds one die for matching faces on two weapons with $count dice each', ({ count, total }) =>
  {
    const profile = {
      ...offense,
      leadingWeapon: { ...offense.leadingWeapon, amount: count, bonus: 1 },
      secondaryWeapon: { ...offense.leadingWeapon, amount: count, bonus: 3, isPhantom: true },
    };
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    const { result } = renderHook(() => useCombatRolls([profile], undefined, undefined, undefined, 3));
    random.mockClear();
    for (let i = 0; i < count * 2; i++) random.mockReturnValueOnce(0);
    random.mockReturnValueOnce(0.99);
    act(() => result.current.handleRoll());
    expect(result.current.followUpStrike).toEqual({ grade: 4, roll: 8 });
    expect(result.current.totalResult()).toBe(total);
    expect(random).toHaveBeenCalledTimes(count * 2 + 1);
  });

  it('does not count the placeholder 1 of a grade-zero weapon as a natural face', () =>
  {
    const profile = {
      ...offense,
      leadingWeapon: { ...offense.leadingWeapon, amount: 1 },
      secondaryWeapon: { ...offense.leadingWeapon, amount: 1, grade: 0 },
    };
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { result } = renderHook(() => useCombatRolls([profile], undefined, undefined, undefined, 1));
    act(() => result.current.handleRoll());
    expect(result.current.followUpStrike).toBeUndefined();
  });

  it('clears the strike and its bonus when a weapon die changes grade', () =>
  {
    const profile = {
      ...offense,
      leadingWeapon: { ...offense.leadingWeapon, amount: 1 },
      secondaryWeapon: { ...offense.leadingWeapon, amount: 1, grade: 0 },
    };
    const profiles = [profile];
    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    const { result } = renderHook(() => useCombatRolls(profiles, undefined, undefined, undefined, 1));
    const roll = () => act(() => result.current.handleRoll());
    const setSecondaryGrade = (grade: number) => act(() => {
      result.current.setCurrentSecondaryOffense({ ...profile.secondaryWeapon, grade });
    });
    const rerollLeading = () => act(() => {
      const combat = result.current;
      combat.handleWeaponReroll(0, combat.currentLeadingOffense, combat.setLeadingRolls, 'leadingWeapon');
    });

    roll();
    expect(result.current.totalResult()).toBe(2);
    setSecondaryGrade(1);
    expect(result.current.totalResult()).toBe(0);
    expect(result.current.secondaryRolls).toEqual([]);
    expect(random).toHaveBeenCalledTimes(2);

    random.mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValueOnce(0.99);
    roll();
    expect(result.current.followUpStrike).toEqual({ grade: 2, roll: 4 });
    rerollLeading();
    expect(result.current.followUpStrike).toEqual({ grade: 2, roll: 4 });
    expect(random).toHaveBeenCalledTimes(6);

    setSecondaryGrade(2);
    expect(result.current.followUpStrike).toBeUndefined();
    expect(result.current.leadingRolls).toEqual([]);
    roll();
    expect(result.current.followUpStrike).toEqual({ grade: 2, roll: 1 });

    setSecondaryGrade(0);
    expect(result.current.followUpStrike).toBeUndefined();
    expect(result.current.totalResult()).toBe(0);
    roll();
    rerollLeading();
    expect(result.current.followUpStrike).toBeUndefined();
    expect(result.current.totalResult()).toBe(2);
    expect(random).toHaveBeenCalledTimes(12);
  });

  it('drops the pair when a weapon die is removed from the rolled pool', () =>
  {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { result } = renderHook(() => useCombatRolls(offenses, undefined, undefined, undefined, 1));
    act(() => result.current.handleRoll());
    expect(result.current.followUpStrike).toBeDefined();
    act(() => result.current.setCurrentLeadingOffense({ ...offense.leadingWeapon, amount: 1 }));
    expect(result.current.followUpStrike).toBeUndefined();
    expect(result.current.totalResult()).toBe(0);
    act(() => result.current.handleRoll());
    expect(result.current.followUpStrike).toBeUndefined();
  });

  it('ignores a matching damage die when stagger removed the other weapon die', () =>
  {
    const profile = {
      ...offense,
      leadingWeapon: { ...offense.leadingWeapon, amount: 1 },
      secondaryWeapon: { ...offense.leadingWeapon, amount: 1 },
      damageBonus: { ...offense.damageBonus, grade: 3, amount: 1 },
    };
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { result } = renderHook(() => useCombatRolls([profile], undefined, undefined, { weapon: 'secondaryWeapon' }, 1));
    act(() => result.current.handleRoll());
    expect(result.current.followUpStrike).toBeUndefined();
    expect(result.current.totalResult()).toBe(2);
  });

  it('rolls one bonus die when a weapon reroll creates the first eligible pair', () =>
  {
    const draws = [0, 0.5, 0, 0.99];
    const random = vi.spyOn(Math, 'random').mockImplementation(() => draws.shift()!);
    const { result } = renderHook(() => useCombatRolls(offenses, undefined, undefined, undefined, 1));
    act(() => result.current.handleRoll());
    expect(result.current.followUpStrike).toBeUndefined();

    act(() => result.current.handleWeaponReroll(1, offense.leadingWeapon, result.current.setLeadingRolls, 'leadingWeapon'));
    expect(result.current.followUpStrike).toEqual({ grade: 2, roll: 4 });
    expect(result.current.totalResult()).toBe(6);
    expect(random).toHaveBeenCalledTimes(4);
  });
});
