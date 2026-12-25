import { describe, it, expect } from "vitest";
import { contentHash } from "@/domain/data-quality/dataChangeSet";
import { checkMembershipChange } from "../../../scripts/catalog-local/drafts";
import {
  graphHash, executeMembership, linkModels, requireMembershipApproval,
  type LinkData, type MembershipPlan, type LinkTransaction,
} from "../../../scripts/catalog-local/membership";
import { project } from "../../../scripts/catalog-local/rehearse";

function fixture()
{
  const data: LinkData = new Map(linkModels.map(key => [key, []]));
  data.get("Character")!.push({
    id: "c", name: "Karta", perksIds: ["held", "p", "old", "second-held", "p"], maneuversIds: [], stancesIds: [], statesIds: [], spellsIds: [],
    weaponsIds: [], powerSpecificationsIds: [], powers: [], apiKeys: ["private"],
  });
  data.get("Perk")!.push({
    id: "p", name: "Test", grade: 1, description: "Test.", characterIds: ["reverse-only", "orphan", "reverse-only"],
  });
  const result = structuredClone(data);
  const rows = project(result, [
    { model: "Character", id: "c", patch: { perksIds: ["held", "p", "replacement", "second-held"] } },
    { model: "Perk", id: "p", patch: { characterIds: ["reverse-only", "reverse-only", "c"] } },
  ]);
  const batch = { format: "catalog-links-1", before: graphHash(data), after: graphHash(result), changes: rows,
    source: { createdAt: "2026-12-23T12:00:00Z", manifestHash: "a".repeat(64), collectionHashes: {} } };
  const plan: MembershipPlan = { batch, rows, batchHash: contentHash(batch) };
  const writes: string[] = [];
  const transaction: LinkTransaction = work => work({
    read: async () => data, update: async ({ model, id, before, after }, restoreOriginal) => {
      writes.push(model);
      project(data, [{ model, id, patch: restoreOriginal ? before : after }]);
    },
  });
  return { data, plan, writes, transaction };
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
    const { data, plan, transaction, writes } = fixture();
    const before = structuredClone(data);
    expect(JSON.stringify(plan)).not.toContain("private");
    expect((await executeMembership(plan, transaction, "apply")).status).toBe("applied");
    expect(data.get("Character")![0]!.perksIds).toEqual(["held", "p", "replacement", "second-held"]);
    expect(data.get("Perk")![0]!.characterIds).toEqual(["reverse-only", "reverse-only", "c"]);
    expect((await executeMembership(plan, transaction, "apply", true)).status).toBe("already_applied");
    expect(writes).toEqual(["Character", "Perk"]);
    expect((await executeMembership(plan, transaction, "rollback")).status).toBe("rolled_back");
    expect((await executeMembership(plan, transaction, "rollback", true)).status).toBe("already_rolled_back");
    expect(data).toEqual(before);
    await expect(executeMembership(plan, transaction, "apply", true)).rejects.toThrow();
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

  it("rejects a mixed graph, changed identity or changed embedded assignment before writing", async () => {
    for (const patch of [{ perksIds: ["p"] }, { name: "Inna karta" }, { powers: [{ spellsIds: ["x"] }] }])
    {
      const { data, transaction, writes, plan } = fixture();
      Object.assign(data.get("Character")![0]!, patch);
      await expect(executeMembership(plan, transaction, "apply")).rejects.toThrow();
      expect(writes).toEqual([]);
    }
  });

  it("rejects patch tampering and incomplete writes inside the transaction", async () => {
    const { data, plan, transaction } = fixture();
    await expect(executeMembership(plan, work => work({ read: async () => data, update: async () => {} }), "apply"))
      .rejects.toThrow(/verification/);
    plan.rows[0]!.after.apiKeys = [];
    await expect(executeMembership(plan, transaction, "apply")).rejects.toThrow(/Modified/);
  });
});
