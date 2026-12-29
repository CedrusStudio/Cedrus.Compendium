import { describe, expect, it } from "vitest";
import { project } from "../../../scripts/catalog-local/rehearse";
import { applyJournal, type CatalogData } from "../../../scripts/catalog-review/guardedPlan";
import { auditEmbeddedLists } from "../../../scripts/catalog-review/m10Audit";
import { retireAssignments } from "../../../scripts/catalog-review/m10Links";
import { catalogDigest } from "../../../scripts/catalog-review/m10Scope";
import { m10Description, m10Editorial } from "../../../scripts/catalog-review/m10Wording";

function fixture(): CatalogData
{
  return new Map<string, Record<string, unknown>[]>([
    ["Character", [{
      id: "card", perksIds: ["a", "missing", "b", "old"], maneuversIds: ["gone"], stancesIds: [],
      statesIds: [], spellsIds: ["fire", "hidden"], powers: [{ spellsIds: ["fire"] }], apiKeys: [],
    }]],
    ["Perk", [{ id: "a" }, { id: "b" }]], ["Maneuver", []], ["Stance", []], ["State", []], ["Spell", [{ id: "fire" }]],
  ]);
}

describe("M10 local proposal", () => {
  const absent = ["card", "perksIds", "missing"];

  it("only removes selected occurrences and restores their exact positions", () => {
    const data = fixture();
    const before = structuredClone(data);
    const journal = project(data, retireAssignments(data, [
      absent, ["card", "perksIds", "old"], ["card", "spellsIds", "hidden"],
    ]));
    expect(journal).toHaveLength(1);
    expect(journal[0].after).toEqual({ perksIds: ["a", "b"], spellsIds: ["fire"] });
    expect(data.get("Character")![0]).toMatchObject({ maneuversIds: ["gone"], powers: [{ spellsIds: ["fire"] }] });
    expect(() => retireAssignments(data, [absent])).toThrow();
    applyJournal(data, journal, "backward");
    expect(data).toEqual(before);
  });

  it("rejects unknown, live, ambiguous and restricted targets", () => {
    const data = fixture();
    for (const selection of [[absent, absent], [["card", "perksIds", "a"]], [["card", "statesIds", "missing"]]])
      expect(() => retireAssignments(data, selection)).toThrow();
    const card = data.get("Character")![0];
    card.powers = [{ spellsIds: ["hidden"] }];
    expect(() => retireAssignments(data, [["card", "spellsIds", "hidden"]])).toThrow(/power/);
    card.apiKeys = ["private"];
    expect(() => retireAssignments(data, [absent])).toThrow();
    card.apiKeys = [];
    card.perksIds = ["missing", "missing"];
    expect(() => retireAssignments(data, [absent])).toThrow();
  });

  it("ignores document order but detects list, profile and non-graph drift", () => {
    const data = fixture();
    const source = catalogDigest(data);
    data.get("Perk")!.reverse();
    expect(catalogDigest(data)).toBe(source);
    const card = data.get("Character")![0];
    (card.perksIds as string[]).reverse();
    expect(catalogDigest(data)).not.toBe(source);
    (card.perksIds as string[]).reverse();
    card.defenses = [{ parry: 5 }];
    expect(catalogDigest(data)).not.toBe(source);
    expect(() => m10Editorial(data)).toThrow(/sources/);
  });

  it("checks each spell list separately and detects broken modifier links", () => {
    const data = fixture();
    const card = data.get("Character")![0];
    const spell = data.get("Spell")![0];
    Object.assign(card, {
      spellsIds: ["fire"], powers: [{ spellsIds: ["fire"] }, { spellsIds: ["fire"] }],
      buffProfiles: [], otherModifierProfiles: [], stateModifierProfiles: [], stanceModifierProfiles: [],
    });
    spell.characterIds = ["card"];
    expect(auditEmbeddedLists(data)).toEqual({ spellDuplicates: 0, cardsWithUnresolvedProfiles: 0 });
    card.powers = [{ spellsIds: ["fire", "fire"] }];
    card.spellsIds = ["fire", "fire"];
    spell.characterIds = ["card", "card"];
    card.stanceModifierProfiles = [{ id: "p", linkedEntityId: "gone" }];
    expect(auditEmbeddedLists(data)).toEqual({ spellDuplicates: 3, cardsWithUnresolvedProfiles: 1 });
  });

  it("distinguishes grade progressions and does not infer a rule for another family", () => {
    for (const n of [1, 2, 3]) expect(m10Description("Dzikość", n)).toContain("−" + (5 - n));
    for (const n of [1, 2, 3, 4]) expect(m10Description("Plugawy Oddech", n)).toContain("ST " + (10 + 2 * n));
    expect(m10Description("Zryw Adrenaliny", 1)).toContain("tylko o nadwyżkę");
    expect(m10Description("Strzał Dysonansu", 1)).toContain("wszystkich postaw");
    expect(m10Description("Nieznany", 1)).toBeUndefined();
  });
});
