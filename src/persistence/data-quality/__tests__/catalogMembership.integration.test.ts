import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { expect, it } from "vitest";
import { contentHash } from "@/domain/data-quality/dataChangeSet";
import { databaseTargetHash, runJournaledChange } from "@/infrastructure/data-quality/fileChangeJournal";
import { executeMembership, graphHash, linkModels, type LinkData } from "../../../../scripts/catalog-local/membership";
import { linkTransaction } from "../../../../scripts/catalog-local/membershipPrisma";
import { project } from "../../../../scripts/catalog-local/rehearse";

const address = process.env.DATA_CHANGE_TEST_DATABASE_URL;

it.skipIf(!address)("preserves absent, null and empty reverse lists on MongoDB across retries and reversal", async () => {
  const url = new URL(address!);
  if (url.protocol !== "mongodb:" || !["localhost", "127.0.0.1"].includes(url.hostname) ||
      !/^\/cedrus_data_change_test_[a-f0-9]{32}$/u.test(url.pathname))
    throw new Error("Expected an isolated loopback integration database.");
  // Keep the entire relationship graph independent of concurrent content fixtures.
  url.pathname = "/cedrus_data_change_test_" + randomUUID().replaceAll("-", "");
  const prisma = new PrismaClient({ datasourceUrl: url.href });
  const directory = mkdtempSync(join(tmpdir(), "cedrus-link-journal-"));
  const data: LinkData = new Map(linkModels.map(key => [key, []]));
  const perks = ["missing", "null", "empty"].map(name => ({
    id: randomUUID(), name, grade: 1, description: "Test", characterIds: [],
  }));
  data.set("Perk", perks);
  const after = structuredClone(data);
  const rows = project(after, perks.map(({ id }) => ({ model: "Perk", id, patch: { characterIds: ["card"] } })));
  const source = { createdAt: new Date().toISOString(), manifestHash: "a".repeat(64), collectionHashes: {} };
  const batch = { format: "catalog-links-1", source, before: graphHash(data), after: graphHash(after), changes: rows };
  const plan = { batch, batchHash: contentHash(batch), rows };
  const targetHash = databaseTargetHash(url.href);
  const fixture = { decision: "approved" as const, reviewer: "fixture", evidence: "synthetic" };
  const run = (direction: "apply" | "rollback", planHash = plan.batchHash) => runJournaledChange(
    directory, targetHash, plan, direction,
    { ...source, decision: { targetHash, planHash, direction, content: fixture, application: fixture } },
    (completed, journal) => executeMembership(plan, linkTransaction(prisma), direction, journal, completed),
  );
  const read = () => prisma.perk.findRaw({ options: { sort: { name: 1 } } });
  try
  {
    const documents = perks.map(({ id, name, grade, description }) => ({
      _id: id, name, grade, description, price: 1, tags: [], replaces: [],
      ...name === "missing" ? {} : { characterIds: name === "null" ? null : [] },
    }));
    expect(await prisma.$runCommandRaw({ insert: "perks", documents })).toMatchObject({ n: 3 });
    const original = await read();
    await expect(run("apply", "b".repeat(64))).rejects.toThrow(/decision/);
    expect((await run("apply")).status).toBe("applied");
    expect((await run("apply")).status).toBe("already_applied");
    expect((await run("rollback")).status).toBe("rolled_back");
    expect((await run("rollback")).status).toBe("already_rolled_back");
    expect(await read()).toEqual(original);
    await prisma.perk.update({ where: { id: perks[0].id }, data: { characterIds: [] } });
    await expect(run("rollback")).rejects.toThrow(/presence/);
  }
  finally
  {
    await prisma.$disconnect();
    rmSync(directory, { recursive: true, force: true });
  }
});
