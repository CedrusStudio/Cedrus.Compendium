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
