import { z } from "zod";
import { bestiaryRules } from "../../engine/bestiaryRules";
import { restoredRules } from "../../engine/restoredRules";
import { profileRuleKeys } from "../../engine/profileRules";
import { allowedCastTimes } from "@/domain/characters/Castable";
import type { CombatantSnapshot, SnapshotMode } from "../../engine/CombatantSnapshot";
import { advancedShotsSchema, assassinPreferencesSchema } from "../../persistence/duelSnapshot";
import { duelRules } from "../../engine/duelRules";
import { effectSchema, maneuverDefinitionExtrasSchema } from "../../effects/effectSchema";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";

// Frozen profiles permit zero-die pools. Editor form schemas coerce inputs
// and cannot validate these records without changing the saved scenario.
const number = z.number();
const flag = z.boolean().optional();
const text = z.string();
// Prisma can preserve an explicit null cooldown. Validate without
// replacing that value in the input passed to the frozen engine.
const cooldown = z.preprocess(value => value === null ? undefined : value, z.int().optional());
const identity = { id: text, name: text };
const damage = z.object({ amount: z.int().min(0), grade: z.int().min(0), bonus: number, isPhantom: z.boolean() });
const weapon = damage.extend({ critical: z.object({ power: number, range: number }) });
const offense = z.object({
  ...identity, leadingWeapon: weapon, secondaryWeapon: weapon.optional(),
  damageBonus: damage, additionalDamageBonus: damage.optional(),
});
const defense = z.object({
  immunity: number, resistance: number, protection: number, parry: number, block: number, dodge: number, bonus: number,
});
const statistic = z.object({ grade: z.int(), value: number, bonus: number, testBonus: number });
const attributes = z.object({
  fencing: statistic, artifice: statistic, precision: statistic, initiative: statistic, martialArt: statistic,
  horsemanship: statistic, fortitude: statistic, reflex: statistic, willpower: statistic,
});
const characteristics = z.object({
  strength: statistic, dexterity: statistic, constitution: statistic, mind: statistic, charisma: statistic, spellborn: statistic,
});
const buffDamage = z.object({ amount: z.int(), grade: z.int(), bonus: number });
const weaponBuff = buffDamage.extend({ criticalPower: number, criticalRange: number });
const buffProfile = z.object({
  ...identity, attributes, characteristics, defense, offense: z.object({
    leadingWeapon: weaponBuff, secondaryWeapon: weaponBuff, damageBonus: buffDamage, additionalDamageBonus: buffDamage,
  }),
  health: z.object({
    barrier: number, vitality: number, toughness: number, recoveryLevel: number, lethalHealth: number, lethalRounds: number, bonus: number,
  }),
});
const ruleReview = z.object({
  area: z.enum(["opponent", "variant", "doubles", "cover", "group", "critical", "cost", "unmapped"]),
  support: z.enum(["modeled", "partial", "manual"]), reason: text,
});
const mode = z.object({
  name: text, baseGrade: z.int(), variantsByGrade: z.record(text, z.array(effectSchema)),
  warlordChoice: z.enum(["attack", "defense"]).optional(), warlordGrades: z.array(z.int()).optional(),
  review: ruleReview.optional(), tags: z.array(text).optional(),
}) satisfies z.ZodType<SnapshotMode>;
const maneuver = maneuverDefinitionExtrasSchema.extend({
  ...identity, description: text, grade: z.int(), castTime: z.enum(allowedCastTimes),
  cooldown, price: number, tags: z.array(text),
  simulatable: flag, unsupportedReason: text.optional(), replaces: z.array(text).optional(),
  warrior: z.enum([
    "revenge", "guard", "zeal", "echo", "preciseStrike", "suddenCover", "piercingStrike", "secretGuard",
    "sweepingStrike", "knightlyMove", "steelClad", "shieldAttack", "tailTuck", "boxerGuard", "sureBlow",
    "sureShot", "steadyShot", "relentlessBlows", "feint", "trickKick", "cleave", "cunningMove", ...profileRuleKeys, ...restoredRules, ...bestiaryRules, ...duelRules,
  ] satisfies ManeuverDefinition["warrior"][]).optional(),
}) satisfies z.ZodType<ManeuverDefinition>;

export const studySnapshotSchema = z.object({
  ...identity, id: text.refine(value => value.trim().length > 0), sourceCharacterId: text.optional(),
  maxHp: number, barrier: number, lethalHealth: number, lethalRounds: number,
  criticalReduction: number.optional(), riposte: number.optional(), steelResistance: number.optional(),
  followUpStrike: z.int().optional(),
  offenses: z.array(offense), defenses: z.array(defense.extend(identity)),
  defaultOffenseId: text.optional(), defaultDefenseId: text.optional(), clawsOffenseId: text.optional(),
  warriorPerks: z.object({ greaterFencing: number, weaponFocus: number, focusOffenseId: text.optional() }).optional(),
  maneuvers: z.array(maneuver), buffProfiles: z.array(buffProfile),
  spells: z.array(z.object({
    ...identity, offense, costEssence: number, castTime: z.enum(allowedCastTimes), cooldown,
  })),
  stance: mode.optional(), perfectionStance: mode.optional(), state: mode.optional(), stanceOptions: z.array(mode).optional(),
  eventNotes: z.array(ruleReview.extend({ name: text, grade: z.int() })).optional(),
  initiative: statistic, precision: statistic, reflex: statistic, skills: z.object({ attributes, characteristics }),
  usesShield: flag, usesHeavyArmor: flag, addMartialParry: flag, addMartialDamage: flag, defensiveMartialMissing: flag,
  unarmedOffenseId: text.optional(), unarmedAdvantage: z.enum(["weapon", "damage"]).optional(),
  baseArtifice: number.optional(),
  deflectedWeapon: z.enum(["leadingWeapon", "secondaryWeapon"]).optional(),
  advancedShots: advancedShotsSchema.optional(),
  assassinDice: assassinPreferencesSchema.optional(),
  gloveGuard: z.enum(["strength", "dexterity"]).optional(),
  devilPool: z.enum(["damageBonus", "additionalDamageBonus"]).optional(),
  knightWeapon: z.enum(["leadingWeapon", "secondaryWeapon"]).optional(),
  defensiveMartialRank: z.int().optional(), unarmedDamageDiceOmitted: z.int().optional(),
  balance: z.object({ grade: z.int().min(1), bonus: number }).optional(),
  balanceVariant: z.literal(true).optional(),
  positional: z.object({ airborne: flag, charging: flag }).optional(),
  startingResources: z.object({ essence: number.optional() }).optional(),
  reloadAfterShot: z.literal(true).optional(),
  attackKind: z.enum(["melee", "rangedPhysical", "rangedMagic"]),
}) satisfies z.ZodType<CombatantSnapshot>;
