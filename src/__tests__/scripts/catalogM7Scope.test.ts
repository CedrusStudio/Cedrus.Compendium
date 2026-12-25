import { expect, it } from "vitest";
import type { CatalogData } from "../../../scripts/catalog-review/guardedPlan";
import { m7UnresolvedCounts, unresolvedAssignments } from "../../../scripts/catalog-review/m7Scope";

function snapshot(): CatalogData
{
  return new Map<string, Record<string, unknown>[]>([
    ["Character", [
      { id: "b", maneuversIds: ["same"], perksIds: ["same", "x", "x"], stancesIds: [], statesIds: [], spellsIds: [] },
      { id: "a", maneuversIds: [], perksIds: [], stancesIds: [], statesIds: [], spellsIds: ["same"] },
    ]],
    ["Perk", [{ id: "same" }]], ["Maneuver", []], ["Stance", []], ["State", []], ["Spell", []],
  ]);
}

it("binds unresolved occurrences to card and field without changing direct array order", () => {
  const data = snapshot();
  const original = structuredClone(data);
  expect(unresolvedAssignments(data)).toEqual([
    ["a", "spellsIds", "same"], ["b", "maneuversIds", "same"],
    ["b", "perksIds", "x"], ["b", "perksIds", "x"],
  ]);
  expect(data).toEqual(original);
});

it("rejects a different set of 40 retained references even when every direct ID is well formed", () => {
  const data = snapshot();
  data.get("Character")![0].perksIds = Array.from({ length: 38 }, (_, i) => "old-" + i);
  expect(unresolvedAssignments(data)).toHaveLength(40);
  expect(() => m7UnresolvedCounts(data)).toThrow("identities changed");
});

it("does not interpret missing collections or malformed direct lists as an empty quarantine", () => {
  const data = snapshot();
  data.delete("Spell");
  expect(() => unresolvedAssignments(data)).toThrow("Missing assignment catalog");
  data.get("Character")![0].perksIds = [null];
  expect(() => unresolvedAssignments(data)).toThrow("Invalid direct assignment");
});
