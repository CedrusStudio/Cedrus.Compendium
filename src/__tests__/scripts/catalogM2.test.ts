import { beforeAll, describe, expect, it } from "vitest";
import { executeDataChangeSet } from "@/application/data-quality/dataChangeService";
import { contentDelta, physicalFromJson } from "@/application/data-quality/physicalContent";
import { memoryContentDatabase } from "../fixtures/contentDatabase";
import { canSpendCombatAction } from "@/domain/characters/combat/CombatActions";
import { fullRoundCorrections, timingCorrections } from "@/domain/data-quality/timingChange";
import { loadPlugins } from "@/domain/combat-lab/plugins/loadPlugins";
import { restoredRanks } from "@/domain/combat-lab/engine/restoredManeuvers";
import { prepareDataChangeSet, reviewSnapshot } from "@/domain/data-quality/dataChangeSet";
import { duelRulePatch } from "@/domain/data-quality/duelRuleChange";
import { auditDescriptions } from "../../../scripts/catalog-review/descriptionAudit";
import { approvedReview, syntheticTimingReview, timingFixture } from "../fixtures/dataChangeSet";
import { graphHash, linkModels } from "../../../scripts/catalog-local/membership";
import { reviewCatalogManeuver } from "../../../scripts/catalog-local/maneuvers";
import { reviewWithdrawal } from "../../../scripts/catalog-local/withdrawals";
import {
  applyJournal, buildCandidate, draftBatches, reviewDuelRules, type CatalogData,
} from "../../../scripts/catalog-review/guardedPlan";

const revision = "a".repeat(40);
const source = { exportCreatedAt: "2026-12-23T12:00:00.000Z", sourceRevision: revision };
const prices = { snakeMove: 9, wingSpread: 3, vampireBarrier: 6, devilAegis: 12 };

function fixture()
{
  const originals = restoredRanks.map((rank, index) => ({
    id: "01ARZ3NDEKTSV4RRFFQ69G5FA" + index, name: rank.name, grade: rank.grade,
    price: prices[rank.rule], tags: [...rank.tags], structuredRequirements: rank.structuredRequirements ?? null,
    replaces: [], characterIds: [], castTime: rank.castTime, cooldown: rank.cooldown,
    description: rank.original, effects: [rank.legacyEffect], simulatable: true, unsupportedReason: null,
  }));
  const withdrawn = originals.map(record => {
    const first = { ...record, ...reviewCatalogManeuver(record).patch };
    return { ...first, ...reviewWithdrawal(record, first).patch };
  });
  const catalog = (rows: Record<string, unknown>[]): CatalogData =>
    new Map(linkModels.map(model => [model, model === "Maneuver" ? rows : []]));
  const original = catalog(originals);
  const qualified = catalog(withdrawn);
  const prior = draftBatches(original, withdrawn.map(record => ({
    model: "Maneuver", id: record.id, patch: reviewSnapshot(record).content,
  })), source, revision, "prior");
  // No link edits in this fixture. Both digests describe the graph before content changes.
  const links = { before: graphHash(original), after: graphHash(original) };
  return { original, qualified, originals, withdrawn, prior, links };
}

beforeAll(() => loadPlugins());

describe("action metadata", () => {
  const record = { ...timingFixture, id: "01ARZ3NDEKTSV4RRFFQ69G5FA1" };

  it.each(timingCorrections)("charges $name to the single extra action slot", rank => {
    const action = { kind: "maneuver", castTime: rank.castTime } as const;
    const reaction = { kind: "maneuver", castTime: "Natychmiastowa" } as const;
    const other = { kind: "maneuver", castTime: "Nadnatychmiastowa" } as const;
    expect(canSpendCombatAction(action, [reaction])).toBe(true);
    expect(canSpendCombatAction(reaction, [action])).toBe(true);
    expect(canSpendCombatAction(other, [action])).toBe(false);
    expect(canSpendCombatAction(action, [other])).toBe(false);
  });


  it.each(fullRoundCorrections)("binds $name $grade to the exact manual full-round patch", async rank => {
    const claw = rank.name === "Szpon Cienia";
    const original = {
      id: record.id, name: rank.name, grade: rank.grade, price: claw ? 4 : 3, tags: claw ? ["rdzeń", "ofensywa", "widmowy"] : ["rdzeń", "ofensywa"],
      structuredRequirements: null, replaces: [], castTime: "Standardowa", cooldown: 0,
      description: claw ? "Akcja Całorundowa. Atak dystansowy +5, w zasięgu 15 kroków. Udany powoduje 2k20w blokowalnych obrażeń."
        : `Akcja Całorundowa. Atak dystansowy +${rank.grade + 2}, ${rank.grade === 1 ? "4 cele" : "5 celów"} w zasięgu ${11 + 2 * rank.grade} kroków. Udany powoduje test wytrwałości o ST=${rank.grade + 6}+stacki. Udany powoduje obniżenie siły o 1.`,
      effects: claw ? [{ type: "damage", damage: { amount: 2, grade: 10, bonus: 0, isPhantom: true }, damageType: "zwyczajne" }] : null,
      simulatable: claw ? true : null, unsupportedReason: null,
    };
    const batch = approvedReview([original]);
    const row = batch.rows[0]!;
    row.changeKind = "timing";
    row.reviewState = "unsupported";
    row.proposed = {
      description: rank.description, castTime: rank.castTime,
      effects: [], simulatable: false, unsupportedReason: rank.unsupportedReason,
    };
    row.verification.checks.push({ name: "test engine", kind: "engine", result: "PASS", evidence: "synthetic" });
    expect(row.expectedHash).toBe(rank.original);
    expect(prepareDataChangeSet(batch).rows[0].afterHash).toBe(reviewSnapshot({ ...original, ...row.proposed }).hash);
    for (const change of [{ effects: [1] }, { castTime: "Nadnatychmiastowa" }, { simulatable: true },
      { unsupportedReason: null }, { description: original.description }])
      expect(() => prepareDataChangeSet({ ...batch, rows: [{ ...row, proposed: { ...row.proposed, ...change } }] })).toThrow();
    if ("previous" in rank)
    {
      const historicalPatch = { ...row.proposed, ...rank.previous };
      const qualified = reviewSnapshot({
        ...original, ...rank.previous, description: "Akcja Całorundowa. " + rank.previous.description,
        effects: [], simulatable: false,
      });
      expect(qualified.hash).toBe(rank.qualified);
      for (const input of [reviewSnapshot(original), qualified])
      {
        const reviewed = { ...row, expectedHash: input.hash, before: input.content, context: input.context };
        const initial = { ...original, ...input.content };
        const historical = prepareDataChangeSet({ ...batch, rows: [{ ...reviewed, proposed: historicalPatch }] });
        const memory = memoryContentDatabase([initial]);
        await expect(executeDataChangeSet(historical, memory.database, "apply", memory.journal)).rejects.toThrow("Superseded");
        expect(memory.writes).toHaveLength(0);
        const archived = memoryContentDatabase([{ ...initial, ...historicalPatch }]);
        await expect(executeDataChangeSet(historical, archived.database, "rollback", archived.journal)).rejects.toThrow("field evidence");
        const delta = contentDelta(historical.rows[0]!);
        archived.journal.save({ schemaVersion: 1, rows: [{
          reviewId: historical.rows[0]!.reviewId,
          before: delta.map(({ key, before }) => ({ key, value: physicalFromJson(before) })),
          after: delta.map(({ key, after }) => ({ key, value: physicalFromJson(after) })),
        }] });
        await executeDataChangeSet(historical, archived.database, "rollback", archived.journal);
        expect([...archived.records.values()]).toEqual([initial]);
        const current = prepareDataChangeSet({ ...batch, rows: [reviewed] });
        await executeDataChangeSet(current, memory.database, "apply", memory.journal);
        expect([...memory.records.values()]).toEqual([{ ...initial, ...row.proposed }]);
        for (const proposed of [
          { ...historicalPatch, unsupportedReason: rank.unsupportedReason },
          { ...row.proposed, unsupportedReason: rank.previous.unsupportedReason },
        ])
          expect(() => prepareDataChangeSet({ ...batch, rows: [{ ...reviewed, proposed }] })).toThrow();
      }
    }
    row.reviewState = "ready";
    expect(() => prepareDataChangeSet(batch)).toThrow();
  });

  it("binds the approved action to both content and context", () => {
    const row = prepareDataChangeSet(syntheticTimingReview(record)).rows[0]!;
    expect(row.afterHash).toBe(reviewSnapshot({ ...record, ...row.patch }).hash);
    expect(row.afterHash).not.toBe(reviewSnapshot({ ...record, ...row.after }).hash);
    expect(row.patch.description).toMatch(/^Po wygranym teście.*Jeśli wygrasz także ten test/);
    expect(row.patch.description).not.toContain("natychmiastowa");
    expect(() => prepareDataChangeSet(syntheticTimingReview({ ...record, cooldown: 5 }))).toThrow();
  });

  it.each(["editorial", "mapping", "duel-rule", "text", "context", "effects", "other", "state"])("refuses a timing bypass through %s", key => {
    const batch = syntheticTimingReview(record);
    const row = batch.rows[0]!;
    switch (key) {
      case "mapping": case "editorial": case "duel-rule": row.changeKind = key; break;
      case "text": row.proposed.description = "Usuń wymóg testu"; break;
      case "context": row.proposed.castTime = "Pełnorundowa"; break;
      case "effects": row.proposed.effects = []; break;
      case "other": row.collection = "State"; break;
      case "state": row.reviewState = "unsupported"; break;
    }
    expect(() => prepareDataChangeSet(batch)).toThrow();
  });

  it("records possible duplicates separately from timing references and never rewrites them", () => {
    const data: CatalogData = new Map(linkModels.map(model => [model, []]));
    data.set("Maneuver", [record, {
      ...record, id: "01ARZ3NDEKTSV4RRFFQ69G5FA2", cooldown: 0,
      description: record.name + " (Natychmiastowa, odnowienie 4). Raz na walkę.",
    }]);
    data.set("Perk", [{ name: "Inny", grade: 1, description: "Zmniejsza odnowienie 1 zaklęcia." }]);
    const snapshot = structuredClone(data);
    const report = auditDescriptions(data);
    expect(report[0]).toMatchObject({ rows: 2, headers: 1, metadata: 2, names: 1, action: 2, once: 1 });
    expect(report[4]).toMatchObject({ metadata: 1, headers: 0, once: 0 });
    expect(data).toEqual(snapshot);
  });
});

describe("M2 consolidated catalog", () => {
  it("replaces exactly four withdrawals in either pending route and restores each input", () => {
    const { original, qualified, prior, links } = fixture();
    const rules = reviewDuelRules(original, qualified);
    const plan = buildCandidate(original, qualified, [], prior, [], links, source, revision, revision, rules);
    for (const [batches, journal, input] of [
      [plan.pending, plan.journal, original], [plan.deltaPending, plan.deltaJournal, qualified],
    ] as const)
    {
      expect(batches).toHaveLength(1);
      const { batch } = batches[0]!;
      expect(batch.rows.map(row => row.changeKind)).toEqual(Array(4).fill("duel-rule"));
      expect(() => prepareDataChangeSet(batch)).toThrow();
      const restored = structuredClone(plan.full);
      applyJournal(restored, journal, "backward");
      expect(restored).toEqual(input);
    }
    expect(() => buildCandidate(original, qualified, [], [], [], links, source, revision, revision, rules))
      .toThrow("verified withdrawal");
  });

  it.each(["price", "identity", "reason", "effects", "missing", "duplicate"])("stops on %s drift", change => {
    const { original, qualified } = fixture();
    const before = original.get("Maneuver")!;
    const held = qualified.get("Maneuver")!;
    switch (change) {
      case "price": before[0]!.price = 99; break;
      case "identity": held[0]!.id = held[1]!.id; break;
      case "reason": held[0]!.unsupportedReason = "manual"; break;
      case "effects": before[0]!.effects = []; break;
      case "missing": held.pop(); break;
      case "duplicate": before.push(before[0]!); break;
    }
    expect(() => reviewDuelRules(original, qualified)).toThrow();
  });
});

function syntheticReview(records: Record<string, unknown>[])
{
  const batch = approvedReview(records);
  batch.rows.forEach((row, i) => {
    row.changeKind = "duel-rule";
    row.proposed = duelRulePatch(restoredRanks[i]!.rule);
    row.verification.checks.push({ name: "rule fixture", kind: "engine", result: "PASS", evidence: "synthetic" });
  });
  return batch;
}

describe("M2 review boundary", () => {
  it("accepts only exact source or qualified snapshots with complete evidence", () => {
    const { originals, withdrawn } = fixture();
    for (const records of [originals, withdrawn])
    {
      const prepared = prepareDataChangeSet(syntheticReview(records));
      expect(prepared.rows.map(row => row.after)).toEqual(restoredRanks.map(rank => duelRulePatch(rank.rule)));
    }
    const altered = originals.map(record => ({ ...record, cooldown: 99 }));
    expect(() => prepareDataChangeSet(syntheticReview(altered))).toThrow();
  });

  it.each(["approval", "evidence", "reason", "manual", "state", "effects", "description", "mapping", "editorial", "collection"])
    ("rejects a changed %s", change => {
      const batch = syntheticReview(fixture().originals);
      const row = batch.rows[0]!;
      switch (change) {
        case "approval": row.review.application.decision = "pending"; break;
        case "evidence": row.verification.checks.pop(); break;
        case "reason": row.proposed.unsupportedReason = "manual"; break;
        case "manual": row.proposed.simulatable = false; break;
        case "state": row.reviewState = "unsupported"; break;
        case "effects": row.proposed.effects = [{ ...restoredRanks[0]!.legacyEffect }]; break;
        case "description": row.proposed.description = restoredRanks[1]!.proposal; break;
        case "mapping": row.changeKind = "mapping"; break;
        case "editorial": row.changeKind = "editorial"; break;
        case "collection": row.collection = "Stance"; break;
      }
      expect(() => prepareDataChangeSet(batch)).toThrow();
    });
});
