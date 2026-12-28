import { beforeEach, expect, it, vi } from "vitest";
import { approvedReview, reviewRecords } from "@/__tests__/fixtures/dataChangeSet";
import { contentHash, dataChangeSetSchema, prepareDataChangeSet, reviewSnapshot, type DataChangeRow } from "../dataChangeSet";
import { venomFangCooldown, venomFangDescription, venomFangName } from "../venomFangChange";

const { fixturePins } = vi.hoisted(() => ({
  fixturePins: [] as { grade: number; target: string; before: string; after: string }[],
}));

// Test the guard against synthetic source rows, with the live catalog pins exercised separately.
vi.mock("../venomFangChange", async importOriginal => ({
  ...await importOriginal<typeof import("../venomFangChange")>(), venomFangCorrections: fixturePins,
}));

const ranks = [1, 2, 3] as const;
const original = ranks.map(grade => ({
  ...reviewRecords()[0], id: "0".repeat(25) + grade, name: venomFangName, grade,
}));

function cooldownReview()
{
  const batch = approvedReview(original);
  for (const [index, row] of batch.rows.entries())
  {
    row.changeKind = "mapping";
    row.reviewState = "unsupported";
    row.proposed = {
      description: venomFangDescription(ranks[index]!), cooldown: venomFangCooldown,
      effects: [], simulatable: false, unsupportedReason: "Manual fixture",
    };
    row.verification.checks.push({ name: "Engine exclusion fixture", kind: "engine", result: "PASS", evidence: "synthetic test" });
  }
  return batch;
}

beforeEach(() => {
  const pins = cooldownReview().rows.map((row, index) => ({
    grade: ranks[index]!, target: contentHash([row.collection, row.id]), before: row.expectedHash,
    after: reviewSnapshot({ ...original[index], ...row.proposed }).hash,
  }));
  fixturePins.splice(0, fixturePins.length, ...pins);
});

it("keeps all three cooldowns in context and binds their manual after snapshots", () => {
  const prepared = prepareDataChangeSet(cooldownReview());
  expect(prepared.rows).toHaveLength(3);
  prepared.rows.forEach((row, index) => {
    expect(row.context.cooldown).toBe(0);
    expect(row.patch.cooldown).toBe(4);
    expect(row.after).not.toHaveProperty("cooldown");
    expect(row.after.simulatable).toBe(false);
    expect(row.afterHash).toBe(fixturePins[index]!.after);
    expect(row.expectedHash).toBe(fixturePins[index]!.before);
  });
});

it.each<{ scenario: string; change: (row: DataChangeRow) => void }>([
  { scenario: "another ID", change: row => { row.id = "0".repeat(25) + "4"; } },
  { scenario: "another collection", change: row => { row.collection = "Stance"; } },
  { scenario: "the wrong grade", change: row => { row.identityAssertions.grade = 2; } },
  { scenario: "a stale source cooldown", change: row => { row.context.cooldown = 1; } },
  { scenario: "a rehashed source", change: row => {
    row.context.tags = ["drift"];
    row.expectedHash = contentHash({ content: row.before, context: row.context });
  } },
  { scenario: "a changed source with its original hash", change: row => { row.before.description = "drift"; } },
  { scenario: "an unreviewed after description", change: row => { row.proposed.description = "different wording"; } },
  { scenario: "automatic simulation", change: row => { row.proposed.simulatable = true; } },
  { scenario: "an omitted cooldown value", change: row => { row.proposed.cooldown = undefined; } },
])("rejects %s at the batch schema", ({ change }) => {
  const batch = cooldownReview();
  change(batch.rows[0]!);
  expect(dataChangeSetSchema.safeParse(batch).success).toBe(false);
});

it.each([0, 3, 5, null, "4"])("rejects cooldown value %j", cooldown => {
  const batch = cooldownReview();
  const row = batch.rows[0]!;
  expect(dataChangeSetSchema.safeParse({ ...batch, rows: [{ ...row, proposed: { ...row.proposed, cooldown } }] }).success).toBe(false);
});

it("still requires approval and evidence for the manual cooldown mapping", () => {
  const batch = cooldownReview();
  const row = batch.rows[0]!;
  row.review.content.decision = "pending";
  row.verification.checks.pop();
  expect(() => prepareDataChangeSet(batch)).toThrow("Both reviews require approval and evidence.");
  expect(() => prepareDataChangeSet(batch)).toThrow("Missing passing engine check.");
});
