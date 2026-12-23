import { samePairedData } from "./pairedEvents";
import type { CombatantSnapshot } from "../../engine/CombatantSnapshot";
import { COMBAT_RULES_VERSION } from "../../persistence/SavedSimulation";
import { isTacticalPolicyName } from "../../engine/ai/policyNames";
import { runStudy, studyQuestions, type DesignerInput, type Study } from "./study";

export const maxReceiptBytes = 8 * 1024 * 1024;

export const assumptions = [
  "Stały przeciwnik, strategie i pula ziaren. Po różnych decyzjach liczba rzutów może się różnić.",
  "Zwycięstwo przez eliminację i prowadzenie po limicie rund to osobne wyniki.",
  "Jedna para postaci nie wystarcza do oceny balansu całej gry.",
];

export type CompletedStudy = { study: Study; note: string; hypotheticalPrice?: number };

export function exportStudy({ study, note, hypotheticalPrice }: CompletedStudy): string
{
  return JSON.stringify({
    format: "compendium-pairs-1", rulesVersion: COMBAT_RULES_VERSION,
    question: studyQuestions[study.input.change.kind], assumptions,
    input: study.input, comparison: study.comparison, controlWins: study.controlWins, reversed: study.reversed, note, hypotheticalPrice,
  });
}

function checkSnapshot(snapshot: CombatantSnapshot)
{
  const notes = snapshot?.eventNotes ?? [];
  if (!Array.isArray(notes) || !notes.every(note => typeof note?.name === "string" &&
    typeof note.reason === "string" && Number.isFinite(note.grade) && ["partial", "manual", "modeled"].includes(note.support)))
    throw new Error("Nieprawidłowy opis zakresu symulacji.");
  if (typeof snapshot?.id !== "string" || !snapshot.id.trim() || typeof snapshot.name !== "string" ||
    ![snapshot.offenses, snapshot.defenses, snapshot.maneuvers, snapshot.spells, snapshot.buffProfiles].every(Array.isArray) ||
    !snapshot.maneuvers.every(m => typeof m?.id === "string" && typeof m.name === "string" && Array.isArray(m.effects)))
    throw new Error("Niepełny profil uczestnika.");
}

function checkLimits(value: unknown, depth = 0): void
{
  if ((Array.isArray(value) && value.length > 2000) || depth > 48 || (typeof value === "number" && (!Number.isFinite(value) || Math.abs(value) > 1e6)))
    throw new Error("Dane profilu przekraczają limity odtwarzania.");
  if (value && typeof value === "object")
  {
    for (const [key, field] of Object.entries(value))
    {
      if (key === "__proto__" || key === "constructor" || key === "prototype" ||
        ((key === "amount" || key === "grade") && (typeof field !== "number" || Math.abs(field) > 100)))
        throw new Error("Nieobsługiwane dane profilu.");
      checkLimits(field, depth + 1);
    }
  }
}

export function checkProfiles(input: DesignerInput)
{
  for (const snapshot of [input.subject, input.opponent, ...(input.change.kind === "archetype" ? [input.change.replacement] : [])])
  {
    checkSnapshot(snapshot);
    checkLimits(snapshot);
  }
}

/** Run only in the comparison worker. Never use a file's metrics to render a result. */
export function replayStudy(text: string): CompletedStudy
{
  if (new TextEncoder().encode(text).length > maxReceiptBytes) throw new Error("Plik przekracza 8 MiB.");
  const saved = JSON.parse(text);
  if (saved?.format !== "compendium-pairs-1" || saved.rulesVersion !== COMBAT_RULES_VERSION)
    throw new Error("Inny format porównania lub wersja zasad.");
  const { input, note, hypotheticalPrice } = saved;
  if (!input || typeof input.change?.kind !== "string" || !["examples", "roster", "matrix"].includes(input.source) ||
    !Object.hasOwn(studyQuestions, input.change?.kind) ||
    ![input.policyA, input.policyB].every(p => isTacticalPolicyName(p) || ["basicAttack", "value", "greedyDamage"].includes(p)) ||
    typeof note !== "string" || note.length > 2000 ||
    (hypotheticalPrice !== undefined && (!Number.isFinite(hypotheticalPrice) || hypotheticalPrice < 0 || hypotheticalPrice > 100000)))
    throw new Error("Nieprawidłowe dane porównania.");
  checkProfiles(input);
  const study = runStudy(input);
  const completed = { study, note, hypotheticalPrice };
  if (!samePairedData(JSON.parse(exportStudy(completed)), saved))
    throw new Error("Niezgodność z zapisem. Sprawdź wersję aplikacji, założenia i wyniki walk.");
  return completed;
}
