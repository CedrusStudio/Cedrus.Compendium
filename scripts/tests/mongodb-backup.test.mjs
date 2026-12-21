import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, relative, resolve } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { Prisma } from "@prisma/client";

const loader = import.meta.resolve("tsx");
const verifyScript = fileURLToPath(new URL("../verify-mongodb-backup.ts", import.meta.url));
const backupScript = fileURLToPath(new URL("../backup-mongodb.ts", import.meta.url));

function tempDirectory(t)
{
  const directory = mkdtempSync(join(tmpdir(), "cedrus-backup-test-"));
  t.after(() => {
    assert.equal(resolve(directory), join(resolve(tmpdir()), basename(directory)));
    assert.match(basename(directory), /^cedrus-backup-test-/);
    rmSync(directory, { recursive: true, force: true });
  });
  return directory;
}

function exportFixture(t)
{
  const directory = tempDirectory(t);
  const collections = Prisma.dmmf.datamodel.models.map(({ name: model }) => ({ model, count: 1 }));
  const manifest = { createdAt: "2026-12-20T12:00:00.000Z", totalDocuments: collections.length, collections };
  const manifestPath = join(directory, "_manifest.json");
  const saveManifest = () => writeFileSync(manifestPath, JSON.stringify(manifest));
  saveManifest();
  for (const { model } of collections)
  {
    writeFileSync(join(directory, `${model}.json`), JSON.stringify([{ id: "synthetic" }]));
  }
  return { directory, manifest, manifestPath, saveManifest };
}

function verify(directory)
{
  const env = { ...process.env };
  delete env.DATABASE_CONNECTION_STRING;
  return spawnSync(process.execPath, ["--import", loader, verifyScript, directory], { env, encoding: "utf8" });
}

test("verifies a complete legacy-format export without database configuration", (t) => {
  const { directory, manifest } = exportFixture(t);
  const result = verify(relative(process.cwd(), directory));
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, new RegExp(`Verified ${manifest.totalDocuments} document`));
});

test("rejects incomplete or inconsistent exports without printing their data", async (t) => {
  const scenarios = [
    ["missing manifest", ({ manifestPath }) => rmSync(manifestPath), /backup manifest/],
    ["missing collection", ({ directory }) => rmSync(join(directory, "Character.json")), /missing or unexpected entries/],
    ["extra file", ({ directory }) => writeFileSync(join(directory, "extra.json"), "[]"), /unexpected entries/],
    ["duplicate model", ({ manifest }) => manifest.collections.push(manifest.collections[0]), /duplicate/],
    ["omitted model", ({ manifest }) => manifest.collections.pop(), /missing/],
    ["path traversal", ({ manifest }) => { manifest.collections[0].model = "../private-marker"; }, /Invalid backup manifest/],
    ["total mismatch", ({ manifest }) => { manifest.totalDocuments++; }, /manifest total mismatch/],
    ["count mismatch", ({ directory }) => writeFileSync(join(directory, "Character.json"), "[]"), /count mismatch/],
    ["invalid record", ({ directory }) => writeFileSync(join(directory, "Character.json"), '["private-marker"]'), /invalid records/],
    ["invalid JSON", ({ directory }) => writeFileSync(join(directory, "Character.json"), "private-marker"), /regular JSON file/],
    ["collection is a directory", ({ directory }) => {
      const file = join(directory, "Character.json");
      rmSync(file);
      mkdirSync(file);
    }, /regular JSON file/],
  ];
  for (const [name, change, diagnostic] of scenarios)
  {
    await t.test(name, (subtest) => {
      const fixture = exportFixture(subtest);
      const originalManifest = JSON.stringify(fixture.manifest);
      change(fixture);
      if (JSON.stringify(fixture.manifest) !== originalManifest) fixture.saveManifest();
      const result = verify(fixture.directory);
      assert.equal(result.status, 1, result.stderr);
      assert.match(result.stderr, diagnostic);
      assert.doesNotMatch(result.stderr + result.stdout, /private-marker/);
    });
  }
});

test("backup loads local environment, preserves inherited settings and refuses a timestamp collision", (t) => {
  const directory = tempDirectory(t);
  const timestamp = "2026-12-20T12-00-00-000Z";
  const output = join(directory, "custom exports", timestamp);
  mkdirSync(output, { recursive: true });
  const retained = join(output, "Character.json");
  writeFileSync(retained, '[{"id":"retained"}]');
  writeFileSync(join(directory, ".env"), "DATABASE_CONNECTION_STRING=synthetic-local");

  const code = [
    'import assert from "node:assert/strict";',
    "assert.equal(process.env.DATABASE_CONNECTION_STRING, process.env.EXPECTED_CONNECTION_SOURCE);",
    "const RealDate = Date;",
    'globalThis.Date = class extends RealDate { constructor() { super("2026-12-20T12:00:00.000Z"); } };',
  ].join("\n");
  for (const [expected, inherited] of [["synthetic-local", undefined], ["synthetic-inherited", "synthetic-inherited"]])
  {
    const env = { ...process.env, EXPECTED_CONNECTION_SOURCE: expected };
    delete env.DATABASE_CONNECTION_STRING;
    if (inherited) env.DATABASE_CONNECTION_STRING = inherited;
    const result = spawnSync(process.execPath, [
      "--env-file-if-exists=.env", "--import", loader,
      "--import", `data:text/javascript,${encodeURIComponent(code)}`, backupScript, "--out=custom exports",
    ], { cwd: directory, env, encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Backup failed while creating a new export directory/);
    assert.doesNotMatch(result.stderr, /synthetic-(local|inherited)/);
    assert.equal(readFileSync(retained, "utf8"), '[{"id":"retained"}]');
  }
});

test("exports synthetic Prisma records and leaves no manifest on query failure", (t) => {
  const directory = tempDirectory(t);
  const modelNames = Prisma.dmmf.datamodel.models.map(({ name }) => name);
  for (const shouldFail of [false, true])
  {
    const parent = join(directory, shouldFail ? "failed" : "completed");
    const code = [
      `const models = ${JSON.stringify(modelNames)};`,
      "globalThis.prisma = Object.fromEntries(models.map((name, index) => [",
      "  name.charAt(0).toLowerCase() + name.slice(1),",
      "  { findMany: async () => {",
      `    if (${shouldFail} && index === 1) throw new Error("private-marker");`,
      '    return [{ id: "synthetic" }];',
      "  } },",
      "]));",
      "globalThis.prisma.$disconnect = async () => {};",
    ].join("\n");
    const result = spawnSync(process.execPath, [
      "--import", loader, "--import", `data:text/javascript,${encodeURIComponent(code)}`, backupScript,
      ...(shouldFail ? ["--out", parent] : [`--out=${parent}`]),
    ], { cwd: directory, env: { ...process.env, DATABASE_CONNECTION_STRING: "synthetic" }, encoding: "utf8" });
    assert.equal(result.status, shouldFail ? 1 : 0, result.stderr);
    assert.doesNotMatch(result.stderr + result.stdout, /private-marker/);
    const [snapshot] = readdirSync(parent);
    const verification = verify(join(parent, snapshot));
    assert.equal(verification.status, result.status, verification.stderr);
    if (shouldFail) assert.match(verification.stderr, /backup manifest/);
  }
});

test("rejects malformed or repeated output options before checking the database environment", (t) => {
  const directory = tempDirectory(t);
  const env = { ...process.env };
  delete env.DATABASE_CONNECTION_STRING;
  const invalid = [
    ["--unknown"], ["--out"], ["--out="], ["--out", ""], ["--out=   "],
    ["--out", "--typo"], ["--out=first", "--out=second"], ["--out=first", "extra"],
  ];
  for (const args of invalid)
  {
    const result = spawnSync(process.execPath, ["--import", loader, backupScript, ...args], {
      cwd: directory, env, encoding: "utf8",
    });
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /Usage: npm run backup-mongodb/);
    assert.doesNotMatch(result.stderr, /DATABASE_CONNECTION_STRING/);
    assert.deepEqual(readdirSync(directory), []);
  }
});
