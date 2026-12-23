import { reviewEffectAlignment } from "./warriorTextEffects";

type DescriptionInput = {
  kind: "Maneuver" | "Stance" | "State" | "Perk";
  name: string;
  grade: number;
  description: string;
  effects?: unknown;
};

type Rewrite = {
  source: RegExp;
  replacement: string;
  reason: string;
};

const modifiers: Rewrite[] = [
  { source: /^Dodaje (\d+) (kość broni|kości broni)\.$/i, replacement: "Dodatkowe kości broni: $1.", reason: "Wydzielono liczbę dodatkowych kości broni." },
  { source: /^Dodaje (\+?\d+) (obrażenie|obrażenia)\.$/i, replacement: "Dodatkowe obrażenia: $1.", reason: "Wydzielono wartość obrażeń bez określania sposobu ich naliczania." },
  { source: /^Dodaje (\d+k\d+) (?:do )?(parowania|blokowania|uników|odporności|redukcji|niewrażliwości)\.?$/i, replacement: "Dodaje $1 do $2.", reason: "Ujednolicono zapis kości dodawanej do obrony." },
  { source: /^Dodaje (\+\d+) do obrażeń kości broni i kości obrażeń\.$/i, replacement: "Obrażenia kości broni i kości obrażeń $1.", reason: "Zachowano oba rodzaje kości przy zapisie modyfikatora." },
  { source: /^Dodaje (\d+k\d+) obrażeń, odejmuje (\d+) (parowania|blokowania|uników|odporności|redukcji|niewrażliwości)\.$/i, replacement: "Dodaje $1 obrażeń. Odejmuje $2 od $3.", reason: "Rozdzielono dodatkowe obrażenia i karę do obrony." },
  { source: /^Wybierasz kostkę i rzucasz dwiema takimi kostkami; bierzesz lepszy wynik\.$/i, replacement: "Wybierz kostkę. Rzuć dwiema takimi kostkami i weź lepszy wynik.", reason: "Rozpisano wybór kości, rzut i sposób wyboru wyniku." },
  { source: /^Dodaje \+?(\d+) (?:do )?obrażeń\.$/i, replacement: "Obrażenia +$1.", reason: "Zapisano premię do obrażeń jako modyfikator." },
  { source: /^Dodaje \+?(\d+) uników\.$/i, replacement: "Uniki +$1.", reason: "Ujednolicono zapis modyfikatora uników." },
  { source: /^Dodaje \+?(\d+) niewrażliwości (?:i )?\+?(\d+) odporności\.$/i, replacement: "Niewrażliwość +$1. Odporność +$2.", reason: "Rozdzielono modyfikatory niewrażliwości i odporności." },
  { source: /^Zwiększa odporność o (\d+), zmniejsza obrażenia o (\d+)\.$/i, replacement: "Odporność +$1. Obrażenia −$2.", reason: "Zapisano dwa odrębne modyfikatory z ich znakami." },
  { source: /^Testy fechtunku [-−](\d+), parowanie \+(\d+)\.?$/i, replacement: "Testy Fechtunku −$1. Parowanie +$2.", reason: "Oddzielono modyfikator testów Fechtunku od parowania." },
  { source: /^Dodaje (\d+) obraże(?:nie|ń) i (\d+) redukcji\.$/i, replacement: "Obrażenia +$1. Redukcja +$2.", reason: "Rozdzielono modyfikatory obrażeń i redukcji." },
  { source: /^\+(\d+) dmg ?\/ ?kość broni\.$/i, replacement: "Obrażenia +$1 za każdą kość broni.", reason: "Rozwinięto skrót i zachowano sposób naliczania na kość broni." },
];

const rewrites: Rewrite[] = [
  ...modifiers,
  { source: /^Trafienie krytyczne zamiast siły krytyka zadaje kość obrażeń o randze równej \(siła krytyka(?: *([+−-]) *(\d+))?\)\. Ta kość nie może zostać zamieniona w żaden sposób na kość broni\.$/i, replacement: "Przy trafieniu krytycznym zamiast siły krytyka zastosuj kość obrażeń o randze równej sile krytyka $1 $2. Tej kości nie można w żaden sposób zamienić na kość broni.", reason: "Uporządkowano zamianę skutku krytyka i zachowano zakaz konwersji kości." },
  { source: /^Można dodać \+x do dmg za [-−]x od ustalonej inicjatywy \(max (\+\d+)\)\.$/i, replacement: "Możesz obniżyć ustaloną inicjatywę o X, aby zwiększyć obrażenia o X. Maksymalna premia do obrażeń wynosi $1.", reason: "Rozwinięto skróty z zachowaniem opcjonalności, kosztu i limitu." },
  { source: /^Dodaje (\d+) odporności każdemu ze stada\. Tylko jedno na rundę\.$/i, replacement: "Każdy członek stada otrzymuje +$1 do odporności. Limit wynosi jedno użycie na rundę.", reason: "Wskazano grupę i zapisano limit użycia w osobnym zdaniu." },
  { source: /^Dodaje (\d+) odporności i (\d+) redukcji każdemu ze stada\. Tylko jedno na rundę\.$/i, replacement: "Każdy członek stada otrzymuje +$1 do odporności i +$2 do redukcji. Limit wynosi jedno użycie na rundę.", reason: "Wskazano grupę i zapisano limit użycia w osobnym zdaniu." },
  { source: /^Zmniejsza koszt manewrów Harmonii o (\d+) \(min (\d+)\)\.$/i, replacement: "Koszt manewrów Harmonii −$1. Minimalny koszt wynosi $2.", reason: "Oddzielono modyfikator kosztu od minimum." },
  { source: /^Nie można atakować, dodaje (\d+) redukcji i (\d+) odporności\. Nie może być użyta do odpoczynku\.$/i, replacement: "Redukcja +$1. Odporność +$2. Nie możesz atakować. Nie możesz używać tej postawy do odpoczynku.", reason: "Zapisano osobno oba modyfikatory i oba zakazy." },
  { source: /^Dodaje (\d+) obrażeń i (\d+) redukcji lub (\d+) redukcji i (\d+) obrażeń\. Ustalane przed wejściem w postawę\.$/i, replacement: "Przed wejściem w postawę ustala się jeden z wariantów. Obrażenia +$1 i redukcja +$2 lub obrażenia +$4 i redukcja +$3.", reason: "Wskazano moment ustalenia wariantu przed obydwoma wariantami." },
  { source: /^Dodaje (\+\d+) (blokowania|redukcji) jeśli ma się osłonę z prawej i lewej strony\. Dodaje (\+\d+) blokowania jeśli ma się osłonę tylko z jednej strony\. Unieruchamia\. Zeruje refleks przeciwko testom strzeleckim, ale podwaja premię z tarczy przeciwko testom strzeleckim *\+(\d+) za osłonę z każdej ze stron\.$/i, replacement: "Przy osłonie z prawej i lewej strony otrzymujesz $1 do $2. Przy osłonie tylko z jednej strony otrzymujesz $3 do blokowania. Postawa unieruchamia. Przeciwko testom strzeleckim twój refleks wynosi zero, a premia z tarczy jest podwojona, +$4 za osłonę z każdej strony.", reason: "Rozpisano wyjątki osłony i ostrzału z zachowaniem nazwy każdego modyfikatora." },
  { source: /^Wyrzucając dublet na kościach broni walki wręcz dodatkowo otrzymujesz kość obrażeń (k\d+)\.$/i, replacement: "Gdy wyrzucisz dublet na kościach broni do walki wręcz, otrzymujesz dodatkową kość obrażeń $1.", reason: "Uporządkowano warunek dubletu i zachowano rodzaj kości." },
  { source: /^Po przegranym teście fechtunku wymuszonym przez przeciwnika dodaje (\d+) *dmg na następną turę przeciw temu przeciwnikowi\.$/i, replacement: "Gdy przegrasz test Fechtunku wymuszony przez przeciwnika, w następnej turze otrzymujesz +$1 do obrażeń przeciwko temu przeciwnikowi.", reason: "Rozwinięto skrót i zachowano warunek, czas oraz tożsamość przeciwnika." },
  { source: /^Zmniejsza czas odnowienia konkretnego manewru o (\d+) \(minimum (\d+\/\/\d+)\)\.$/i, replacement: "Czas odnowienia konkretnego manewru −$1. Minimum $2.", reason: "Oddzielono modyfikator od czasu minimalnego w zapisie źródłowym." },
  { source: /^Po wygranym teście siłowym wymuszonym przez przeciwnika dodaje (\d+) redukcji na najbliższy atak względem tego przeciwnika\.$/i, replacement: "Gdy wygrasz test siłowy wymuszony przez przeciwnika, otrzymujesz +$1 do redukcji na najbliższy atak względem tego przeciwnika.", reason: "Uporządkowano warunek i zachowano niejednoznaczne odniesienie do ataku." },
];

function reviewQuestions(kind: DescriptionInput["kind"], proposal: string): string[]
{
  const questions: string[] = [];
  if (/^Bazowy Fechtunek \+\d+\.$/i.test(proposal))
    questions.push("Czy premia do bazowego Fechtunku jest już naliczona na karcie postaci?");
  if (/^Uniki \+\d+\.$/.test(proposal))
    questions.push("Czy premia zmienia liczbę uników, wartość uniku czy inną wielkość? Kiedy wygasa?");
  if (/^Niewrażliwość \+\d+\. Odporność \+\d+\.$/.test(proposal))
    questions.push("Kiedy premie zaczynają działać i wygasają? Czy ponowne użycie odświeża ich czas?");
  if (/^Każdy członek stada/.test(proposal))
    questions.push("Kto należy do stada, jak długo trwa premia i kogo obowiązuje limit użycia na rundę?");
  if (/Możesz obniżyć ustaloną inicjatywę/.test(proposal))
    questions.push("Kiedy gracz deklaruje X, na jak długo spada inicjatywa i które obrażenia otrzymują premię?");
  if (/^Koszt manewrów Harmonii/.test(proposal))
    questions.push("Które pole kosztu podlega zmianie i jak rozpoznać manewry Harmonii?");
  if (/Nie możesz atakować\./.test(proposal))
    questions.push("Czy zakaz ataku obejmuje reakcje i ataki wynikające z innych efektów?");
  if (/ustala się jeden z wariantów/.test(proposal))
    questions.push("Kto ustala wariant i kiedy można go zmienić?");
  if (/(?:^|\. |i )obrażenia [−+]\d+(?:\.| i )/i.test(proposal))
    questions.push("Których obrażeń dotyczy modyfikator i czy nalicza się go na całą akcję czy na jej składniki?");
  if (kind === "Stance" || kind === "State")
    questions.push("W którym momencie zaczyna i kończy działać opisany efekt, także przy zmianie aktywnej postawy lub stanu?");
  if (/w następnej turze/i.test(proposal))
    questions.push("Czyja następna tura wyznacza okno efektu i czy premia zużywa się przy pierwszym pasującym ataku?");
  if (/na najbliższy atak względem/i.test(proposal))
    questions.push("Czy chodzi o najbliższy atak tego przeciwnika czy o najbliższy atak przeciwko niemu?");
  if (/\bminimum \d+\/\/\d+/i.test(proposal))
    questions.push("Jak odczytać minimum odnowienia zapisane z podwójnym ukośnikiem?");
  if (/^Obrażenia \+\d+ za każdą kość broni\.$/.test(proposal))
    questions.push("Czy premia za każdą kość broni jest już uwzględniona w profilu ataku?");
  if (/wyrzucisz dublet/i.test(proposal))
    questions.push("Czy kilka dubletów w jednym rzucie daje jedną dodatkową kość czy kilka?");
  if (/podwojona, \+\d+ za osłonę/.test(proposal))
    questions.push("Do której wielkości dolicza się premię za osłonę przy testach strzeleckich i czy podlega ona podwojeniu?");
  if (/zamiast siły krytyka zastosuj/i.test(proposal))
    questions.push("Jak rozliczyć zamianę siły krytyka przy efektach, które ją dodatkowo zmieniają?");
  if (/^Dodatkowe kości broni:/.test(proposal))
    questions.push("Jaka jest ranga dodatkowej kości broni i do którego rzutu się ją dodaje?");
  if (/^Dodatkowe obrażenia:|^Dodaje \d+k\d+ obrażeń\. Odejmuje/.test(proposal))
    questions.push("Czy dodatkowe obrażenia dołącza się do wyniku ataku, czy rozlicza jako odrębny skutek?");
  if (/^Obrażenia kości broni i kości obrażeń/.test(proposal))
    questions.push("Czy modyfikator stosuje się do każdej kości osobno, czy do łącznych obrażeń z wymienionych kości?");
  if (/^Dodaje \d+k\d+ do (?:parowania|blokowania|uników|odporności|redukcji|niewrażliwości)/.test(proposal))
    questions.push("Kiedy rzuca się dodatkową kością obrony i do których zdarzeń dolicza wynik?");
  if (/podwaja premię z parowania do redukcji/i.test(proposal))
    questions.push("Która premia z parowania jest podstawą podwojenia i kiedy zwiększa redukcję?");
  if (/^Wybierz kostkę\. Rzuć dwiema takimi kostkami/.test(proposal))
    questions.push("Z których kości można wybierać i co rozstrzyga, który wynik jest lepszy?");
  if (/(?:^|[^a-ząćęłńóśźż])dmg(?![a-ząćęłńóśźż])/i.test(proposal))
    questions.push("Jak rozwinąć skrót „dmg” w tym opisie z zachowaniem rozróżnienia między zadaniem obrażeń a ich modyfikatorem?");
  return questions;
}

export function reviewDescription(input: DescriptionInput): {
  proposal: string;
  changes: string[];
  questions: string[];
  effectNotes: string[];
}
{
  let proposal = input.description;
  const changes: string[] = [];
  // Compare a normalized view to tolerate export spacing. Keep unmatched source intact.
  const source = input.description.trim().replace(/\s+/g, " ");
  // Owner-reviewed W3 scope applies to these ranks only. Preserve the generic
  // review questions for any other family or changed source wording.
  if (input.kind === "Perk" && Number.isInteger(input.grade) && input.grade > 0)
  {
    if (input.name === "Większy Fechtunek" && input.grade <= 12 && source === `Bazowy Fechtunek +${input.grade}.`)
      return { proposal, changes, questions: [], effectNotes: [] };
    if (input.name === "Skupienie na Broni" && input.grade <= 3 && source === `+${input.grade} dmg/kość broni.`)
    {
      return {
        proposal: `Obrażenia +${input.grade} za każdą rzuconą kość broni w ataku fizycznym. Liczą się obie bronie, także dystansowe, oraz kości widmowe. Premia nie obejmuje dodatkowych kości obrażeń ani zaklęć.`,
        changes: ["Rozwinięto skrót i podano zakres kości potwierdzony przez właściciela zasad."],
        questions: [], effectNotes: [],
      };
    }
  }
  const rewrite = rewrites.find(({ source: pattern }) => pattern.test(source));
  if (rewrite)
  {
    proposal = source.replace(rewrite.source, rewrite.replacement).replace(/ +/g, " ").replace(/ \./g, ".");
    if (proposal !== input.description) changes.push(rewrite.reason);
  }
  return {
    proposal,
    changes,
    questions: reviewQuestions(input.kind, proposal),
    effectNotes: reviewEffectAlignment(proposal, input.effects),
  };
}
