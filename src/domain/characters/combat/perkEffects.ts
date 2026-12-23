import { z } from "zod";

export const perkEffectsVersion = 1;
export const perkEffectDigestSchema = z.string().regex(/^[0-9a-f]{64}$/u);

const positive = z.number().int().positive();
const attribute = z.enum(["fencing", "artifice", "precision", "initiative", "martialArt", "fortitude", "reflex", "willpower"]);
const powerScope = z.enum(["any", "moc", "wiez", "arkana", "wiara"]);
const healthTarget = z.enum(["totalHealth", "vitality", "recoveryLevel", "toughness"]);
const defenseTarget = z.enum(["block", "parry", "dodge", "resistance"]);
const contribution = z.discriminatedUnion("target", [
  z.strictObject({ target: z.literal("attribute"), attribute, field: z.enum(["value", "testBonus", "grade"]), amount: positive }),
  z.strictObject({ target: z.literal("health"), field: healthTarget, amount: positive }),
  z.strictObject({ target: z.literal("defense"), field: defenseTarget, scope: z.enum(["all", "shield", "twoWeapons"]), amount: positive }),
  z.strictObject({
    target: z.literal("power"), field: z.enum(["essence", "level"]), scope: powerScope, amount: positive,
    rankIncrement: positive.optional(),
  }).refine(value => value.rankIncrement === undefined ||
    (value.field === "essence" && value.rankIncrement <= value.amount), "Only an essence total can include a rank increment."),
  z.strictObject({ target: z.enum(["harmony", "harmonyPoints"]), amount: positive }),
  z.strictObject({
    target: z.literal("offense"), field: z.enum(["weaponDice", "weaponDieGrade", "criticalRange", "criticalPower", "damage"]),
    scope: z.enum(["weapon", "unarmed", "ranged"]), amount: positive,
  }),
]);

export const perkEffectSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("sheetContribution"), application: z.literal("sheet"), contribution }),
  z.strictObject({
    kind: z.literal("unarmedParry"), application: z.literal("static"), amount: positive,
    when: z.literal("bothUnarmed"), enteredByDefault: z.literal(true),
  }),
  z.strictObject({
    kind: z.literal("situationalBonus"), application: z.literal("static"), amount: positive,
    situation: z.enum(["soleOpponentDodge", "unarmedStrengthTest", "unarmedArtificeTest", "opposeUnarmedArtifice",
      "spellPrecisionTest", "spellPrecisionDieGrade", "opposeMagic", "opposeArtifice", "opposeFear",
      "rangedDistancePenaltyReduction", "flankedTargetDamage", "criticalReduction",
      "dispelSpellTest", "resistDispelTest", "contestedShout"]),
  }),
  z.strictObject({
    kind: z.literal("riposte"), application: z.literal("event"), amount: positive,
    trigger: z.literal("loseForcedFencingContest"), target: z.literal("sameOpponent"),
    window: z.literal("nextOwnTurn"), appliesTo: z.literal("eachLandedPhysicalAttack"),
    stacking: z.literal("refresh"), expiresOnLostTurn: z.literal(true),
  }),
  z.strictObject({
    kind: z.literal("steelResistance"), application: z.literal("event"), amount: positive,
    trigger: z.literal("winForcedStrengthContest"), target: z.literal("sameOpponent"),
    window: z.literal("nextAttackEligibleForReductionIncludingCurrent"),
    order: z.literal("afterResistanceBeforeOtherReduction"),
    stacking: z.literal("refresh"), consumedOnMiss: z.literal(true),
  }),
  z.strictObject({
    kind: z.literal("followUpStrike"), application: z.literal("event"),
    trigger: z.literal("singlePairOnSameMeleeWeapon"), count: z.literal(1), sides: z.union([z.literal(4), z.literal(6), z.literal(8)]),
    resolution: z.literal("addToSameAttack"), otherRepeats: z.literal("manual"),
  }),
  z.strictObject({
    kind: z.literal("damagePerHealthLost"), application: z.literal("event"), healthLostPerStep: positive, damagePerStep: positive,
    resolution: z.literal("manual"),
  }),
  z.strictObject({
    kind: z.literal("weaponFocus"), application: z.literal("choice"), amountPerDie: positive, subject: z.literal("offenseProfile"),
    default: z.literal("alreadyEntered"), eligible: z.literal("armedPhysicalIncludingPhantom"),
    excludes: z.tuple([z.literal("unarmed"), z.literal("spell"), z.literal("additionalDamageDice")]),
  }),
  z.strictObject({
    kind: z.literal("maneuverSpecialization"), application: z.literal("choice"), subject: z.literal("knownManeuver"),
    cooldownReductionRounds: z.literal(1), minimumRoundsBetweenUses: z.union([z.literal(3), z.literal(4)]),
  }),
  z.strictObject({ kind: z.literal("unmapped"), application: z.literal("unsupported"), reason: z.string().trim().min(1) }),
]);

const rankSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  grade: z.number().int().min(0),
  descriptionSha256: perkEffectDigestSchema,
  coverage: z.enum(["complete", "partial", "unsupported"]),
  effects: z.array(perkEffectSchema).min(1),
}).superRefine(({ coverage, effects }, context) => {
  const unmapped = effects.filter(effect => effect.application === "unsupported").length;
  const expected = unmapped === 0 ? "complete" : unmapped === effects.length ? "unsupported" : "partial";
  if (coverage !== expected) context.addIssue({ code: "custom", path: ["coverage"], message: "Coverage must agree with the effects." });
});

export const perkEffectCatalogSchema = z.strictObject({
  kind: z.literal("compendiumPerkEffects"),
  version: z.literal(perkEffectsVersion),
  source: z.strictObject({
    exportCreatedAt: z.iso.datetime(),
    manifestSha256: perkEffectDigestSchema,
    perksSha256: perkEffectDigestSchema,
    charactersSha256: perkEffectDigestSchema,
    maneuversSha256: perkEffectDigestSchema,
  }),
  ranks: z.array(rankSchema).min(1),
}).superRefine(({ ranks }, context) => {
  const ids = new Set<string>();
  const grades = new Set<string>();
  for (const [index, rank] of ranks.entries())
  {
    const key = JSON.stringify([rank.name, rank.grade]);
    if (ids.has(rank.id) || grades.has(key))
      context.addIssue({ code: "custom", path: ["ranks", index], message: "Duplicate perk rank identity." });
    ids.add(rank.id);
    grades.add(key);
  }
});

export type PerkEffect = z.infer<typeof perkEffectSchema>;
export type PerkSheetContribution = z.infer<typeof contribution>;
export type PerkEffectRank = z.infer<typeof rankSchema>;
export type PerkEffectCatalogDocument = z.infer<typeof perkEffectCatalogSchema>;
