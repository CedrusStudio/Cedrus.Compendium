import { z } from "zod";
import { canonicalJson, DataChangeBlockedError, type PreparedRow } from "@/domain/data-quality/dataChangeSet";

type JsonValue = z.infer<ReturnType<typeof z.json>>;
type NumberKind = "int" | "long" | "double";
export type PresentValue = ["null"] | ["string", string] | ["bool", boolean] |
  ["int" | "long" | "double", string] | ["array", PresentValue[]] | ["object", [string, PresentValue][]];
export type PhysicalValue = PresentValue | ["missing"];

const numericText = z.string().regex(/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/i);
const presentValueSchema: z.ZodType<PresentValue> = z.lazy(() => z.union([
  z.tuple([z.literal("null")]),
  z.tuple([z.literal("string"), z.string()]),
  z.tuple([z.literal("bool"), z.boolean()]),
  z.tuple([z.enum(["int", "long", "double"]), numericText]),
  z.tuple([z.literal("array"), z.array(presentValueSchema)]),
  z.tuple([z.literal("object"), z.array(z.tuple([z.string(), presentValueSchema]))]),
]));
export const physicalValueSchema = z.union([z.tuple([z.literal("missing")]), presentValueSchema]);

const writeKeySchema = z.enum(["description", "effects", "simulatable", "unsupportedReason", "castTime", "cooldown"]);
export type ContentWriteKey = z.infer<typeof writeKeySchema>;
export type PhysicalField = { key: ContentWriteKey; value: PhysicalValue };
export const physicalFieldSchema = z.strictObject({ key: writeKeySchema, value: physicalValueSchema });

export function physicalNumber(kind: NumberKind, text: string): ["int" | "long" | "double", string]
{
  const value = Number(text);
  if (!numericText.safeParse(text).success || !Number.isFinite(value) ||
      (kind !== "double" && !Number.isSafeInteger(value)) ||
      (kind === "int" && (value < -2147483648 || value > 2147483647)) ||
      // Older MongoDB versions cannot convert subnormal numeric text back to BSON double.
      (kind === "double" && value !== 0 && Math.abs(value) < 2 ** -1022))
    throw new DataChangeBlockedError(["An approved field contains a BSON number without a supported lossless round trip."]);
  return [kind, Object.is(value, -0) ? "-0" : String(value)];
}

/** JSON requested by review gets a deterministic BSON representation. Objects
 * store ordered entries so journal hashing also binds the BSON key order.
 */
export function physicalFromJson(value: JsonValue): PresentValue
{
  if (value === null) return ["null"];
  if (typeof value === "boolean") return ["bool", value];
  if (typeof value === "string") return ["string", value];
  if (typeof value === "number")
  {
    const type = Number.isSafeInteger(value) && !Object.is(value, -0)
      ? value >= -2147483648 && value <= 2147483647 ? "int" : "long"
      : "double";
    return physicalNumber(type, Object.is(value, -0) ? "-0" : String(value));
  }
  if (Array.isArray(value)) return ["array", value.map(physicalFromJson)];
  return ["object", Object.entries(value).map(([key, item]) => [key, physicalFromJson(item)])];
}

export function physicalToJson(value: PhysicalValue): JsonValue
{
  switch (value[0])
  {
    case "missing":
    case "null": return null;
    case "string":
    case "bool": return value[1];
    case "double":
    case "int":
    case "long":
      if (physicalNumber(value[0], value[1])[1] !== value[1])
        throw new DataChangeBlockedError(["Physical change evidence contains an invalid numeric representation."]);
      return Number(value[1]);
    case "array": return value[1].map(physicalToJson);
    case "object":
      if (new Set(value[1].map(([key]) => key)).size !== value[1].length)
        throw new DataChangeBlockedError(["Physical change evidence contains duplicate BSON keys."]);
      return Object.fromEntries(value[1].map(([key, item]) => [key, physicalToJson(item)]));
  }
}

export function contentDelta(row: PreparedRow)
{
  return Object.entries(row.patch).map(([key, after]) =>
  {
    const field = writeKeySchema.parse(key);
    const before = field === "castTime" || field === "cooldown" ? row.context[field] ?? null : row.before[field];
    return { key: field, before, after };
  }).filter(({ before, after }) => canonicalJson(before) !== canonicalJson(after));
}
