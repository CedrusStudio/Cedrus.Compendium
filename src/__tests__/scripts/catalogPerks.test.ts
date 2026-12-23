import { describe, it, expect } from "vitest";
import { reviewComplexRule } from "@/domain/characters/combat/complexRules";
import { perkWording } from "@/domain/characters/combat/perkWording";
import { defensiveMartialRank } from "@/domain/combat-lab/engine/unarmed";
import { perkPatch } from "../../../scripts/catalog-local/perks";

describe("local perk review", () =>
{
  it("uses the owner-approved dodge progression, without guessing other progressions", () =>
  {
    for (const grade of [1, 2, 3])
      expect(perkPatch({ name: "Wyszkolenie w unikaniu", grade, description: `Dodaje ${Math.min(grade, 2)} unikania` }))
        .toEqual({ description: `Uniki +${grade}.` });
    expect(perkPatch({ name: "Inny", grade: 3, description: "Dodaje 2 unikania" })).toEqual({ description: "Uniki +2." });
  });

  it("shows each increment and running total for Trwałość Więzi", () =>
  {
    const totals = [50, 95, 135, 170, 200, 225, 245, 260, 270, 275];
    totals.forEach((total, i) => {
      const row = { name: "Trwałość Więzi", grade: i + 1, description: `Dodaje ${50 - i * 5} esencji` };
      const patch = perkPatch(row);
      expect(patch.description).toContain(`+${50 - i * 5}.`);
      expect(patch.description).toContain(`+${total}.`);
      expect(perkPatch({ ...row, ...patch })).toEqual({});
    });
  });

  it("keeps the selected maneuver and its usage floor explicit", () =>
  {
    for (const grade of [1, 2])
    {
      const row = { name: "Specjalizacja w Manewrach", grade,
        description: `Zmniejsza czas odnowienia konkretnego manewru o 1 (minimum 1//${5 - grade}).` };
      expect(perkPatch(row).description).toContain(`raz na ${5 - grade} rundy.`);
    }
  });

  it.each(["Riposta", "Stalowy Opór", "Cios za ciosem", "Defensywna walka wręcz"])(
    "preserves the reviewed trigger for both wordings of %s and rejects changed meaning", name =>
    {
      for (let grade = 1; grade <= (name === "Defensywna walka wręcz" ? 4 : 3); grade++)
      {
        const { original, revised } = perkWording(name, grade)!;
        const row = { name, grade, description: original };
        expect(perkPatch(row)).toEqual({ description: revised });
        const edited = { ...row, description: revised };
        expect(perkPatch(edited)).toEqual({});
        const unknown = { ...row, description: revised + " Także przy remisie." };
        if (name === "Defensywna walka wręcz")
        {
          expect(defensiveMartialRank([edited])).toBe(grade);
          expect(defensiveMartialRank([{ ...row, description: original + " " }])).toBe(0);
          expect(defensiveMartialRank([unknown])).toBe(0);
        }
        else
        {
          expect(reviewComplexRule("Perk", edited)).toEqual(reviewComplexRule("Perk", row));
          expect(reviewComplexRule("Perk", edited)?.support).not.toBe("manual");
          expect(reviewComplexRule("Perk", unknown)?.support).toBe("manual");
        }
      }
    },
  );
});
