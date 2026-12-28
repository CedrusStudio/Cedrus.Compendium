import { POWER_SCALES } from "@/domain/ai-character-generation/powerTiers";
import type { RecordData } from "../catalog-local/drafts";

export type ReviewRank = { id: string; name: string; grade: number };
export type QualificationDecision = ReviewRank & { category: string };
type Disposition = "manual-rule" | "manual-model" | "manual-scope";
type ReviewQuestion = readonly [Disposition, string];

const questions: Record<string, ReviewQuestion> = {
  "Nieuchwytność": ["manual-rule", "Confirm which Dexterity components set dodge, when the three turns start, and whether later changes recalculate the bonus."],
  "Instynktowny Atak": ["manual-rule", "Confirm when the die is chosen relative to immunity and how the fixed face interacts with per-die bonuses, rerolls and criticals."],
  "Chwyt Szelmy": ["manual-rule", "Confirm which Strength value supplies damage and whether the contest adds to a hit or deals independent damage."],
  "Czinkciarz": ["manual-model", "Resolve the defender's choice between two composite pools and add the margin to the same melee hit."],
  "Instynkt Przetrwania": ["manual-rule", "Confirm which dodge components double, the affected attack window and when the change expires."],
  "Niski Kopniak": ["manual-model", "Resolve the defender's Artifice or Strength choice and add the signed die result to one hit before ordinary mitigation."],
  "Podrzynanie": ["manual-rule", "Confirm the source weapon and the critical range denominator for the selected phantom damage die."],
  "Sztuka Zabijania": ["manual-model", "Resolve the defender's test choice and capture the attacker's base Artifice for one hit."],
  "Zbicie Ciosu": ["manual-rule", "Confirm when and by whom the weapon die is chosen and which attempted attack consumes the penalty."],
  "Zwinny Zwod": ["manual-rule", "Confirm the reaction's start and expiry and whether it affects only the triggering melee attack."],
  "Antyzapał": ["manual-rule", "Confirm whether the defense counts dice declared, retained after immunity, or actually rolled, including phantom and added dice."],
  "Atak Szubrawcy": ["manual-model", "Resolve the composite defense choice and add the rank's phantom die to the same melee hit."],
  "Cios W Słaby Punkt": ["manual-rule", "Confirm whether each phantom die depends on rated immunity or the number of dice removed from this hit."],
  "Falanga Pięści": ["manual-model", "Apply the contested result to echo all eligible weapon dice without opening another damage or reaction window."],
  "Fałszywy Zwód": ["manual-rule", "Confirm the reaction window, the exact number of k2 dice and the reduction pool and expiry."],
  "Podstępny Zwrot": ["manual-rule", "Confirm the next-turn clock, bonus component, scope and refresh behavior."],
  "Przełamanie Gardy": ["manual-model", "Resolve the defender's pool choice and change only this successful melee hit to direct damage."],
  "Rozsądny Strzał": ["manual-model", "Use the final covered accuracy margin to enable one fixed weapon face with per-die critical suppression."],
  "Ruch Skrytobójcy": ["manual-rule", "Confirm the source die choice and which weapon grade, bonus and critical profile the conversion inherits."],
  "Seryjny Strzał": ["manual-rule", "Confirm whether higher ranks choose one die and its corresponding precision penalty or combine their listed values."],
  "Solidny Cios": ["manual-rule", "Confirm the source weapon, recipient die and whether the substitution includes weapon bonuses or critical damage."],
  "Wszystko na Jedną Kartę": ["manual-rule", "Confirm whether critical range zero retains the natural maximum and which weapon pools exchange range for power."],
  "Śmiartelna Precyzja": ["manual-rule", "Confirm legal composite defense combinations, the Artifice value used and affected critical dice."],
  "Błyskawiczny Strzał": ["manual-scope", "Requires an initiative declaration before the shot and an initiative reorder rule for an established duel."],
  "Chłopski Zapał": ["manual-model", "Apply +1 per rolled weapon or damage die, including phantom and added dice, then subtract 1 once from the total hit. The duel needs both the actual dice count and the flat adjustment to that hit."],
  "Defensywny Strzał": ["manual-rule", "Confirm the accuracy penalty component and which target attack spends the damage penalty after a hit."],
  "Dwie Trajektorie": ["manual-model", "Bind separate hand-specific dice, a tie choice and single critical to the selected hit before mitigation."],
  "Gniewny Atak": ["manual-rule", "Confirm the Strength basis, half-value rounding and behavior at nonpositive die grade."],
  "Jager": ["manual-rule", "Confirm legal die choices and limits and how the chosen grade sets the test modifier."],
  "Krwawiący Cios": ["manual-rule", "Confirm when post-barrier HP loss is captured, which actor's turns tick bleeding, and refresh or stacking."],
  "Krytyczne Pchnięcie": ["manual-model", "Increase power for one chosen weapon die, leaving other dice in the same pool unchanged."],
  "Kunszt Obronny": ["manual-rule", "Confirm the die conversion, retained properties, parry source value and the defensive expiry."],
  "Mistrzowski Strzał": ["manual-model", "Translate final shot margin into one phantom damage die inside that hit."],
  "Obusieczne Uderzenie": ["manual-rule", "Confirm the reduction pool and which opposing attack spends the cost, including interruptions and misses."],
  "Penetrujący Strzał": ["manual-rule", "Confirm whether the bypass targets immunity for one die and which Precision component pays the cost."],
  "Podwójne Uderzenie": ["manual-rule", "Confirm the off-hand source die, the removed damage die and ordering relative to immunity."],
  "Potok Strzał": ["manual-rule", "Confirm the selected weapon die and behavior when the conversion would create a rank-zero die."],
  "Przebijający Grot": ["manual-rule", "Confirm the choices of two distinct dice, grade floors and the order relative to immunity."],
  "Przewaga Siły": ["manual-rule", "Confirm the Strength basis, rounding and the explicit two-handed profile requirement."],
  "Rozprawa Fechmistrza": ["manual-model", "Serialize the defender's choice and add one phantom damage die whose grade is the winning margin."],
  "Skrzyżowane Ostrza": ["manual-rule", "Confirm the affected attack and cooldown target, the timing of the increase, and stacking."],
  "Szósty Zmysł": ["manual-rule", "Confirm what weapon immunity removes and which enemy damage dice gain grade in the same window."],
  "Tajemny Sztych": ["manual-rule", "Confirm the Artifice value and behavior when its rounded half would yield a nonpositive die grade."],
  "Wir Ostrzy": ["manual-model", "Add one phantom die to the same hit before reduction while preserving its immunity exemption."],
  "Wyborowy Strzał": ["manual-rule", "Confirm how two accuracy tests determine one hit and which weapon die is rerolled on success."],
  "Żądło": ["manual-rule", "Confirm how each weapon pool converts critical power and range to damage and whether range zero still permits the natural maximum."],
};

const warriorTags = new Set(POWER_SCALES.find(scale => scale.category === "wojownik")!.tags);
const priority = new Set(["Nieuchwytność", "Instynktowny Atak"]);

function strings(value: unknown): string[]
{
  if (!Array.isArray(value) || value.some(item => typeof item !== "string")) throw new Error("Invalid warrior assignment list.");
  return value;
}

/** Use direct character assignments, deduplicated per card, as the reporting denominator. */
export function triageRemaining(
  cards: readonly RecordData[], decisions: readonly QualificationDecision[], originalProfileIds: ReadonlySet<string>,
  resolvedPriorityIds: ReadonlySet<string>,
)
{
  const assignments = new Map<string, number[]>();
  let warriors = 0;
  cards.forEach(card => {
    if (!strings(card.tags).some(tag => warriorTags.has(tag.trim().toLowerCase()))) return;
    warriors++;
    for (const id of new Set(strings(card.maneuversIds)))
    {
      const current = assignments.get(id);
      if (current) current.push(warriors);
      else assignments.set(id, [warriors]);
    }
  });

  const ranks = decisions.flatMap(rank => {
    const positions = assignments.get(rank.id);
    if (!positions || rank.category !== "model-gap" || originalProfileIds.has(rank.id)) return [];
    const ruling = Object.hasOwn(questions, rank.name) ? questions[rank.name] : undefined;
    if (!ruling) throw new Error("Missing triage for " + rank.name + " " + rank.grade + ".");
    const resolved = resolvedPriorityIds.has(rank.id);
    if (resolved && !priority.has(rank.name)) throw new Error("Unexpected automated rank in the manual review queue.");
    return [{
      id: rank.id, name: rank.name, grade: rank.grade, assignments: positions.length, positions,
      priority: priority.has(rank.name),
      disposition: resolved ? "projected" as const : ruling[0],
      nextDecision: resolved ? null : ruling[1],
    }];
  }).sort((a, b) => b.assignments - a.assignments || a.name.localeCompare(b.name, "pl") || a.grade - b.grade);
  return {
    warriors, ranks,
    summary: {
      ranks: ranks.length,
      families: new Set(ranks.map(rank => rank.name)).size,
      assignments: ranks.reduce((sum, rank) => sum + rank.assignments, 0),
      cards: new Set(ranks.flatMap(rank => rank.positions)).size,
      projected: ranks.filter(rank => rank.disposition === "projected").length,
      manual: ranks.filter(rank => rank.disposition !== "projected").length,
      projectedAssignments: ranks.reduce((sum, rank) => sum + (rank.disposition === "projected" ? rank.assignments : 0), 0),
    },
  };
}
