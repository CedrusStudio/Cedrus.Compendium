import type { Prisma, PrismaClient } from "@prisma/client";
import { z } from "zod";
import { DataChangeBlockedError, DataChangeInputError, type ContentCollection } from "@/domain/data-quality/dataChangeSet";
import type { ContentDatabase, ContentStore } from "@/application/data-quality/dataChangeService";
import type { ContentWriteKey } from "@/application/data-quality/physicalContent";
import { mongoContentValue, projectContentFields, readContentProjection } from "./mongoContentFields";

const mongoModels = {
  Maneuver: ["maneuver", "maneuvers"], Stance: ["stance", "stances"], State: ["state", "states"], Perk: ["perk", "perks"],
} as const;
const updateResult = z.object({ ok: z.literal(1), n: z.literal(1), writeErrors: z.array(z.unknown()).optional(), writeConcernError: z.unknown().optional() });

function requireWriteFields(collection: ContentCollection, fields: readonly ContentWriteKey[])
{
  if (collection === "Perk" && (fields.length !== 1 || fields[0] !== "description"))
    throw new DataChangeInputError("Perk writes require a description-only patch.");
  if (collection !== "Maneuver" && fields.some(key => key === "castTime" || key === "cooldown"))
    throw new DataChangeInputError("Only maneuvers have reviewed timing fields.");
}

/** Prisma 6 MongoDB interactive transactions guard the reads and writes together.
 * Never retry a write conflict internally: the operator must see a fresh plan.
 */
export function prismaContentDatabase(prisma: PrismaClient): ContentDatabase
{
  return {
    transaction: work => prisma.$transaction(async tx =>
    {
      const store: ContentStore = {
        async read(collection, id)
        {
          if (collection === "Maneuver") return tx.maneuver.findUnique({ where: { id } });
          if (collection === "Stance") return tx.stance.findUnique({ where: { id } });
          if (collection === "Perk") return tx.perk.findUnique({ where: { id } });
          return tx.state.findUnique({ where: { id } });
        },
        async readFields(collection, id, fields)
        {
          requireWriteFields(collection, fields);
          const [delegate] = mongoModels[collection];
          const projection = await tx[delegate].aggregateRaw({ pipeline: [{ $match: { _id: id } }, projectContentFields(fields)] });
          return readContentProjection(projection, fields);
        },
        async write(collection, id, fields)
        {
          requireWriteFields(collection, fields.map(field => field.key));
          const set: Prisma.InputJsonObject = Object.fromEntries(fields.flatMap(({ key, value }) =>
            value[0] === "missing" ? [] : [[key, mongoContentValue(value)]],
          ));
          const unset = fields.filter(({ value }) => value[0] === "missing").map(({ key }) => key);
          const update: Prisma.InputJsonObject[] = [];
          if (Object.keys(set).length > 0) update.push({ $set: set });
          if (unset.length > 0) update.push({ $unset: unset });
          if (update.length === 0) return;
          const [, name] = mongoModels[collection];
          const result = updateResult.safeParse(await tx.$runCommandRaw({
            update: name, updates: [{ q: { _id: id }, u: update, multi: false, upsert: false }],
          }));
          if (!result.success || result.data.writeErrors?.length || result.data.writeConcernError !== undefined)
          {
            throw new DataChangeBlockedError(["MongoDB did not confirm the guarded content update."]);
          }
        },
      };
      return work(store);
    }, { timeout: 10_000 }),
  };
}
