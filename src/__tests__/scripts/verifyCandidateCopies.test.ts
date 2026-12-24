import { expect, it } from "vitest";
import type { CatalogData } from "../../../scripts/catalog-review/guardedPlan";
import { verifyCandidateCopies } from "../../../scripts/catalog-review/verifyCandidateCopies";

const baseline: CatalogData = new Map([
  ["Character", [{ id: "c", apiKeys: ["test"], maneuversIds: ["b", "a"] }]],
  ["Maneuver", [{ id: "a", description: "before" }, { id: "b", description: "kept" }]],
]);
const journal = [{ model: "Maneuver", id: "a", before: { description: "before" }, after: { description: "after" } }];
const applied = structuredClone(baseline);
applied.get("Maneuver")![0]!.description = "after";
applied.get("Maneuver")!.reverse();

it("allows only collection reordering across independent exports", () => {
  expect(verifyCandidateCopies(baseline, applied, baseline, baseline, journal))
    .toMatchObject({ collections: 2, records: 3, changes: 1 });
  expect(baseline.get("Maneuver")![0]!.description).toBe("before");
});

it.each(["access", "order", "unrelated", "duplicate", "missing", "extra", "rollback", "restore"])("rejects %s drift", key => {
  const view = structuredClone(applied);
  const rollback = structuredClone(baseline);
  const restored = structuredClone(baseline);
  switch (key) {
    case "access": view.get("Character")![0]!.apiKeys = []; break;
    case "order": view.get("Character")![0]!.maneuversIds = ["a", "b"]; break;
    case "unrelated": view.get("Maneuver")![0]!.description = "altered"; break;
    case "duplicate": view.get("Maneuver")![0]!.id = "a"; break;
    case "missing": view.delete("Character"); break;
    case "extra": view.set("Unexpected", []); break;
    case "rollback": rollback.get("Maneuver")!.pop(); break;
    case "restore": restored.get("Character")![0]!.apiKeys = []; break;
  }
  expect(() => verifyCandidateCopies(baseline, view, rollback, restored, journal)).toThrow();
});
