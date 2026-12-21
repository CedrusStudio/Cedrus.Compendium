const checks = [
  ["resistance", "odporność", /(?:^|\. )Odporność ([+−-]\d+)\./i],
  ["immunity", "niewrażliwość", /(?:^|\. )Niewrażliwość ([+−-]\d+)\./i],
  ["damage", "obrażenia", /(?:^|\. )Obrażenia ([+−-]\d+)\./i],
  ["parry", "parowanie", /(?:^|\. )Parowanie ([+−-]\d+)\./i],
] as const;

type StoredEffect = Record<string, unknown>;

function isEffectRecord(value: unknown): value is StoredEffect
{
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Flag possible discrepancies in independently readable, flat modifiers. */
export function reviewEffectAlignment(proposal: string, effects: unknown): string[]
{
  if (!Array.isArray(effects) || effects.length === 0) return [];
  const stored = effects.filter(isEffectRecord);
  const stats = stored.filter(effect => effect.type === "stat");
  const notes: string[] = [];

  for (const [key, label, pattern] of checks)
  {
    const expected = pattern.exec(proposal)?.[1];
    if (expected === undefined) continue;
    const values = stats.flatMap(effect => typeof effect[key] === "number" ? [effect[key]] : []);
    if (values.length > 0 && !values.includes(Number(expected.replace("−", "-"))))
      notes.push("Opis podaje " + expected + " (" + label + "), a zapisany modyfikator ma wartość " + values.join(", ") + ".");
    if (values.length === 0 && stats.length === stored.length && stored.length === effects.length)
      notes.push("Opis podaje " + expected + " (" + label + "), lecz bezpośrednie efekty stat nie zawierają pola " + key + ".");
    if (key === "damage" && stored.some(effect => effect.type === "damage"))
      notes.push("Opis zawiera modyfikator obrażeń, a zapis zawiera też efekt bezpośredniego zadania obrażeń. Sprawdź ich zakresy.");
  }

  if (/^Każdy członek stada/.test(proposal) && stats.some(effect => effect.mode === "self"))
    notes.push("Opis obejmuje członków stada, a zapis zawiera efekt stat skierowany na użytkownika. Sprawdź odwzorowanie grupy i limitu.");
  if (/^Testy Fechtunku [−+-]\d+\./.test(proposal) && stats.some(effect => typeof effect.fencing === "number"))
    notes.push("Opis zmienia testy Fechtunku, a efekt stat zmienia wartość Fechtunku. Sprawdź podstawę naliczenia.");
  // Recognize text features that flat damage and stat atoms do not encode on their own.
  // Leave wrapped and custom mappings for the owner to inspect in their own context.
  const onlyFlat = stored.length === effects.length && stored.every(effect => effect.type === "damage" || effect.type === "stat");
  if (onlyFlat) notes.push(...reviewFlatMapping(proposal, stored, stats));
  return notes;
}

const penaltyFields = [
  ["damage", "obrażeń", /^(?:dmg$|obraże(?:ń|nia|nie)$)/i],
  ["initiative", "inicjatywy", /^inicjatywy\b/i],
  ["precision", "precyzji", /^precyzji\b/i],
  ["parry", "parowania", /^parowania\b/i],
  ["dodge", "uników", /^uników\b/i],
  ["resistance", "odporności", /^odporności\b/i],
  ["immunity", "niewrażliwości", /^niewrażliwości\b/i],
] as const;

function reviewFlatMapping(proposal: string, stored: StoredEffect[], stats: StoredEffect[]): string[]
{
  const notes: string[] = [];
  if (stored.some(effect => effect.type === "damage") && /\d+\s*k\d+\s*(?:do\s+)?(?:uników|parowania|odporności|redukcji|blokowania|niewrażliwości)\b/i.test(proposal))
    notes.push("W opisie kość zmienia obronę, a zapis zawiera efekt zadania obrażeń. Sprawdź odwzorowanie rzutu obronnego.");

  for (const match of proposal.matchAll(/(?:[-−]\s*|(?:odejmuje|obniża|zmniejsza o)\s+)(\d+)\s*(?:od\s+)?([a-ząćęłńóśźż]+)/gi))
  {
    const [, amount, term] = match;
    const field = penaltyFields.find(([, , pattern]) => pattern.test(term));
    if (field && !stats.some(effect => effect[field[0]] === -Number(amount)))
      notes.push("Opis podaje karę −" + amount + " do " + field[1] + ", której nie widać w płaskich efektach.");
    if (/^redukcji$/i.test(term))
      notes.push("Opis podaje karę −" + amount + " do redukcji. Sprawdź jej odwzorowanie w płaskich efektach.");
  }

  if (/\b(?:za|na) każd(?:ą|e|y)(?=\s|[.,]|$)|skaluj/i.test(proposal))
    notes.push("Opis uzależnia wartość od liczby zdarzeń lub elementów. Sprawdź, gdzie zapisano to skalowanie.");
  if (/względem jednego|przeciw(?:ko)? (?:temu przeciwnikowi|celowi)|podmiot zemsty|wybr[a-ząćęłńóśźż]+ przeciwnik/i.test(proposal))
    notes.push("Opis ogranicza efekt do określonego przeciwnika lub celu. Sprawdź, gdzie zapisano to ograniczenie.");
  if (/(?:w okolicy|w odległości|w zasięgu)\s+\d+|do \d+ (?:celi|celów)|obszar|wszystkim|każdemu atakującemu|sojusznikom/i.test(proposal))
    notes.push("Opis określa odległość, obszar lub wiele celów. Sprawdź, gdzie zapisano zasięg i wybór celów.");
  if (/wybran[ąyae]|wybierz|możesz|możliwość rzucenia|pozwala|ustala się jeden z wariantów/i.test(proposal))
    notes.push("Opis przewiduje wybór lub opcjonalne działanie. Sprawdź, gdzie zapisano dostępne warianty i moment wyboru.");
  if (/\bkoszt\b|\btraci\b|\bkarze\b|(?:^|[\s.])\d+\s*e(?:[.\s]|$)/i.test(proposal))
    notes.push("Opis zawiera koszt, stratę lub karę. Sprawdź, gdzie została uwzględniona i kiedy jest naliczana.");
  if (/na (?:jeden|najbliższy) atak|w poprzednim ataku|jeśli otrzymał|udany powoduje|w następnej rundzie/i.test(proposal))
    notes.push("Opis wiąże efekt z określonym zdarzeniem lub momentem. Sprawdź warunek uruchomienia i zużycie efektu.");
  return [...new Set(notes)];
}
