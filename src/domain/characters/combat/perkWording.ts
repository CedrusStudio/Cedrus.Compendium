import { followUpStrikeDamageGrade } from "./followUpStrike";

type Wording = { original: string; revised: string };

/** Closed list shared by the local editor and the description-sensitive readers. */
export function perkWording(name: string, grade: number): Wording | undefined
{
  if (!Number.isInteger(grade) || grade < 1) return;
  if (name === "Defensywna walka wręcz" && grade <= 4)
    return {
      original: `Dodaje ${grade} redukcji z parowania walcząc wręcz przeciwko przeciwnikowi używającemu walki wręcz.`,
      revised: `Gdy walczysz bez broni, dodaj +${grade} do parowania wyłącznie przeciw atakowi bez broni.`,
    };
  if (grade > 3) return;
  switch (name)
  {
    case "Riposta":
      return {
        original: `Po przegranym teście fechtunku wymuszonym przez przeciwnika dodaje ${grade}dmg na następną turę przeciw temu przeciwnikowi.`,
        revised: `Jeśli przegrasz wymuszony przez przeciwnika test Fechtunku, w następnej własnej turze dodaj +${grade} do obrażeń każdego trafionego ataku fizycznego przeciw niemu. Remis nie daje premii. Kolejne wyzwolenie odświeża premię bez kumulacji. Utrata tury powoduje utratę premii.`,
      };
    case "Stalowy Opór":
      return {
        original: `Po wygranym teście siłowym wymuszonym przez przeciwnika dodaje ${grade} redukcji na najbliższy atak względem tego przeciwnika.`,
        revised: `Jeśli wygrasz wymuszony przez przeciwnika test Siły, zyskujesz +${grade} do redukcji przeciw jego najbliższemu atakowi objętemu redukcją. Może to być już bieżący cios, także po Ataku Tarczą. Najpierw rozlicz odporność. Wydaj premię przed pozostałymi warstwami redukcji. Chybienie zużywa premię. Remis jej nie daje. Kolejne wyzwolenie odświeża ją bez kumulacji.`,
      };
    case "Cios za ciosem": {
      const sides = 2 * followUpStrikeDamageGrade(grade)!;
      return {
        original: `Wyrzucając dublet na kościach broni walki wręcz dodatkowo otrzymujesz kość obrażeń k${sides}.`,
        revised: `Gdy wyrzucisz dublet na kościach broni w walce wręcz, dodaj do ciosu dodatkową kość obrażeń 1k${sides}.`,
      };
    }
  }
}

export function acceptsPerkWording(name: string, grade: number, description: string | undefined): boolean
{
  const wording = perkWording(name, grade);
  const text = name === "Defensywna walka wręcz" ? description : description?.trim().replace(/\s+/gu, " ");
  return !!wording && (text === wording.original || text === wording.revised);
}
