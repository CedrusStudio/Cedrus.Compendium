"use client";

import { setWithSideEffect } from '@/common/global/setterUtils';
import { applyStaggerToOffense, calculateCriticalDamage, calculateWeaponDamageRoll, DamageOffense, handleDamageOffenseRolls, handleWeaponDamageRolls, Offense, roll, WeaponOffense, type WeaponSlot } from '@/domain/characters/combat/Offense';
import { Dispatch, SetStateAction, useEffect, useMemo, useState } from 'react';
import { useOptionalDiceRoller } from '@/application/dice-roller/DiceRollerProvider';
import { makeRollRecord, offensePreset } from '@/domain/diceRoller';
import { canFocusOffense, withWeaponFocus } from '@/domain/characters/combat/warriorPerks';
import { dicePoolNames } from '@/application/dice-roller/DiceRollerPanel';
import { followUpStrikeDamageGrade, followUpStrikeTrigger, type FollowUpStrikeRoll } from '@/domain/characters/combat/followUpStrike';

export const useCombatRolls = (
  offenses: Offense[],
  defaultOffenseId?: string,
  focus?: { offenseId?: string; grade: number },
  stagger?: { weapon?: WeaponSlot },
  followUpStrikeRank?: number,
) =>
{
  const record = useOptionalDiceRoller()?.record;
  const [hasRolled, setHasRolled] = useState(false);
  const getInitialIndex = () => {
    if (!defaultOffenseId) return 0;
    const index = offenses.findIndex(o => o.id === defaultOffenseId);
    return index >= 0 ? index : 0;
  };

  const [selectedOffenseIndex, setSelectedOffenseIndex] = useState<number>(getInitialIndex());
  const safeSelectedOffenseIndex = offenses.length === 0 ? 0 : Math.min(selectedOffenseIndex, offenses.length - 1);
  const offense = offenses[safeSelectedOffenseIndex]!;
  const offenseSignature = useMemo(() => JSON.stringify(offense), [offense]);

  const [currentLeadingOffense, setCurrentLeadingOffense] = useState<WeaponOffense>(offense.leadingWeapon);
  const [currentSecondaryOffense, setCurrentSecondaryOffense] = useState<WeaponOffense | undefined>(offense.secondaryWeapon);
  const [currentDamageBonus, setCurrentDamageBonus] = useState<DamageOffense>(offense.damageBonus);
  const [currentAdditionalDamageBonus, setCurrentAdditionalDamageBonus] = useState<DamageOffense | undefined>(offense.additionalDamageBonus);

  const appliedFocus = focus && focus.offenseId === offense.id && canFocusOffense(offenses, offense.id) ? focus.grade : 0;
  const staggered = !!stagger;
  const removedWeapon = stagger?.weapon;
  const effectiveOffense = useMemo(() => {
    const focused = withWeaponFocus({
      ...offense,
      leadingWeapon: currentLeadingOffense,
      secondaryWeapon: currentSecondaryOffense,
      damageBonus: currentDamageBonus,
      additionalDamageBonus: currentAdditionalDamageBonus,
    }, appliedFocus);
    return staggered ? applyStaggerToOffense(focused, removedWeapon) : focused;
  }, [offense, currentLeadingOffense, currentSecondaryOffense, currentDamageBonus, currentAdditionalDamageBonus, appliedFocus, staggered, removedWeapon]);

  const [leadingRolls, setLeadingRolls] = useState<[number, boolean][]>([]);
  const [secondaryRolls, setSecondaryRolls] = useState<[number, boolean][]>([]);
  const [damageBonusRolls, setDamageBonusRolls] = useState<number[]>([]);
  const [additionalDamageBonusRolls, setAdditionalDamageBonusRolls] = useState<number[]>([]);
  const [rolledFollowUpStrike, setRolledFollowUpStrike] = useState<FollowUpStrikeRoll>();
  const followUpGrade = followUpStrikeDamageGrade(followUpStrikeRank);
  const rolledSecondaryWeapon = effectiveOffense.secondaryWeapon ? secondaryRolls : [];
  // A grade-zero placeholder can display 1 but has no natural die face.
  const hasPair = (leading: [number, boolean][], secondary: [number, boolean][]) =>
    followUpStrikeTrigger(
      effectiveOffense.leadingWeapon.grade > 0 ? leading : [],
      (effectiveOffense.secondaryWeapon?.grade ?? 0) > 0 ? secondary : [],
    ) === 'single';
  const followUpStrike = followUpGrade && hasRolled && hasPair(leadingRolls, rolledSecondaryWeapon)
    ? rolledFollowUpStrike : undefined;

  function clearRolls()
  {
    setHasRolled(false);
    setLeadingRolls([]);
    setSecondaryRolls([]);
    setDamageBonusRolls([]);
    setAdditionalDamageBonusRolls([]);
    setRolledFollowUpStrike(undefined);
  }

  const handleRoll = () => 
  {
    setHasRolled(true);
    const { rolls: damageBonusRolls } = handleDamageOffenseRolls(currentDamageBonus);
    const { rolls: additionalDamageBonusRolls } = handleDamageOffenseRolls(currentAdditionalDamageBonus);
    const { rolls: leadingRolls } = handleWeaponDamageRolls(effectiveOffense.leadingWeapon);
    const { rolls: secondaryRolls } = effectiveOffense.secondaryWeapon ? handleWeaponDamageRolls(effectiveOffense.secondaryWeapon) : { rolls: [] };

    setDamageBonusRolls(damageBonusRolls);
    setAdditionalDamageBonusRolls(additionalDamageBonusRolls);
    setLeadingRolls(leadingRolls);
    setSecondaryRolls(secondaryRolls);
    setRolledFollowUpStrike(followUpGrade && hasPair(leadingRolls, secondaryRolls)
      ? { grade: followUpGrade, roll: roll(followUpGrade) } : undefined);
  };

  useEffect(() => {
    if (!hasRolled || !record) return;
    const preset = offensePreset(effectiveOffense, dicePoolNames);
    if (followUpStrike)
    {
      preset.pools.push({ label: 'Cios za ciosem', amount: 1, grade: followUpStrike.grade, bonus: 0, bonusScope: 'pool' });
    }
    record(makeRollRecord(preset, [
      leadingRolls.map(([value, critical]) => ({ value, critical })),
      ...(effectiveOffense.secondaryWeapon ? [secondaryRolls.map(([value, critical]) => ({ value, critical }))] : []),
      damageBonusRolls.map(value => ({ value, critical: false })),
      ...(effectiveOffense.additionalDamageBonus ? [additionalDamageBonusRolls.map(value => ({ value, critical: false }))] : []),
      ...(followUpStrike ? [[{ value: followUpStrike.roll, critical: false }]] : []),
    ]));
  }, [hasRolled, leadingRolls, secondaryRolls, damageBonusRolls, additionalDamageBonusRolls, effectiveOffense, followUpStrike, record]);

  const handleWeaponReroll = (
    rollIndex: number,
    offense: WeaponOffense,
    setRolls: Dispatch<SetStateAction<[number, boolean][]>>,
    weaponSlot?: WeaponSlot,
  ): void =>
  {
    const [damage, critical] = calculateWeaponDamageRoll(offense);
    const die: [number, boolean] = [damage, !staggered && critical > 0];

    setRolls(previousRolls =>
    {
      const newRolls = [...previousRolls];
      newRolls[rollIndex] = die;
      return newRolls;
    });

    if (followUpGrade && !rolledFollowUpStrike && weaponSlot)
    {
      const updateDie = (prior: [number, boolean][]) => prior.map((result, index) => index === rollIndex ? die : result);
      const leading = weaponSlot === 'leadingWeapon' ? updateDie(leadingRolls) : leadingRolls;
      const secondary = weaponSlot === 'secondaryWeapon' ? updateDie(rolledSecondaryWeapon) : rolledSecondaryWeapon;
      if (hasPair(leading, secondary))
      {
        setRolledFollowUpStrike({ grade: followUpGrade, roll: roll(followUpGrade) });
      }
    }
  };
  
  const handleDamageOffenseReroll = (rollIndex: number, damageOffense: DamageOffense, setRolls: Dispatch<SetStateAction<number[]>>) => 
  {
    const damage = roll(damageOffense.grade);

    setRolls(previousRolls => 
    {
      const newRolls = [...previousRolls];
      newRolls[rollIndex] = damage;
      return newRolls;
    });
  };

  const calculateDamageParts = () =>
  {
    const noRolls = !leadingRolls.length && !secondaryRolls.length && !damageBonusRolls.length && !additionalDamageBonusRolls.length;
    const hasDice = [effectiveOffense.leadingWeapon, effectiveOffense.secondaryWeapon, currentDamageBonus, currentAdditionalDamageBonus]
      .some(pool => pool && pool.amount > 0);
    if (noRolls && (!hasRolled || hasDice)) return undefined;

    const damageBonusTotal = calculateDamageBonusForRolls(currentDamageBonus, damageBonusRolls);
    const additionalDamageBonusTotal = currentAdditionalDamageBonus ? calculateDamageBonusForRolls(currentAdditionalDamageBonus, additionalDamageBonusRolls) : 0;
    const leadingTotal = calculateWeaponDamageForRolls(effectiveOffense.leadingWeapon, leadingRolls.map(r => r[0]));
    const secondaryTotal = effectiveOffense.secondaryWeapon ? calculateWeaponDamageForRolls(effectiveOffense.secondaryWeapon, secondaryRolls.map(r => r[0])) : 0;
    const followUpTotal = followUpStrike?.roll ?? 0;
    return {
      leading: leadingTotal, secondary: secondaryTotal, bonus: damageBonusTotal, additional: additionalDamageBonusTotal,
      followUp: followUpTotal,
      total: leadingTotal + secondaryTotal + damageBonusTotal + additionalDamageBonusTotal + followUpTotal,
    };
  };

  const recalculateCriticalLeadingOffense = (offense: WeaponOffense) =>
  {
    if (leadingRolls.length === 0) return;
    setLeadingRolls(prev => prev.map(([value]) => [value, !staggered && calculateCriticalDamage(offense, value) > 0]));
  };

  const recalculateCriticalSecondaryOffense = (offense: WeaponOffense | undefined) =>
  {
    if (!offense || secondaryRolls.length === 0) return;
    setSecondaryRolls(prev => prev.map(([value]) => [value, !staggered && calculateCriticalDamage(offense, value) > 0]));
  };

  const handleChangeOffense = (index: number) =>
  {
    clearRolls();
    setCurrentLeadingOffense(offenses[index].leadingWeapon);
    setCurrentSecondaryOffense(offenses[index].secondaryWeapon);
    setCurrentDamageBonus(offenses[index].damageBonus);
    setCurrentAdditionalDamageBonus(offenses[index].additionalDamageBonus);
  };

  const [previousOffense, setPreviousOffense] = useState({ offense, offenseSignature, safeSelectedOffenseIndex });
  if (previousOffense.offense !== offense || previousOffense.offenseSignature !== offenseSignature || previousOffense.safeSelectedOffenseIndex !== safeSelectedOffenseIndex || selectedOffenseIndex !== safeSelectedOffenseIndex)
  {
    setPreviousOffense({ offense, offenseSignature, safeSelectedOffenseIndex });
    clearRolls();
    setSelectedOffenseIndex(safeSelectedOffenseIndex);
    setCurrentLeadingOffense(offense.leadingWeapon);
    setCurrentSecondaryOffense(offense.secondaryWeapon);
    setCurrentDamageBonus(offense.damageBonus);
    setCurrentAdditionalDamageBonus(offense.additionalDamageBonus);
  }

  const leadingAmount = effectiveOffense.leadingWeapon.amount;
  const secondaryAmount = effectiveOffense.secondaryWeapon?.amount ?? 0;
  const leadingGrade = effectiveOffense.leadingWeapon.grade;
  const secondaryGrade = effectiveOffense.secondaryWeapon?.grade ?? 0;
  const modifiers = { appliedFocus, staggered, removedWeapon, leadingAmount, secondaryAmount, followUpGrade, leadingGrade, secondaryGrade };
  const [previousModifiers, setPreviousModifiers] = useState(modifiers);
  // A roll from a different pool cannot establish a natural pair in the edited strike.
  const changedAmount = previousModifiers.leadingAmount !== leadingAmount || previousModifiers.secondaryAmount !== secondaryAmount;
  const changedGrade = previousModifiers.leadingGrade !== leadingGrade || previousModifiers.secondaryGrade !== secondaryGrade;
  if (previousModifiers.appliedFocus !== appliedFocus || previousModifiers.staggered !== staggered
    || previousModifiers.removedWeapon !== removedWeapon || previousModifiers.followUpGrade !== followUpGrade
    || (staggered && changedAmount) || (followUpGrade && (changedGrade || changedAmount)))
  {
    setPreviousModifiers(modifiers);
    clearRolls();
  }

  return { 
    effectiveOffense,
    followUpStrike,
    totalResult: () => calculateDamageParts()?.total ?? 0,
    damageParts: calculateDamageParts,
    handleRoll, 
    handleWeaponReroll, 
    handleDamageOffenseReroll,
    leadingRolls,
    setLeadingRolls: setWithSideEffect(setLeadingRolls, () => recalculateCriticalLeadingOffense(currentLeadingOffense)),
    secondaryRolls,
    setSecondaryRolls: setWithSideEffect(setSecondaryRolls, () => recalculateCriticalSecondaryOffense(currentSecondaryOffense)),
    damageBonusRolls,
    setDamageBonusRolls: setDamageBonusRolls,
    additionalDamageBonusRolls,
    setAdditionalDamageBonusRolls: setAdditionalDamageBonusRolls,
    currentLeadingOffense,
    setCurrentLeadingOffense: setWithSideEffect(setCurrentLeadingOffense, recalculateCriticalLeadingOffense),
    currentSecondaryOffense,
    setCurrentSecondaryOffense: setWithSideEffect(setCurrentSecondaryOffense, recalculateCriticalSecondaryOffense),
    currentDamageBonus,
    setCurrentDamageBonus: setCurrentDamageBonus,
    currentAdditionalDamageBonus,
    setCurrentAdditionalDamageBonus: setCurrentAdditionalDamageBonus,
    selectedOffenseIndex: safeSelectedOffenseIndex,
    setSelectedOffenseIndex: setWithSideEffect(setSelectedOffenseIndex, handleChangeOffense)
  };
};

function calculateWeaponDamageForRolls(offense: WeaponOffense, rolls: number[]) : number
{
  let totalOffenseDamage = 0;

  for (let i = 0; i < rolls.length; i++) 
  {
    const roll = rolls[i];
    const weaponDiceDamageWithoutCritical = roll + offense.bonus;
    const criticalDamage = calculateCriticalDamage(offense, roll);
    totalOffenseDamage += (weaponDiceDamageWithoutCritical + criticalDamage);
  }

  return totalOffenseDamage;
};

function calculateDamageBonusForRolls(damageOffense: DamageOffense, rolls: number[]): number
{
  let totalDamageBonus = 0;

  for (let i = 0; i < rolls.length; i++) 
  {
    const roll = rolls[i];
    totalDamageBonus += roll;
  }

  return totalDamageBonus + damageOffense.bonus;
}
