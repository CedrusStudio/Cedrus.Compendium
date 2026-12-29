/** Accepted catalog text, shared by the historical M10 proposal and new duel recognition. */
export function m10Description(name: string, grade: number): string | undefined
{
  switch (name)
  {
    case "Dzikość":
      return `Wykonaj test Siły −${5 - grade} przeciw Sile lub Zręczności. Obrońca wybiera cechę przed rzutem. Po wygranej dodaj do obrażeń połowę swojej Siły, zaokrąglając w dół.`;
    case "Zaczajenie":
      return "Wykonaj test Refleksu −1. Obrońca wybiera test Fortelu albo test z potrojoną wartością Umysłu. Po wygranej dodaj do obrażeń połowę swojego Refleksu, zaokrąglając w dół.";
    case "Zryw Adrenaliny":
      return "Zwiększ bieżące i maksymalne PŻ o wartość Wytrwałości. Po 5 własnych turach usuń premię do maksimum i obniż bieżące PŻ tylko o nadwyżkę.";
    case "Roztarcie":
      return "Zwiększ obrażenia ciosu wręcz o 20% po doliczeniu premii i krytyków, przed redukcją. Zaokrąglij dodatek w dół.";
    case "Antyrozpłatanie":
      return "Przed redukcją odejmij 10% obrażeń bieżącego ataku. Zaokrąglij odejmowaną wartość w górę.";
    case "Diabelska Kaźń":
      return "Jeśli masz kość obrażeń w profilu, dodaj jeszcze jedną tego samego rodzaju.";
    case "Przeszycie":
      return "Cel traci dodatkowo połowę PŻ utraconych wskutek ciosu. Zaokrąglij w dół i nalicz tylko raz.";
    case "Krzyk Banshiee":
      return "Cel wykonuje test Woli o ST 8. Za każdy brakujący punkt otrzymuje 1k4 obrażeń śmiertelnych.";
    case "Plugawy Oddech":
      return `Cel wykonuje test Wytrwałości o ST ${10 + 2 * grade}. Za każdy brakujący punkt otrzymuje 1 nieuchronne obrażenie.`;
    case "Chwyt:Blokada":
      return "Wymaga rękawicy. Wybierz Siłę lub Zręczność. Od bieżącego ataku do końca rundy dodaj wartość wybranej cechy do ogólnej puli redukcji.";
    case "Przebłysk":
      return "Do końca rundy zwiększ o 1 rangę każdej obecnie aktywnej postawy, najwyżej do jej ostatniej rangi. Wyjście z postawy kończy jej premię.";
    case "Strzał Dysonansu":
      return "Po trafieniu cel wykonuje test Zachowania Równowagi o ST 3 + 1 za każde pełne 5 utraconych PŻ. Jeśli nie przekroczy ST, wychodzi ze wszystkich postaw i nie może ich przyjąć do końca swojej najbliższej tury.";
    case "Szachowa Podmiana":
      return "Zmniejsz o połowę rangę każdej kości broni. Zaokrąglij w dół, minimum k2. Za każdą kość broni dodaj widmową kość obrażeń o jej nowej randze.";
    case "Zgromadzenie Siły":
      return "Wymaga dodatniej Siły. Od tego ciosu dodawaj 1 do obrażeń każdego trafionego ataku fizycznego przez tyle rund, ile wynosi Twoja Siła. Wlicz bieżącą rundę.";
    default:
      return undefined;
  }
}
