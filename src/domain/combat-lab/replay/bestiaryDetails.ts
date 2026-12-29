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

export function bestiaryHitLabel(event: Extract<CombatEvent, { kind: "attack" | "rangedAttack" }>): string
{
  let detail = "";
  if (event.kind === "attack" && event.chessSwap)
  {
    const { pools, phantomRolls, phantomTotal } = event.chessSwap;
    const changes = pools.map(({ pool, amount, fromGrade, grade }) => {
      const weapon = pool === "leadingWeapon" ? "broń główna" : "broń dodatkowa";
      return weapon + " " + amount + "k" + fromGrade * 2 + " → " + amount + "k" + grade * 2
        + " i " + amount + "k" + grade * 2 + "w";
    });
    detail += " · Szachowa Podmiana · " + changes.join(", ")
      + " · widmowe obrażenia [" + phantomRolls.join(", ") + "] → +" + phantomTotal;
  }
  if (event.gatherStrength)
  {
    const result = event.kind === "rangedAttack" && !event.hit ? "chybienie, bez obrażeń"
      : event.raw <= 0 ? "po premiach i karach 0 obr." : "+" + event.gatherStrength.damage + " obr.";
    detail += " · Zgromadzenie Siły · " + result
      + " · pozostałe rundy z bieżącą: " + event.gatherStrength.rounds;
  }
  if (event.kind === "rangedAttack" && event.dissonance)
  {
    const { hpLost, st, roll, failed, droppedStances, balanceFallback, balanceVariantBonus } = event.dissonance;
    const test = balanceVariantBonus !== undefined ? `wariant k6 + ${balanceVariantBonus}`
      : balanceFallback ? "założenie k6 bez premii" : "rzut z karty";
    const result = failed ? "blokada postaw do końca najbliższej własnej tury celu" : "cel utrzymał równowagę";
    detail += ` · Strzał Dysonansu · strata PŻ ${hpLost} · Zachowanie Równowagi (${test}) ${roll} wobec ST ${st} · ${result}`;
    if (droppedStances?.length) detail += " · wyjście z postaw " + droppedStances.map(name => `„${name}”`).join(", ");
  }
  return detail;
}
