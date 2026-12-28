import { contentHash } from "@/domain/data-quality/dataChangeSet";
import { describe, expect, it } from "vitest";
import { draftBatches } from "../../../scripts/catalog-review/guardedPlan";
import { m7EditorialExclusions } from "../../../scripts/catalog-review/m7Editorial";

describe("m7EditorialExclusions", () => {
  it("fails closed when the reviewed inventory is absent", () => {
    expect(() => m7EditorialExclusions([])).toThrow("M7 deferred editorial inventory changed.");
  });

  it("does not substitute a different set of 19 pending description edits", () => {
    const source = { exportCreatedAt: "2026-01-01T00:00:00Z", sourceRevision: "a".repeat(40) };
    const records = Array.from({ length: 19 }, (_, index) => ({
      id: "000000000000000000000000" + String(index).padStart(2, "0"),
      name: "Synthetic maneuver",
      grade: 1,
      description: "Original text",
    }));
    const batches = draftBatches(new Map([["Maneuver", records]]), records.map(record => ({
      model: "Maneuver", id: record.id, patch: { description: "Edited text" },
    })), source, source.sourceRevision, "synthetic");

    expect(batches).toHaveLength(1);
    expect(batches[0].rows).toBe(19);
    expect(batches[0].hash).toBe(contentHash(batches[0].batch));
    expect(() => m7EditorialExclusions(batches)).toThrow("M7 deferred editorial inventory changed.");
  });
});
