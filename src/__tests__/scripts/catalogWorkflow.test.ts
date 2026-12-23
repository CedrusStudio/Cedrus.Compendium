import { describe, expect, it } from "vitest";
import { prepareDataChangeSet } from "@/domain/data-quality/dataChangeSet";
import { checkMembershipChange, contentDrafts, draftRow } from "../../../scripts/catalog-local/drafts";
import { outsideSources, project } from "../../../scripts/catalog-local/rehearse";

const sourceRevision = "a".repeat(40);
const source = { exportCreatedAt: "2026-12-23T17:11:05.690Z", sourceRevision };
const field = { id: "01ARZ3NDEKTSV4RRFFQ69G5FAV", name: "Próba", grade: 1, description: "Dodaje 1 parowania." };

describe("local catalog rehearsal", () =>
{
  it("partitions pending drafts without granting either approval", () =>
  {
    const records = Array.from({ length: 25 }, (_, i) => ({ ...field, id: field.id.slice(0, -2) + String(i).padStart(2, "0") }));
    const engineRevision = "b".repeat(40);
    const batches = contentDrafts("Perk", records, source, engineRevision);
    expect(batches.map(batch => batch.rows.length)).toEqual([20, 5]);
    for (const batch of batches)
    {
      expect(batch.source.sourceRevision).toBe(sourceRevision);
      expect(() => prepareDataChangeSet(batch)).toThrow();
      for (const row of batch.rows)
      {
        expect(row.verification).toMatchObject({ schemaRevision: engineRevision, engineRevision });
        expect(row.proposed).toEqual({ description: "Parowanie +1." });
        expect(row.review.content.decision).toBe("pending");
        expect(row.review.application.decision).toBe("pending");
        expect(row.reviewState).toBe("unassessed");
      }
    }
  });

  it("validates the entire stored effect tuple even for partial field changes", () =>
  {
    const mapping = { ...field, simulatable: true, effects: [], unsupportedReason: null };
    const effect = { type: "stat", mode: "self", parry: 1, duration: 1, roundEnd: true };
    const draft = (patch: Record<string, unknown>) => draftRow("Maneuver", mapping, patch, sourceRevision);
    expect(draft({ effects: [effect] }).proposed).toEqual({ effects: [effect], simulatable: true, unsupportedReason: null });
    expect(() => draft({ effects: [effect], simulatable: false })).toThrow();
    expect(() => draft({ effects: [{ ...effect, unknownField: 1 }] })).toThrow();
    expect(() => draft({ effects: [] })).toThrow();
    expect(() => draftRow("Perk", field, { effects: [] }, sourceRevision)).toThrow();
  });

  it("only journals changed fields and restores order without exposing unrelated card values", () =>
  {
    const card = { id: "c", apiKeys: ["test-value"], perksIds: ["x", "x", "y"] };
    const data = new Map([["Character", [card]]]);
    const edit = { model: "Character", id: "c", patch: { perksIds: ["y"] } };
    const [journal] = project(data, [edit]);
    expect(() => checkMembershipChange(journal)).not.toThrow();
    expect(journal.before).toEqual({ perksIds: ["x", "x", "y"] });
    expect(JSON.stringify(journal)).not.toContain("test-value");
    expect(card.perksIds).toEqual(["y"]);
    project(data, [{ ...edit, patch: journal.before }]);
    expect(card.perksIds).toEqual(["x", "x", "y"]);
    expect(() => checkMembershipChange({ ...journal, before: { apiKeys: [] }, after: { apiKeys: [] } })).toThrow();
    expect(() => checkMembershipChange({ ...journal, after: { perksIds: ["x", "x"] } })).toThrow();
    expect(() => checkMembershipChange({
      model: "Armor", id: "a", before: { characterIds: ["orphan"] }, after: { characterIds: [] },
    })).toThrow();
    expect(() => project(data, [edit, edit])).toThrow();
    expect(() => project(data, [{ ...edit, id: "missing" }])).toThrow();
  });

  it("rejects output nested under the source or history", () =>
  {
    expect(() => outsideSources("new-output", ["."])).toThrow(/outside/);
    expect(() => outsideSources("scripts/new-output", ["docs", "scripts"])).toThrow(/outside/);
    expect(() => outsideSources("new-output", ["scripts", "docs"])).not.toThrow();
  });
});
