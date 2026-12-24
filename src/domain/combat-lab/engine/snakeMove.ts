import type { Offense } from "@/domain/characters/combat/Offense";
import { modifyWeaponDice } from "./warriorDice";

export const SNAKE_MOVE_CRITICAL = { criticalPowerBonus: 1, criticalRangeBonus: 1 } as const;

export function withSnakeMove(offense: Offense): Offense
{
  return modifyWeaponDice(offense, SNAKE_MOVE_CRITICAL);
}
