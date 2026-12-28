import { followUpStrikeDamageGrade } from "./followUpStrike";

export const wristGrabDescription = "Po wygranym teście Fechtunku lub Fortelu wykonaj test Walki Wręcz przeciw Refleksowi, Sile lub Walce Wręcz. Jeśli wygrasz także ten test, dodaj widmową kość obrażeń 1k6.";

type Wording = { original: string; m5: string; revised: string };

/** Wording for the fifteen M6 editorial rows. Catalog operations bind these to reviewed identities and snapshots. */
export function m6EditorialWording(kind: "Perk" | "Maneuver", name: string, grade: number): Wording | undefined
{
  if (!Number.isInteger(grade) || grade < 1) return;
  if (kind === "Maneuver")
  {
    if (name === "Błyskawiczny Chwyt Za Nadgarstwek" && grade === 1)
      return {
        original: "Po wygranym teście fechtunku/fortelu. Test walki wręcz vs refleks/siła/walka wręcz. Dodaje widmową kość obrażeń k6.",
        m5: "Po wygranym teście fechtunku/fortelu. Test walki wręcz kontra refleks/siła/walka wręcz. Dodaje widmową kość obrażeń 1k6.",
        revised: wristGrabDescription,
      };
    if (name === "Wyrok Dualisty" && grade <= 3)
    {
      const cap = 3 + 2 * grade;
      const trigger = "Nakłada stacka za każdą kość broni skierowaną przeciwko wrogowi. Manewr normalny.";
      return {
        original: `${trigger} Można aktywować stacki aby zadać 1 dmg za każdy stack (max ${cap} dmg).`,
        m5: `${trigger} Można aktywować stacki aby zadać 1 obrażenie za każdy stack (maks. ${cap} obrażeń).`,
        revised: `Podczas ataku dodaj celowi jeden znacznik za każdą skierowaną w niego kość broni. Akcję zużywasz dopiero przy aktywacji znaczników. Zadaj wtedy celowi po 1 obrażeniu za każdy znacznik, maksymalnie ${cap} obrażeń.`,
      };
    }
    return;
  }
  if (name === "Defensywna walka wręcz" && grade <= 4)
    return {
      original: `Dodaje ${grade} redukcji z parowania walcząc wręcz przeciwko przeciwnikowi używającemu walki wręcz.`,
      m5: `Gdy walczysz bez broni, dodaj +${grade} do parowania wyłącznie przeciw atakowi bez broni.`,
      revised: `Gdy obie strony walczą bez broni, zyskujesz +${grade} do parowania.`,
    };
  if (name === "Cios za ciosem")
  {
    const die = followUpStrikeDamageGrade(grade);
    if (die === undefined) return;
    const sides = 2 * die;
    return {
      original: `Wyrzucając dublet na kościach broni walki wręcz dodatkowo otrzymujesz kość obrażeń k${sides}.`,
      m5: `Gdy wyrzucisz dublet na kościach broni w walce wręcz, dodaj do ciosu dodatkową kość obrażeń 1k${sides}.`,
      revised: `Jeśli w ciosie wręcz co najmniej dwie zachowane kości broni mają ten sam naturalny wynik, dodaj 1k${sides} obrażeń. Liczy się też para z różnych broni. Premia przysługuje raz na cios.`,
    };
  }
  if (name === "Skupienie na Broni" && grade <= 3)
    return {
      original: `+${grade} dmg/kość broni.`,
      m5: `Do obrażeń dodaj +${grade} za każdą faktycznie rzucaną kość obu broni fizycznych, także widmową lub dystansową. Pomiń kości dodatkowych obrażeń, walkę bez broni i zaklęcia.`,
      revised: `Zyskujesz +${grade} do obrażeń za każdą rzuconą kość broni. Premia nie obejmuje walki bez broni.`,
    };
  if (name === "Czyrakownik" && grade === 1)
    return {
      original: "Za każde 5 hp straty Czyrakownik zyskuje dodatkowo bonus 2 obrażeń do ataku",
      m5: "Za każde 5 utraconych PŻ dodaj +2 do obrażeń ataku.",
      revised: "Za każde 5 własnych utraconych PŻ zyskujesz +2 do obrażeń ataku.",
    };
}
