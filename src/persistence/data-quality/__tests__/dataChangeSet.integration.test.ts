import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const testUrl = vi.hoisted(() =>
{
  const value = process.env.DATA_CHANGE_TEST_DATABASE_URL;
  if (value)
  {
    const url = new URL(value);
    if (!["localhost", "127.0.0.1"].includes(url.hostname) || !url.pathname.startsWith("/cedrus_data_change_test")) throw new Error("Use a dedicated local cedrus_data_change_test database.");
    process.env.DATABASE_CONNECTION_STRING = value;
  }
  return value;
});

import { restoredRanks } from "@/domain/combat-lab/engine/restoredManeuvers";
import { duelRulePatch } from "@/domain/data-quality/duelRuleChange";
import prisma from "@/lib/prisma";
import { prismaContentDatabase } from "../prismaContentDatabase";
import { approvedReview, syntheticTimingReview, timingFixture } from "@/__tests__/fixtures/dataChangeSet";
import { memoryPhysicalJournal } from "@/__tests__/fixtures/contentDatabase";
import { prepareDataChangeSet } from "@/domain/data-quality/dataChangeSet";
import { executeDataChangeSet, type ContentDatabase } from "@/application/data-quality/dataChangeService";
import { databaseTargetHash, fileChangeJournal } from "@/infrastructure/data-quality/fileChangeJournal";

describe.skipIf(!testUrl)("data changes against a real local MongoDB replica set", () =>
{
  const ids: string[] = [];
  beforeAll(async () => { await prisma.$connect(); });
  afterAll(async () => { await prisma.maneuver.deleteMany({ where: { id: { in: ids } } }); await prisma.$disconnect(); });
  async function fixture()
  {
    const records = [];
    for (let index = 0; index < 2; index++)
    {
      const id = "0" + randomUUID().replaceAll("-", "").slice(0, 25).toUpperCase(); ids.push(id);
      records.push(await prisma.maneuver.create({ data: { id, name: `data-change-test-${id}`, grade: 1, description: `Original ${index}`, price: 1, tags: [], characterIds: [], castTime: "Standardowa", cooldown: 0 } }));
    }
    return { records, prepared: prepareDataChangeSet(approvedReview(records)), database: prismaContentDatabase(prisma) };
  }

  it("recovers a committed review and restores missing and explicit BSON null fields", async () =>
  {
    const { records, prepared, database } = await fixture();
    const id = records[0]!.id;
    await prisma.$runCommandRaw({ update: "maneuvers", updates: [{
      q: { _id: id }, u: { $unset: { effects: "", unsupportedReason: "", characterIds: "" }, $set: { simulatable: null } },
    }] });
    const batch = prepared.batch;
    batch.rows[0]!.changeKind = "mapping";
    batch.rows[0]!.proposed = { effects: [{ type: "stat", mode: "self", duration: 1, resistance: 2 }], simulatable: true, unsupportedReason: null };
    batch.rows[0]!.verification.checks.push({ name: "synthetic engine", kind: "engine", result: "PASS", evidence: "test fixture" });
    const mapping = prepareDataChangeSet(batch);
    const databaseUrl = process.env.DATA_CHANGE_TEST_DATABASE_URL!;
    const directory = mkdtempSync(join(tmpdir(), "cedrus-mongo-journal-"));
    const journal = fileChangeJournal(directory, databaseTargetHash(databaseUrl));
    const backup = { createdAt: batch.source.exportCreatedAt, manifestHash: "a".repeat(64), collectionHashes: {} };
    const lostConfirmation: ContentDatabase = { async transaction(work)
    {
      await database.transaction(work);
      throw new Error("Synthetic lost transaction confirmation");
    } };
    const readOnlyRecovery: ContentDatabase = { transaction: work => database.transaction(store => work({
      ...store,
      async write() { throw new Error("Recovery must not write a committed review again"); },
    })) };
    const rawEffectState = () => prisma.maneuver.aggregateRaw({ pipeline: [
      { $match: { _id: id } },
      { $project: { _id: 0, effects: { $type: "$effects" }, simulatable: { $type: "$simulatable" },
        reason: { $type: "$unsupportedReason" }, characterIds: { $type: "$characterIds" } } },
    ] });

    try
    {
      await expect(journal.run(mapping, lostConfirmation, "apply", backup)).rejects.toThrow("Synthetic lost transaction confirmation");
      expect(await rawEffectState()).toEqual([{ effects: "array", simulatable: "bool", reason: "missing", characterIds: "missing" }]);
      expect((await journal.run(mapping, readOnlyRecovery, "apply", backup)).status).toBe("already_applied");
      expect((await journal.run(mapping, database, "rollback", backup)).status).toBe("rolled_back");
      expect(await rawEffectState()).toEqual([{ effects: "missing", simulatable: "null", reason: "missing", characterIds: "missing" }]);
      expect(await prisma.maneuver.findUnique({ where: { id } })).toEqual(records[0]);
      expect(await prisma.maneuver.findUnique({ where: { id: records[1]!.id } })).toEqual(records[1]);
    }
    finally { rmSync(directory, { recursive: true, force: true }); }
  });

  it("changes action and description together, then restores the original context", async () =>
  {
    const record = await prisma.maneuver.create({ data: timingFixture });
    ids.push(record.id);
    const prepared = prepareDataChangeSet(syntheticTimingReview(record));
    const database = prismaContentDatabase(prisma);
    const journal = memoryPhysicalJournal();
    const read = () => prisma.maneuver.findUnique({ where: { id: record.id } });
    expect((await executeDataChangeSet(prepared, database, "apply", journal)).status).toBe("applied");
    expect(await read()).toEqual({ ...record, ...prepared.rows[0]!.patch });
    expect((await executeDataChangeSet(prepared, database, "apply", journal)).status).toBe("already_applied");
    expect((await executeDataChangeSet(prepared, database, "rollback", journal)).status).toBe("rolled_back");
    expect(await read()).toEqual(record);
  });

  it("preserves nested BSON numeric types and key order, and rejects presence-only drift", async () =>
  {
    const { records, database } = await fixture();
    const id = records[0]!.id;
    await prisma.$runCommandRaw({ update: "maneuvers", updates: [{
      q: { _id: id },
      u: [{ $set: {
        effects: [{ z: { $toLong: "1" }, a: { $toDouble: "1.1234567890123457" }, m: { $toInt: "1" }, d: { $toDouble: "-0.0" } }],
        simulatable: false, unsupportedReason: "Legacy effect",
      } }],
    }] });
    const record = await prisma.maneuver.findUniqueOrThrow({ where: { id } });
    const batch = approvedReview([record]);
    batch.rows[0]!.changeKind = "mapping";
    batch.rows[0]!.proposed = { effects: [{ type: "stat", mode: "self", duration: 1, resistance: 2 }], simulatable: true, unsupportedReason: null };
    batch.rows[0]!.verification.checks.push({ name: "synthetic engine", kind: "engine", result: "PASS", evidence: "test fixture" });
    const prepared = prepareDataChangeSet(batch);
    const journal = memoryPhysicalJournal();
    const readPhysical = () => prisma.maneuver.aggregateRaw({ pipeline: [
      { $match: { _id: id } },
      { $project: {
        _id: 0,
        keys: { $map: { input: { $objectToArray: { $arrayElemAt: ["$effects", 0] } }, as: "entry", in: {
          key: "$$entry.k", type: { $type: "$$entry.v" }, text: { $toString: "$$entry.v" },
        } } },
        rootKeys: { $map: { input: { $objectToArray: "$$ROOT" }, as: "entry", in: "$$entry.k" } },
      } },
    ] });
    const original = await readPhysical();
    expect(await executeDataChangeSet(prepared, database, "apply", journal)).toMatchObject({ status: "applied" });
    expect(await executeDataChangeSet(prepared, database, "rollback", journal)).toMatchObject({ status: "rolled_back" });
    expect(await readPhysical()).toEqual(original);
    expect(await executeDataChangeSet(prepared, database, "apply", journal)).toMatchObject({ status: "applied" });
    await prisma.$runCommandRaw({ update: "maneuvers", updates: [{ q: { _id: id }, u: { $unset: { unsupportedReason: "" } } }] });
    await expect(executeDataChangeSet(prepared, database, "rollback", journal)).rejects.toThrow("presence");
  });

  it("stores the dedicated M2 rule without the old stat and restores the entire legacy record", async () =>
  {
    const rank = restoredRanks.find(item => item.rule === "vampireBarrier")!;
    const record = await prisma.maneuver.create({ data: {
      name: rank.name, grade: 1, price: 6, tags: [...rank.tags], description: rank.original, characterIds: [],
      replaces: [], castTime: rank.castTime, cooldown: rank.cooldown, effects: [{ ...rank.legacyEffect }], simulatable: true,
    } });
    ids.push(record.id);
    const batch = approvedReview([record]);
    const row = batch.rows[0]!;
    row.changeKind = "duel-rule";
    row.proposed = duelRulePatch(rank.rule);
    row.verification.checks.push({ name: "synthetic engine", kind: "engine", result: "PASS", evidence: "test fixture" });
    const prepared = prepareDataChangeSet(batch);
    const database = prismaContentDatabase(prisma);
    const directory = mkdtempSync(join(tmpdir(), "cedrus-m2-journal-"));
    const journal = fileChangeJournal(directory, databaseTargetHash(process.env.DATA_CHANGE_TEST_DATABASE_URL!));
    const backup = { createdAt: batch.source.exportCreatedAt, manifestHash: "a".repeat(64), collectionHashes: {} };
    const read = () => prisma.maneuver.findUnique({ where: { id: record.id } });
    try
    {
      expect((await journal.run(prepared, database, "apply", backup)).status).toBe("applied");
      expect(await read()).toEqual({ ...record, ...row.proposed });
      expect((await journal.run(prepared, database, "apply", backup)).status).toBe("already_applied");
      expect((await journal.run(prepared, database, "rollback", backup)).status).toBe("rolled_back");
      expect(await read()).toEqual(record);
    }
    finally { rmSync(directory, { recursive: true, force: true }); }
  });

  it("rolls back the first write when a later row fails", async () =>
  {
    const { records, prepared, database } = await fixture();
    const failing: ContentDatabase = { transaction: work => database.transaction(store => work({ ...store, write: async (collection, id, patch) =>
    {
      if (id === records[1]!.id) throw new Error("Synthetic later failure");
      await store.write(collection, id, patch);
    } })) };
    await expect(executeDataChangeSet(prepared, failing, "apply", memoryPhysicalJournal())).rejects.toThrow("Synthetic later failure");
    expect(await prisma.maneuver.findUnique({ where: { id: records[0]!.id } })).toEqual(records[0]);
  });

  it("aborts a write after an external edit between transaction read and write", async () =>
  {
    const { records, prepared, database } = await fixture();
    let edited = false;
    const racing: ContentDatabase = { transaction: work => database.transaction(store => work({ ...store, write: async (collection, id, patch) =>
    {
      if (!edited)
      {
        edited = true;
        await prisma.maneuver.update({ where: { id }, data: { description: "Concurrent owner edit" } });
      }
      await store.write(collection, id, patch);
    } })) };
    await expect(executeDataChangeSet(prepared, racing, "apply", memoryPhysicalJournal())).rejects.toMatchObject({ code: "P2034" });
    expect((await prisma.maneuver.findUniqueOrThrow({ where: { id: records[0]!.id } })).description).toBe("Concurrent owner edit");
    expect(await prisma.maneuver.findUnique({ where: { id: records[1]!.id } })).toEqual(records[1]);
  });
});
