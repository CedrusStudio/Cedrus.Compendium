import type { AssassinDiceReceipt, CriticalChange } from "../engine/assassinDice";
import { trickRuleNames } from "../engine/trickRules";

const weaponNames = { leadingWeapon: "broń główna", secondaryWeapon: "broń dodatkowa" };
const damageNames = { damageBonus: "obrażenia", additionalDamageBonus: "dodatkowe obrażenia" };

function criticalChanges(changes: CriticalChange[]): string
{
  return changes.map(({ weapon, before, after }) => {
    const range = before.range === after.range ? "" : " · szansa " + before.range + " → " + after.range;
    return weaponNames[weapon] + " · siła krytyka " + before.power + " → " + after.power + range;
  }).join(" · ");
}

export function assassinDetails(dice: AssassinDiceReceipt): string
{
  const { allIn, deadlyPrecision, weakPoint, throatCut, assassinMove, criticalImpact } = dice;
  const parts: string[] = [];
  if (dice.sixthSense)
  {
    const die = dice.sixthSense;
    parts.push(trickRuleNames.sixthSense, "+1 Niewrażliwości", "odrzucono łącznie " + die.removedDice + " (z reakcji " + die.extraRemoved + ")", "k" + die.previousGrade * 2 + " → k" + die.grade * 2
      + (die.isPhantom ? "w" : "") + (die.face === undefined ? " (odrzucona)" : " · wynik " + die.face));
  }
  if (allIn) parts.push(trickRuleNames.allIn, criticalChanges(allIn.changes));
  if (deadlyPrecision) parts.push(trickRuleNames.deadlyPrecision, criticalChanges(deadlyPrecision.changes));
  if (criticalImpact?.gained) parts.push("zyskane obrażenia krytyczne +" + criticalImpact.gained);
  if (criticalImpact?.lost) parts.push("utracone obrażenia krytyczne −" + criticalImpact.lost);
  if (weakPoint) parts.push(trickRuleNames.weakPoint, "usunięte kości " + weakPoint.removedDice,
    weakPoint.faces.length + "k" + weakPoint.grade * 2 + "w → " + weakPoint.faces.join(" + "));
  if (throatCut) parts.push(trickRuleNames.throatCut, damageNames[throatCut.pool] + " · wynik " + throatCut.face,
    weaponNames[throatCut.weapon] + " · obrażenia krytyczne " + throatCut.criticalDamage);
  if (assassinMove) parts.push(trickRuleNames.assassinMove,
    damageNames[assassinMove.pool] + " k" + assassinMove.previousGrade * 2 + " → "
    + weaponNames[assassinMove.weapon] + " k" + assassinMove.grade * 2 + (assassinMove.survived ? "" : " (odrzucona)"));
  return parts.length ? " · " + parts.join(" · ") : "";
}
