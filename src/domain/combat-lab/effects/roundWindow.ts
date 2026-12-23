/** Preserve the legacy display when an effect has no explicit round clock. */
export function roundWindowLabel(window: { duration: number; roundEnd?: boolean; roundsIncludingCurrent?: boolean }): string | undefined
{
  if (window.roundEnd || (window.roundsIncludingCurrent && window.duration === 1)) return "do końca rundy";
  if (!window.roundsIncludingCurrent) return;
  const count = window.duration;
  const noun = count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? "rundy" : "rund";
  return `${count} ${noun} łącznie z bieżącą`;
}
