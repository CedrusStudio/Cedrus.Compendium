import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import { DataChangeBlockedError } from "@/domain/data-quality/dataChangeSet";
import { checkMembershipChange, type MembershipChange } from "./drafts";
import { linkModels, type LinkData, type LinkShape, type LinkTransaction } from "./membership";

async function readGraph(tx: Prisma.TransactionClient): Promise<LinkData>
{
  const catalog = { id: true, name: true, grade: true, description: true, characterIds: true } as const;
  const named = { id: true, name: true, characterIds: true } as const;
  return new Map<string, Record<string, unknown>[]>([
    ["Character", await tx.character.findMany({ select: {
      id: true, name: true, perksIds: true, maneuversIds: true, stancesIds: true, statesIds: true,
      spellsIds: true, weaponsIds: true, powerSpecificationsIds: true, powers: true,
    } })],
    ["Maneuver", await tx.maneuver.findMany({ select: catalog })],
    ["Stance", await tx.stance.findMany({ select: catalog })],
    ["State", await tx.state.findMany({ select: catalog })],
    ["Perk", await tx.perk.findMany({ select: catalog })],
    ["Spell", await tx.spell.findMany({ select: catalog })],
    ["Weapon", await tx.weapon.findMany({ select: named })],
    ["PowerSpecification", await tx.powerSpecification.findMany({ select: named })],
  ]);
}

const rawLinks = z.array(z.object({ _id: z.string() }).catchall(z.array(z.string()).nullable()));

async function readFields(tx: Prisma.TransactionClient, rows: MembershipChange[]): Promise<LinkShape[]>
{
  const shapes: LinkShape[] = [];
  for (const model of linkModels)
  {
    const group = [...rows.entries()].filter(([, row]) => row.model === model);
    if (!group.length) continue;
    const delegate = model.charAt(0).toLowerCase() + model.slice(1) as Uncapitalize<typeof model>;
    const projection = Object.fromEntries(group.flatMap(([, row]) => Object.keys(row.before).map(key => [key, 1])));
    const records = rawLinks.parse(await tx[delegate].findRaw({
      filter: { _id: { $in: group.map(([, row]) => row.id) } }, options: { projection },
    }));
    const byId = new Map(records.map(row => [row._id, row]));
    for (const [index, row] of group)
    {
      const record = byId.get(row.id);
      if (!record) throw new DataChangeBlockedError(["Assignment record missing."]);
      shapes[index] = Object.fromEntries(Object.keys(row.before).map(key =>
        [key, !Object.hasOwn(record, key) ? "missing" : record[key] === null ? "null" : "array"]));
    }
  }
  return shapes;
}

async function update(tx: Prisma.TransactionClient, change: MembershipChange, restoreOriginal: boolean, original: LinkShape)
{
  checkMembershipChange(change);
  const { model, id, before, after } = change;
  const owner = Prisma.dmmf.datamodel.models.find(item => item.name === model);
  if (!owner) throw new Error("Unrecognized assignment owner.");
  const $set: Record<string, string[] | null> = {};
  const $unset: Record<string, 1> = {};
  for (const [field, ids] of Object.entries(restoreOriginal ? before : after))
  {
    if (restoreOriginal && original[field] === "missing") $unset[field] = 1;
    else $set[field] = restoreOriginal && original[field] === "null" ? null : ids as string[];
  }
  // The graph and actual array presence were checked in this same transaction.
  const result = await tx.$runCommandRaw({
    update: owner.dbName ?? owner.name, updates: [{ q: { _id: id }, u: { $set, $unset } }],
  });
  if (result.ok !== 1 || result.n !== 1 || result.nModified !== 1 || result.writeErrors || result.writeConcernError)
    throw new DataChangeBlockedError(["Assignment update failed."]);
}

export function linkTransaction(prisma: PrismaClient): LinkTransaction
{
  return work => prisma.$transaction(tx => work({
    read: () => readGraph(tx), readFields: rows => readFields(tx, rows),
    update: (change, restoreOriginal, original) => update(tx, change, restoreOriginal, original),
  }), { timeout: 45_000 });
}
