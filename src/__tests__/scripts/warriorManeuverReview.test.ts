import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { warriorManeuverReviews } from "@/domain/combat-lab/engine/warriorManeuvers";

const revision = "a".repeat(40);

function fixture()
{
  const path = mkdtempSync(join(tmpdir(), "compendium-w8-review-"));
  const input = join(path, "input");
  const source = join(input, "Maneuver.json");
  const output = join(path, "review.json");
  const inside = join(input, "review.json");
  const characterFile = join(input, "Character.json");
  mkdirSync(input);
  writeFileSync(characterFile, "Deliberately unreadable character data.");
  const rows = warriorManeuverReviews.map((review, index) => ({
    id: `test-${index}`,
    name: review.name,
    grade: review.grade,
    description: review.original,
    castTime: review.castTime,
    cooldown: review.cooldown,
    price: index + 1,
    tags: ["ofensywa"],
    replaces: [],
    structuredRequirements: [{ kind: "ranked", group: "perks", targetKey: "Większy Fechtunek", value: 2 }],
    effects: null,
    simulatable: null,
    unsupportedReason: null,
  }));
  function write(maneuvers = rows)
  {
    writeFileSync(source, JSON.stringify(maneuvers.map(row => ({
      ...row,
      characterIds: ["private-character-id"],
      character: { name: "private-name", apiKey: "private-api-key" },
    }))));
  }
  write();
  function run(destination = output)
  {
    return spawnSync(process.execPath, [
      "--import", "./scripts/ts-alias-hooks.mjs", "scripts/review-warrior-maneuvers.ts",
      "--from-backup=" + input, "--source-revision=" + revision, "--out=" + destination,
    ], { encoding: "utf8", env: { ...process.env, DATABASE_CONNECTION_STRING: "" } });
  }
  function clean()
  {
    for (const file of [source, output, inside, characterFile]) rmSync(file, { force: true });
    rmdirSync(input);
    rmdirSync(path);
  }
  return { input, source, output, inside, rows, write, run, clean };
}

let cleanFixture: (() => void) | undefined;

afterEach(() => {
  cleanFixture?.();
  cleanFixture = undefined;
});

function createFixture()
{
  const files = fixture();
  cleanFixture = files.clean;
  return files;
}

describe("offline warrior maneuver review command", () =>
{
  it("exports all twelve draft proposals with their catalog metadata and leaves character data out", () =>
  {
    const { input, source, output, rows, run } = createFixture();
    const before = readFileSync(source);
    const files = readdirSync(input);

    const result = run();
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ rows: 12, changed: 12 });
    const text = readFileSync(output, "utf8");
    expect(text).not.toContain("characterIds");
    expect(text).not.toContain("private-");
    expect(text).not.toContain("Deliberately unreadable");
    expect(JSON.parse(text)).toMatchObject({
      status: "draft", sourceRevision: revision, databaseWrites: 0,
      inputSha256: createHash("sha256").update(before).digest("hex"),
      rows: rows.map((metadata, index) => ({
        ...metadata,
        proposal: warriorManeuverReviews[index]!.proposal,
        rule: warriorManeuverReviews[index]!.rule,
      })),
    });
    expect(readdirSync(input)).toEqual(files);
    expect(readFileSync(source)).toEqual(before);
  });

  it.each(["description", "cooldown", "missing rank"] as const)("rejects an input with changed %s", change =>
  {
    const { output, rows, write, run } = createFixture();
    if (change === "description") rows[0]!.description = "Inny skutek.";
    else if (change === "cooldown") rows[0]!.cooldown = 1;
    else rows.pop();
    write(rows);

    expect(run().status).toBe(1);
    expect(existsSync(output)).toBe(false);
  });

  it("does not overwrite a report or create one inside the source export", () =>
  {
    const { input, output, inside, run } = createFixture();
    const files = readdirSync(input);
    writeFileSync(output, "Existing review");

    expect(run().status).toBe(1);
    expect(readFileSync(output, "utf8")).toBe("Existing review");
    expect(run(inside).status).toBe(1);
    expect(readdirSync(input)).toEqual(files);
  });
});
