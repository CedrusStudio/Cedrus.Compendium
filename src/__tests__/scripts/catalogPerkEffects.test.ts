import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rmdir, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { m6EditorialWording } from "@/domain/characters/combat/m6EditorialWording";
import { perkEffectCatalogSchema, perkEffectSchema } from "@/domain/characters/combat/perkEffects";
import { perkWording } from "@/domain/characters/combat/perkWording";
import { compilePerkEffects, readPerkEffects, verifyPerkEffectCards, writePerkEffects } from "../../../scripts/catalog-local/perkEffects";
import { compilePerkRank } from "../../../scripts/catalog-local/perkEffectsRules";
import { perkPatch } from "../../../scripts/catalog-local/perks";

const revised = (name: string, grade: number, description: string) => {
  const patch = perkPatch({ name, grade, description });
  if (typeof patch.description !== "string") throw new Error("Missing test wording.");
  return patch.description;
};
const compile = (name: string, grade: number, description: string) => compilePerkRank({ name, grade, description });

describe("reviewed perk rank effects", () => {
  it("uses the reviewed dodge values and cumulative essence for the highest rank", () => {
    const dodge = [1, 2, 3].map(grade => compile("Wyszkolenie w unikaniu", grade,
      revised("Wyszkolenie w unikaniu", grade, `Dodaje ${Math.min(grade, 2)} unikania`)));
    expect(dodge).toEqual([1, 2, 3].map(amount =>
      [{ kind: "sheetContribution", application: "sheet", contribution: { target: "defense", field: "dodge", scope: "all", amount } }]));
    expect(compile("Wyszkolenie w unikaniu", 3, "Uniki +2.")).toEqual([expect.objectContaining({ application: "unsupported" })]);

    const increment = [50, 45, 40, 35, 30, 25, 20, 15, 10, 5];
    const totals = [50, 95, 135, 170, 200, 225, 245, 260, 270, 275];
    increment.forEach((value, index) => {
      const grade = index + 1;
      const description = revised("Trwałość Więzi", grade, `Dodaje ${value} esencji`);
      expect(compile("Trwałość Więzi", grade, description)).toEqual([{
        kind: "sheetContribution", application: "sheet",
        contribution: { target: "power", field: "essence", scope: "wiez", amount: totals[index], rankIncrement: value },
      }]);
    });
  });

  it("preserves complete event semantics and keeps adjudication visible", () => {
    const rev = (name: string, grade: number) => perkWording(name, grade)!.revised;
    expect(compile("Riposta", 2, rev("Riposta", 2))).toEqual([expect.objectContaining({
      kind: "riposte", trigger: "loseForcedFencingContest", window: "nextOwnTurn", appliesTo: "eachLandedPhysicalAttack",
      target: "sameOpponent", stacking: "refresh", expiresOnLostTurn: true, amount: 2,
    })]);
    expect(compile("Stalowy Opór", 3, rev("Stalowy Opór", 3))).toEqual([expect.objectContaining({
      kind: "steelResistance", window: "nextAttackEligibleForReductionIncludingCurrent", target: "sameOpponent",
      consumedOnMiss: true, order: "afterResistanceBeforeOtherReduction", amount: 3,
    })]);
    expect(compile("Defensywna walka wręcz", 4, rev("Defensywna walka wręcz", 4))).toEqual([expect.objectContaining({
      kind: "unarmedParry", when: "bothUnarmed", enteredByDefault: true, amount: 4,
    })]);
    const strike = m6EditorialWording("Perk", "Cios za ciosem", 3)!;
    for (const description of [strike.original, strike.m5])
      expect(compile("Cios za ciosem", 3, description)).toEqual([
        expect.objectContaining({ kind: "followUpStrike", trigger: "singlePairOnSameMeleeWeapon",
          count: 1, sides: 8, resolution: "addToSameAttack", otherRepeats: "manual" }),
        expect.objectContaining({ application: "unsupported" }),
      ]);
    expect(compile("Cios za ciosem", 3, strike.revised)).toEqual([expect.objectContaining({ application: "unsupported" })]);
    const altered = rev("Riposta", 2).replace("przeciw niemu", "przeciw każdemu");
    expect(compile("Riposta", 2, altered)).toEqual([expect.objectContaining({ application: "unsupported" })]);
    expect(compile("Riposta", 4, "Parowanie +4.")).toEqual([expect.objectContaining({ application: "unsupported" })]);
    const health = m6EditorialWording("Perk", "Czyrakownik", 1)!;
    for (const description of [health.m5, health.revised])
      expect(compile("Czyrakownik", 1, description)).toEqual([{
        kind: "damagePerHealthLost", application: "event", healthLostPerStep: 5, damagePerStep: 2, resolution: "manual",
      }]);
    expect(compile("Czyrakownik", 1, health.original)).toEqual([expect.objectContaining({ application: "unsupported" })]);
  });

  it("preserves the explicit weapon focus profile choice across approved wordings", () => {
    const { original, m5, revised } = m6EditorialWording("Perk", "Skupienie na Broni", 2)!;
    for (const description of [original, m5, revised])
      expect(compile("Skupienie na Broni", 2, description)).toEqual([{
        kind: "weaponFocus", application: "choice", amountPerDie: 2, subject: "offenseProfile", default: "alreadyEntered",
        eligible: "armedPhysicalIncludingPhantom", excludes: ["unarmed", "spell", "additionalDamageDice"],
      }]);
    expect(compile("Skupienie na Broni", 2, revised + " Także przy zaklęciach."))
      .toEqual([expect.objectContaining({ application: "unsupported" })]);
  });

  it("requires a maneuver choice and rejects loose schema fields and applications", () => {
    for (const [grade, rounds] of [[1, 4], [2, 3]])
    {
      const original = `Zmniejsza czas odnowienia konkretnego manewru o 1 (minimum 1//${rounds}).`;
      const [effect] = compile("Specjalizacja w Manewrach", grade, revised("Specjalizacja w Manewrach", grade, original));
      expect(effect).toEqual({
        kind: "maneuverSpecialization", application: "choice", subject: "knownManeuver",
        cooldownReductionRounds: 1, minimumRoundsBetweenUses: rounds,
      });
      expect(perkEffectSchema.safeParse({ ...effect, period: 0 }).success).toBe(false);
      expect(perkEffectSchema.safeParse({ ...effect, application: "sheet" }).success).toBe(false);
      expect(perkEffectSchema.safeParse({ ...effect, minimumRoundsBetweenUses: 2 }).success).toBe(false);
    }
    expect(compile("Niezbadany atut", 1, "Parowanie +1. Premia trwa do końca tury.")).toEqual([
      expect.objectContaining({ application: "unsupported" }),
    ]);
  });
});

const statistic = { value: 7, bonus: 2, grade: 4, testBonus: 0 };
const dice = { grade: 3, amount: 2, bonus: 4, isPhantom: false };
const weapon = { ...dice, critical: { range: 1, power: 3 } };
const offense = (id: string) => ({
  id, name: id, leadingWeapon: weapon, secondaryWeapon: { ...weapon, isPhantom: true }, damageBonus: dice,
});
const card = {
  id: "card", name: "Example", apiKeys: ["fixture-secret"], perksIds: ["fencing-1", "fencing-3", "focus", "specialization", "focus", "missing"],
  maneuversIds: ["maneuver"], attributes: { fencing: statistic, fortitude: statistic, horsemanship: statistic },
  characteristics: { constitution: statistic },
  health: { vitality: 10, recoveryLevel: 1, toughness: 2, barrier: 3, lethalHealth: 0, lethalRounds: 2, bonus: 0 },
  defenses: [], offenses: [offense("arm"), offense("bow"), offense("fists"), offense("ambiguous"), offense("ambiguous")], powers: [],
};
const ranks = [
  { id: "fencing-1", name: "Większy Fechtunek", grade: 1, description: "Fechtunek (wartość bazowa) +1." },
  { id: "fencing-3", name: "Większy Fechtunek", grade: 3, description: "Fechtunek (wartość bazowa) +3." },
  { id: "focus", name: "Skupienie na Broni", grade: 2, description: "+2 dmg/kość broni." },
  { id: "specialization", name: "Specjalizacja w Manewrach", grade: 1, description: "Zmniejsza czas odnowienia konkretnego manewru o 1 (minimum 1//4)." },
  { id: "reverse-only", name: "Inny", grade: 0, description: "Brak efektu w przeglądzie.", characterIds: ["card"] },
];
const exportRows: Record<string, unknown[]> = { Character: [card], Perk: ranks, Maneuver: [{ id: "maneuver" }, { id: "unassigned" }] };
const sha256 = (bytes: string) => createHash("sha256").update(bytes).digest("hex");

async function fixture(run: (directory: string, exportDir: string) => Promise<void>)
{
  const directory = await mkdtemp(join(tmpdir(), "compendium-perk-effects-"));
  const exportDir = join(directory, "export");
  await mkdir(exportDir);
  try
  {
    const collections = Prisma.dmmf.datamodel.models.map(({ name }) => ({ model: name, count: exportRows[name]?.length ?? 0 }));
    const totalDocuments = collections.reduce((sum, item) => sum + item.count, 0);
    await writeFile(join(exportDir, "_manifest.json"), JSON.stringify({ createdAt: "2026-12-23T00:00:00.000Z", totalDocuments, collections }));
    await Promise.all(collections.map(({ model }) => writeFile(join(exportDir, model + ".json"), JSON.stringify(exportRows[model] ?? []))));
    await run(directory, exportDir);
  }
  finally
  {
    await Promise.all((await readdir(exportDir)).map(file => unlink(join(exportDir, file))));
    await rmdir(exportDir);
    await Promise.all((await readdir(directory)).map(file => unlink(join(directory, file))));
    await rmdir(directory);
  }
}

describe("private perk effect document and card verification", () => {
  it("requires a matching reference digest, schema, backup and reproduced contents", () => fixture(async (dir, backup) => {
    const output = join(dir, "effects.json");
    const { document, sha256: expected } = await writePerkEffects(backup, output);
    expect(document.ranks).toHaveLength(ranks.length);
    expect(await readPerkEffects(output, backup, expected)).toEqual(document);
    expect(await compilePerkEffects(backup)).toEqual(document);
    await expect(writePerkEffects(backup, output)).rejects.toThrow();
    await expect(writePerkEffects(backup, join(backup, "effects.json"))).rejects.toThrow(/outside/);
    await expect(readPerkEffects(output, backup, "0".repeat(64))).rejects.toThrow(/hash mismatch/);

    expect(perkEffectCatalogSchema.safeParse({ ...document, version: 2 }).success).toBe(false);
    expect(perkEffectCatalogSchema.safeParse({ ...document, ranks: [...document.ranks, document.ranks[0]] }).success).toBe(false);
    expect(perkEffectCatalogSchema.safeParse({ ...document, ranks: [{ ...document.ranks[0], coverage: "unsupported" }] }).success).toBe(false);
    const forged = JSON.stringify({ ...document, ranks: document.ranks.slice(1) });
    await writeFile(join(dir, "forged.json"), forged);
    await expect(readPerkEffects(join(dir, "forged.json"), backup, sha256(forged))).rejects.toThrow(/reproduce/);

    const cardPath = join(backup, "Character.json");
    await writeFile(cardPath, (await readFile(cardPath, "utf8")) + "\n");
    await expect(readPerkEffects(output, backup, expected)).rejects.toThrow(/different backup/);
  }));

  it("verifies active card ranks, handles choices by profile and keeps entered totals", () => fixture(async (_dir, backup) => {
    const document = await compilePerkEffects(backup);
    const defaults = await verifyPerkEffectCards(backup, document);
    expect(defaults.cards[0].choices.every(choice => choice.checks.length === 0)).toBe(true);
    expect(defaults.cards[0].choices.find(choice => choice.effect.kind === "weaponFocus")?.effect)
      .toMatchObject({ default: "alreadyEntered", excludes: ["unarmed", "spell", "additionalDamageDice"] });

    const report = await verifyPerkEffectCards(backup, document, [{
      characterId: card.id, maneuverSpecialization: "maneuver",
      weaponFocus: [
        { profileId: "arm", attack: "armedMelee", entry: "included" },
        { profileId: "bow", attack: "ranged", entry: "omitted" },
        { profileId: "fists", attack: "unarmed", entry: "omitted" },
        { profileId: "spell", attack: "spell", entry: "omitted" },
        { profileId: "ambiguous", attack: "armedMelee", entry: "omitted" },
      ],
      sheetBaselines: [
        { perkId: "fencing-3", field: "attributes.fencing.value", valueWithoutPerk: 4 },
        { perkId: "fencing-1", field: "attributes.fencing.value", valueWithoutPerk: 6 },
      ],
    }]);
    expect(report.summary).toMatchObject({ cards: 1, assigned: 6, active: 3, unknownIds: 1, duplicateIds: 1, shadowedIds: 1,
      rejectedChoices: 3, unmatchedBaselines: 1, baselineChecks: 1 });
    const [result] = report.cards;
    expect(result.unknownIds).toEqual(["missing"]);
    expect(result.shadowedIds).toEqual(["fencing-1"]);
    expect(result.active.map(rank => rank.id)).toEqual(["fencing-3", "focus", "specialization"]);
    expect(result.sheet).toEqual([expect.objectContaining({
      enteredFields: [{ field: "attributes.fencing.value", scope: "direct", value: 7 }],
      baselineChecks: [{ field: "attributes.fencing.value", status: "confirmed", expected: 7, stored: 7 }],
    })]);
    expect(result.choices.flatMap(choice => choice.checks)).toEqual([
      { kind: "weaponFocus", profileId: "arm", status: "included", addedPerWeaponDie: 0 },
      { kind: "weaponFocus", profileId: "bow", status: "optionalAddition", addedPerWeaponDie: 2 },
      { kind: "weaponFocus", profileId: "fists", status: "ineligible" },
      { kind: "weaponFocus", profileId: "spell", status: "ineligible" },
      { kind: "weaponFocus", profileId: "ambiguous", status: "ambiguousProfile" },
      { kind: "maneuverSpecialization", maneuverId: "maneuver", status: "confirmedTarget" },
    ]);
    expect(JSON.stringify(report)).not.toContain("fixture-secret");

    const mismatch = await verifyPerkEffectCards(backup, document, [{
      characterId: card.id, maneuverSpecialization: "unassigned",
      sheetBaselines: [{ perkId: "fencing-3", field: "attributes.fencing.value", valueWithoutPerk: 6 }],
    }]);
    expect(mismatch.summary).toMatchObject({ rejectedChoices: 1, differingBaselines: 1 });
    expect(mismatch.cards[0].sheet[0].baselineChecks[0]).toMatchObject({ status: "differs", stored: 7, expected: 9 });
    expect(await readFile(join(backup, "Character.json"), "utf8")).toBe(JSON.stringify([card]));
  }));
});
