import { assassinDetails } from "./assassinDetails";
/**
 * Human (Polish) one-line label for a single `CombatEvent`, used by the replay
 * scrubber. Pure and deterministic. Names are resolved via a lookup passed in
 * (combatant id → display name) so the domain stays free of UI concerns.
 */

import { roundWindowLabel } from "../effects/roundWindow";
import { warriorDetails } from "./warriorDetails";
import { adrenalineLabel, bestiaryContestLabel, bestiaryHitLabel } from "./bestiaryDetails";
import { actionCostLabel } from "@/domain/characters/combat/CombatActions";
import { describeDefense } from "@/domain/combat-lab/engine/defenseTrace";
import { describeModeContributions, modeSourceLabel } from "@/domain/combat-lab/engine/modeProvenance";
import type { FocusContribution } from "@/domain/characters/combat/warriorPerks";
import type { CombatEvent } from "@/domain/combat-lab/engine/CombatLog";
import { STAT_BUFF_DEFENSE_DICE } from "@/domain/combat-lab/effects/statBuff";
import {
  statusLabelsPl,
  damageTypeLabelsPl,
  controlNounsPl,
  resourceLabelsPl,
} from "@/domain/combat-lab/i18n/labels";
import type { ControlKind } from "@/domain/combat-lab/effects/Effect";

export type NameLookup = (id: string) => string;

const controlLabel = (control: string): string =>
  controlNounsPl[control as ControlKind] ?? control;

function focusLabel(focus?: FocusContribution): string
{
  if (!focus) return "";
  const origin = focus.added ? "doliczone" : "w profilu";
  return ` (Skupienie na Broni ${origin} · ${focus.dice} × ${focus.grade} = +${focus.dice * focus.grade})`;
}

export function describeEvent(event: CombatEvent, nameOf: NameLookup): string
{
  let description = describeBaseEvent(event, nameOf);
  if ("castTime" in event && event.castTime)
  {
    if (event.kind === "attack" || event.kind === "rangedAttack") description += " · atak w akcji standardowej";
    else
    {
      const kind = event.kind === "spellCast" ? "spell" : "maneuver";
      description += " · " + actionCostLabel({ kind, castTime: event.castTime });
      description += event.cooldown ? ` · odnowienie ${event.cooldown} r.` : " · raz na walkę";
      if (event.kind === "spellCast") description += ` · koszt ${event.costEssence} es.`;
    }
  }
  if ("staggered" in event && event.staggered) description += " · oszołomienie, bez krytyków";
  if ("immunityRemoved" in event && event.immunityRemoved) description += ` · niewrażliwość −${event.immunityRemoved}k`;
  if (event.kind === "attack" && event.claws)
  {
    const { own, opponent } = event.claws;
    description += ` · Chwytne Szpony · kości własne ${own}, przeciwnika ${opponent} → +${own + opponent} obr. do ciosu`;
  }
  if (event.kind === "attack" && event.followUpStrike)
  {
    const { grade, roll } = event.followUpStrike;
    description += ` · Cios za ciosem k${grade * 2} → +${roll} obr.`;
  }
  if (event.kind === "attack" && event.followUpStrikePending)
    description += " · Cios za ciosem · układ kości wymaga ręcznego rozliczenia";
  if ("opponentPerk" in event && event.opponentPerk)
  {
    const { perk, rank, initiatorId, wearerId, timing, refreshed } = event.opponentPerk;
    const name = perk === "riposte" ? "Riposta" : "Stalowy Opór";
    const window = timing === "nextOwnTurn" ? "w najbliższej własnej turze"
      : timing === "nextAttack" ? "przy najbliższym ataku tego przeciwnika"
      : "moment i premia do rozliczenia ręcznego";
    description += ` · ${name} (ranga ${rank}, ${nameOf(wearerId)} wobec ${nameOf(initiatorId)}) · ${window}${refreshed ? ", odnowiono premię" : ""}`;
  }
  if ("riposte" in event && event.riposte)
    description += ` · Riposta +${event.riposte.amount} obr. wobec ${nameOf(event.riposte.initiatorId)}`;
  if ("steelResistance" in event && event.steelResistance)
  {
    const { rank, amount, initiatorId } = event.steelResistance;
    const used = "hit" in event && !event.hit ? "zużyta przy chybieniu" : `wykorzystana redukcja ${amount}`;
    description += ` · Stalowy Opór (ranga ${rank}) wobec ${nameOf(initiatorId)} · ${used}`;
  }
  if (event.kind === "contestedTest" && event.bestiaryContest)
    description += bestiaryContestLabel(event.bestiaryContest);
  if ((event.kind === "maneuver" || event.kind === "reaction") && event.flash?.length)
    description += " · " + event.flash.map(({ name, from, to }) => `„${name}” ranga ${from} → ${to}`).join(", ") + " do końca rundy";
  if (event.kind === "maneuver" && event.perfection)
  {
    const { name, grade, ownTurns } = event.perfection;
    description += ` · dodatkowa postawa „${name}” (ranga ${grade}) · własne tury z bieżącą: ${ownTurns}`;
  }
  description += warriorDetails(event);
  if ("assassinDice" in event && event.assassinDice) description += assassinDetails(event.assassinDice);
  if (event.kind === "attack" || event.kind === "rangedAttack") description += bestiaryHitLabel(event);
  if ("devilPunishment" in event && event.devilPunishment)
  {
    const { pool, grade, isPhantom, roll } = event.devilPunishment;
    const poolName = pool === "damageBonus" ? "kości obrażeń" : "dodatkowe kości obrażeń";
    description += ` · Diabelska Kaźń · ${poolName} · k${grade * 2}${isPhantom ? "w" : ""}`
      + (roll === undefined ? " · kość usunięta przez Niewrażliwość" : ` → +${roll} obr.`);
  }
  if ("rend" in event && event.rend)
    description += ` · Roztarcie · 20% z ${event.rend.before} → +${event.rend.bonus} obr.`;
  if (event.kind === "reaction" && event.sixthSense)
    description += " · +1 Niewrażliwości · k" + event.sixthSense.previousGrade * 2 + " → k" + event.sixthSense.grade * 2;
  if (event.kind === "reaction" && event.dodgeGrant !== undefined)
    description += " · uniki +" + event.dodgeGrant + " do końca rundy · zachowano dotychczasowe zużycie";
  if ("deflectedWeapon" in event && event.deflectedWeapon)
    description += " · Zbicie Ciosu · −1 kość " + (event.deflectedWeapon === "leadingWeapon" ? "broni głównej" : "broni dodatkowej");
  if ("antiZeal" in event && event.antiZeal)
    description += " · Antyzapał · rzucone kości " + event.antiZeal.dice + " · wykorzystana redukcja " + event.antiZeal.used;
  if ("antiCleave" in event && event.antiCleave)
    description += ` · Antyrozpłatanie · 10% z ${event.antiCleave.before} → −${event.antiCleave.reduction} obr.`;
  if ("impale" in event && event.impale)
    description += ` · Przeszycie · utracone PŻ ${event.impale.originalHpLoss} → dodatkowe −${event.impale.extraHpLoss} PŻ`;
  if (event.modeSource && event.kind !== "modeLifecycle") description += ` · źródło: ${modeSourceLabel(event.modeSource)}`;
  if ("attackModifiers" in event) description += describeModeContributions(event.attackModifiers);
  if ("defense" in event) description += describeDefense(event.defense);
  if (event.kind === "turnEnd" && event.determinationLeft !== undefined)
    description += event.determinationLeft ? ` · pozostałe tury walki ${event.determinationLeft}` : " · koniec Determinacji, postać wypada z walki";
  if (event.kind === "turnEnd" && event.expiredRiposte)
    description += ` · Riposta wygasa wobec ${event.expiredRiposte.map(source => nameOf(source.initiatorId)).join(", ")}`;
  if (event.kind === "turnEnd" && event.perfectionRemaining !== undefined)
    description += event.perfectionRemaining > 0
      ? ` · Perfekcja · pozostałe własne tury: ${event.perfectionRemaining}` : " · Perfekcja wygasa";
  if (event.kind === "turnEnd" && event.stanceLockEnded)
    description += " · Strzał Dysonansu · koniec blokady postaw";
  return description;
}

function describeBaseEvent(event: CombatEvent, nameOf: NameLookup): string
{
  switch (event.kind)
  {
    case "decision":
    {
      const phases = { stance: "postawa", maneuver: "manewr", reaction: "reakcja", attack: "atak",
        beforeAttack: "przed atakiem", beforeMelee: "przed ciosem", reroll: "przerzut" };
      const parts = ["Decyzja", nameOf(event.actorId), phases[event.phase], event.choice, event.reason];
      if (event.alternative) parts.push(`Alternatywa: ${event.alternative}`);
      if (event.threat)
      {
        const { expectedDamage, possibleFollowUp, controlRisk } = event.threat;
        const estimate = (n: number) => String(Math.round(10 * n) / 10).replace(".", ",");
        parts.push(`Szacunek przed obroną: ${estimate(expectedDamage)} obr.`);
        if (event.threat.expectedBreath !== undefined)
          parts.push("Plugawy Oddech po trafieniu · średnio " + estimate(event.threat.expectedBreath) + " obr. nieuchronnych");
        if (event.threat.impale) parts.push("Przeszycie · dodatkowa utrata PŻ po obronie");
        if (possibleFollowUp > 0) parts.push(`Możliwy kolejny atak: ${estimate(possibleFollowUp)} obr.`);
        if (controlRisk) parts.push("Ryzyko utraty możliwości działania");
      }
      parts.push(`${event.hp} PŻ`, `Natychmiastowa fizyczna ${event.immediate ? "wolna" : "zajęta"}`,
        `Nadnatychmiastowa ${event.instant ? "wolna" : "zajęta"}`);
      return parts.join(" · ");
    }
    case "combatStart":
      return `Początek walki: ${event.combatants.map(c => nameOf(c.id)).join(" vs ")}`;
    case "standUp":
      return `${nameOf(event.actorId)} wstaje po obaleniu. Nowa inicjatywa od kolejnej rundy: ${event.initiative}`;
    case "initiative":
      return `Inicjatywa: ${event.order.map(o => {
        const rolls = event.tieBreakDie && o.tieBreaks?.length
          ? `${o.roll} · rozstrzygnięcie k${event.tieBreakDie}: ${o.tieBreaks.join(" → ")}`
          : [o.roll, ...(o.tieBreaks ?? [])].join(" → ");
        return `${nameOf(o.id)} (${rolls})`;
      }).join(", ")}`;
    case "roundStart":
      return `— Runda ${event.round} —`;
    case "turnStart":
      return `Tura: ${nameOf(event.actorId)}`;
    case "attack":
    {
      const parts: string[] = [];
      if (event.immunityDice > 0) parts.push(`niewrażliwość −${event.immunityDice}k`);
      if (!event.defense && event.resistance > 0) parts.push(`odporność −${event.resistance}`);
      if (!event.defense && event.reduction > 0) parts.push(`redukcja −${event.reduction}`);
      const how = parts.length > 0 ? ` (${parts.join(", ")})` : "";
      return `${nameOf(event.actorId)} atakuje ${nameOf(event.targetId)}: wyrzucono ${event.raw}${focusLabel(event.weaponFocus)}${event.critical ? " (traf. kryt.)" : ""}, zredukowano ${event.reduced}${how} → zadano ${event.dealt} → ${event.remainingHp} HP`;
    }
    case "rangedAttack":
      return event.hit
        ? `${nameOf(event.actorId)} strzela do ${nameOf(event.targetId)}: trafienie (${event.attackRoll} vs ST ${event.st}), wyrzucono ${event.raw}${focusLabel(event.weaponFocus)}${event.critical ? " (traf. kryt.)" : ""}, zredukowano ${event.reduced} → zadano ${event.dealt} → ${event.remainingHp} HP`
        : `${nameOf(event.actorId)} strzela do ${nameOf(event.targetId)}: pudło (${event.attackRoll} vs ST ${event.st})`;
    case "spellCast":
      return event.hit
        ? `${nameOf(event.actorId)} rzuca „${event.spellName}" na ${nameOf(event.targetId)}: trafienie (${event.attackRoll} vs ST ${event.st}), wyrzucono ${event.raw}${event.critical ? " (traf. kryt.)" : ""}, zredukowano ${event.reduced} → zadano ${event.dealt} → ${event.remainingHp} HP (esencja: ${event.remainingEssence})`
        : `${nameOf(event.actorId)} rzuca „${event.spellName}" na ${nameOf(event.targetId)}: pudło (${event.attackRoll} vs ST ${event.st}) (esencja: ${event.remainingEssence})`;
    case "multiplier":
    {
      const what = event.multiplierTarget === "damageDealt" ? "zadawane obrażenia" : "otrzymywane obrażenia";
      return `${nameOf(event.targetId)}: ${what} ×${event.factor} (${event.duration} r.)`;
    }
    case "stanceRank":
      return `${nameOf(event.actorId)}: ranga ${event.target === "state" ? "stanu" : "postawy"} ${event.delta >= 0 ? "+" : ""}${event.delta} (${event.duration} r.)`
        + (event.starts === "nextRound" ? " · od następnej rundy" : "");
    case "stanceChange":
    {
      const when = event.timing === "roundStart" ? "na początku rundy" : event.timing === "beforeAttack" ? "przed atakiem" : "po ataku";
      const from = event.from ? `z „${event.from}" ` : "";
      return `${nameOf(event.actorId)} zmienia postawę ${from}na „${event.to}" (ranga ${event.grade}, ${when})`;
    }
    case "modeLifecycle":
    {
      const changes = {
        entered: "wejście", left: "wyjście", suppressed: "zawieszenie", resumed: "wznowienie",
        rankChanged: "zmiana rangi", rankExpired: "koniec zmiany rangi", effectExpired: "wygaśnięcie premii",
      } as const;
      return `${nameOf(event.actorId)}: ${changes[event.change]} · ${modeSourceLabel(event.modeSource)}`
        + (event.reason ? ` · ${event.reason}` : "");
    }
    case "maneuver":
      return `${nameOf(event.actorId)} używa: ${event.maneuverName}`;
    case "reaction":
      if (event.gloveGuard)
      {
        const trait = event.gloveGuard.trait === "strength" ? "Siła" : "Zręczność";
        return nameOf(event.actorId) + " reaguje manewrem: " + event.maneuverName + " · " + trait
          + " → +" + event.gloveGuard.reduction + " redukcji do końca rundy";
      }
      return `${nameOf(event.actorId)} reaguje manewrem: ${event.maneuverName}`;
    case "damage":
      if (event.bestiarySave)
      {
        const { maneuverName, damageRolls } = event.bestiarySave;
        const dice = damageRolls ? ` · ${damageRolls.faces.length}k${damageRolls.grade * 2}: ${damageRolls.faces.join(" + ")}` : "";
        return `${maneuverName} · ${nameOf(event.targetId)} otrzymuje ${event.amount} obr. ${damageTypeLabelsPl[event.damageType]}${dice} → ${event.remainingHp} HP`;
      }
      return `${nameOf(event.targetId)} otrzymuje ${event.amount} obr. ${damageTypeLabelsPl[event.damageType]} → ${event.remainingHp} HP`;
    case "heal":
      return `${nameOf(event.targetId)} leczy ${event.amount} → ${event.remainingHp} HP`;
    case "adrenaline":
      return adrenalineLabel(event, nameOf(event.targetId));
    case "artificeBonus":
    {
      const timing = { queued: "od następnej własnej tury", active: "premia aktywna", expired: "koniec premii" };
      return nameOf(event.actorId) + " · Podstępny Zwrot · Fortel +" + event.amount + " · " + timing[event.change];
    }
    case "falseFeintExpired":
      return nameOf(event.actorId) + " · Fałszywy Zwód wygasa · niewykorzystana redukcja " + event.remaining;
    case "statusApplied":
      if (event.bleedingStrike)
        return nameOf(event.targetId) + " · Krwawiący Cios · utracone PŻ " + event.bleedingStrike.hpLoss
          + " · pozostałe tury krwawienia " + event.duration;
      if (event.status === "stun" || event.status === "stagger")
        return `${nameOf(event.targetId)}: ${statusLabelsPl[event.status]} (do końca własnej tury, liczba tur ${event.duration})`;
      return `${nameOf(event.targetId)}: ${statusLabelsPl[event.status]} (${event.duration} rund, x${event.stacks})`;
    case "statusTick":
      if (event.bleedingStrike)
        return nameOf(event.targetId) + " · Krwawiący Cios · −" + event.amount + " PŻ → " + event.remainingHp + " PŻ";
      return `${nameOf(event.targetId)}: ${statusLabelsPl[event.status]} zadaje ${event.amount} → ${event.remainingHp} HP`;
    case "statusExpired":
      if (event.bleedingStrike) return nameOf(event.targetId) + " · Krwawiący Cios · koniec krwawienia";
      return `${nameOf(event.targetId)}: ${statusLabelsPl[event.status]} wygasa`;
    case "control":
      if (event.control === "stun")
        return `${nameOf(event.targetId)}: ${controlLabel(event.control)} (do końca własnej tury, liczba tur ${event.duration})`;
      return `${nameOf(event.targetId)}: ${controlLabel(event.control)} (${event.duration} rund)`;
    case "move":
      return `${nameOf(event.targetId)}: ${event.direction === "push" ? "odepchnięty" : "przyciągnięty"} o ${event.distance}`;
    case "resource":
      return `${nameOf(event.targetId)}: ${resourceLabelsPl[event.resource as keyof typeof resourceLabelsPl] ?? event.resource} ${event.delta >= 0 ? "+" : ""}${event.delta}`;
    case "buff":
    {
      if (event.profileId === "roll:meleeDamage")
        return `${nameOf(event.targetId)} — dodatek do najbliższego ciosu w tej turze`;
      const rolls = STAT_BUFF_DEFENSE_DICE.flatMap(({ stat, label }) =>
      {
        const value = event.rolledDefense?.[stat];
        return value === undefined ? [] : [`${label} +${value}`];
      });
      const bonus = rolls.length > 0 ? `, rzut: ${rolls.join(", ")}` : "";
      const window = roundWindowLabel(event) ?? `${event.duration} rund`;
      return `${nameOf(event.targetId)}: ${event.mode === "buff" ? "wzmocnienie" : "osłabienie"} (${window}${bonus})`;
    }
    case "contestedTest":
      return `Test sporny ${nameOf(event.sourceId)} vs ${nameOf(event.targetId)}: ${event.attackerResult} vs ${event.defenderResult} (margines ${event.margin >= 0 ? "+" : ""}${event.margin}) → ${event.win ? "wygrana" : "przegrana"}`;
    case "saveTest":
      if (event.bestiarySave)
      {
        const { grade, value, skill, maneuverName } = event.bestiarySave;
        const stat = skill === "willpower" ? "Wola" : "Wytrwałość";
        const modifier = value < 0 ? ` − ${-value}` : ` + ${value}`;
        const outcome = event.failed ? `porażka (brakuje ${event.failMargin})` : "sukces";
        return `${maneuverName} · ${stat} · ${nameOf(event.targetId)} · k${grade * 2} (${event.roll - value}${modifier} = ${event.roll}) wobec ST ${event.st} · ${outcome}`;
      }
      if (event.shieldAttack)
      {
        const die = event.balanceVariantBonus !== undefined ? `wariant k6 + ${event.balanceVariantBonus}`
          : event.balanceFallback ? "założenie k6 bez premii" : "rzut z karty";
        return `Zachowanie Równowagi · ${nameOf(event.targetId)} · ${die} · wynik ${event.roll}, trzeba przekroczyć ST ${event.st} · `
          + (event.failed ? "obalenie, utrata najbliższej tury" : "cel utrzymał równowagę");
      }
      return `Test ${nameOf(event.targetId)} o ST ${event.st}: wynik ${event.roll} → ${event.failed ? `porażka (o ${event.failMargin})` : "sukces"}`;
    case "chanceRolled":
      return `Rzut na szansę ${event.chance}%: ${event.passed ? "sukces" : "porażka"}`;
    case "pass":
      if (event.reason === "przerwa po strzale") return `${nameOf(event.actorId)} nie wykonuje strzału (przeładowanie)`;
      return `${nameOf(event.actorId)} pomija turę (${event.reason})`;
    case "turnEnd":
      return `Koniec tury: ${nameOf(event.actorId)}`;
    case "combatEnd":
      return event.winnerId
        ? `Koniec walki: zwycięża ${nameOf(event.winnerId)} (${event.reason}, ${event.rounds} rund)`
        : `Koniec walki: remis (${event.reason}, ${event.rounds} rund)`;
  }
}
