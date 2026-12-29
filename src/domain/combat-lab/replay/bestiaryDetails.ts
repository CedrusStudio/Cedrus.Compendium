import type { BestiaryContestDetails } from "../engine/bestiaryTraits";
import type { CombatEvent } from "../engine/CombatLog";

const defenseNames: Record<BestiaryContestDetails["defense"], string> = {
  strength: "Siła",
  dexterity: "Zręczność",
  artifice: "Fortel",
  mind: "3 × Umysł, premia testowa raz",
};

export function bestiaryContestLabel({ kind, base, modifier, defense, damage }: BestiaryContestDetails): string
{
  const [name, trait] = kind === "ferocity" ? ["Dzikość", "Siła"] : ["Zaczajenie", "Refleks"];
  return ` · ${name} · ${trait} ${modifier} vs ${defenseNames[defense]} · podstawa ${base} · ${damage > 0 ? "+" : ""}${damage} obr. do trafienia`;
}

export function adrenalineLabel(event: Extract<CombatEvent, { kind: "adrenaline" }>, name: string): string
{
  const change = event.change === "applied"
    ? `+${event.bonus} aktualnych i maksymalnych PŻ na ${event.ownTurns} własnych tur`
    : "wygasa po ostatniej własnej turze";
  return `Zryw Adrenaliny · ${name} · ${change} · ${event.previousHp}/${event.previousMaxHp} → ${event.remainingHp}/${event.maxHp} PŻ`;
}
