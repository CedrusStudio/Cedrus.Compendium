import type { WeaponSlot } from "@/domain/characters/combat/Offense";
import type { AssassinDamagePool } from "./assassinDice";

/** Order-independent choices for the selected offense, before any dice roll. */
export type AssassinPreferences = {
  /** The attacker chooses which die to raise when facing Szósty Zmysł. */
  sixthSensePool?: AssassinDamagePool;
  weapon?: WeaponSlot;
  throatCutPool?: AssassinDamagePool;
  assassinMovePool?: AssassinDamagePool;
};
