import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Prisma } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { inspect } from "../../../scripts/catalog-local/rehearse";
import { sourceDrift, verifySource } from "../../../scripts/catalog-review/verifySource";

let root: string;
const originalDate = "2024-01-01T00:00:00.000Z";
const later = "2024-01-02T00:00:00.000Z";
const revision = "a".repeat(40);

function write(directory: string, model: string, value: unknown)
{
  const bytes = JSON.stringify(value);
  writeFileSync(join(directory, model + ".json"), bytes);
  return createHash("sha256").update(bytes).digest("hex");
}

function snapshot(name: string, createdAt: string)
{
  const directory = join(root, name);
  mkdirSync(directory, { recursive: true });
  const collections = Prisma.dmmf.datamodel.models.map(({ name: model }) => {
    const rows = model === "Character" ? [{ id: "x", apiKeys: ["private"], perks: [1, 2] }, { id: "y" }] : [];
    write(directory, model, rows);
    return { model, count: rows.length };
  });
  write(directory, "_manifest", { createdAt, totalDocuments: 2, collections });
  return directory;
}

function example(time = later)
{
  const source = snapshot("source", originalDate);
  const fresh = snapshot("fresh", time);
  const catalog = join(root, "catalog");
  mkdirSync(catalog);
  const catalogHash = write(catalog, "complete", {
    original: inspect(source).hashes, engineRevision: revision, source: { exportCreatedAt: originalDate },
  });
  const pin = write(root, "complete", {
    code: { revision, dirty: false }, evidence: { catalogHash },
    approval: "pending", databaseWrites: 0, rollbackChecked: true,
  });
  return { source, fresh, pin, verify: () => verifySource(root, pin, source, fresh) };
}

beforeEach(() => { root = mkdtempSync(join(tmpdir(), "catalog-preflight-")); });
afterEach(() => rmSync(root, { force: true, recursive: true }));

describe("file-only catalog preflight", () => {
  it("accepts collection and object reordering without granting authority or inferring the database", () => {
    const { fresh, verify } = example();
    write(fresh, "Character", [{ id: "y" }, { perks: [1, 2], apiKeys: ["private"], id: "x" }]);
    expect(verify()).toMatchObject({
      matchesSource: true, drift: [], authorized: false, targetVerified: false, databaseWrites: 0, records: 2,
    });
  });

  it.each([["other", [1, 2]], ["private", [2, 1]]] as const)("detects access and array drift without exposing values", (key, perks) => {
    const { fresh, verify } = example();
    write(fresh, "Character", [{ id: "x", apiKeys: [key], perks }, { id: "z" }]);
    const result = verify();
    expect(result.matchesSource).toBe(false);
    expect(result.drift).toEqual([{ model: "Character", modified: 1, removed: 1, added: 1 }]);
    expect(JSON.stringify(result)).not.toMatch(/private|other|apiKeys/u);
  });

  it.each([originalDate, "2023-12-31T23:59:59.000Z", "2999-01-01T00:00:00.000Z"])("rejects stale or future copies (%s)", time => {
    expect(example(time).verify).toThrow(/timestamp/);
  });

  it("pins the root, catalog and exact original export independently of the comparison", () => {
    const { source, fresh, pin, verify } = example();
    expect(() => verifySource(root, pin, source, source)).toThrow(/independent/);
    expect(() => verifySource(root, "0".repeat(64), source, fresh)).toThrow(/receipt/);
    write(source, "Character", [{ id: "y" }, { id: "x" }]);
    expect(verify).toThrow(/Source/);
    write(join(root, "catalog"), "complete", {});
    expect(verify).toThrow(/receipt/);
  });

  it("rejects missing or duplicate IDs and mismatched collection inventories", () => {
    const before = new Map([["Cards", [{ id: "a" }]]]);
    expect(() => sourceDrift(before, new Map([["Cards", [{}]]]))).toThrow();
    expect(() => sourceDrift(before, new Map([["Cards", [{ id: "a" }, { id: "a" }]]]))).toThrow();
    expect(() => sourceDrift(before, new Map([["Other", []]]))).toThrow();
    expect(() => sourceDrift(before, new Map())).toThrow();
  });
});
