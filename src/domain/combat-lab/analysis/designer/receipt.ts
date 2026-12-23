import { samePairedData } from "./pairedEvents";
import { supportsDecisionReplay } from "../../persistence/SavedSimulation";
import { isTacticalPolicyName } from "../../engine/ai/policyNames";
import { runStudy, studyQuestions, type Study } from "./study";

export const maxReceiptBytes = 8 * 1024 * 1024;

export const assumptions = [
  "Stały przeciwnik, strategie i pula ziaren. Po różnych decyzjach liczba rzutów może się różnić.",
  "Zwycięstwo przez eliminację i prowadzenie po limicie rund to osobne wyniki.",
  "Jedna para postaci nie wystarcza do oceny balansu całej gry.",
];

export type CompletedStudy = { study: Study; note: string; hypotheticalPrice?: number };

function receiptData({ study, note, hypotheticalPrice }: CompletedStudy)
{
  return {
    format: "compendium-pairs-1", rulesVersion: study.baseline.rulesVersion,
    question: studyQuestions[study.input.change.kind], assumptions,
    input: study.input, comparison: study.comparison, controlWins: study.controlWins, reversed: study.reversed, note, hypotheticalPrice,
  };
}

export function exportStudy(completed: CompletedStudy): string
{
  return JSON.stringify(receiptData(completed));
}

export { checkProfiles } from "./profileValidation";

/** Run only in the comparison worker. Never use a file's metrics to render a result. */
export function replayStudy(text: string): CompletedStudy
{
  if (new TextEncoder().encode(text).length > maxReceiptBytes) throw new Error("Plik przekracza 8 MiB.");
  const saved = JSON.parse(text);
  if (saved?.format !== "compendium-pairs-1" || !supportsDecisionReplay(saved.rulesVersion))
    throw new Error("Inny format porównania lub wersja zasad.");
  const { input, note, hypotheticalPrice } = saved;
  if (!input || typeof input.change?.kind !== "string" || !["examples", "roster", "matrix"].includes(input.source) ||
    !Object.hasOwn(studyQuestions, input.change?.kind) ||
    ![input.policyA, input.policyB].every(p => isTacticalPolicyName(p) || ["basicAttack", "value", "greedyDamage"].includes(p)) ||
    typeof note !== "string" || note.length > 2000 ||
    (hypotheticalPrice !== undefined && (!Number.isFinite(hypotheticalPrice) || hypotheticalPrice < 0 || hypotheticalPrice > 100000)))
    throw new Error("Nieprawidłowe dane porównania.");
  const study = runStudy(input, saved.rulesVersion);
  const completed = { study, note, hypotheticalPrice };
  // JSON serialization turns nonfinite numbers into null and would hide an invalid recomputation.
  if (!samePairedData(receiptData(completed), saved))
    throw new Error("Niezgodność z zapisem. Sprawdź wersję aplikacji, założenia i wyniki walk.");
  return completed;
}
