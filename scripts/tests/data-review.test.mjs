import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const classify = fileURLToPath(new URL("../classify-maneuvers.ts", import.meta.url));
const extract = fileURLToPath(new URL("../extract-contested-pools.ts", import.meta.url));
const manualReview = "Manually edited reviewer notes\n";

function fixture(context) {
  const root = mkdtempSync(join(tmpdir(), "compendium csv "));
  context.after(() => rmSync(root, { recursive: true, force: true }));

  const backup = join(root, "backup", "2026-01-02");
  const defaultOutput = join(root, "tools", "data-review");
  const explicitOutput = join(root, "new review");
  mkdirSync(backup, { recursive: true });
  mkdirSync(defaultOutput, { recursive: true });
  mkdirSync(explicitOutput);
  const records = JSON.stringify([{ name: "Synthetic maneuver", grade: 1, description: "Test sporny refleksu." }]);
  for (const kind of ["Maneuver", "Stance", "State"]) {
    writeFileSync(join(backup, kind + ".json"), records);
  }
  return { root, input: join(backup, "Maneuver.json"), defaultOutput, explicitOutput };
}

function run(script, root, ...args) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd: root, encoding: "utf8", timeout: 15_000 });
  assert.ifError(result.error);
  return result;
}

test("generators honor default and explicit paths", (context) => {
  const { root, input, defaultOutput, explicitOutput } = fixture(context);
  const defaultClassify = run(classify, root);
  const defaultExtract = run(extract, root);
  assert.equal(defaultClassify.status, 0, defaultClassify.stderr);
  assert.equal(defaultExtract.status, 0, defaultExtract.stderr);

  const maneuverOutput = join("new review", "maneuvers.csv");
  const poolsOutput = join(explicitOutput, "pools.csv");
  const explicitClassify = run(classify, root, input, maneuverOutput);
  const explicitExtract = run(extract, root, input, poolsOutput);
  assert.equal(explicitClassify.status, 0, explicitClassify.stderr);
  assert.equal(explicitExtract.status, 0, explicitExtract.stderr);

  const outputs = [
    ["maneuver-classification.csv", join(root, maneuverOutput)],
    ["contested-pools-review.csv", poolsOutput],
    ["postawy-classification.csv", join(explicitOutput, "postawy-classification.csv")],
    ["stany-classification.csv", join(explicitOutput, "stany-classification.csv")],
  ];
  for (const [defaultName, explicitPath] of outputs) {
    const expected = readFileSync(join(defaultOutput, defaultName));
    assert.match(expected.toString("utf8"), /Synthetic maneuver/);
    assert.deepEqual(readFileSync(explicitPath), expected);
    assert.equal(existsSync(join(root, defaultName)), false);
  }
});

test("generators preserve existing reviews without starting a conflicting export", (context) => {
  const { root, input, defaultOutput, explicitOutput } = fixture(context);
  const companion = join(defaultOutput, "postawy-classification.csv");
  writeFileSync(companion, manualReview);
  const classification = run(classify, root);
  assert.equal(classification.status, 1);
  assert.match(classification.stderr, /CSV already exists/);
  assert.equal(readFileSync(companion, "utf8"), manualReview);
  assert.deepEqual(readdirSync(defaultOutput), ["postawy-classification.csv"]);

  const pools = join(explicitOutput, "existing.csv");
  writeFileSync(pools, manualReview);
  const extraction = run(extract, root, input, pools);
  assert.equal(extraction.status, 1);
  assert.match(extraction.stderr, /EEXIST/);
  assert.equal(readFileSync(pools, "utf8"), manualReview);
});

test("classification refuses a maneuver destination reserved for any companion", (context) => {
  const { root, input, explicitOutput } = fixture(context);
  const names = ["postawy-classification.csv", "stany-classification.csv"];
  if (process.platform === "win32") names.push("POSTAWY-classification.csv");
  for (const name of names) {
    const result = run(classify, root, input, join(explicitOutput, name));
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Multiple CSV outputs resolve to/);
    assert.deepEqual(readdirSync(explicitOutput), []);
  }
});
