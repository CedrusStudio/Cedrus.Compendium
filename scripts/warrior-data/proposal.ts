import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { contentHash } from "@/domain/data-quality/dataChangeSet";
import { weaponOffenseSchema } from "@/persistence/schemas/characters/combat/offenseSchema";
import type { WeaponOffense } from "@/domain/characters/combat/Offense";

export const dualistaId = "01KA25N7B8R8MY78HYZ7WTDV6S";
const offenseId = "01KA25N7B8K3SC718VB0KJEAAF";
const ownerDecision = "Allocate the existing three k6 between the hands (two leading dice and one secondary die) with identical per-die rules.";
const originalWeapon: WeaponOffense = {
  amount: 3, grade: 3, bonus: 2, isPhantom: false, critical: { power: 2, range: 1 },
};
const before = { leadingWeapon: originalWeapon, secondaryWeapon: null };
const after = {
  leadingWeapon: { ...originalWeapon, amount: 2 },
  secondaryWeapon: { ...originalWeapon, amount: 1 },
};

const pool = weaponOffenseSchema.strict().extend({ critical: weaponOffenseSchema.shape.critical.strict() });
const recordedPools = z.strictObject({ leadingWeapon: pool, secondaryWeapon: pool.nullable() });
const hash = z.string().regex(/^[a-f0-9]{64}$/u);
const patchSchema = z.strictObject({
  version: z.literal(1),
  reason: z.literal(ownerDecision),
  model: z.literal("Character"),
  characterId: z.literal(dualistaId),
  offenseId: z.literal(offenseId),
  beforeHash: hash,
  afterHash: hash,
  before: recordedPools,
  after: recordedPools,
});
type DualistaPatch = z.infer<typeof patchSchema>;
type Row = Record<string, unknown>;

function replacePools(characters: readonly Row[], current: DualistaPatch["before"], next: DualistaPatch["after"]): Row[]
{
  const matching = characters.filter(row => row.id === dualistaId);
  const target = matching[0];
  if (matching.length !== 1 || target.name !== "Dualista" || !Array.isArray(target.offenses))
    throw new Error("Dualista's reviewed character is missing or ambiguous.");
  const offenses: Row[] = target.offenses;
  const matchingOffenses = offenses.filter(row => row?.id === offenseId);
  const offense = matchingOffenses[0];
  if (matchingOffenses.length !== 1 || !Object.hasOwn(offense, "secondaryWeapon") ||
    !isDeepStrictEqual(offense.leadingWeapon, current.leadingWeapon) ||
    !isDeepStrictEqual(offense.secondaryWeapon, current.secondaryWeapon))
    throw new Error("Dualista's reviewed weapon pools differ.");
  return characters.map(row => row === target ? {
    ...row,
    offenses: offenses.map(entry => entry === offense ? { ...entry, ...structuredClone(next) } : entry),
  } : row);
}

/** The owner assigned one distribution of a known pool on one exact offense. */
export function buildWarriorDataProposal(characters: readonly Row[])
{
  const projected = replacePools(characters, before, after);
  const patch = patchSchema.parse({
    version: 1, reason: ownerDecision, model: "Character", characterId: dualistaId, offenseId,
    beforeHash: contentHash(characters), afterHash: contentHash(projected), before, after,
  });
  const inverse = { ...patch, before: patch.after, after: patch.before, beforeHash: patch.afterHash, afterHash: patch.beforeHash };
  return { patch, inverse };
}

/** Apply reviewed fields to a JSON copy. Both directions use the same source and destination guards. */
export function projectWarriorData(characters: readonly Row[], input: unknown): Row[]
{
  const patch = patchSchema.parse(input);
  if (!isDeepStrictEqual(input, patch) ||
    !((isDeepStrictEqual(patch.before, before) && isDeepStrictEqual(patch.after, after)) ||
      (isDeepStrictEqual(patch.before, after) && isDeepStrictEqual(patch.after, before))))
    throw new Error("The patch differs from the reviewed weapon distribution.");
  if (contentHash(characters) !== patch.beforeHash) throw new Error("Character source differs from the proposal.");
  const projected = replacePools(characters, patch.before, patch.after);
  if (contentHash(projected) !== patch.afterHash) throw new Error("Projected character collection differs from the proposal.");
  return projected;
}
