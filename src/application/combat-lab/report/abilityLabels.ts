import type { AbilityEvidence, AbilityObservation, AbilityObservationKind } from "@/domain/combat-lab/analysis/abilityEvidence";

const kinds = { maneuver: "Manewr", stance: "Postawa", state: "Stan", perk: "Atut" };

export function abilityLabel({ kind, name, grade, family }: Pick<AbilityEvidence, "kind" | "name" | "grade" | "family">)
{
  return kinds[kind] + " · " + name + (family ? " · wszystkie warianty" : grade > 0 ? " · ranga " + grade : "");
}

export const observationLabels: Record<AbilityObservationKind, string> = {
  declared: "Deklaracja",
  reactive: "Reakcja",
  active: "Aktywacja",
  capacity: "Zmiana puli obrony",
  cost: "Koszt",
  effect: "Potwierdzony efekt",
  failed: "Niepowodzenie",
  interrupted: "Przerwanie",
  limited: "Częściowy ślad",
};

const reasons = new Map([
  ["echo", "Drugi wynik nie poprawił pierwszego."],
  ["preciseStrike", "Przerzut nie zmienił wyniku kości."],
  ["sureBlow", "Minimum nie zmieniło wyniku ani krytyka."],
  ["roll-queued", "Przygotowano modyfikator rzutu. Jego rozliczenie wymaga osobnego śladu."],
  ["scripted-unavailable", "Wybrany krok skryptu był niedostępny."],
  ["no-resolved-attack", "Brak rozliczonego ataku w tym oknie."],
  ["no-effect-receipt", "Brak odrębnego potwierdzenia w zapisie ataku."],
  ["focus-entered-profile", "Profil zawiera ręcznie wpisaną premię."],
  ["focus-no-dice", "Nie rzucono kością objętą premią."],
  ["riposte-expired", "Premia wygasła bez potwierdzonego użycia."],
  ["steel-consumed", "Atak zużył premię bez dodatkowej redukcji."],
  ["heal", "Sam rzut nie potwierdza odzyskania PŻ."],
]);

const receiptDetails = new Map([
  ["snake-move-critical", "Rozliczono wyższą siłę i szansę krytyka dla kości broni w tym ataku."],
  ["wing-spread-resistance", "Zwiększono odporność do końca rundy."],
  ["wing-spread-initiative", "Obniżono ustaloną inicjatywę do końca walki. Nowa kolejność obowiązuje od następnej rundy."],
  ["vampire-barrier-capacity", "Dodano tymczasowe PŻ do końca rundy."],
  ["vampire-barrier-spent", "Tymczasowe PŻ pochłonęły obrażenia."],
  ["devil-aegis-immunity", "Zwiększono Niewrażliwość na jeden atak."],
  ["devil-aegis-essence", "Odjęto koszt ze wspólnej puli esencji."],
]);

export function traceReason({ kind, detail }: Pick<AbilityObservation, "kind" | "detail">)
{
  return receiptDetails.get(detail) ?? (kind === "limited" ? reasons.get(detail) : undefined);
}
