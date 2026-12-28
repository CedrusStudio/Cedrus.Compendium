import { describe, expect, it } from "vitest";
import { reviewSnapshot, contentHash } from "@/domain/data-quality/dataChangeSet";
import { draftRow, type RecordData } from "../../../scripts/catalog-local/drafts";
import { assertQualifyingEngine, checkRowBinding, evidenceForRow } from "../../../scripts/catalog-review/engineEvidence";

const engine = { revision: "a".repeat(40), sourceHash: "b".repeat(64), dirty: false, node: "v26.15.0" };
const before = {
  id: "01K9Z6YGZ7MY8R4WC53999TK97", name: "Evidence rank", grade: 1, tags: [], price: 4, description: "Before.",
  castTime: "Standardowa", cooldown: 0, structuredRequirements: [], replaces: [],
};

function fixture(patch: RecordData)
{
  const row = draftRow("Maneuver", before, patch, engine.revision);
  const batch = {
    schemaVersion: 1 as const, batchId: "test-engine",
    source: { exportCreatedAt: "2026-12-23T12:00:00.000Z", sourceRevision: engine.revision },
    rows: [row],
  };
  return {
    row, before, after: { ...before, ...patch },
    batch: { name: "001-Maneuver.json", hash: contentHash(batch), rows: 1, batch },
  };
}

describe("catalog engine evidence", () =>
{
  it("binds a manual exclusion to the batch and the reviewed row without changing the draft", () =>
  {
    const input = fixture({ description: "Reviewed manual rule.", effects: [], simulatable: false, unsupportedReason: "Requires movement." });
    const report = evidenceForRow(input, engine.revision);
    expect(report).toMatchObject({
      result: "PASS", batchHash: input.batch.hash, rowHash: contentHash(input.row), id: before.id,
      beforeHash: reviewSnapshot(input.before).hash, afterHash: reviewSnapshot(input.after).hash,
    });
    expect(report?.checks).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "Adding the excluded maneuver leaves a seeded duel unchanged", observed: true, result: "PASS" }),
    ]));
    expect(input.row.review).toMatchObject({ content: { decision: "pending" }, application: { decision: "pending" }, acceptedRule: "" });
    expect(input.row.verification.checks.find(check => check.kind === "engine")?.result).toBe("NOT_RUN");
  });

  it("executes a mapped melee damage modifier and checks both its phase and damage", () =>
  {
    const input = fixture({
      effects: [{ type: "roll", modifier: "meleeDamage", bonus: 3 }], simulatable: true, unsupportedReason: null,
    });
    const report = evidenceForRow(input, engine.revision);
    expect(report?.result).toBe("PASS");
    expect(report?.checks).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "The duel can declare the mapped maneuver in its assigned phase", observed: ["maneuver"] }),
      expect.objectContaining({ name: "Melee damage includes the flat bonus or extra die", observed: 3 }),
      expect.objectContaining({ name: "Melee damage modifier cannot be declared at range", observed: 0 }),
    ]));
  });

  it("fails closed for a validly authored effect outside the available behavior fixtures", () =>
  {
    const input = fixture({
      effects: [{ type: "heal", amount: { amount: 0, grade: 0, bonus: 2 } }], simulatable: true, unsupportedReason: null,
    });
    expect(evidenceForRow(input, engine.revision)).toMatchObject({
      result: "FAIL",
      checks: expect.arrayContaining([expect.objectContaining({ observed: "heal", result: "FAIL" })]),
    });
  });

  it("refuses a stale revision, incorrect identity or proposal, or a removed engine gate", () =>
  {
    const { row, after } = fixture({ effects: [], simulatable: false, unsupportedReason: "Requires movement." });
    expect(() => checkRowBinding(row, before, { ...after, id: "another" }, engine.revision)).toThrow("Catalog row differs");
    expect(() => checkRowBinding(row, before, { ...after, cooldown: 4 }, engine.revision)).toThrow("Catalog row differs");
    expect(() => checkRowBinding(row, before, after, "c".repeat(40))).toThrow("pinned revision");
    row.verification.checks = row.verification.checks.filter(check => check.kind === "schema");
    expect(() => checkRowBinding(row, before, after, engine.revision)).toThrow("check inventory");
  });

  it("requires a clean, matching candidate and engine unless a preview was explicit", () =>
  {
    expect(() => assertQualifyingEngine(engine, engine, false)).not.toThrow();
    expect(() => assertQualifyingEngine(engine, { ...engine, dirty: true }, false)).toThrow("clean");
    expect(() => assertQualifyingEngine({ ...engine, dirty: true }, engine, false)).toThrow("clean");
    expect(() => assertQualifyingEngine(engine, { ...engine, revision: "d".repeat(40) }, false)).toThrow("differ");
    expect(() => assertQualifyingEngine(engine, { ...engine, sourceHash: "d".repeat(64) }, false)).toThrow("differ");
    expect(() => assertQualifyingEngine(engine, { ...engine, revision: "d".repeat(40), dirty: true }, true)).not.toThrow();
  });
});
