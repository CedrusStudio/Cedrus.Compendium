import { POWER_SCALES } from "@/domain/ai-character-generation/powerTiers";
import { balanceBonuses, recordedBalance } from "@/domain/combat-lab/engine/balance";
import { defaultDiceGrade } from "@/domain/diceDefaults";
import { talentSchema } from "@/persistence/schemas/characters/talentSchema";
import type { inspectWarriorExport } from "./export";
import { dualistaId } from "./proposal";

type Catalog = ReturnType<typeof inspectWarriorExport>;
type Row = Record<string, unknown>;
type NamedInput = { label: string; catalog: Catalog };

const warriorTags = new Set(POWER_SCALES.find(scale => scale.category === "wojownik")!.tags);
const balanceName = "zachowanie równowagi";

function isWarrior(row: Row): boolean
{
  return Array.isArray(row.tags) && row.tags.some(tag =>
    typeof tag === "string" && warriorTags.has(tag.trim().toLowerCase()));
}

function balance(row: Row)
{
  const talents: unknown[] = Array.isArray(row.talents) ? row.talents : [];
  const matches = talents.flatMap(talent => {
    if (!talent || typeof talent !== "object" || !("name" in talent) ||
      typeof talent.name !== "string" || talent.name.trim().toLowerCase() !== balanceName) return [];
    return [talentSchema.safeParse(talent)];
  });
  return {
    entries: matches.length,
    ...(matches.length === 1 && matches[0].success && { roll: recordedBalance([matches[0].data]) }),
  };
}

/** The save succeeds only on a result strictly above ST. Each output preserves the exact face count. */
export function balanceSensitivity(st: number)
{
  if (!Number.isSafeInteger(st) || st < 0) throw new Error("Balance ST must be a nonnegative integer.");
  const faces = 2 * defaultDiceGrade;
  return [0, ...balanceBonuses].map(bonus => ({
    grade: defaultDiceGrade, bonus, successfulFaces: Math.max(0, Math.min(faces, faces + bonus - st)), totalFaces: faces,
  }));
}

function auditExport({ label, catalog }: NamedInput)
{
  const { hashes, manifest, data } = catalog;
  const characters = data.get("Character")!;
  const target = characters.find(row => row.id === dualistaId);
  const weapons = data.get("Weapon")!;
  const maneuvers = data.get("Maneuver")!;
  const warriors = characters.filter(isWarrior).map(row => ({
    id: row.id, name: row.name, talentCount: Array.isArray(row.talents) ? row.talents.length : null, balance: balance(row),
  }));
  const comparatorRolls = characters.filter(row => !isWarrior(row)).flatMap(row => {
    const { roll } = balance(row);
    return roll ? [roll] : [];
  });
  const directIds = Array.isArray(target?.weaponsIds) ? target.weaponsIds : [];
  const reverseIds = weapons.filter(row => Array.isArray(row.characterIds) && row.characterIds.includes(dualistaId)).map(row => row.id);
  const maneuverIds = Array.isArray(target?.maneuversIds) ? target.maneuversIds : [];
  const offHandMoves = maneuvers.filter(row => maneuverIds.includes(row.id) && typeof row.description === "string" &&
    /niewiodącej ręce|w różnych rękach/iu.test(row.description))
    .map(row => ({ id: row.id, name: row.name, grade: row.grade, description: row.description }));
  const offensePools = Array.isArray(target?.offenses) ? target.offenses.map(offense => ({
    id: offense.id, leadingWeapon: offense.leadingWeapon, secondaryWeapon: offense.secondaryWeapon,
  })) : [];
  return {
    label, createdAt: manifest.createdAt, characterSha256: hashes.Character, weaponSha256: hashes.Weapon,
    totalCharacters: characters.length, warriorCount: warriors.length, warriors,
    balanceMissing: warriors.filter(row => row.balance.entries === 0).length,
    balanceNeedsReview: warriors.filter(row => row.balance.entries > 0 && !row.balance.roll).length,
    comparatorRolls,
    dualista: target ? { id: target.id, name: target.name, offensePools, directWeaponIds: directIds, reverseWeaponIds: reverseIds, offHandMoves } : null,
  };
}

export function auditWarriorData(primary: NamedInput, history: readonly NamedInput[] = [])
{
  return {
    primary: auditExport(primary),
    history: history.map(auditExport),
    balanceSensitivity: [8, 9, 10, 11, 12].map(st => ({ st, variants: balanceSensitivity(st) })),
  };
}
