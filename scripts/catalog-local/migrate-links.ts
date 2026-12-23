import { parseArgs } from "node:util";
import { readFileSync } from "node:fs";
import { databaseTargetHash } from "@/infrastructure/data-quality/fileChangeJournal";
import { dataChangeFailure } from "@/infrastructure/data-quality/runDataChangeCommand";
import { migrateMembership, planMembership, requireMembershipApproval } from "./membership";
import { linkTransaction } from "./membershipPrisma";

async function run()
{
  const { values } = parseArgs({ options: {
    source: { type: "string" }, history: { type: "string", multiple: true },
    approval: { type: "string" }, journal: { type: "string" }, backup: { type: "string" },
    apply: { type: "boolean" }, rollback: { type: "boolean" },
  } });
  const { source, history, approval, journal, backup, apply, rollback } = values;
  if (!source || !history?.length || (apply && rollback)) throw new Error("Invalid link plan options.");
  const plan = planMembership(source, history);
  const connection = process.env.DATABASE_CONNECTION_STRING;
  const targetHash = connection ? databaseTargetHash(connection) : undefined;
  const identity = { planHash: plan.batchHash, targetHash, rows: plan.rows.length,
    before: plan.batch.before, after: plan.batch.after };
  if (!apply && !rollback)
  {
    if (approval || journal || backup) throw new Error("Unexpected options for a plan.");
    return { mode: "offline", ...identity };
  }
  if (!targetHash || !approval || !journal || !backup) throw new Error("Missing required membership evidence.");
  const direction = apply ? "apply" : "rollback";
  const review = requireMembershipApproval(JSON.parse(readFileSync(approval, "utf8")), plan, targetHash, direction);
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient({ datasourceUrl: connection });
  try
  {
    const result = await migrateMembership({
      plan, transaction: linkTransaction(prisma), approval: review, targetHash, direction, backup, journal,
    });
    return { ...identity, status: result.status };
  }
  finally { await prisma.$disconnect(); }
}

run().then(result => console.log(JSON.stringify(result, null, 2))).catch(error => {
  console.error(JSON.stringify(dataChangeFailure(error)));
  process.exitCode = 1;
});
