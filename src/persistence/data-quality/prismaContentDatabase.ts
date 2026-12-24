import type { Prisma, PrismaClient } from "@prisma/client";
import { DataChangeInputError, isDescriptionOnlyPatch } from "@/domain/data-quality/dataChangeSet";
import type { ContentDatabase, ContentStore } from "@/application/data-quality/dataChangeService";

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
        async write(collection, id, patch)
        {
          if ("castTime" in patch && collection !== "Maneuver") throw new DataChangeInputError("Only maneuvers have reviewed action corrections.");
          if (collection === "Perk")
          {
            if (!isDescriptionOnlyPatch(patch)) throw new DataChangeInputError("Perk writes require a description-only patch.");
            await tx.perk.update({ where: { id }, data: { description: patch.description } });
            return;
          }
          // MongoDB accepts literal JSON null; SQL's Prisma.DbNull is invalid here.
          // Keep omitted effects and [] distinct from an explicit null restore.
          if (collection === "Maneuver") { await tx.maneuver.update({ where: { id }, data: patch }); return; }
          const data: Prisma.StanceUpdateInput = patch;
          if (collection === "Stance") { await tx.stance.update({ where: { id }, data }); return; }
          await tx.state.update({ where: { id }, data });
        },
      };
      return work(store);
    }, { timeout: 10_000 }),
  };
}
