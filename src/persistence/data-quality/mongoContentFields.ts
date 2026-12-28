import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { physicalNumber, type ContentWriteKey, type PhysicalValue, type PresentValue } from "@/application/data-quality/physicalContent";
import { DataChangeBlockedError } from "@/domain/data-quality/dataChangeSet";

type MongoExpression = Prisma.InputJsonValue;

const projectedFieldSchema = z.strictObject({
  path: z.array(z.union([z.string(), z.number().int().nonnegative()])).min(1),
  kind: z.string(),
  scalar: z.union([z.string(), z.boolean(), z.null()]),
});
const projectionSchema = z.array(z.strictObject({ physical: z.strictObject({
  pending: z.tuple([]),
  nodes: z.array(projectedFieldSchema),
}) })).length(1);
type ProjectedField = z.infer<typeof projectedFieldSchema>;

const arrayEntries: MongoExpression = {
  $map: {
    input: { $range: [0, { $size: "$$node.value" }] }, as: "index",
    in: { k: "$$index", v: { $arrayElemAt: ["$$node.value", "$$index"] } },
  },
};

const children: MongoExpression = {
  $reduce: {
    input: "$$value.pending", initialValue: [],
    in: { $let: {
      vars: { node: "$$this" },
      in: { $concatArrays: ["$$value", { $map: {
        input: { $switch: {
          branches: [
            { case: { $eq: ["$$node.kind", "object"] }, then: { $objectToArray: "$$node.value" } },
            { case: { $eq: ["$$node.kind", "array"] }, then: arrayEntries },
          ],
          default: [],
        } },
        as: "child",
        in: {
          path: { $concatArrays: ["$$node.path", ["$$child.k"]] },
          value: "$$child.v",
          kind: { $type: "$$child.v" },
        },
      } }] },
    } },
  },
};

const scalar: MongoExpression = {
  $switch: {
    branches: [
      { case: { $in: ["$$node.kind", ["string", "bool"]] }, then: "$$node.value" },
      // BSON double negative zero compares equal to zero; atan2 distinguishes them.
      { case: { $and: [{ $eq: ["$$node.kind", "double"] }, { $eq: ["$$node.value", 0] }] },
        then: { $cond: [{ $lt: [{ $atan2: ["$$node.value", -1] }, 0] }, "-0", "0"] } },
      { case: { $eq: ["$$node.kind", "double"] }, then: { $let: {
        vars: { text: { $toString: "$$node.value" } },
        in: { $cond: [
          { $eq: ["$$node.value", { $convert: { input: "$$text", to: "double", onError: null } }] },
          "$$text",
          { $literal: null },
        ] },
      } } },
      { case: { $in: ["$$node.kind", ["int", "long"]] }, then: { $toString: "$$node.value" } },
    ],
    default: { $literal: null },
  },
};

/** Project ordered paths and BSON types inside MongoDB. Prisma's JSON result
 * alone would lose the distinction between arrays, absent data and number types.
 */
export function projectContentFields(fields: readonly ContentWriteKey[]): Prisma.InputJsonObject
{
  return {
    $project: {
      _id: 0,
      physical: {
        $reduce: {
          input: { $range: [0, 101] }, // MongoDB permits at most 100 levels of BSON nesting.
          initialValue: {
            nodes: [],
            pending: fields.map(key => ({ path: { $literal: [key] }, value: `$${key}`, kind: { $type: `$${key}` } })),
          },
          in: { $cond: [{ $eq: [{ $size: "$$value.pending" }, 0] }, "$$value", {
            pending: children,
            nodes: { $concatArrays: ["$$value.nodes", { $map: {
              input: "$$value.pending", as: "node",
              in: { path: "$$node.path", kind: "$$node.kind", scalar },
            } }] },
          }] },
        },
      },
    },
  };
}

function invalidProjection(): never
{
  throw new DataChangeBlockedError(["MongoDB returned an unsupported BSON value or an invalid field projection."]);
}

function buildValue(node: ProjectedField, grouped: Map<string, ProjectedField[]>): PhysicalValue
{
  const childNodes = grouped.get(JSON.stringify(node.path)) ?? [];
  function present(child: ProjectedField): PresentValue
  {
    const value = buildValue(child, grouped);
    if (value[0] === "missing") return invalidProjection();
    return value;
  }
  switch (node.kind)
  {
    case "missing": return ["missing"];
    case "null": return ["null"];
    case "string": if (typeof node.scalar === "string") return ["string", node.scalar]; break;
    case "bool": if (typeof node.scalar === "boolean") return ["bool", node.scalar]; break;
    case "int":
    case "long":
    case "double": if (typeof node.scalar === "string") return physicalNumber(node.kind, node.scalar); break;
    case "array":
      return ["array", childNodes.map((child, index) => child.path.at(-1) === index ? present(child) : invalidProjection())];
    case "object":
      return ["object", childNodes.map(child =>
      {
        const key = child.path.at(-1);
        return typeof key === "string" ? [key, present(child)] : invalidProjection();
      })];
  }
  return invalidProjection();
}

export function readContentProjection(result: unknown, fields: readonly ContentWriteKey[])
{
  const parsed = projectionSchema.safeParse(result);
  if (!parsed.success) return invalidProjection();
  const grouped = new Map<string, ProjectedField[]>();
  for (const node of parsed.data[0]!.physical.nodes)
  {
    const parent = JSON.stringify(node.path.slice(0, -1));
    const siblings = grouped.get(parent);
    if (siblings) siblings.push(node);
    else grouped.set(parent, [node]);
  }
  const roots = grouped.get("[]") ?? [];
  if (roots.length !== fields.length) return invalidProjection();
  return fields.map((key, index) =>
    roots[index]!.path[0] === key ? { key, value: buildValue(roots[index]!, grouped) } : invalidProjection());
}

export function mongoContentValue(value: PresentValue): MongoExpression
{
  switch (value[0])
  {
    case "null": return { $literal: null };
    case "string":
    case "bool": return { $literal: value[1] };
    case "int": return { $toInt: { $literal: value[1] } };
    case "long": return { $toLong: { $literal: value[1] } };
    case "double": return { $toDouble: { $literal: value[1] } };
    case "array": return value[1].map(mongoContentValue);
    case "object": return { $arrayToObject: [value[1].map(([key, item]) => ({
      k: { $literal: key }, v: mongoContentValue(item),
    }))] };
  }
}
