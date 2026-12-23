import { describe, expect, it } from "vitest";
import { modePatch } from "../../../scripts/catalog-local/modes";
import type { Mode } from "@/domain/characters/combat/Mode";
import { excludedStanceIds, stanceActionFilter } from "@/domain/characters/combat/sheetModeRules";
import { CreateEmptyCharacter } from "@/domain/characters/Character";
import { effectsAuthoringSchema } from "@/domain/combat-lab/effects/effectAuthoringSchema";
import { groupModeFamilies } from "@/domain/combat-lab/effects/ModeDefinition";
import { statEffectToProfile } from "@/domain/combat-lab/effects/statBuff";
import { warriorModeRank, type ModeSlot } from "@/domain/combat-lab/effects/warriorModes";
import { makeDefense, makeOffense, makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import { greedyDamagePolicy } from "@/domain/combat-lab/engine/ai/policy";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";
import { selectMode } from "@/domain/combat-lab/engine/selectMode";

function entry(name: string, grade: number, description: string): Mode
{
  return { id: name, name, grade, description, price: 2, tags: [] };
}

function patched(slot: ModeSlot, row: Mode): Mode
{
  return { ...row, ...modePatch(slot === "stance" ? "Stance" : "State", row) };
}

function snapshotMode(slot: ModeSlot, row: Mode)
{
  return selectMode(slot, groupModeFamilies([row], slot)[0]!, row.grade);
}

function flat(id: string, damage: number)
{
  const offense = makeOffense(id, 0, 0);
  offense.damageBonus.bonus = damage;
  return offense;
}

describe("local stance and state catalog", () =>
{
  it.each([
    ["stance", "Postawa Defensywna", 6], ["stance", "Postawa Ofensywna", 5],
    ["stance", "Postawa Pełna Defensywna", 2], ["stance", "Postawa Fechmistrza", 3],
    ["stance", "Postawa Kruka", 4], ["state", "Ostrość Umysłu", 1],
    ["state", "Defensywny Rytm", 3], ["state", "Wir Walki", 2],
  ] as const)("keeps reviewed %s %s rank %i identical in fresh snapshots", (slot, name, grade) =>
  {
    const rank = warriorModeRank(slot, name, grade)!;
    const row = { ...entry(name, grade, rank.text), structuredRequirements: rank.requirements };
    const next = patched(slot, row);
    expect(next).toMatchObject({ simulatable: true, unsupportedReason: null, effects: rank.effects });
    expect(next.description).not.toBe(row.description);
    expect(snapshotMode(slot, next)).toEqual(snapshotMode(slot, row));
    expect(patched(slot, next)).toEqual(next);
  });

  it("preserves the full-defense and no-shield restrictions through their existing consumers", () =>
  {
    const defensive = warriorModeRank("stance", "Postawa Pełna Defensywna", 1)!;
    const full = { ...patched("stance", entry("Postawa Pełna Defensywna", 1, defensive.text)), tags: ["defensywa"] };
    const spiral = warriorModeRank("state", "Wir Walki", 4)!;
    const wire = patched("state", entry("Wir Walki", 4, spiral.text));
    const sheet = { ...CreateEmptyCharacter({ name: "Guard", shortName: "G", description: "", tags: [] }),
      stances: [full], states: [wire] };
    expect(excludedStanceIds(sheet, wire.id)).toEqual([full.id]);
    expect(stanceActionFilter(sheet, full.id)?.({ kind: "attack" })).toBe(false);
    const rhythm = warriorModeRank("state", "Defensywny Rytm", 1)!;
    expect(modePatch("State", entry("Defensywny Rytm", 1, rhythm.text))).toEqual({});
  });

  it("keeps a base skill modifier distinct from a test modifier", () =>
  {
    const fencing = warriorModeRank("stance", "Postawa Fechmistrza", 3)!;
    const rhythm = warriorModeRank("state", "Defensywny Rytm", 3)!;
    const a = patched("stance", entry("Postawa Fechmistrza", 3, fencing.text)).effects?.[0];
    const b = patched("state", { ...entry("Defensywny Rytm", 3, rhythm.text), structuredRequirements: rhythm.requirements }).effects?.[0];
    if (a?.type !== "stat" || b?.type !== "stat") throw new Error("Missing stat effect.");
    expect(statEffectToProfile(a).attributes.fencing).toMatchObject({ value: 3, testBonus: 0 });
    expect(statEffectToProfile(b).attributes.fencing).toMatchObject({ value: 0, testBonus: -3 });
    expect(b.requiresNoShield).toBe(true);
    expect(modePatch("Stance", entry("Postawa Tura", 3, "Dodaje 3 do testów siłowych.")))
      .toMatchObject({ description: "Testy siłowe +3.", effects: [], simulatable: false });
  });

  it.each([[1, 1, 1], [2, 2, 1], [3, 3, 2], [4, 4, 3], [5, 6, 5]])(
    "keeps Warlord rank %i dynamic under both exact wordings", (grade, high, low) =>
    {
      const source = grade === 1 ? "Dodaje 1 obrażenie i 1 redukcji."
        : `Dodaje ${high} obrażeń i ${low} redukcji lub ${high} redukcji i ${low} obrażeń. Ustalane przed wejściem w postawę.`;
      const warlord = entry("Postawa Wojmistrza", grade, source);
      const patch = modePatch("Stance", warlord);
      expect(Object.keys(patch)).toEqual(["description"]);
      if (grade > 1)
      {
        expect(patch.description).toContain(`Wariant obrażeń daje +${high} do obrażeń i +${low} do redukcji.`);
        expect(patch.description).toContain(`Wariant redukcji daje +${low} do obrażeń i +${high} do redukcji.`);
      }
      const revised = patched("stance", warlord);
      const family = groupModeFamilies([warlord], "stance")[0]!;
      const revisedFamily = groupModeFamilies([revised], "stance")[0]!;
      expect(revisedFamily).toEqual(family);
      expect(modePatch("Stance", revised)).toEqual({});
      expect(groupModeFamilies([{ ...revised, description: revised.description + " Inna reguła." }], "stance")[0]?.warlordGrades)
        .toEqual([]);
      expect(selectMode("stance", revisedFamily, grade, "attack").variantsByGrade[grade])
        .toMatchObject([{ physicalDamage: high, reductionBonus: low }]);
      expect(selectMode("stance", revisedFamily, grade, "defense").variantsByGrade[grade])
        .toMatchObject([{ physicalDamage: low, reductionBonus: high }]);
    },
  );

  it("applies Szuler III once to a landed physical blow and preserves the spell damage", () =>
  {
    const row = entry("Postawa Szulera", 3, "Zwiększa fortel o 4, zmniejsza refleks o 3, dodaje 2 obrażeń.");
    const next = patched("stance", row);
    expect(effectsAuthoringSchema.parse(next.effects)).toEqual([
      { type: "stat", mode: "self", duration: 0, artifice: 4, reflex: -3, physicalDamage: 2 },
    ]);
    expect(next.description).toBe("Fortel +4. Refleks −3. Obrażenia +2, raz na trafiony atak fizyczny. Premia nie obejmuje czarów.");
    const a = { ...makeSnapshot("A", { offense: flat("blade", 6), initiativeValue: 30, precisionValue: 30 }),
      stance: snapshotMode("stance", next),
      spells: [{ id: "magic", name: "Magic", offense: flat("spell", 10), castTime: "Natychmiastowa" as const, costEssence: 0 }],
    };
    const b = makeSnapshot("B", { offense: flat("return", 0), maxHp: 100 });
    const { events } = runCombat(a, b, { seed: 33, maxRounds: 1, policyA: greedyDamagePolicy });
    expect(events.filter(event => (event.kind === "attack" || event.kind === "spellCast") && event.actorId === a.id))
      .toMatchObject([{ kind: "spellCast", raw: 10 }, { kind: "attack", raw: 8 }]);
  });

  it("moves the exact stated amount from blocking to resistance throughout the round", () =>
  {
    const row = entry("Ciężka Tarcza", 2, "Odejmuje 2 blokowania, dodaje 2 odporności.");
    const stance = snapshotMode("stance", patched("stance", row));
    const a = { ...makeSnapshot("A", { offense: flat("return", 0), defense: makeDefense("shield", { block: 5 }) }), stance };
    const b = makeSnapshot("B", { offense: flat("blade", 12), initiativeValue: 30 });
    const { events } = runCombat(a, b, { seed: 33, maxRounds: 1 });
    expect(events.find(event => event.kind === "attack" && event.actorId === b.id)).toMatchObject({
      raw: 12, resistance: 2, dealt: 7, defense: { spent: { block: 3 } },
    });
  });

  it.each([4, 8, 12, 16])("records the %i-point entry condition for Fortyfikacja and leaves it for manual play", capacity =>
  {
    const row = entry("Postawa Fortyfikacji", capacity / 4,
      `Nie można atakować, zamienia ${capacity} redukcji na ${capacity} odporności. Nie może być użyta do odpoczynku.`);
    const result = modePatch("Stance", row);
    expect(result.description).toBe(`Wejdź w postawę tylko wtedy, gdy masz co najmniej ${capacity} dostępnych punktów redukcji. ` +
      `Zamień ${capacity} redukcji na ${capacity} odporności. Zakaz atakowania i odpoczynku.`);
    expect(result).toMatchObject({ effects: [], simulatable: false, unsupportedReason: expect.stringContaining("warunku wejścia") });
    expect(snapshotMode("stance", patched("stance", row)).variantsByGrade[row.grade]).toEqual([]);
  });

  it("retains the two different defense layers in the three Shield Wall ranks", () =>
  {
    const row = entry("Ściana z tarcz", 3,
      "Dodaje +6 redukcji jeśli ma się osłonę z prawej i lewej strony. Dodaje +3 blokowania jeśli ma się osłonę tylko z jednej strony. " +
      "Unieruchamia. Zeruje refleks przeciwko testom strzeleckim, ale podwaja premię z tarczy przeciwko testom strzeleckim+1 za osłonę z każdej ze stron.");
    const result = modePatch("Stance", row);
    expect(result.description).toMatch(/obu stron daje \+6 redukcji.*jednej strony daje \+3 blokowania/u);
    expect(result).toMatchObject({ effects: [], simulatable: false });
  });

  it("preserves existing assessments and refuses new effects for a changed complete description", () =>
  {
    const source = entry("Postawa Lisa", 3, "Zwiększa fortel o 3, zmniejsza fechtunek o 2.");
    expect(modePatch("Stance", { ...source, effects: [{ type: "stat", mode: "self", duration: 0, strength: 8 }] })).toEqual({});
    expect(modePatch("Stance", { ...source, simulatable: false, unsupportedReason: "Ocena właściciela" })).toEqual({});
    expect(modePatch("Stance", { ...source, description: source.description + " Tylko przeciw czarom." })).toEqual({});
  });
});
