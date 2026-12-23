import type { WarriorDicePool } from "../engine/warriorDice";
import type { CombatEvent } from "../engine/CombatLog";

const pools: Record<WarriorDicePool, string> = {
  leadingWeapon: "broń główna",
  secondaryWeapon: "druga broń",
  damageBonus: "obrażenia",
  additionalDamageBonus: "dodatkowe obrażenia",
  maneuverDamage: "obrażenia manewru",
  extraDie: "dodatkowa kość",
  followUpStrike: "Cios za Ciosem",
};

function dieLabel(die: { pool: WarriorDicePool; index: number; grade: number }): string
{
  return `${pools[die.pool]}, kość ${die.index + 1} (k${die.grade * 2})`;
}

export function warriorDetails(event: CombatEvent): string
{
  if (event.kind === "contestedTest" && event.piercing)
  {
    const { modifier, defense, damage } = event.piercing;
    const skill = defense === "artifice" ? "Fortelowi" : "Fechtunkowi";
    return ` · Przebijające Uderzenie · Fechtunek${modifier ? " +" + modifier : ""} przeciw ${skill} · +${damage} obr. do ciosu`;
  }
  if (event.kind === "reaction" && event.coverBlock !== undefined)
    return ` · do końca rundy blok +${event.coverBlock} i Refleks +1 przeciw strzałom · strzały pomijają blok`;
  if (event.kind === "reaction" && event.secretParry !== undefined)
    return ` · parowanie +${event.secretParry} do końca rundy · zachowano dotychczasowe zużycie`;
  if (event.kind === "reaction" && event.guardParry !== undefined)
    return ` · parowanie +${event.guardParry} · następny atak fizyczny −${event.guardParry} obr.`;
  if (event.kind !== "attack" && event.kind !== "rangedAttack") return "";
  const parts: string[] = [];
  if (event.kind === "rangedAttack" && event.stWithoutCover !== undefined)
  {
    const before = event.stWithoutCover;
    if (before === event.st) parts.push(`Nagła Zasłona · dystans utrzymał ST ${event.st}`);
    else
    {
      const changed = !event.hit && event.attackRoll > before;
      parts.push(`Nagła Zasłona · ST ${before} → ${event.st} · ${changed ? "premia zapobiegła trafieniu" : "wynik bez zmian"}`);
    }
  }
  if (event.kind === "attack" && event.piercingBonus !== undefined)
    parts.push(`Przebijające Uderzenie +${event.piercingBonus} obr.`);
  if (event.revenge) parts.push(`Odwet +${event.revenge} obr.`);
  if (event.guardPenalty)
    parts.push(event.kind === "rangedAttack" && !event.hit ? "Garda · kara zużyta przy chybieniu" : `Garda −${event.guardPenalty} obr.`);
  const { echo, preciseStrike, zeal } = event.warriorDice ?? {};
  if (echo) parts.push(`Echo Ciosu · ${dieLabel(echo)} · ${echo.faces.join(" i ")} → ${echo.kept}`);
  if (preciseStrike)
  {
    const rolls = preciseStrike.rerolls.map(die =>
      `${dieLabel(die)} · ${die.before} → ${die.after}, zostaje ${die.kept}`);
    parts.push(`Precyzyjny Cios (ranga ${preciseStrike.rank}) · ${rolls.join(" / ")}`);
  }
  if (zeal) parts.push(`Zapał Wojownika · ${zeal.dice} ${zeal.dice === 1 ? "kość" : "kości"} → +${zeal.bonus}`);
  return parts.length ? " · " + parts.join(" · ") : "";
}
