import { normalizeRequirementText } from "@/domain/requirements/normalizeRequirementText";

type PerkAudit = { stage: "sheet" | "profile" | "event" | "manual"; note: string };
type ReviewedFamily = PerkAudit & { ranks: readonly number[] };

const one = [1];
const three = [1, 2, 3];
const twelve = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

// Exact catalog families and reviewed ranks from the W1 backup. This marks
// where to check a rule during review, without deciding whether it was applied.
const families = new Map<string, ReviewedFamily>(Object.entries({
  "Większy Fechtunek": { ranks: twelve, stage: "sheet", note: "Bazowy Fechtunek na karcie zawiera już tę premię. Nie doliczaj jej ponownie do testu ani do wpisanego parowania." },
  "Większy Fortel": { ranks: twelve, stage: "sheet", note: "Sprawdź wartość bazowego Fortelu na karcie i jej udział w testach." },
  "Większa Precyzja": { ranks: twelve, stage: "sheet", note: "Sprawdź wartość bazowej Precyzji na karcie i jej udział w testach." },
  "Większa Walka Wręcz": { ranks: twelve, stage: "sheet", note: "Sprawdź wartość bazowej Walki Wręcz na karcie i jej udział w testach." },
  "Nadtwardość": { ranks: three, stage: "sheet", note: "Sprawdź wartość bazowej twardości na karcie." },
  "Doświadczony Walczak": { ranks: one, stage: "sheet", note: "Porównaj premię do testów Walki Wręcz z premią testową na karcie." },
  "Szybkie Dobieranie Strzał": { ranks: three, stage: "profile", note: "Sprawdź premię do Inicjatywy w profilu i ustal, czy działa poza użyciem łuku." },
  "Skupienie na Broni": { ranks: three, stage: "profile", note: "Premia za każdą kość broni fizycznej jest domyślnie wliczona w profil. Dolicz ją tylko do profilu bez premii, także dla drugiej broni i kości widmowych." },
  "Defensywna walka wręcz": { ranks: [1, 2, 3, 4], stage: "profile", note: "Sprawdź premię do redukcji z parowania, gdy obie strony używają Walki Wręcz." },
  "Napiętnowane Mięśnie": { ranks: three, stage: "profile", note: "Sprawdź premię wyłącznie w testach siłowych w walce wręcz." },
  "Potężne Uderzenie": { ranks: three, stage: "profile", note: "Sprawdź premię do obrażeń Walki Wręcz i ustal, czy dotyczy całego ataku czy jego składnika." },
  "Profesjonalizm": { ranks: one, stage: "profile", note: "Sprawdź pominięcie redukcji jednej kości przy ataku Walki Wręcz." },
  "Sztuka Walki": { ranks: [1, 2], stage: "profile", note: "Sprawdź dodatkowe kości broni Walki Wręcz i ustal ich rangę." },
  "Wyrobiony Instynkt": { ranks: one, stage: "profile", note: "Sprawdź premię do testów przeciw Fortelowi wywołanych przez Walkę Wręcz." },
  "Zwodnicza Technika": { ranks: one, stage: "profile", note: "Sprawdź premię do testów Fortelu dla walczącego wręcz." },
  "Ofensywny Fechtunek": { ranks: one, stage: "profile", note: "Opisana premia do obrażeń wymaga ustalenia pasujących profili i sposobu naliczania." },
  "Odrzucenie Obrony": { ranks: [1, 2], stage: "profile", note: "Sprawdź premię do obrażeń i odpowiadającą jej karę do redukcji." },
  "Cios za ciosem": { ranks: three, stage: "event", note: "Sprawdź dodatkową kość obrażeń po dublecie na kościach broni Walki Wręcz, także przy kilku dubletach." },
  "Krytyczne Znamie": { ranks: three, stage: "event", note: "Sprawdź premię po maksymalnym wyniku wybranej kości, jej limit i przypisanie do tego samego celu." },
  "Riposta": { ranks: three, stage: "event", note: "Sprawdź premię w następnej turze po przegranym teście Fechtunku wymuszonym przez tego samego przeciwnika, w tym moment zużycia premii." },
  "Stalowy Opór": { ranks: three, stage: "event", note: "Sprawdź redukcję po wygranym wymuszonym teście siłowym i ustal, który atak względem tego przeciwnika zużywa premię." },
  "Odpowiednia Dźwignia": { ranks: [1, 2], stage: "manual", note: "Ustal, kiedy i jak można wybrać Zręczność w teście siłowym oraz jak rozliczyć jej część dla rangi 1." },
  "Mglisty Fechtunek": { ranks: one, stage: "manual", note: "Ustal sposób wyznaczenia i zaokrąglenia bazowej rangi kości Fechtunku z Fortelu." },
  "Nieumarły": { ranks: [0, 1, 2, 3], stage: "manual", note: "Sprawdź osobno redukcję krytyków, odporności, niewrażliwości i podatność na nekromancję dla tej rangi." },
  "Większa Inicjatywa": { ranks: twelve, stage: "sheet", note: "Sprawdź bazową Inicjatywę na karcie i jej udział w ustalaniu kolejności." },
  "Większa Wytrwałość": { ranks: three, stage: "sheet", note: "Sprawdź bazową Wytrwałość na karcie. Dodatkowy koszt budowy sprawdź przy zakupie atutu." },
  "Większy Refleks": { ranks: three, stage: "sheet", note: "Sprawdź bazowy Refleks na karcie. Dodatkowy koszt Zręczności sprawdź przy zakupie atutu." },
  "Mistrzostwo w fortelu": { ranks: [1, 2], stage: "sheet", note: "Porównaj premię do testów Fortelu z premią testową na karcie." },
  "Mistrzowski Refleks": { ranks: one, stage: "sheet", note: "Sprawdź rangę kości w testach Refleksu." },
  "Szemrzące Klingi": { ranks: [1, 2], stage: "sheet", note: "Porównaj premię do testów Fechtunku z premią testową na karcie." },
  "Szybkość": { ranks: [1, 2], stage: "sheet", note: "Sprawdź rangę kości w testach Inicjatywy." },
  "Mistrzostwo w skrytobójstwie": { ranks: [1, 2, 3, 4], stage: "profile", note: "Sprawdź widmową kość obrażeń właściwą dla rangi, stosowaną wyłącznie przy ataku z flanki." },
  "Specjalizacja w Broni": { ranks: [1, 2, 3, 4, 5, 6], stage: "profile", note: "Ustal właściwy profil broni i rangę dodatkowej kości broni. Od rangi 2 sprawdź również osobną kość obrażeń." },
  "Przewaga Wysokości": { ranks: one, stage: "manual", note: "Do zwykłej premii za wyższy teren (+1 za kość broni) dodaj 1 pkt obrażeń za każdą kość broni i obrażeń." },
  "Sztuka Wojenna": { ranks: [1, 2], stage: "profile", note: "Przy walce z wyższego terenu dodaj 1 pkt obrażeń na atak w randze 1 albo 2 pkt w randze 2. Ustal przewagę terenu przy danym ataku." },
  "Wyszkolenie w Blokowaniu": { ranks: [1, 2], stage: "profile", note: "Sprawdź premię do blokowania i ustal właściwy element profilu obrony." },
  "Wyszkolenie w Tarczy": { ranks: [3], stage: "profile", note: "Sprawdź premię do blokowania w profilu obrony z tarczą." },
  "Zogniskowanie Broni": { ranks: [1, 2, 3, 4, 5], stage: "profile", note: "W randze 1 sprawdź osobną kość obrażeń k6. W wyższych rangach ustal, której kości obrażeń dotyczy zmiana rangi." },
  "Wyszkolenie w broni": { ranks: [1, 2, 3, 4], stage: "profile", note: "Sprawdź zwiększenie rangi kości broni i ustal, których profili i kości dotyczy." },
  "Wyszkolenie w parowaniu": { ranks: three, stage: "profile", note: "Sprawdź premię do parowania i jej udział w redukcji." },
  "Wyszkolenie w unikaniu": { ranks: three, stage: "profile", note: "Sprawdź premię do unikania według opisu danej rangi oraz właściwe pole obrony." },
  "Wytrawne Strzelectwo": { ranks: three, stage: "profile", note: "Sprawdź premię do obrażeń ataku strzeleckiego i ustal sposób jej naliczania." },
  "Szansa Krytyka": { ranks: [1, 2, 3, 4], stage: "profile", note: "Sprawdź premię do szansy trafienia krytycznego w odpowiednich profilach broni." },
  "Siła Krytyka": { ranks: [1, 2, 3, 4], stage: "profile", note: "Sprawdź premię do siły trafienia krytycznego w odpowiednich profilach broni." },
  "Osłona punktów witalnych": { ranks: [1, 2], stage: "profile", note: "Sprawdź redukcję trafień krytycznych w profilu obrony." },
  "Ryzyko": { ranks: [1, 2], stage: "manual", note: "Sprawdź siłę krytyka, w randze 2 także szansę krytyka, oraz osobno warunek i skutek krytycznego pudła." },
  "Dublet": { ranks: three, stage: "event", note: "Sprawdź dodatkowe obrażenia przy powtórzonym wyniku na wybranych kościach niewidmowych. Zakres wyboru zależy od rangi." },
  "Triple": { ranks: one, stage: "event", note: "Sprawdź dodatkowe obrażenia przy trzech równych wynikach na wybranych kościach. Potwierdź wymóg dotyczący rodzaju kości." },
  "Dynamika": { ranks: one, stage: "event", note: "Sprawdź rozstrzygnięcie remisu Inicjatywy, w tym losowanie, gdy obie strony mają atut." },
  "Krytyczny Grot": { ranks: one, stage: "event", note: "Sprawdź dodatkową kość obrażeń k4 po maksymalnym wyniku testu Precyzji." },
  "Okazyjny Atak": { ranks: three, stage: "event", note: "Sprawdź premię w następnej turze po wygranym teście Refleksu wymuszonym przez tego samego przeciwnika." },
  "Ukratkowy Atak": { ranks: three, stage: "event", note: "Sprawdź premię w następnej turze po wygranym teście Fortelu wymuszonym przez tego samego przeciwnika." },
  "Żądza Krwii": { ranks: one, stage: "event", note: "Sprawdź naliczanie premii za pokonanego przeciwnika, jej limit i wygaśnięcie z końcem walki." },
} satisfies Record<string, ReviewedFamily>).map(([name, family]) => [normalizeRequirementText(name), family]));

export function auditPerkMechanics(name: string, grade: number): PerkAudit
{
  const family = families.get(normalizeRequirementText(name));
  if (!family || !family.ranks.includes(grade))
    return { stage: "manual", note: "Sprawdź opis i warunki tej rangi przed przypisaniem etapu rozliczenia." };

  return { stage: family.stage, note: family.note };
}
