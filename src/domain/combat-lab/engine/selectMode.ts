import { reviewComplexRule } from "@/domain/characters/combat/complexRules";
import { warlordBonuses, type WarlordChoice } from "@/domain/characters/combat/warlord";
import type { ModeFamily } from "../effects/ModeDefinition";
import type { SnapshotMode } from "./CombatantSnapshot";

/** Freeze the variant for this declaration, or its planned first rank-up from I. */
export function selectMode(kind: "state" | "stance", family: ModeFamily, grade: number, choice?: WarlordChoice): SnapshotMode
{
  const { name, tags, variantsByGrade } = family;
  const base = { name, tags, baseGrade: grade, variantsByGrade };
  if (kind === "state") return base;
  const review = reviewComplexRule("Stance", { name, grade, description: "" });
  if (!review) return base;
  const variants: SnapshotMode["variantsByGrade"] = {};
  for (const rank of family.grades) variants[rank] = [];
  if (name !== "Postawa Wojmistrza") return { ...base, review, variantsByGrade: variants };

  const verified = family.warlordGrades ?? [];
  if (!verified.includes(grade)) return {
    ...base, variantsByGrade: variants,
    review: { ...review, support: "manual", reason: "Treść, ranga lub oznaczenie tej postawy wymaga weryfikacji. Nie doliczono premii." },
  };
  const bonus = warlordBonuses(grade, choice);
  for (const rank of verified)
  {
    const pair = warlordBonuses(rank, choice);
    if (pair) variants[rank] = [{
      type: "stat", mode: "self", duration: 1, physicalDamage: pair.damage, reductionBonus: pair.reduction,
    }];
  }
  const choiceName = choice === "attack" ? "obrażeń" : "redukcji";
  return {
    ...base, variantsByGrade: variants, warlordChoice: choice, warlordGrades: verified,
    review: bonus ? {
      ...review,
      support: "partial",
      reason: `Obrażenia fizyczne +${bonus.damage}, redukcja +${bonus.reduction}. ` +
        (choice ? grade === 1 ? `Po awansie Lab stosuje wariant ${choiceName}.`
          : `Wariant ${choiceName} obowiązuje do wyjścia z postawy.`
          : "Przy zmianie rangi bez wskazanego wariantu premia wyższej rangi jest pomijana."),
    } : { ...review, support: "manual", reason: "Nie wybrano wariantu. Lab pomija obie premie do czasu wyboru." },
  };
}
