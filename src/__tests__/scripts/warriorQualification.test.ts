import { describe, expect, it } from "vitest";
import { warriorModeRank } from "@/domain/combat-lab/effects/warriorModes";
import { warriorManeuverReviews, w9WarriorManeuverReviews } from "@/domain/combat-lab/engine/warriorManeuvers";
import { buildReview } from "../../../scripts/warrior-review/build";
import { buildQualification } from "../../../scripts/warrior-review/qualification";
import type { Entry, Source } from "../../../scripts/warrior-review/source";

const revision = "a".repeat(40);

function rank(kind: Entry["kind"], id: string, name: string, fields: Partial<Entry> = {}): Entry
{
  return {
    kind, id, name, grade: 1, description: "Opis", price: 1, tags: [], characterIds: [],
    replaces: [], structuredRequirements: [], invalidRequirements: false, effects: undefined,
    ...fields,
  };
}

function fixture(entries: Entry[], characters: Source["characters"] = []): Source
{
  return {
    characters, entries, createdAt: "2026-01-02T03:04:05.000Z",
    manifestSha256: "source-hash", hashes: {},
  };
}

function report(source: Source)
{
  return buildQualification(source, buildReview(source, revision));
}

describe("offline warrior qualification", () => {
  it("uses reviewed duel behavior and counts only unique, resolved forward warrior assignments", () => {
    const echo = warriorManeuverReviews.find(rank => rank.rule === "echo")!;
    const sweeping = w9WarriorManeuverReviews.find(rank => rank.rule === "sweepingStrike")!;
    const echoTiming = { castTime: echo.castTime, cooldown: echo.cooldown };
    const source = fixture([
      rank("Maneuver", "a", echo.name, { ...echoTiming, description: echo.original }),
      rank("Maneuver", "b", echo.name, { ...echoTiming, description: "Zmieniony opis." }),
      rank("Maneuver", "c", sweeping.name, {
        castTime: sweeping.castTime, cooldown: sweeping.cooldown, description: sweeping.original,
        structuredRequirements: [...sweeping.structuredRequirements],
      }),
      rank("Maneuver", "d", "Przesunięcie", {
        castTime: "Standardowa", effects: [{ type: "push", distance: 1 }], characterIds: ["warrior-two"],
      }),
      rank("Maneuver", "e", "Wezwanie Do Natarcia", { castTime: "Standardowa" }),
      rank("Maneuver", "f", "Pancerz", {
        castTime: "Standardowa", effects: [{ type: "stat", mode: "self", duration: 1, protection: 1 }],
      }),
    ], [
      { id: "warrior-one", tags: ["wojak"], maneuversIds: ["a", "a", "missing", "missing", "c", "e"], stancesIds: [], statesIds: [], perksIds: [] },
      { id: "warrior-two", tags: ["WOJAK"], maneuversIds: ["a", "b", "f", "missing", "also-missing"], stancesIds: [], statesIds: [], perksIds: [] },
      { id: "non-warrior", tags: [], maneuversIds: ["b", "c", "non-warrior-missing"], stancesIds: [], statesIds: [], perksIds: [] },
    ]);

    const qualification = report(source);
    expect(qualification.counts.Maneuver).toEqual({
      catalog: { automatic: 1, partial: 1, manual: 2, "out-of-scope": 2 },
      warriorCatalog: { automatic: 1, partial: 1, manual: 2, "out-of-scope": 1 },
      warriorAssignments: { automatic: 2, partial: 1, manual: 2, "out-of-scope": 1 },
    });
    expect(qualification.warriorAnomalies.Maneuver).toEqual({
      missing: 3, uniqueMissingIds: 2, affectedWarriors: 2, duplicateReferences: 2,
      reverseOnly: 1, missingReverse: 6,
      missingRefs: [{ id: "also-missing", affectedWarriors: 1 }, { id: "missing", affectedWarriors: 2 }],
    });
    expect(qualification.warriorAnomalies.Perk).toMatchObject({
      missing: 0, uniqueMissingIds: 0, affectedWarriors: 0, duplicateReferences: 0,
      reverseOnly: 0, missingReverse: 0, missingRefs: [],
    });
    expect(qualification.rows).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "a", status: "automatic", basis: "reviewed-rule", warriorAssignments: 2 }),
      expect.objectContaining({ id: "b", status: "manual", scope: "shared" }),
      expect.objectContaining({ id: "c", status: "manual", reasons: [expect.stringContaining("Zamaszysty Cios")] }),
      expect.objectContaining({ id: "d", status: "out-of-scope", warriorAssignments: 0 }),
      expect.objectContaining({ id: "f", status: "partial", basis: "authored-effects" }),
    ]));
    expect(JSON.stringify(qualification)).not.toMatch(/warrior-one|warrior-two|non-warrior-missing/);
  });

  it("keeps explicitly disabled, invalid and quarantined mappings out of automatic coverage", () => {
    const fields = { castTime: "Standardowa", effects: [{ type: "damage", damage: { amount: 0, grade: 0, bonus: 1 }, damageType: "zwyczajne" }] };
    const source = fixture([
      rank("Maneuver", "disabled", "Wyłączony", { ...fields, simulatable: false, unsupportedReason: "Powód autora" }),
      rank("Maneuver", "invalid", "Błędny", { ...fields, effects: [{ type: "unknown" }] }),
      rank("Maneuver", "legacy", "Błyskawiczny Cios Barkiem", fields),
      rank("Maneuver", "claws", "Chwytne Szpony", {
        ...fields, cooldown: 3, description: "Zadaje 1 obrażeń za każdą kość broni i obrażeń twoją i atakowanego przeciwnika.",
      }),
    ]);

    const byId = Object.fromEntries(report(source).rows.map(row => [row.id, row]));
    expect(byId.disabled).toMatchObject({ status: "manual", reasons: expect.arrayContaining(["Powód autora"]) });
    expect(byId.invalid).toMatchObject({ status: "manual", basis: "none" });
    expect(byId.legacy).toMatchObject({ status: "manual", reasons: expect.arrayContaining([expect.stringContaining("wytrącenie")]) });
    expect(byId.claws).toMatchObject({ status: "automatic", reasons: [expect.stringContaining("explicitly declared claw attack")] });
  });

  it("uses mode family selection, disqualifies duplicate ranks and retains declaration limits", () => {
    const defensive = warriorModeRank("stance", "Postawa Defensywna", 1)!;
    const rhythm = warriorModeRank("state", "Defensywny Rytm", 1)!;
    const source = fixture([
      rank("Stance", "defensive", "Postawa Defensywna", { description: defensive.text }),
      rank("Stance", "duplicate", "Postawa Defensywna", { description: defensive.text }),
      rank("Stance", "warlord", "Postawa Wojmistrza", {
        grade: 2, description: "Dodaje 2 obrażeń i 1 redukcji lub 2 redukcji i 1 obrażeń. Ustalane przed wejściem w postawę.",
      }),
      rank("Stance", "warlord-drift", "Postawa Wojmistrza", { grade: 3, description: "Zmieniony opis." }),
      rank("State", "rhythm", "Defensywny Rytm", { description: rhythm.text, structuredRequirements: rhythm.requirements }),
      rank("State", "rhythm-drift", "Defensywny Rytm", { grade: 2, description: rhythm.text, structuredRequirements: rhythm.requirements }),
    ]);

    const byId = Object.fromEntries(report(source).rows.map(row => [row.id, row]));
    expect(byId.defensive.status).toBe("manual");
    expect(byId.duplicate.status).toBe("manual");
    expect(byId.warlord).toMatchObject({ status: "partial", basis: "reviewed-rule" });
    expect(byId["warlord-drift"].status).toBe("manual");
    expect(byId.rhythm).toMatchObject({ status: "automatic", reasons: [expect.stringContaining("no-shield")] });
    expect(byId["rhythm-drift"].status).toBe("manual");
  });

  it("separates guarded event perks, manual totals and audit labels", () => {
    const source = fixture([
      rank("Perk", "riposte", "Riposta", { description: "Po przegranym teście fechtunku wymuszonym przez przeciwnika dodaje 1dmg na następną turę przeciw temu przeciwnikowi." }),
      rank("Perk", "steel", "Stalowy Opór", { description: "Zmieniony opis." }),
      rank("Perk", "doubles", "Cios za ciosem", { description: "Wyrzucając dublet na kościach broni walki wręcz dodatkowo otrzymujesz kość obrażeń k4." }),
      rank("Perk", "focus", "Skupienie na Broni"),
      rank("Perk", "fencing", "Większy Fechtunek"),
      rank("Perk", "cunning", "Większy Fortel"),
    ]);

    const byId = Object.fromEntries(report(source).rows.map(row => [row.id, row]));
    expect(byId.riposte).toMatchObject({ status: "automatic", basis: "reviewed-rule" });
    expect(byId.steel.status).toBe("manual");
    expect(byId.doubles).toMatchObject({ status: "automatic", basis: "reviewed-rule" });
    expect(byId.focus).toMatchObject({ status: "partial", basis: "reviewed-rule" });
    expect(byId.fencing).toMatchObject({ status: "partial", basis: "hand-entered" });
    expect(byId.cunning).toMatchObject({ status: "manual", basis: "hand-entered" });
  });

  it("requires the review and projection to identify the same snapshot and ranks", () => {
    const source = fixture([rank("Perk", "a", "Atut")]);
    const review = buildReview(source, revision);
    expect(() => buildQualification({ ...source, manifestSha256: "other-hash" }, review)).toThrow(/same snapshot/i);
    const changed = { ...source, entries: [rank("Perk", "a", "Zmieniony atut")] };
    expect(() => buildQualification(changed, review)).toThrow(/rank does not match/i);
  });
});
