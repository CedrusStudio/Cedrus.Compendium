import { profileRuleNames } from "../engine/profileRules";
import { duelRuleNames, isDuelRule } from "../engine/duelRules";
import type { DuelContestSkill } from "../engine/duelContestRules";
import { isAdvancedShot, SENSIBLE_SHOT_MARGIN } from "../engine/advancedShots";
import type { WarriorDicePool } from "../engine/warriorDice";
import type { CombatEvent } from "../engine/CombatLog";

const pools: Record<WarriorDicePool, string> = {
  leadingWeapon: "broń główna",
  secondaryWeapon: "broń dodatkowa",
  damageBonus: "obrażenia",
  additionalDamageBonus: "dodatkowe obrażenia",
  sixthSenseDamage: "kość wzmocniona Szóstym Zmysłem",
  weakPointDamage: "widmowe obrażenia Ciosu W Słaby Punkt",
  chessSwapDamage: "widmowe obrażenia podmiany",
  maneuverDamage: "obrażenia manewru",
  shotDamage: "widmowe obrażenia strzału",
  extraDie: "dodatkowa kość",
  followUpStrike: "Cios za Ciosem",
};

function dieLabel(die: { pool: WarriorDicePool; index: number; grade: number }): string
{
  return `${pools[die.pool]}, kość ${die.index + 1} (k${die.grade * 2})`;
}

const contestSkills: Record<DuelContestSkill, string> = {
  fortitude: "Wytrwałość", artifice: "Fortel", fencing: "Fechtunek", martialArt: "Walka Wręcz", strength: "Siła", dexterity: "Zręczność",
};

function duelContestDetails(contest: Extract<CombatEvent, { kind: "contestedTest" }>): string
{
  const receipt = contest.warriorContest;
  if (!receipt || !isDuelRule(receipt.kind) || !receipt.attackerPool || !receipt.defenderPool) return "";
  const { kind, attackerPool, defenderPool, damage, damageType, phantomGrade } = receipt;
  const pool = ({ skills, value, grade }: typeof attackerPool) =>
    `${skills.map(skill => contestSkills[skill]).join(" + ")} (k${grade * 2}${value < 0 ? " − " : " + "}${Math.abs(value)})`;
  const result = !contest.win ? "bez efektu"
    : receipt.falseFeint ? 'k' + receipt.falseFeint.grade * 2 + ' → +' + receipt.falseFeint.reduction + ' redukcji do końca rundy'
    : kind === "falseFeint" ? "przewaga poniżej jednej rangi · bez dodatkowej redukcji"
    : kind === "cunningTurn" ? "premia do Fortelu w następnej turze"
    : kind === "bleedingStrike" ? "krwawienie po utracie PŻ"
    : kind === "deadlyPrecision" ? "siła krytyka broni " + receipt.criticalPowerOverride
    : kind === "strikeDeflection" ? "przygotowana utrata kości broni"
    : damageType ? "cios zadaje obrażenia bezpośrednie"
    : kind === "lowKick" ? "+1k4−1 do ciosu"
    : phantomGrade ? `+1k${phantomGrade * 2}w do ciosu`
    : `${damage >= 0 ? "+" : "−"}${Math.abs(damage)} obr. do ciosu`;
  return ` · ${duelRuleNames[kind]} · ${pool(attackerPool)} kontra ${pool(defenderPool)} · ${result}`;
}

export function warriorDetails(event: CombatEvent): string
{
  if (event.kind === "contestedTest" && event.warriorContest)
  {
    const { kind, modifier, defense, damage, duration } = event.warriorContest;
    if (isDuelRule(kind)) return duelContestDetails(event);
    const label = { ...profileRuleNames, feint: "Finta", trickKick: "Podstępne Kopnięcie", relentlessBlows: "Ustawiczne Ciosy" }[kind];
    const against = { fortitude: "Wytrwałości", artifice: "Fortelowi", fencing: "Fechtunkowi", martialArt: "Walce Wręcz", strength: "Sile", dexterity: "Zręczności" }[defense];
    const skill = kind === "relentlessBlows" || kind === "barrage" ? "Walka Wręcz"
      : kind === "feint" || kind === "trickKick" ? "Fortel" : "Siła";
    const result = duration ? `+1 obr. przez ${duration} r. z bieżącą` : kind === "barrage" || kind === "furiousCharge"
      ? event.win ? "dodatkowa kość broni" : "bez dodatkowej kości"
      : `+${damage} obr. do ciosu`;
    const adjust = (n = 0) => n ? " " + (n > 0 ? "+" : "−") + Math.abs(n) : "";
    return ` · ${label} · ${skill}${adjust(modifier)} przeciw ${against}${adjust(event.warriorContest.defenderModifier)} · ${result}`;
  }
  if (event.kind === "reaction" && event.elusiveness)
  {
    const { dodge, ownTurns } = event.elusiveness;
    return ` · Zręczność ${dodge >= 0 ? "+" : ""}${dodge} do uników do końca ${ownTurns}. własnej tury`;
  }
  if (event.kind === "turnEnd" && event.elusivenessExpired) return " · Nieuchwytność wygasa";
  if (event.kind === "reaction" && event.awareness) return " · +1 Niewrażliwości do końca rundy";
  if (event.kind === "reaction" && event.powerReduction !== undefined)
    return ` · Siła +${event.powerReduction} do puli redukcji ogólnej do końca rundy`;
  if (event.kind === "maneuver" && event.reductionChange)
    return ` · ${event.reductionChange > 0 ? "+" : ""}${event.reductionChange} do własnej puli redukcji do końca rundy`;
  if (event.kind === "reaction" && event.cunningReduction !== undefined)
    return ` · Fortel +${event.cunningReduction} do puli redukcji ogólnej do końca rundy`;
  if (event.kind === "contestedTest" && event.shieldAttack)
  {
    const { modifier, defense, damage } = event.shieldAttack;
    const adjustment = modifier > 0 ? " +1" : modifier < 0 ? " −1" : "";
    return ` · Atak Tarczą · Siła${adjustment} przeciw ${defense === "strength" ? "Sile" : "Zręczności"} · +${damage} obr. do ciosu`;
  }
  if (event.kind === "maneuver" && event.tailBlock !== undefined)
    return ` · blok +${event.tailBlock} do końca rundy`;
  if (event.kind === "maneuver" && event.wingSpread)
  {
    const { resistance, initiativeDelta, resetsOnStandUp } = event.wingSpread;
    const duration = resetsOnStandUp ? "do nowego rzutu po wstaniu" : "do końca walki";
    return ` · odporność +${resistance} do końca rundy · ustalona inicjatywa ${initiativeDelta} ${duration}, kolejność od następnej rundy`;
  }
  if (event.kind === "reaction" && event.vampireBarrier)
  {
    const { gained, remaining } = event.vampireBarrier;
    return ` · +${gained} tymczasowych PŻ do końca rundy, dostępne ${remaining}`;
  }
  if (event.kind === "reaction" && event.devilAegis)
  {
    const { immunity, costEssence, remainingEssence } = event.devilAegis;
    return ` · Niewrażliwość +${immunity} na ten atak · koszt ${costEssence} es., pozostało ${remainingEssence} es.`;
  }
  if (event.kind === "reaction" && event.steelCost !== undefined)
    return ` · pancerz −${event.steelCost}, Niewrażliwość +1 do końca rundy`;
  if (event.kind === "reaction" && event.boxerParry !== undefined)
    return ` · parowanie +${event.boxerParry} przeciw atakom bez broni · następny atak fizyczny −${event.boxerParry} obr.`;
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
  if (event.snakeMove)
  {
    const { criticalPowerBonus, criticalRangeBonus } = event.snakeMove;
    parts.push(`Wężowy Ruch · kości broni w tym ataku: siła krytyka +${criticalPowerBonus}, szansa krytyka +${criticalRangeBonus}`);
  }
  if (event.kind === "rangedAttack" && event.stWithoutCover !== undefined)
  {
    const before = event.stWithoutCover;
    if (before === event.st) parts.push(`Nagła Zasłona · dystans utrzymał ST ${event.st}`);
    else
    {
      const changed = !event.hit && event.attackRoll > before;
      const outcome = changed ? "premia zapobiegła trafieniu"
        : event.warriorShot?.advanced && event.hit ? `przewaga ${event.attackRoll - before} → ${event.attackRoll - event.st}`
        : "wynik bez zmian";
      parts.push(`Nagła Zasłona · ST ${before} → ${event.st} · ${outcome}`);
    }
  }
  if (event.kind === "attack")
  {
    if (event.contestDie)
    {
      const { grade, bonus, isPhantom, roll } = event.contestDie;
      const adjustment = bonus ? `${bonus > 0 ? "+" : "−"}${Math.abs(bonus)}` : "";
      const die = `1k${grade * 2}${isPhantom ? "w" : ""}${adjustment}`;
      parts.push(roll === undefined ? `${die} · kość manewru odrzucona przez Niewrażliwość`
        : `${die} · kość manewru → ${roll}${adjustment && ` ${adjustment} = ${roll + bonus}`} obr.`);
    }
    if (event.martialDamage) parts.push(`Walka Wręcz · korekta obrażeń ${event.martialDamage > 0 ? "+" : ""}${event.martialDamage}`);
    if (event.martialParry) parts.push(`Walka Wręcz · korekta parowania celu ${event.martialParry > 0 ? "+" : ""}${event.martialParry}`);
    if (event.knightWeapon) parts.push(`Rycerski Ruch · +1 kość (${pools[event.knightWeapon]})`);
    if (event.shieldBonus !== undefined) parts.push(`Atak Tarczą +${event.shieldBonus} obr.`);
    if (event.proneWeapon) parts.push(`Cel obalony · +1 kość (${pools[event.proneWeapon]})`);
    if (event.advantageDie) parts.push(`Przeciw nieuzbrojonemu · +1 kość (${pools[event.advantageDie]})`);
  }
  if (event.boxerPenalty)
    parts.push(event.kind === "rangedAttack" && !event.hit ? "Garda Pięściarza · kara zużyta przy chybieniu" : `Garda Pięściarza −${event.boxerPenalty} obr.`);
  if (event.kind === "attack" && event.piercingBonus !== undefined)
    parts.push(`Przebijające Uderzenie +${event.piercingBonus} obr.`);
  if (event.revenge) parts.push(`Odwet +${event.revenge} obr.`);
  if (event.guardPenalty)
    parts.push(event.kind === "rangedAttack" && !event.hit ? "Garda · kara zużyta przy chybieniu" : `Garda −${event.guardPenalty} obr.`);
  if (event.kind === "rangedAttack" && event.shotTest)
  {
    const { maneuver, rolls, precisionBonus, precisionGrade } = event.shotTest;
    const test = `k${2 * precisionGrade} ${precisionBonus < 0 ? "−" : "+"} ${Math.abs(precisionBonus)}`;
    const name = maneuver === "sureShot" ? "Pewny Strzał"
      : isAdvancedShot(maneuver) ? duelRuleNames[maneuver]
      : maneuver !== "steadyShot" ? profileRuleNames[maneuver] : "Stabilny Strzał";
    parts.push(maneuver === "steadyShot"
      ? `Stabilny Strzał · ${test} · ${rolls.join(" i ")} → średnia w górę ${event.attackRoll}`
      : `${name} · Precyzja ${test} → ${event.attackRoll}`);
    const effect = event.warriorShot;
    const advanced = effect?.advanced;
    if (advanced)
    {
      parts.push(`przewaga ${advanced.margin}`);
      if (advanced.hitPenalty !== undefined) parts.push(`kara do trafienia ${advanced.hitPenalty}`);
      if (advanced.phantomDie)
      {
        const { grade, face } = advanced.phantomDie;
        parts.push(`widmowa k${grade * 2}${face !== undefined ? ` → ${face} obr.` : " · bez rzutu"}`);
      }
      if (advanced.placedWeapon)
        parts.push(`${dieLabel(advanced.placedWeapon)} · ustawiono ${advanced.placedWeapon.face} bez krytyka tej kości`);
      else if (maneuver === "sensibleShot" && event.hit)
        parts.push(advanced.margin < SENSIBLE_SHOT_MARGIN
          ? `wymaga przewagi co najmniej ${SENSIBLE_SHOT_MARGIN}` : "brak kości broni do ustawienia");
    }
    if (effect?.damageBonus) parts.push(`dodatek do strzału ${effect.damageBonus} obr.`);
    if (effect?.criticalPowerBonus) parts.push(`siła krytyka +${effect.criticalPowerBonus}`);
    if (effect?.criticalRangeBonus) parts.push(`zasięg krytyka +${effect.criticalRangeBonus}`);
    if (effect?.weaponGradeBonus) parts.push(`ranga kości broni +${effect.weaponGradeBonus}`);
  }
  if (event.kind === "attack" && event.cleaveBonus !== undefined)
    parts.push(`Rozpłatanie · 10% z ${event.raw - event.cleaveBonus} → +${event.cleaveBonus} obr.`);
  if (event.kind === "attack" && event.relentlessBonus)
    parts.push(`Ustawiczne Ciosy · +${event.relentlessBonus} obr. w ten cel`);
  if (event.kind === "attack" && event.attributeHit)
    parts.push(`${profileRuleNames[event.attributeHit.kind]} · dodatek do ciosu ${event.attributeHit.damage} obr.`);
  if (event.kind === "attack" && event.meleeManeuver && "grade" in event.meleeManeuver)
    parts.push(`${profileRuleNames[event.meleeManeuver.kind]} · ranga kości broni +${event.meleeManeuver.grade}`);
  const discarded = event.warriorDice?.discardedWeapon;
  if (discarded) parts.push(`Gniewne Natarcie · ${dieLabel(discarded)} · odrzucono ${discarded.face} z premią i krytykiem`);
  const { echo, preciseStrike, zeal, sureBlow, instinctiveAttack } = event.warriorDice ?? {};
  if (instinctiveAttack)
    parts.push(`Instynktowny Atak · ${dieLabel(instinctiveAttack)} · ustawiono ${instinctiveAttack.face}, bez krytyka i przerzutu`);
  if (echo) parts.push(`Echo Ciosu · ${dieLabel(echo)} · ${echo.faces.join(" i ")} → ${echo.kept}`);
  if (preciseStrike)
  {
    const rolls = preciseStrike.rerolls.map(die =>
      `${dieLabel(die)} · ${die.before} → ${die.after}, zostaje ${die.kept}`);
    parts.push(`Precyzyjny Cios (ranga ${preciseStrike.rank}) · ${rolls.join(" / ")}`);
  }
  if (sureBlow)
    parts.push(`Pewny Cios · ${dieLabel(sureBlow)} · ${sureBlow.face} → ${sureBlow.kept}${sureBlow.criticalSuppressed ? ", bez krytyka tej kości" : ""}`);
  if (zeal) parts.push(`Zapał Wojownika · ${zeal.dice} ${zeal.dice === 1 ? "kość" : "kości"} → +${zeal.bonus}`);
  return parts.length ? " · " + parts.join(" · ") : "";
}
