import { reviewSnapshot, type DataChangeSet } from "@/domain/data-quality/dataChangeSet";
import { timingCorrections } from "@/domain/data-quality/timingChange";

export const timingFixture = {
  name: timingCorrections[0].name, grade: 1, price: 6, tags: ["samotny-oręż"], replaces: [], characterIds: [],
  castTime: "Natychmiastowa", cooldown: 6,
  description: "Akcja ponadnatychmiastowa po wygranym teście fechtunku/fortelu. Test walki wręcz vs refleks/siła/walka wręcz. Dodaje widmową kość obrażeń k6.",
};

export function syntheticTimingReview(record: Record<string, unknown>)
{
  const batch = approvedReview([record]);
  const row = batch.rows[0]!;
  row.changeKind = "timing";
  row.proposed = { castTime: "Nadnatychmiastowa", description: timingCorrections[0].description };
  row.verification.checks.push({ name: "test engine", kind: "engine", result: "PASS", evidence: "synthetic" });
  return batch;
}

export function reviewRecords(): Record<string, unknown>[]
{
  return ["01ARZ3NDEKTSV4RRFFQ69G5FAV", "01ARZ3NDEKTSV4RRFFQ69G5FAW"].map((id, index) => ({
    id, name: `Test maneuver ${index}`, grade: 1, description: `Original ${index}`,
    price: 1, tags: [], structuredRequirements: null, replaces: [],
    castTime: "Standardowa", cooldown: 0, effects: null, simulatable: null, unsupportedReason: null,
  }));
}

/** Synthetic approvals only; never used to label production content reviewed. */
export function approvedReview(records = reviewRecords(), collection: DataChangeSet["rows"][number]["collection"] = "Maneuver"): DataChangeSet
{
  return {
    schemaVersion: 1, batchId: "test-review",
    source: { exportCreatedAt: "2026-11-15T18:38:23.881Z", sourceRevision: "a".repeat(40) },
    rows: records.map((record, index) =>
    {
      const before = reviewSnapshot(record);
      return {
        reviewId: `test-${index}`, collection, id: String(record.id),
        identityAssertions: { name: String(record.name), grade: Number(record.grade) },
        expectedHash: before.hash, before: before.content, context: before.context,
        proposed: { description: `Corrected ${index}` }, changeKind: "editorial", reviewState: "ready",
        issues: [], mechanics: { summary: "Synthetic editorial fixture", unknowns: [] },
        review: { content: { reviewer: "test-content", decision: "approved", evidence: "fixture" }, application: { reviewer: "test-application", decision: "approved", evidence: "fixture" }, acceptedRule: "synthetic fixture" },
        verification: { schemaRevision: "a".repeat(40), engineRevision: "a".repeat(40), checks: [{ name: "schema fixture", kind: "schema", result: "PASS", evidence: "synthetic fixture" }] },
      };
    }),
  };
}
