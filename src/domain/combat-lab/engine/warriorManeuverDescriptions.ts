import type { ManeuverDefinition } from "../effects/ManeuverDefinition";

type Rule = NonNullable<ManeuverDefinition["warrior"]>;
type Description = string | ((grade: number) => string);

const preciseStrikeChoices = [
  "jedną kość obrażeń",
  "jedną kość broni albo jedną kość obrażeń",
  "jedną kość broni, jedną kość obrażeń albo po jednej z każdej kategorii",
  "jedną lub dwie kości wybrane spośród kości broni i obrażeń",
] as const;
const sweepingEnemies = ["dwóch wrogów", "od dwóch do trzech wrogów", "od dwóch do czterech wrogów"] as const;
const shieldAttackModifiers = [" z karą −1", "", " z premią +1"] as const;

/** The post-V2 wording for an already reviewed rule and rank. */
const revisedDescriptions: Partial<Record<Rule, Description>> = {
  revenge: grade => `Jeśli przeciwnik odebrał ci PŻ, możesz dodać +${grade} do obrażeń ciosu wręcz lub fizycznego strzału przeciw niemu.`
    + " Deklaracja zużywa tę możliwość, także przy chybieniu lub przerwaniu manewru."
    + " Następny Odwet przeciw temu przeciwnikowi wymaga, by znów odebrał ci PŻ.",
  guard: "W reakcji na atak, który można parować, oblicz aktualny Fechtunek z premią, bez premii do testu."
    + " Jeśli suma jest dodatnia, dodaj ją do parowania od bieżącego ataku do końca rundy."
    + " Odejmij tę samą wartość od obrażeń najbliższego własnego ataku fizycznego, również w późniejszej rundzie. Chybienie zużywa karę.",
  zeal: "Do obrażeń ciosu wręcz lub fizycznego strzału dodaj +1 za każdą rzuconą kość broni lub obrażeń z rozliczanego rzutu."
    + " Uwzględnij obie bronie oraz kości widmowe i dodatkowe. Każdą kość policz raz, także po przerzucie."
    + " Premia sumuje się ze Skupieniem na Broni.",
  echo: "Przed rzutem obrażeń ciosu wręcz lub fizycznego strzału wybierz jedną kość broni lub obrażeń dostępną po rozliczeniu oszołomienia i Niewrażliwości."
    + " Możesz wybrać kość widmową albo dodatkową. Rzuć wybraną kością dwa razy i zachowaj wyższą liczbę oczek.",
  preciseStrike: grade => "Po rzucie obrażeń ciosu wręcz lub fizycznego strzału, przed rozliczeniem obrony, możesz przerzucić"
    + ` ${preciseStrikeChoices[grade - 1]}. Możesz wybrać także kości widmowe i dodatkowe z dozwolonej kategorii.`
    + " Każdy nowy wynik obowiązuje, nawet jeśli jest gorszy. Akcję i odnowienie nalicz dopiero po wykonaniu przerzutu.",
  suddenCover: grade => "Gdy używasz tarczy, raz na walkę możesz zareagować na atak, który można zablokować, albo na fizyczny strzał."
    + ` Od tego ataku do końca rundy dodaj +${grade} do bloku tarczy przeciw atakom, które można zablokować, oraz +1 do Refleksu przeciw fizycznym strzałom.`
    + " Fizyczny strzał omija blokowanie. Wynik testu Precyzji strzelca musi przekroczyć wyższą z dwóch wartości, ST odległości albo Refleks z premią.",
  secretGuard: "Raz na walkę możesz zareagować na atak, który można parować."
    + " Od tego ataku do końca rundy podwój całe aktualne parowanie wraz z premiami."
    + " Jeśli leżysz, najpierw podziel parowanie przez dwa i zaokrąglij w dół. Po podwojeniu odejmij punkty parowania wydane już w tej rundzie.",
  sweepingStrike: grade => `Zaatakuj ${sweepingEnemies[grade - 1]} w zasięgu, licząc pierwszy cel. Rzuć kośćmi broni i obrażeń raz dla wszystkich.`
    + " Ustal jedną losową kolejność kości niewidmowych. Dla każdego wroga pomiń z początku tej kolejności tyle kości, ile wynosi jego Niewrażliwość."
    + " Pomiń też premie i krytyki odrzuconych kości. Rozlicz osobno obronę i utratę bariery każdego wroga."
    + " Dopiero pozostałą utratę PŻ każdego z nich podziel przez dwa i zaokrąglij w dół.",
  knightlyMove: "Raz na walkę wybierz jedną broń użytą w najbliższym ciosie wręcz."
    + " Dodaj do tego ciosu jedną kość tej broni przed rozliczeniem Niewrażliwości. Kość zachowuje premie, zasady krytyka i właściwość widmową wybranej broni.",
  steelClad: "Raz na walkę możesz zareagować na atak, jeśli masz na sobie ciężką zbroję i co najmniej 10 niewykorzystanych punktów ochrony pancerza."
    + " Od bieżącego ataku do końca rundy zmniejsz tę pulę o 10 i zwiększ Niewrażliwość o 1.",
  shieldAttack: grade => `Przy ciosie wręcz z używaną tarczą wykonaj test sporny Siły${shieldAttackModifiers[grade - 1]}.`
    + " Przed rzutem obrońca wybiera Siłę lub Zręczność. Po wygranej dodaj do ciosu 1 obrażenie oraz 1 za każdy punkt przewagi."
    + " Przy przewadze co najmniej 8 obrońca pozostający w walce po rozliczeniu ciosu testuje Zachowanie Równowagi, także bez utraty PŻ."
    + " ST równa się przewadze. Obrońca rzuca kością z premią z karty, a bez tego talentu rzuca k6 bez premii."
    + " Wynik równy ST lub niższy oznacza obalenie.",
  boxerGuard: "W reakcji na atak bez broni oblicz aktualną Walkę Wręcz z jej premią, bez premii do testu."
    + " Jeśli suma jest dodatnia, zwiększ o nią parowanie przeciw atakom bez broni od bieżącego ataku do końca rundy."
    + " Odejmij tę samą wartość od obrażeń najbliższego własnego ataku fizycznego, również w późniejszej rundzie. Chybienie zużywa karę.",
  sureBlow: "Raz na walkę przy ciosie wręcz, także bez broni, wybierz przed rzutem jedną pozostałą po oszołomieniu i Niewrażliwości kość broni lub obrażeń,"
    + " także widmową albo dodatkową. Po przerzutach, jeśli wynik jest równy randze tej kości lub niższy, przyjmij jej rangę i pomiń krytyk tylko z tej kości.",
  relentlessBlows: grade => "Raz na walkę możesz zadeklarować manewr przy ciosie bez broni przeciw przeciwnikowi walczącemu bez broni."
    + " Wykonaj test sporny Walki Wręcz przeciw Walce Wręcz celu. Jeśli wygrasz, dodawaj +1 do obrażeń swoich ciosów bez broni przeciw temu samemu przeciwnikowi,"
    + ` gdy on również walczy bez broni. Premia obejmuje bieżący cios i trwa ${grade + 1} rundy łącznie z bieżącą.`
    + " Remis lub przegrana w teście nie daje premii z tego użycia.",
  feint: grade => `Do ciosu wręcz dołącz test sporny Fortelu z premią +${2 * grade - 1}. Przed rzutem obrońca wybiera Fechtunek lub Fortel.`
    + " Po wygranej dodaj do obrażeń ciosu całą przewagę z testu. Remis lub przegrana nie daje premii z Finty."
    + " Jeśli łączysz Fintę z Podstępnym Kopnięciem, rozlicz wyniki obu testów osobno.",
  trickKick: "Przed własnym ciosem wręcz zadeklaruj manewr za fizyczną akcję natychmiastową."
    + " Po oknie reakcji wykonaj test sporny Fortelu. Obrońca przed rzutem wybiera Fechtunek lub Fortel."
    + " Po wygranej dodaj +2 do obrażeń tego samego ciosu. Możesz połączyć manewr z Fintą, rozliczając wyniki obu testów osobno.",
  cunningMove: "Raz na walkę możesz zareagować na atak objęty redukcją ogólną, także fizyczny strzał."
    + " Jeśli aktualny Fortel z jego premią, bez premii do testu, jest dodatni, zwiększ o tę wartość pozostałą pulę redukcji ogólnej od bieżącego ataku do końca rundy."
    + " Wydane wcześniej punkty pozostają zużyte.",
};

export function revisedWarriorManeuverDescription(rule: Rule, grade: number): string | undefined
{
  const description = revisedDescriptions[rule];
  return typeof description === "function" ? description(grade) : description;
}

/** Catalog wording when the zero cooldown is already shown next to the rule. */
const oncePerFightDescriptions: Partial<Record<Rule, readonly string[]>> = {
  suddenCover: [1, 2, 3].map(grade => "Gdy używasz tarczy, możesz zareagować na atak, który można zablokować, lub na fizyczny strzał."
    + ` Od tego ataku do końca rundy dodaj +${grade} do bloku tarczy i +1 do Refleksu przeciw fizycznym strzałom.`),
  relentlessBlows: [2, 3, 4].map(rounds => "Gdy oboje walczycie bez broni, wykonaj przeciw celowi test sporny Walki Wręcz."
    + ` Po wygranej każdy twój cios bez broni w ten cel zadaje o 1 obrażenie więcej przez ${rounds} rundy, licząc od bieżącego ciosu.`),
  elusiveness: ["Dodaj aktualną Zręczność do puli uników do końca swojej trzeciej tury. Jeśli trwa twoja tura, licz ją jako pierwszą."],
  sureBlow: ["Przed rzutem w walce wręcz wybierz jedną kość broni lub obrażeń."
    + " Jeśli po przerzutach wynik nie przekracza rangi kości, przyjmij jej rangę i pomiń krytyk tylko z tej kości."],
  cunningMove: ["Jeśli masz dodatni Fortel, dodaj go do puli redukcji ogólnej do końca rundy."],
  secretGuard: ["Do końca rundy podwój całe parowanie. Od podwojonej wartości odejmij punkty wydane w tej rundzie."],
  powerParry: ["Jeśli masz dodatnią Siłę, dodaj ją do puli redukcji ogólnej do końca rundy."],
  knightlyMove: ["Do najbliższego ciosu wręcz dodaj jedną kość wybranej broni użytej w tym ciosie."],
  steelClad: ["Zareaguj na atak, jeśli nosisz ciężką zbroję i masz co najmniej 10 niewykorzystanych punktów ochrony pancerza."
    + " Od tego ataku do końca rundy zmniejsz tę pulę o 10 i zwiększ Niewrażliwość o 1."],
  rawStrength: ["Dodaj jedną trzecią Siły, zaokrągloną w dół, do obrażeń ciosu wręcz i do własnej puli redukcji od deklaracji do końca rundy."],
  hawkStrike: ["Dodaj bazowy Fechtunek bez premii do obrażeń jednego ciosu wręcz."],
};

// Exact M3 readings accepted during the transition. These are never proposed for new records.
const previousShortDescriptions: Partial<Record<Rule, readonly string[]>> = {
  elusiveness: ["W reakcji na atak objęty unikiem dodaj do puli uników aktualną Zręczność z premią, bez modyfikatora testowego."
    + " Premia działa od tego ataku do końca trzeciej własnej tury, licząc trwającą własną turę."],
  sureBlow: ["Przy ciosie wręcz, także bez broni, wybierz przed rzutem jedną kość broni lub obrażeń pozostałą po oszołomieniu i Niewrażliwości, także widmową lub dodatkową."
    + " Jeśli po przerzutach wynik jest równy randze kości lub niższy, przyjmij jej rangę i pomiń krytyk tylko z tej kości."],
  cunningMove: ["W reakcji na atak objęty redukcją ogólną, także fizyczny strzał, oblicz aktualny Fortel z premią, bez premii do testu."
    + " Jeśli suma jest dodatnia, dodaj ją do pozostałej puli redukcji ogólnej od bieżącego ataku do końca rundy."],
  secretGuard: ["W reakcji na atak, który można parować, podwój całe aktualne parowanie z premiami od tego ataku do końca rundy."
    + " Jeśli leżysz, przed podwojeniem podziel parowanie przez dwa i zaokrąglij w dół. Po podwojeniu odejmij parowanie wydane w tej rundzie."],
  powerParry: ["W reakcji na atak objęty redukcją dodaj dodatnią Siłę z premią, bez modyfikatora testowego, do puli redukcji ogólnej od tego ataku do końca rundy."],
  knightlyMove: ["Wybierz jedną broń użytą w najbliższym ciosie wręcz. Przed rozliczeniem Niewrażliwości dodaj do ciosu kość tej broni z jej premiami, zasadami krytyka i właściwością widmową, jeśli ją ma."],
  rawStrength: ["Jedną trzecią Siły z premią, bez modyfikatora testowego, zaokrąglij w dół bez minimum."
    + " Dodaj wynik do obrażeń jednego ciosu wręcz i do własnej puli redukcji od deklaracji do końca rundy."],
  suddenCover: [1, 2, 3].map(grade => "Gdy używasz tarczy, możesz zareagować na atak, który można zablokować, lub na fizyczny strzał."
    + ` Od tego ataku do końca rundy dodaj +${grade} do bloku tarczy i +1 do Refleksu przeciw fizycznym strzałom.`
    + " Strzału fizycznego nie blokujesz. Test Precyzji strzelca musi przekroczyć zarówno ST odległości, jak i Refleks z premią."),
  relentlessBlows: [2, 3, 4].map(rounds => "Przy ciosie bez broni przeciw przeciwnikowi walczącemu bez broni wykonaj test sporny Walki Wręcz przeciw Walce Wręcz celu."
    + ` Tylko wygrana daje +1 do obrażeń bieżącego i kolejnych własnych ciosów bez broni przeciw temu samemu celowi, gdy on także walczy bez broni. Premia trwa ${rounds} rundy łącznie z bieżącą.`),
};

export function previousShortDescription(rule: Rule, grade: number): string | undefined
{
  return previousShortDescriptions[rule]?.[grade - 1];
}

export function shortOncePerFightDescription(rule: Rule, grade: number): string | undefined
{
  return oncePerFightDescriptions[rule]?.[grade - 1];
}
