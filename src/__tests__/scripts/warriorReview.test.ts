import { afterEach, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { buildReview } from "../../../scripts/warrior-review/build";
import { exportReview } from "../../../scripts/warrior-review/export";
import { readSource } from "../../../scripts/warrior-review/source";

const revision = "a".repeat(40);
const folders: string[] = [];
const rank = (id: string, name: string, grade: number, description: string) => ({
  id, name, grade, description, price: 1, tags: [], characterIds: [], replaces: [],
});

function fixture()
{
  const path = mkdtempSync(join(tmpdir(), "compendium-w1-"));
  folders.push(path);
  const input = join(path, "input");
  mkdirSync(input);
  const fighter = {
    id: "private-fighter", tags: ["WOJAK"], name: "private-heading", apiKeys: ["private-key"],
    description: "private-notes", maneuversIds: ["a", "a", "gone"], stancesIds: [], statesIds: [], perksIds: ["s"],
  };
  const collections = {
    Character: [fighter, { ...fighter, id: "private-unknown", tags: [], maneuversIds: ["a"], perksIds: [] }],
    Maneuver: [
      {
        ...rank("a", "Garda", 1, "Dodaje 1 niewrażliwości 1 odporności."),
        effects: [{ type: "stat", mode: "self", duration: 1, immunity: 1 }], simulatable: true,
        characterIds: ["private-fighter", "private-reverse-only"], castTime: "Natychmiastowa", cooldown: 0,
        structuredRequirements: [{ kind: "anyOf", options: [
          { kind: "ranked", group: "perks", targetKey: " BONUS ", value: 1 },
          { kind: "rankless", text: "inne" },
        ] }], replaces: ["Stara garda"],
      },
      rank("b", "Garda", 3, "Dodaje 2 blokowania."),
      { ...rank("c", "Stara garda", 1, "Osłona"), simulatable: false, unsupportedReason: "Ruch" },
      { ...rank("d", "=alert", 1, "+1 dmg/kość broni."), effects: [{ type: "not-an-effect" }], tags: ["fechtunek"] },
    ],
    Stance: [rank("s", "Garda", 0, "Inna rodzina")],
    State: [{ ...rank("t", "Stan", 1, "Powiązany"), structuredRequirements: [
      { kind: "ranked", group: "maneuvers", targetKey: "Garda", value: 1 },
    ] }],
    Perk: [rank("s", "Atut", 1, "Bazowy Fechtunek +1."), rank("e", "Bonus", 1, "Premia")],
  };
  const manifest = {
    createdAt: "2026-01-02T03:04:05.000Z",
    totalDocuments: 11,
    collections: [...Object.entries(collections).map(([model, data]) => ({ model, count: data.length })),
      { model: "AnotherModel", count: 1 }],
  };
  const write = (file: string, data: unknown) => writeFileSync(join(input, file + ".json"), JSON.stringify(data));
  for (const [model, data] of Object.entries(collections)) write(model, data);
  write("_manifest", manifest);
  return { input, output: join(path, "out"), manifest, write, collections };
}

afterEach(() => {
  for (const path of folders.splice(0)) rmSync(path, { recursive: true, force: true });
});

describe("offline warrior review", () => {
  it("uses explicit tags, typed forward IDs and one-hop family connections without upgrading hints to users", () => {
    const { input } = fixture();
    const source = readSource(input);
    expect(JSON.stringify(source.characters)).not.toContain("private-key");
    const report = buildReview(source, revision);
    expect(report.warriors).toBe(1);
    expect(report.characters).toBe(2);
    expect(report.rows).toHaveLength(8);
    expect(report.rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "a", users: 2, warriors: 1, scope: "shared", mapping: "present" }),
      expect.objectContaining({ id: "b", scope: "related", users: 0, mapping: "missing" }),
      expect.objectContaining({ id: "c", scope: "linked", mapping: "unsupported" }),
      expect.objectContaining({ id: "d", scope: "candidate", mapping: "invalid" }),
      expect.objectContaining({ kind: "Stance", grade: 0, scope: "other", users: 0 }),
      expect.objectContaining({ kind: "Perk", id: "s", scope: "warrior", mapping: "not-modeled", perkAudit: expect.objectContaining({ stage: "manual" }) }),
      expect.objectContaining({ id: "e", scope: "linked" }),
      expect.objectContaining({ id: "t", scope: "linked" }),
    ]));
    expect(report.warnings.join(" ")).toMatch(/nieznane odwołania na kartach: 1, powtórzone: 1/);
    const first = report.rows.find(r => r.id === "a")!;
    expect(first.scopeReasons.join(" ")).toContain("Tylko w odwrotnym wykazie: 1");
    expect(first.familyNotes.join(" ")).toMatch(/Nieciągła.*blokowanie/);
    expect(first.metadata).toContain("Odnowienie: 0");
    expect(first.effectNotes.join(" ")).toMatch(/odporność/);
    expect(first.proposal).toBe("Niewrażliwość +1. Odporność +1.");
    expect(first.description).toBe("Dodaje 1 niewrażliwości 1 odporności.");
    expect(report.rows.find(r => r.kind === "Stance")!.familyNotes).toEqual([]);
  });

  it("exports a repeatable, isolated draft, quotes spreadsheet cells and never exports character data", () => {
    const { input, output } = fixture();
    const before = readdirSync(input).map(name => readFileSync(join(input, name)));
    const receipt = exportReview(input, revision, output);
    expect(receipt.rows).toBe(8);
    expect(receipt).toEqual(exportReview(input, revision, output + "-second"));
    for (const [file, hash] of Object.entries(receipt.outputSha256))
    {
      const bytes = readFileSync(join(output, file));
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(hash);
      expect(bytes.toString()).not.toContain("private-");
    }
    expect(readFileSync(join(output, "review.csv"), "utf8")).toContain("'=alert");
    expect(readFileSync(join(output, "review.json"), "utf8")).toContain('"name": "=alert"');
    expect(() => exportReview(input, revision, output)).toThrow();
    expect(() => exportReview(input, revision, join(input, "bad"))).toThrow(/inside/);
    expect(() => exportReview(input, "head", output + "-short")).toThrow(/revision/);
    expect(readdirSync(input).map(name => readFileSync(join(input, name)))).toEqual(before);
  });

  it("rejects inconsistent manifests, duplicate IDs and missing link fields", () => {
    const { input, manifest, write, collections } = fixture();
    write("_manifest", { ...manifest, totalDocuments: 12 });
    expect(() => readSource(input)).toThrow(/manifest/);
    write("_manifest", manifest);
    write("Perk", []);
    expect(() => readSource(input)).toThrow(/mismatch/);
    write("Perk", [collections.Perk[0], collections.Perk[0]]);
    expect(() => readSource(input)).toThrow(/Duplicate ID/);
    write("Perk", collections.Perk);
    write("Character", [{}, {}]);
    expect(() => readSource(input)).toThrow();
  });

  it("keeps a legacy rank with bad requirements in view and never invents a dependency", () => {
    const { input, write, collections } = fixture();
    write("Maneuver", collections.Maneuver.map(row => ({ ...row, structuredRequirements: { bad: "private-old" } })));
    const report = buildReview(readSource(input), revision);
    expect(report.rows).toHaveLength(8);
    expect(report.rows.find(r => r.id === "e")!.scope).toBe("other");
    expect(report.rows.find(r => r.id === "a")!.questions.join(" ")).toContain("Pominięto");
    expect(JSON.stringify(report)).not.toContain("private-old");
  });

  it("runs the real command offline and refuses write-mode flags", () => {
    const { input, output } = fixture();
    const run = (extra: string[]) => execFileSync(process.execPath, [
      "--import", "./scripts/ts-alias-hooks.mjs", "scripts/review-warriors.ts",
      "--from-backup=" + input, "--source-revision=" + revision, "--out=" + output, ...extra,
    ], { encoding: "utf8", stdio: "pipe", env: { ...process.env, DATABASE_CONNECTION_STRING: "" } });
    expect(() => run(["--apply"])).toThrow();
    expect(() => run(["--out=" + output + "-extra"])).toThrow();
    expect(JSON.parse(run([]))).toMatchObject({ rows: 8, databaseWrites: 0, status: "draft" });
  }, 20000);
});
