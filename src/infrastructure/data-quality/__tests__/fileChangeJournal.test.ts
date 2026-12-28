import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve, sep } from "node:path";
import { afterEach, expect, it } from "vitest";
import { approvedReview, reviewRecords } from "@/__tests__/fixtures/dataChangeSet";
import { memoryContentDatabase } from "@/__tests__/fixtures/contentDatabase";
import { contentHash, prepareDataChangeSet } from "@/domain/data-quality/dataChangeSet";
import { databaseTargetHash, fileChangeJournal } from "../fileChangeJournal";

const directories: string[] = [];
const target = databaseTargetHash("mongodb://user:synthetic-password@localhost:27017/test_db");
const backup = { createdAt: "2026-11-15T18:38:23.881Z", manifestHash: "a".repeat(64), collectionHashes: {} };
function setup()
{
  const root = mkdtempSync(join(tmpdir(), "cedrus-data-change-test-"));
  directories.push(root);
  const prepared = prepareDataChangeSet(approvedReview());
  return { root, prepared, directory: join(root, target, prepared.batchHash), journal: fileChangeJournal(root, target), memory: memoryContentDatabase() };
}
afterEach(() =>
{
  for (const directory of directories.splice(0))
  {
    const absolute = resolve(directory);
    if (!absolute.startsWith(resolve(tmpdir()) + sep) || !basename(absolute).startsWith("cedrus-data-change-test-")) throw new Error("Invalid test cleanup target.");
    rmSync(absolute, { recursive: true, force: true });
  }
});

it("binds journals to a credential-free database identity", () =>
{
  expect(target).toBe(databaseTargetHash("mongodb://other:changed-password@LOCALHOST:27017/test_db?authSource=admin"));
  expect(target).not.toBe(databaseTargetHash("mongodb://localhost:27017/another_db"));
  expect(() => databaseTargetHash("not-a-connection")).toThrow();
});

it("flushes before/after evidence, tracks retries and guarded rollback, and blocks reapplication", async () =>
{
  const { journal, prepared, memory, directory } = setup();
  const checkBeforeWrite: typeof memory.database = { transaction: work => memory.database.transaction(store => work({
    ...store,
    async write(collection, id, fields)
    {
      const evidence = JSON.parse(readFileSync(join(directory, "physical.json"), "utf8"));
      expect(evidence.value.rows[0].before).toEqual([{ key: "description", value: ["string", "Original 0"] }]);
      expect(evidence.value.rows[0].after).toEqual([{ key: "description", value: ["string", "Corrected 0"] }]);
      await store.write(collection, id, fields);
    },
  })) };
  expect((await journal.run(prepared, checkBeforeWrite, "apply", backup)).status).toBe("applied");
  const intent = JSON.parse(readFileSync(join(directory, "intent.json"), "utf8"));
  expect(intent.batch.rows[0].before.description).toBe("Original 0");
  expect(intent.after[0].description).toBe("Corrected 0");
  expect((await journal.run(prepared, memory.database, "apply", backup)).status).toBe("already_applied");
  expect(memory.writes).toHaveLength(2);
  expect((await journal.run(prepared, memory.database, "rollback", backup)).status).toBe("rolled_back");
  expect((await journal.run(prepared, memory.database, "rollback", backup)).status).toBe("already_rolled_back");
  await expect(journal.run(prepared, memory.database, "apply", backup)).rejects.toThrow("rolled back");
  expect(memory.writes).toHaveLength(4);
  expect(existsSync(join(directory, "operation.lock"))).toBe(false);
});

it("recovers a committed batch whose receipt could not be saved without writing twice", async () =>
{
  const { journal, prepared, memory, directory } = setup();
  const failingReceiptDatabase = { transaction: async <T,>(work: Parameters<typeof memory.database.transaction<T>>[0]) =>
  {
    const result = await memory.database.transaction(work);
    mkdirSync(join(directory, "state.json"));
    return result;
  } };
  await expect(journal.run(prepared, failingReceiptDatabase, "apply", backup)).rejects.toThrow();
  expect(memory.writes).toHaveLength(2);
  rmdirSync(join(directory, "state.json"));
  expect((await journal.run(prepared, memory.database, "apply", backup)).status).toBe("already_applied");
  expect(memory.writes).toHaveLength(2);
});

it("blocks an apply retry after commit and state replacement failure if all rows drift back", async () =>
{
  const { journal, prepared, memory, directory } = setup();
  const failingStateDatabase = { transaction: async <T,>(work: Parameters<typeof memory.database.transaction<T>>[0]) =>
  {
    const result = await memory.database.transaction(work);
    mkdirSync(join(directory, "state.json"));
    return result;
  } };
  await expect(journal.run(prepared, failingStateDatabase, "apply", backup)).rejects.toThrow();
  rmdirSync(join(directory, "state.json"));
  for (const record of reviewRecords()) memory.records.set("Maneuver/" + record.id, record);
  await expect(journal.run(prepared, memory.database, "apply", backup)).rejects.toThrow("completed operation");
  expect(memory.writes).toHaveLength(2);
});

it("honors a completed rollback proof when state still records apply", async () =>
{
  const { journal, prepared, memory, directory } = setup();
  await journal.run(prepared, memory.database, "apply", backup);
  const statePath = join(directory, "state.json");
  const appliedState = readFileSync(statePath);
  const failingStateDatabase = { transaction: async <T,>(work: Parameters<typeof memory.database.transaction<T>>[0]) =>
  {
    const result = await memory.database.transaction(work);
    rmSync(statePath);
    mkdirSync(statePath);
    return result;
  } };
  await expect(journal.run(prepared, failingStateDatabase, "rollback", backup)).rejects.toThrow();
  rmdirSync(statePath);
  writeFileSync(statePath, appliedState);
  await expect(journal.run(prepared, memory.database, "apply", backup)).rejects.toThrow("rolled back");
  expect(memory.transactions).toBe(2);
  expect((await journal.run(prepared, memory.database, "rollback", backup)).status).toBe("already_rolled_back");
  expect(memory.writes).toHaveLength(4);
});

it("rejects completion evidence whose rows differ before opening a transaction", async () =>
{
  const { journal, prepared, memory, directory } = setup();
  await journal.run(prepared, memory.database, "apply", backup);
  const completed = readdirSync(directory).find(file => file.endsWith("-completed.json"));
  expect(completed).toBeDefined();
  const path = join(directory, completed!);
  const receipt = JSON.parse(readFileSync(path, "utf8"));
  receipt.rows[0].afterHash = "0".repeat(64);
  writeFileSync(path, JSON.stringify(receipt));
  await expect(journal.run(prepared, memory.database, "apply", backup)).rejects.toThrow("completion proof");
  expect(memory.transactions).toBe(1);
});

it("checks target identity and rejects historical receipts without physical proof", async () =>
{
  const { journal, prepared, memory, directory } = setup();
  await journal.run(prepared, memory.database, "apply", backup);
  const completed = readdirSync(directory).find(file => file.endsWith("-completed.json"));
  expect(completed).toBeDefined();
  const path = join(directory, completed!);
  const receipt = JSON.parse(readFileSync(path, "utf8"));
  expect(receipt.targetHash).toBe(target);
  expect(receipt.batchHash).toBe(prepared.batchHash);
  writeFileSync(path, JSON.stringify({ ...receipt, targetHash: "0".repeat(64) }));
  await expect(journal.run(prepared, memory.database, "apply", backup)).rejects.toThrow("completion proof");
  expect(memory.transactions).toBe(1);

  delete receipt.targetHash;
  delete receipt.batchHash;
  delete receipt.physicalHash;
  rmSync(join(directory, "physical.json"));
  writeFileSync(path, JSON.stringify(receipt));
  await expect(journal.run(prepared, memory.database, "apply", backup)).rejects.toThrow("completion proof");
  await expect(journal.run(prepared, memory.database, "rollback", backup)).rejects.toThrow("completion proof");
  expect(memory.transactions).toBe(1);
  expect(memory.writes).toHaveLength(2);
});

it.each(["corrupt", "missing", "rebuilt", "missing intent"])("refuses %s journal evidence before opening another transaction", async problem =>
{
  const { journal, prepared, memory, directory } = setup();
  await journal.run(prepared, memory.database, "apply", backup);
  const path = join(directory, "physical.json");
  if (problem === "corrupt") writeFileSync(path, "{");
  if (problem === "missing") rmSync(path);
  if (problem === "missing intent") rmSync(join(directory, "intent.json"));
  if (problem === "rebuilt")
  {
    const evidence = JSON.parse(readFileSync(path, "utf8"));
    evidence.value.rows[0].before = [];
    writeFileSync(path, JSON.stringify({ ...evidence, physicalHash: contentHash(evidence.value) }));
  }
  await expect(journal.run(prepared, memory.database, "apply", backup)).rejects.toThrow(/evidence|proof/i);
  expect(memory.transactions).toBe(1);
});

it("verifies the committed result when only a staged completion file survives", async () =>
{
  const { journal, prepared, memory, directory } = setup();
  const lostConfirmation: typeof memory.database = { async transaction(work)
  {
    await memory.database.transaction(work);
    throw new Error("Confirmation interrupted");
  } };
  await expect(journal.run(prepared, lostConfirmation, "apply", backup)).rejects.toThrow("Confirmation interrupted");
  const failed = readdirSync(directory).find(file => file.endsWith("-failed.json"))!;
  rmSync(join(directory, failed));
  writeFileSync(join(directory, failed.replace("-failed.json", "-completed.json.interrupted.tmp")), "{");
  await expect(journal.run(prepared, memory.database, "rollback", backup)).rejects.toThrow("uncertain operation");
  expect((await journal.run(prepared, memory.database, "apply", backup)).status).toBe("already_applied");
  expect(memory.writes).toHaveLength(2);
});

it("rejects a damaged start event before verifying a completion", async () =>
{
  const { journal, prepared, memory, directory } = setup();
  await journal.run(prepared, memory.database, "apply", backup);
  const start = readdirSync(directory).find(file => file.endsWith("-started.json"))!;
  writeFileSync(join(directory, start), JSON.stringify({ direction: "apply" }));
  await expect(journal.run(prepared, memory.database, "apply", backup)).rejects.toThrow("start event is invalid");
  expect(memory.transactions).toBe(1);
});

it("requires a successful apply receipt even after a known conflict", async () =>
{
  const { journal, prepared, memory } = setup();
  memory.records.values().next().value!.description = "Concurrent edit";
  await expect(journal.run(prepared, memory.database, "apply", backup)).rejects.toThrow("Stale");
  await expect(journal.run(prepared, memory.database, "rollback", backup)).rejects.toThrow("completed apply receipt");
  expect(memory.transactions).toBe(1);
});

it("verifies an uncertain prior attempt without retrying its writes", async () =>
{
  const { journal, prepared, memory } = setup();
  memory.failWrite(2);
  await expect(journal.run(prepared, memory.database, "apply", backup)).rejects.toThrow("Synthetic failure");
  memory.failWrite(0);
  await expect(journal.run(prepared, memory.database, "apply", backup)).rejects.toThrow("completed operation");
  expect(memory.writes).toHaveLength(0);
});

it("blocks rollback without its intent, tampered evidence and an abandoned/concurrent lock", async () =>
{
  const { journal, prepared, memory, directory } = setup();
  await expect(journal.run(prepared, memory.database, "rollback", backup)).rejects.toThrow("original apply journal");
  expect(memory.transactions).toBe(0);
  writeFileSync(join(directory, "operation.lock"), "prior operation");
  await expect(journal.run(prepared, memory.database, "apply", backup)).rejects.toThrow("locked");
  rmSync(join(directory, "operation.lock"));
  writeFileSync(join(directory, "intent.json"), "{}");
  await expect(journal.run(prepared, memory.database, "apply", backup)).rejects.toThrow("does not match");
  expect(memory.transactions).toBe(0);
});

it("preserves intent and records a failed atomic attempt without advancing completion state", async () =>
{
  const { journal, prepared, memory, directory } = setup();
  memory.failWrite(2);
  await expect(journal.run(prepared, memory.database, "apply", backup)).rejects.toThrow("Synthetic failure");
  expect(memory.writes).toEqual([]);
  expect(existsSync(join(directory, "intent.json"))).toBe(true);
  expect(existsSync(join(directory, "state.json"))).toBe(false);
  expect(readdirSync(directory).some(file => file.endsWith("-failed.json"))).toBe(true);
});
