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
  ["contest-zero", "Wygrany test dał premię równą zero."],
  ["duel-contest-zero", "Wygrany test dał premię równą zero."],
  ["duel-contest-immunity", "Niewrażliwość usunęła dodatkową kość wraz z jej modyfikatorem."],
  ["duel-contest-barrier", "Bariera pochłonęła całe obrażenia ciosu."],
  ["duel-contest-mitigated", "Po rozliczeniu obrony obrażenia wyniosły zero."],
  ["contest-missed", "Atak chybił po wygranym teście."],
  ["heal", "Sam rzut nie potwierdza odzyskania PŻ."],
  ["anti-cleave-missed", "Atak chybił po deklaracji reakcji."],
  ["devil-punishment-immunity", "Niewrażliwość usunęła dodatkową kość."],
  ["shot-no-full-margin", "Przewaga nie osiągnęła pełnego punktu wymaganego do przyznania kości."],
  ["shot-insufficient-margin", "Przewaga w teście trafienia była za mała do ustawienia kości."],
  ["shot-no-surviving-weapon", "Po rozliczeniu obrony zabrakło kości broni do ustawienia."],
]);

const receiptDetails = new Map([
  ["snake-move-critical", "Rozliczono wyższą siłę i szansę krytyka dla kości broni w tym ataku."],
  ["wing-spread-resistance", "Zwiększono odporność do końca rundy."],
  ["wing-spread-initiative", "Obniżono ustalony wynik inicjatywy. Nowa kolejność obowiązuje od następnej rundy."],
  ["vampire-barrier-capacity", "Dodano tymczasowe PŻ do końca rundy."],
  ["vampire-barrier-spent", "Tymczasowe PŻ pochłonęły obrażenia."],
  ["adrenaline-applied", "Zwiększono aktualne i maksymalne PŻ na pięć własnych tur."],
  ["adrenaline-expired", "Przywrócono zwykłe maksimum PŻ i obcięto nadwyżkę."],
  ["devil-aegis-immunity", "Zwiększono Niewrażliwość na jeden atak."],
  ["devil-aegis-essence", "Odjęto koszt ze wspólnej puli esencji."],
  ["glove-guard-capacity", "Dodano wybraną cechę do ogólnej puli redukcji do końca rundy."],
  ["chess-swap-dice", "Obniżono rangi kości broni i dodano widmowe kości obrażeń przed Niewrażliwością."],
  ["flash-rank", "Rozliczono rangę każdej czynnej postawy do końca rundy."],
  ["perfection-entered", "Włączono dodatkową postawę na czas Perfekcji."],
  ["perfection-expired", "Zakończyło się okno Perfekcji."],
  ["dissonance-test", "Rozliczono Zachowanie Równowagi po trafieniu."],
  ["dissonance-missed", "Strzał chybił. Cel nie testował Zachowania Równowagi."],
  ["shot-phantom-die", "Rozliczono widmową kość obrażeń w tym samym strzale."],
  ["shot-placed-weapon", "Ustawiono jedną kość broni na maksimum i pominięto jej krytyk."],
  ["gather-strength-active", "Liczbę rund ustalono z Siły w chwili ataku. Bieżąca runda się liczy."],
  ["gather-strength-clamped", "Po uwzględnieniu premii i kar obrażenia wynoszą zero."],
  ["gather-strength-hit", "Dodano 1 do obrażeń trafionego ataku fizycznego."],
  ["rend-bonus", "Rozliczono 20% sumy ciosu przed obroną."],
  ["devil-punishment-die", "Rozliczono dodatkową kość z wybranej puli obrażeń."],
  ["duel-dodge-capacity", "Zmiana puli uników do końca rundy. Wcześniejsze zużycie pozostaje."],
  ["dice-defense-miss", "Strzał chybił. Reakcja została zużyta."],
  ["dice-defense-interrupted", "Atak nie został rozliczony. Reakcja nie przechodzi na następny cios."],
  ["deflection-weapon", "Sprawdzono utratę kości broni przed Niewrażliwością."],
  ["deflection-contest", "Rozliczono test sporny Zbicia Ciosu przed rzutem na obrażenia."],
  ["duel-contest", "Rozliczono test sporny po reakcji obrońcy."],
  ["duel-contest-hit", "Rozliczono skutek wygranego testu w tym samym ciosie."],
  ["anti-zeal-capacity", "Przyznano redukcję za rzucone kości broni i obrażeń."],
  ["anti-zeal-reduction", "Rozliczono chwilową redukcję przed stałą pulą."],
  ["anti-cleave-reduction", "Odjęto 10% bieżącego ataku z zaokrągleniem w górę."],
  ["impale-health-loss", "Rozliczono połowę pierwotnej straty PŻ z zaokrągleniem w dół."],
  ["bestiary-save-interrupted", "Manewr przerwano przed testem obronnym."],
  ["bestiary-save-eliminated", "Trafienie wyeliminowało cel przed testem obronnym."],
  ["bestiary-save-barrier", "Bariera pochłonęła całe dodatkowe obrażenia."],
  ["bestiary-save-damage", "Rozliczono dodatkowe obrażenia za punkty brakujące w teście obronnym."],
]);

export function traceReason({ kind, detail }: Pick<AbilityObservation, "kind" | "detail">)
{
  return receiptDetails.get(detail) ?? (kind === "limited" ? reasons.get(detail) : undefined);
}
