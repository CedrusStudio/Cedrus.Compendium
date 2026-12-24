import { m6EditorialWording } from "./m6EditorialWording";

type Wording = { original: string; m5?: string; revised: string };

/** Closed list shared by the local editor and the description-sensitive readers. */
export function perkWording(name: string, grade: number): Wording | undefined
{
  if (name === "Defensywna walka wręcz" || name === "Cios za ciosem")
    return m6EditorialWording("Perk", name, grade);
  if (!Number.isInteger(grade) || grade < 1 || grade > 3) return;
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
  }
}

export function acceptsPerkWording(name: string, grade: number, description: string | undefined): boolean
{
  const wording = perkWording(name, grade);
  const text = name === "Defensywna walka wręcz" ? description : description?.trim().replace(/\s+/gu, " ");
  return !!wording && text !== undefined && (text === wording.original || text === wording.m5 || text === wording.revised);
}
