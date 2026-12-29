import { z } from "zod";
import type { AssassinPreferences } from "../engine/assassinPreferences";
import type { AdvancedShotProfile } from "../engine/advancedShots";
import { shotDieGrades, type ChosenShot, type ShotRank } from "../engine/advancedShots";

function dieChoices(rule: ChosenShot)
{
  const die = (rank: ShotRank) => z.int().refine(grade => shotDieGrades(rule, rank).includes(grade)).optional();
  return z.strictObject({ 1: die(1), 2: die(2), 3: die(3) });
}

export const advancedShotsSchema = z.strictObject({
  jagerDieGrades: dieChoices("jager").optional(),
  serialShotDieGrades: dieChoices("serialShot").optional(),
  sensibleShotWeapon: z.enum(["leadingWeapon", "secondaryWeapon"]).optional(),
}) satisfies z.ZodType<AdvancedShotProfile>;

const damagePool = z.enum(["damageBonus", "additionalDamageBonus"]);

export const assassinPreferencesSchema = z.strictObject({
  weapon: z.enum(["leadingWeapon", "secondaryWeapon"]).optional(),
  sixthSensePool: damagePool.optional(),
  throatCutPool: damagePool.optional(),
  assassinMovePool: damagePool.optional(),
}) satisfies z.ZodType<AssassinPreferences>;
