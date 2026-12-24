/** Only these two owner-confirmed rank I corrections may modify action context. */
export const timingCorrections = [
  {
    grade: 1, castTime: "Nadnatychmiastowa",
    name: "Błyskawiczny Chwyt Za Nadgarstki",
    original: "b0fb727f3078d677d971666be8c1bd41c44266e3ce69c0754e6edc24d49368eb",
    qualified: "cac851535fd6621963580a30598bf4ac3261f3b54450210c961ccb865d862aed",
    description: "Po wygranym teście Fechtunku lub Fortelu wykonaj test Walki Wręcz przeciw Refleksowi, Sile lub Walce Wręcz. Dodaj widmową kość obrażeń 1k6.",
  },
  {
    grade: 1, castTime: "Nadnatychmiastowa",
    name: "Błyskawiczna Dźwignia",
    original: "25e82ee243fe75f49eb0ee543b844b324022e563ac6303a3f36b513496acb672",
    qualified: "12f9df037989e6ab8602e90780b6ff0b39f00e44a301323669e50c554832f8e8",
    description: "Po wygranym o co najmniej 4 punkty teście Fechtunku lub Fortelu wykonaj test Walki Wręcz z karą −4 przeciw Refleksowi, Sile lub Walce Wręcz. Wygrana wytrąca broń przeciwnika.",
  },
] as const;

export function isTimingPatch(collection: string, beforeHash: string, patch: Record<string, unknown>): boolean
{
  return collection === "Maneuver" && Object.keys(patch).length === 2 &&
    timingCorrections.some(item => (beforeHash === item.original || beforeHash === item.qualified) &&
      patch.castTime === item.castTime && patch.description === item.description);
}
