import type { DamageOffense, Offense, WeaponOffense, WeaponSlot } from "@/domain/characters/combat/Offense";

export type ChessSwapPool = {
  pool: WeaponSlot;
  amount: number;
  fromGrade: number;
  grade: number;
};

export type ChessSwapReceipt = {
  pools: ChessSwapPool[];
  phantomRolls: number[];
  phantomTotal: number;
};

/** Halve the grade of each weapon die and grant a matching phantom damage die. */
export function prepareChessSwap(offense: Offense)
{
  const pools: ChessSwapPool[] = [];
  const additions: DamageOffense[] = [];

  function swap(pool: WeaponSlot, weapon: WeaponOffense): WeaponOffense
  {
    if (weapon.amount <= 0 || weapon.grade <= 0) return weapon;
    const grade = Math.max(1, Math.floor(weapon.grade / 2));
    pools.push({ pool, amount: weapon.amount, fromGrade: weapon.grade, grade });
    additions.push({ amount: weapon.amount, grade, bonus: 0, isPhantom: true });
    return { ...weapon, grade };
  }

  return {
    offense: {
      ...offense,
      leadingWeapon: swap("leadingWeapon", offense.leadingWeapon),
      ...(offense.secondaryWeapon && { secondaryWeapon: swap("secondaryWeapon", offense.secondaryWeapon) }),
    },
    additions,
    pools,
  };
}

export type ChessSwapPreparation = Pick<ReturnType<typeof prepareChessSwap>, "additions" | "pools">;
