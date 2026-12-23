import { describe, expect, it } from "vitest";
import { warriorManeuverReviews } from "@/domain/combat-lab/engine/warriorManeuvers";
import { DataChangeBlockedError, prepareDataChangeSet } from "@/domain/data-quality/dataChangeSet";
import { differences, indexRecords, reconcileDraft } from "../../../scripts/warrior-review/audit";
import { maneuverDraft } from "../../../scripts/warrior-review/drafts";
import { buildReview } from "../../../scripts/warrior-review/build";
import { buildQualification } from "../../../scripts/warrior-review/qualification";
import type { Source } from "../../../scripts/warrior-review/source";

const version = { exportCreatedAt: "2026-01-03T00:00:00.000Z", sourceRevision: "b".repeat(40) };

function sample()
{
  const catalog = warriorManeuverReviews.map((rule, index) => ({
    kind: "Maneuver" as const, id: "01K7QBNAVF1VY58R2G1ASKYM" + String(index).padStart(2, "0"),
    name: rule.name, grade: rule.grade, description: rule.original, effects: null, cooldown: rule.cooldown,
    castTime: rule.castTime, price: 2, tags: [], characterIds: ["private-card"], replaces: [],
    structuredRequirements: rule.structuredRequirements ?? null,
  }));
  const records = new Map([["Maneuver", catalog]]);
  const source: Source = {
    createdAt: version.exportCreatedAt, hashes: {}, manifestSha256: "fixture", characters: [],
    entries: catalog.map(row => ({ ...row, structuredRequirements: [...(row.structuredRequirements ?? [])], invalidRequirements: false })),
  };
  const review = buildReview(source, version.sourceRevision);
  return {
    records, source, review, models: new Map(), evidence: { hashes: {}, createdAt: source.createdAt, total: catalog.length },
    qualification: buildQualification(source, review),
  };
}

describe("W16 offline change review", () => {
  it("checks all IDs and content, ignoring object order but preserving array order", () => {
    const original = indexRecords([{ id: "a", tags: [1, 2] }, { id: "b" }, { id: "c", n: 5 }]);
    const now = indexRecords([{ n: 5, id: "c" }, { id: "a", tags: [2, 1] }, { id: "d" }]);
    expect(differences(original, now)).toEqual({ unchanged: 1, removed: 1, changed: 1, added: 1 });
    expect(() => indexRecords([{ id: "a" }, { id: "a" }])).toThrow();
    expect(() => indexRecords([{}])).toThrow();
  });

  it("retains raw null requirements, excludes card IDs and leaves both reviews pending", () => {
    const snapshot = sample();
    const draft = maneuverDraft(snapshot, version, "w8");
    expect(draft.rows).toHaveLength(12);
    expect(draft.rows.some(row => row.context.structuredRequirements === null)).toBe(true);
    expect(draft.rows.every(row => Object.keys(row.proposed).join() === "description" &&
      row.review.content.decision === "pending" && row.review.application.decision === "pending")).toBe(true);
    expect(JSON.stringify(draft)).not.toContain("private-card");
    expect(() => prepareDataChangeSet(draft)).toThrow(DataChangeBlockedError);
    expect(reconcileDraft(draft, snapshot.records).every(row => row.status === "original")).toBe(true);

    const ranks = snapshot.records.get("Maneuver")!;
    ranks[0].price++;
    ranks[1].description = draft.rows[1].proposed.description!;
    ranks.splice(2, 1);
    expect(reconcileDraft(draft, snapshot.records).slice(0, 3).map(row => row.status))
      .toEqual(["changed", "matches-proposal", "missing"]);
  });

  it("rejects incomplete families and drift in a projected source rank", () => {
    const snapshot = sample();
    snapshot.source.entries[0].description += "!";
    expect(() => maneuverDraft(snapshot, version, "w8")).toThrow();
    snapshot.source.entries.pop();
    expect(() => maneuverDraft(snapshot, version, "w8")).toThrow();
  });
});
