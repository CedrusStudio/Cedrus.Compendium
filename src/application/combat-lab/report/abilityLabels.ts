import type { AbilityEvidence, AbilityObservation, AbilityObservationKind } from "@/domain/combat-lab/analysis/abilityEvidence";

const kinds = { maneuver: "Manewr", stance: "Postawa", state: "Stan", perk: "Atut" };

export function abilityLabel({ kind, name, grade, family }: Pick<AbilityEvidence, "kind" | "name" | "grade" | "family">)
{
  return kinds[kind] + " · " + name + (family ? " · wszystkie warianty" : grade > 0 ? " · ranga " + grade : "");
}

const observationLabels: Record<AbilityObservationKind, string> = {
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

const capacityLabels = new Map([
  ["artifice-bonus-queued", "Premia do Fortelu"],
  ["bleeding-applied", "Nałożenie lub przedłużenie krwawienia"],
  ["critical-profile", "Zmiana parametrów krytyka"],
  ["phantom-critical", "Parametry krytyka na kości widmowej"],
]);

export function isDefenseCapacity(detail?: string)
{
  return !capacityLabels.has(detail ?? "");
}

export function capacityLabel(detail?: string)
{
  return capacityLabels.get(detail ?? "") ?? observationLabels.capacity;
}

export function observationLabel({ kind, detail }: Pick<AbilityObservation, "kind" | "detail">)
{
  return kind === "capacity" ? capacityLabel(detail) : observationLabels[kind];
}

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
  ["artifice-bonus-queued", "Przyznano premię do Fortelu na najbliższą własną turę."],
  ["artifice-bonus-active", "Premia do Fortelu zaczęła działać."],
  ["artifice-bonus-expired-unused", "Premia wygasła bez zarejestrowanego użycia."],
  ["artifice-contest", "W tym teście użyto Fortelu z aktywną premią."],
  ["artifice-contest-win-changed", "Premia do Fortelu przesądziła o wygraniu testu. Przy tych samych rzutach i tej samej obronie bez premii byłby remis lub porażka."],
  ["artifice-cunning-reduction", "Przyznaną redukcję obliczono z podwyższonego Fortelu."],
  ["weak-point-dice", "Za każdą usuniętą kość rzucono widmową k4. Oczka zwiększają obrażenia przed obroną."],
  ["weak-point-missed", "Strzał chybił. Nie rzucono widmowymi k4."],
  ["weak-point-no-removed-dice", "Niewrażliwość nie usunęła żadnej kości, więc nie dodano widmowych k4."],
  ["false-feint-spent", "Wykorzystano dodatkową redukcję z Fałszywego Zwodu."],
  ["bleeding-hp", "Rozliczono krwawienie na początku tury celu."],
  ["phantom-critical", "Wybrana widmowa kość obrażeń przejęła parametry krytyka broni."],
  ["phantom-critical-damage", "Widmowa kość zadała dodatkowe obrażenia krytyczne."],
  ["critical-triggered", "Zmiana parametrów zwiększyła obrażenia krytyczne na co najmniej jednej kości przed obroną."],
  ["critical-damage-lost", "Zmiana parametrów zmniejszyła obrażenia krytyczne na co najmniej jednej kości przed obroną."],
  ["sixth-sense-raised-die", "Przeciwnik rzucił podwyższoną kością obrażeń."],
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
  if (detail === "trick-contest") return kind === "failed" ? "Nie wygrano testu spornego." : "Wygrano test sporny.";
  if (detail === "bleeding-applied") return kind === "limited" ? "Czas krwawienia nie wydłużył się." : "Dodano tury krwawienia.";
  if (detail === "critical-profile") return kind === "limited" ? "Parametry krytyka pozostały bez zmian." : "Zmodyfikowano parametry krytyka.";
  if (detail === "converted-die") return kind === "effect" ? "Rzucono zamienioną kością broni." : "Zamieniona kość nie przetrwała obrony.";
  if (detail === "sixth-sense-removal") return kind === "effect" ? "Usunięto dodatkową kość." : "Nie usunięto dodatkowej kości.";
  return receiptDetails.get(detail) ?? (kind === "limited" ? reasons.get(detail) : undefined);
}
