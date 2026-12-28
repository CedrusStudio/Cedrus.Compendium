import { describe, it, expect } from "vitest";
import { contentHash } from "@/domain/data-quality/dataChangeSet";
import { checkMembershipChange } from "../../../scripts/catalog-local/drafts";
import {
  graphHash, executeMembership, linkModels, requireMembershipApproval,
  type LinkData, type LinkShape, type MembershipPlan, type LinkTransaction,
} from "../../../scripts/catalog-local/membership";
import { project } from "../../../scripts/catalog-local/rehearse";

function fixture(initial: LinkShape["characterIds"] = "array")
{
  const data: LinkData = new Map(linkModels.map(key => [key, []]));
  data.get("Character")!.push({
    id: "c", name: "Karta", perksIds: ["held", "p", "old", "second-held", "p"], maneuversIds: [], stancesIds: [], statesIds: [], spellsIds: [],
    weaponsIds: [], powerSpecificationsIds: [], powers: [], apiKeys: ["private"],
  });
  data.get("Perk")!.push({
    id: "p", name: "Test", grade: 1, description: "Test.", characterIds: initial === "array" ? ["reverse-only", "orphan", "reverse-only"] : [],
  });
  const result = structuredClone(data);
  const rows = project(result, [
    { model: "Character", id: "c", patch: { perksIds: ["held", "p", "replacement", "second-held"] } },
    { model: "Perk", id: "p", patch: { characterIds: initial === "array" ? ["reverse-only", "reverse-only", "c"] : ["c"] } },
  ]);
  const batch = { format: "catalog-links-1", before: graphHash(data), after: graphHash(result), changes: rows,
    source: { createdAt: "2026-12-23T12:00:00Z", manifestHash: "a".repeat(64), collectionHashes: {} } };
  const plan: MembershipPlan = { batch, rows, batchHash: contentHash(batch) };
  const writes: string[] = [];
  let saved: unknown;
  const journal = { load: () => saved, save: (value: unknown) => { saved = structuredClone(value); } };
  const shapes: LinkShape[] = [{ perksIds: "array" }, { characterIds: initial }];
  const transaction: LinkTransaction = work => work({
    read: async () => data, readFields: async () => structuredClone(shapes),
    update: async ({ model, id, before, after }, restoreOriginal, original) => {
      expect(saved).toBeDefined();
      if (model === "Perk") shapes[1] = restoreOriginal ? original : { characterIds: "array" };
      writes.push(model);
      project(data, [{ model, id, patch: restoreOriginal ? before : after }]);
    },
  });
  const run = (direction: "apply" | "rollback", completed = false) =>
    executeMembership(plan, transaction, direction, journal, completed);
  return { data, plan, writes, transaction, shapes, journal, run };
}

describe("catalog membership migration", () => {
  it("binds two documented approvals to the target, direction and exact patch", () => {
    const { plan } = fixture();
    const target = "a".repeat(64);
    const approved = { decision: "approved", reviewer: "fixture", evidence: "synthetic" };
    const input = { planHash: plan.batchHash, targetHash: target, content: approved, application: approved, direction: "apply" };
    expect(requireMembershipApproval(input, plan, target, "apply")).toEqual(input);
    for (const change of [{ application: { ...approved, evidence: " " } }, { content: { ...approved, decision: "pending" } },
      { targetHash: "b".repeat(64) }, { direction: "rollback" }, { planHash: "c".repeat(64) }])
      expect(() => requireMembershipApproval({ ...input, ...change }, plan, target, "apply")).toThrow();
  });

  it("restores exact order including duplicates and never serializes or changes access keys", async () => {
    const { data, plan, run, writes } = fixture();
    const before = structuredClone(data);
    expect(JSON.stringify(plan)).not.toContain("private");
    expect((await run("apply")).status).toBe("applied");
    expect(data.get("Character")![0]!.perksIds).toEqual(["held", "p", "replacement", "second-held"]);
    expect(data.get("Perk")![0]!.characterIds).toEqual(["reverse-only", "reverse-only", "c"]);
    expect((await run("apply", true)).status).toBe("already_applied");
    expect(writes).toEqual(["Character", "Perk"]);
    expect((await run("rollback")).status).toBe("rolled_back");
    expect((await run("rollback", true)).status).toBe("already_rolled_back");
    expect(data).toEqual(before);
    await expect(run("apply", true)).rejects.toThrow();
  });

  it.each(["missing", "null"] as const)("restores a %s list and rejects a normalized empty array on retry", async shape => {
    const { run, shapes, writes } = fixture(shape);
    await run("apply");
    expect(shapes[1]).toEqual({ characterIds: "array" });
    await run("rollback");
    expect(shapes[1]).toEqual({ characterIds: shape });
    await run("rollback", true);
    shapes[1] = { characterIds: "array" };
    await expect(run("rollback", true)).rejects.toThrow(/presence/);
    expect(writes).toHaveLength(4);
  });

  it("requires the original journal and validates every assignment field before reversing", async () => {
    const { run, writes, journal } = fixture();
    await run("apply");
    for (const invalid of [undefined, [], { format: "catalog-link-fields-1", before: [{ perksIds: "missing" }, { characterIds: "array" }] }])
    {
      journal.save(invalid);
      await expect(run("rollback")).rejects.toThrow(/evidence/);
      await expect(run("apply", true)).rejects.toThrow(/evidence/);
    }
    expect(writes).toHaveLength(2);
  });

  it("allows pre-existing reverse duplicates without increasing or reordering their occurrences", () => {
    const change = {
      model: "Perk", id: "p", before: { characterIds: ["first", "orphan", "other", "first"] },
      after: { characterIds: ["first", "other", "first", "added"] },
    };
    expect(() => checkMembershipChange(change)).not.toThrow();
    for (const ids of [
      ["first", "first", "other", "added"],
      ["first", "other", "first", "first"],
      ["first", "other", "first", "added", "added"],
    ])
      expect(() => checkMembershipChange({ ...change, after: { characterIds: ids } })).toThrow("repeated ID");
  });

  it("rejects a no-op list hidden alongside a changed assignment", () => {
    expect(() => checkMembershipChange({
      model: "Character", id: "c", before: { perksIds: [], statesIds: [] }, after: { perksIds: ["p"], statesIds: [] },
    })).toThrow("Unchanged relationship field");
  });

  it("rejects a mixed graph, changed identity or changed embedded assignment before writing", async () => {
    for (const patch of [{ perksIds: ["p"] }, { name: "Inna karta" }, { powers: [{ spellsIds: ["x"] }] }])
    {
      const { data, run, writes } = fixture();
      Object.assign(data.get("Character")![0]!, patch);
      await expect(run("apply")).rejects.toThrow();
      expect(writes).toEqual([]);
    }
  });

  it("rejects patch tampering and incomplete writes inside the transaction", async () => {
    const { run, plan, transaction, journal } = fixture();
    await expect(executeMembership(plan, work => transaction(store => work({ ...store, update: async () => {} })), "apply", journal))
      .rejects.toThrow(/verification/);
    plan.rows[0]!.after.apiKeys = [];
    await expect(run("apply")).rejects.toThrow(/Modified/);
  });
});
