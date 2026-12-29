import type { CombatantSnapshot } from "../../engine/CombatantSnapshot";
import { DISTANCE_ST } from "../../engine/resolveRangedAttack";
import { COMBAT_RULES_VERSION, DUEL_26_RULES_VERSION, DUEL_25_RULES_VERSION, DUEL_24_RULES_VERSION, DUEL_23_RULES_VERSION, DUEL_22_RULES_VERSION, DUEL_14_RULES_VERSION, DUEL_13_RULES_VERSION, supportsDecisionReplay, type SavedSimulationConfiguration } from "../../persistence/SavedSimulation";
import { abilitySeries, type AbilityTotal } from "../abilitySeries";
import { checkAdjustedProfile, checkProfiles } from "./profileValidation";
import { buildVariants, type VariantChange } from "./variants";
import { comparePairedFights, countEliminations, type PairedComparisonResult } from "./pairedComparison";

export type DesignerInput = {
  source: "examples" | "roster" | "matrix";
  subject: CombatantSnapshot;
  opponent: CombatantSnapshot;
  change: VariantChange;
  policyA: string;
  policyB: string;
  seedStart: number;
  count: number;
  maxRounds: number;
};

export type StudyPlan = {
  input: DesignerInput;
  baseline: SavedSimulationConfiguration;
  variant: SavedSimulationConfiguration;
  labels: [string, string];
  control?: { configuration: SavedSimulationConfiguration; price: number };
};

export type StudyResult = {
  comparison: PairedComparisonResult;
  /** Derived from the original seat logs. Recomputed on import, never accepted from a file. */
  evidence: { baseline: AbilityTotal[]; variant: AbilityTotal[] };
  controlWins?: number;
  reversed: { baselineWins: number; variantWins: number; controlWins?: number };
};

export type Study = StudyPlan & StudyResult;

export const studyQuestions = {
  archetype: "Który archetyp lepiej radzi sobie z tym przeciwnikiem?",
  damage: "Jak stała premia do obrażeń zmienia wynik walki?",
  protection: "Ile daje zmiana ochrony pancerza?",
  maneuvers: "Co dają dwa manewry o tej samej cenie?",
};

export function signed(value: number): string
{
  return value > 0 ? "+" + value : String(value);
}

export function prepareStudy(input: DesignerInput, rulesVersion: string = COMBAT_RULES_VERSION): StudyPlan
{
  checkProfiles(input, rulesVersion === COMBAT_RULES_VERSION);
  const { subject, opponent, change, count, seedStart, maxRounds, policyA, policyB } = input;
  if (subject.id === opponent.id || (change.kind === "archetype" && change.replacement.id === opponent.id))
    throw new Error("Wybierz innego przeciwnika niż porównywane postacie.");
  if (change.kind === "archetype" && change.replacement.id === subject.id)
    throw new Error("Wybierz dwa różne archetypy.");
  if ((change.kind === "damage" || change.kind === "protection") && Math.abs(change.delta) > 100)
    throw new Error("Zmiana musi mieścić się w zakresie od −100 do 100.");
  const legacyAegisEssence = rulesVersion !== COMBAT_RULES_VERSION && rulesVersion !== DUEL_26_RULES_VERSION && rulesVersion !== DUEL_25_RULES_VERSION && rulesVersion !== DUEL_24_RULES_VERSION && rulesVersion !== DUEL_23_RULES_VERSION && rulesVersion !== DUEL_22_RULES_VERSION;
  const [first, second] = buildVariants(subject, change, legacyAegisEssence);
  // duel-13/14 receipts checked the original inputs only. Preserve their replay boundary.
  const checkVariant = supportsDecisionReplay(rulesVersion)
    && rulesVersion !== DUEL_13_RULES_VERSION && rulesVersion !== DUEL_14_RULES_VERSION;
  if (checkVariant && (change.kind === "damage" || change.kind === "protection"))
    checkAdjustedProfile(second);
  const configuration = (a: CombatantSnapshot): SavedSimulationConfiguration => ({
    rulesVersion, a, b: opponent, policyA: { name: policyA }, policyB: { name: policyB },
    seedStart, count, maxRounds, distanceST: DISTANCE_ST.normalny,
  });
  const base = { input, baseline: configuration(first), variant: configuration(second) };
  switch (change.kind)
  {
    case "archetype":
      return { ...base, labels: [subject.name, change.replacement.name] };
    case "damage":
    case "protection":
      return { ...base, labels: ["Bez zmiany", (change.kind === "damage" ? "Obrażenia " : "Ochrona ") + signed(change.delta)] };
    case "maneuvers": {
      const left = first.maneuvers.find(m => m.id === change.firstId)!;
      const right = second.maneuvers.find(m => m.id === change.secondId)!;
      const neither = { ...first, maneuvers: first.maneuvers.filter(m => m.id !== left.id) };
      return {
        ...base, labels: [left.name, right.name],
        control: { configuration: configuration(neither), price: left.price },
      };
    }
  }
}

export function runStudy(input: DesignerInput, rulesVersion: string = COMBAT_RULES_VERSION): Study
{
  const plan = prepareStudy(input, rulesVersion);
  const before = abilitySeries(plan.baseline.a, plan.baseline.b);
  const after = abilitySeries(plan.variant.a, plan.variant.b);
  const comparison = comparePairedFights(plan.baseline, plan.variant, pair => {
    before.add(pair.baseline);
    after.add(pair.variant);
  });
  const evidence = { baseline: before.rows(), variant: after.rows() };
  const reversed = {
    baselineWins: countEliminations(plan.baseline, "B"),
    variantWins: countEliminations(plan.variant, "B"),
  };
  if (!plan.control) return { ...plan, comparison, evidence, reversed };
  return {
    ...plan, comparison, evidence, controlWins: countEliminations(plan.control.configuration),
    reversed: { ...reversed, controlWins: countEliminations(plan.control.configuration, "B") },
  };
}

/** Learning price is not a combat input. Hold the common alternative fixed. */
export function priceEffect(wins: number, without: number, count: number, price: number)
{
  const gain = (wins - without) * 100 / count;
  return { gain, perUnit: price > 0 ? gain / price : null };
}
