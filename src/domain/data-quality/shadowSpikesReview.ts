export const shadowSpikesUnsupportedReason = "Lab nie rozlicza zasięgu, wyboru celów ani wspólnych znaczników obu rodzajów Szpil. Znacznik otrzymuje tylko trafiony cel z wynikiem poniżej ST. Remis i sukces niczego nie nakładają. Każdy znacznik celu obniża jego Siłę o 1, zwiększa ST kolejnych Szpil przeciw niemu o 1 i wygasa osobno po 10 własnych turach celu.";

export function shadowSpikesTest(target: "Trafiony cel" | "Każdy trafiony cel", baseDifficulty: number): string
{
  return `${target} testuje Wytrwałość przeciw ST ${baseDifficulty} + liczba jego znaczników Szpil. Tylko porażka dodaje znacznik. Oba rodzaje Szpil korzystają z tych samych znaczników. Każdy obniża Siłę o 1 i wygasa osobno po 10 własnych turach celu.`;
}
