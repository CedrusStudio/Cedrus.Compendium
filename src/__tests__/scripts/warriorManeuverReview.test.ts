import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { warriorManeuverReviews, w9WarriorManeuverReviews } from "@/domain/combat-lab/engine/warriorManeuvers";

const revision = "a".repeat(40);

function fixture(w9: boolean)
{
  const path = mkdtempSync(join(tmpdir(), "compendium-warrior-review-"));
  const input = join(path, "input");
  const source = join(input, "Maneuver.json");
  const output = join(path, "review.json");
  const inside = join(input, "review.json");
  const characterFile = join(input, "Character.json");
  mkdirSync(input);
  writeFileSync(characterFile, "Deliberately unreadable character data.");
  const reviews = w9 ? w9WarriorManeuverReviews : warriorManeuverReviews;
  const otherReviews = w9 ? warriorManeuverReviews : w9WarriorManeuverReviews;
  const records = [...reviews, ...otherReviews].map((review, index) => ({
    id: `test-${index}`,
    name: review.name,
    grade: review.grade,
    description: review.original,
    castTime: review.castTime,
    cooldown: review.cooldown,
    price: index + 1,
    tags: ["ofensywa"],
    replaces: [],
    structuredRequirements: review.structuredRequirements !== undefined
      ? (review.structuredRequirements.length ? [...review.structuredRequirements] : null)
      : [{ kind: "ranked" as const, group: "perks" as const, targetKey: "Większy Fechtunek", value: 2 }],
    effects: null,
    simulatable: null,
    unsupportedReason: null,
  }));
  const rows = records.slice(0, reviews.length);
  const otherRows = records.slice(reviews.length);
  function write(maneuvers = rows)
  {
    writeFileSync(source, JSON.stringify([...maneuvers, ...otherRows].map(row => ({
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
      ...(w9 ? ["--w9"] : []),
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

function createFixture(w9 = false)
{
  const files = fixture(w9);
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
    expect(JSON.parse(text)).toEqual({
      schemaVersion: 1, status: "draft", sourceRevision: revision, databaseWrites: 0,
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

  it.each([false, true])("protects the output and source paths with --w9=%s", w9 =>
  {
    const { input, output, inside, run } = createFixture(w9);
    const files = readdirSync(input);
    writeFileSync(output, "Existing review");

    expect(run().status).toBe(1);
    expect(readFileSync(output, "utf8")).toBe("Existing review");
    expect(run(inside).status).toBe(1);
    expect(readdirSync(input)).toEqual(files);
  });
});

describe("W9 offline warrior maneuver review", () =>
{
  it("selects just the ten W9 ranks from the full source inventory", () =>
  {
    const { input, source, output, rows, run } = createFixture(true);
    const before = readFileSync(source);
    const files = readdirSync(input);

    const result = run();
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({ rows: 10, changed: 10 });
    const text = readFileSync(output, "utf8");
    expect(text).not.toContain("private-");
    expect(JSON.parse(text)).toEqual({
      schemaVersion: 1, status: "draft", sourceRevision: revision, databaseWrites: 0,
      inputSha256: createHash("sha256").update(before).digest("hex"),
      rows: rows.map((metadata, index) => {
        const review = w9WarriorManeuverReviews[index]!;
        return {
          ...metadata, proposal: review.proposal, rule: review.rule,
          ...(review.rule === "sweepingStrike" && { duelOmissionReason: expect.stringContaining("1:1") }),
        };
      }),
    });
    expect(readdirSync(input)).toEqual(files);
    expect(readFileSync(source)).toEqual(before);
  });

  it.each(["description", "action time", "cooldown", "requirements", "duplicate rank", "extra rank", "missing rank"] as const)(
    "rejects W9 source drift in %s without emitting a receipt", change =>
    {
      const { source, output, rows, write, run } = createFixture(true);
      const first = rows[0]!;
      if (change === "description") first.description = "Inny skutek. private-description";
      if (change === "action time") first.castTime = "Standardowa";
      if (change === "cooldown") first.cooldown += 1;
      if (change === "requirements") first.structuredRequirements = [];
      if (change === "duplicate rank") rows.push({ ...first, id: "another-id" });
      if (change === "extra rank") rows.push({ ...first, id: "another-id", grade: 4 });
      if (change === "missing rank") rows.pop();
      write(rows);
      const before = readFileSync(source);

      const result = run();
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("W9");
      expect(result.stderr).not.toContain("private-");
      expect(existsSync(output)).toBe(false);
      expect(readFileSync(source)).toEqual(before);
    },
  );
});
