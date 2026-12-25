// JavaScript's \b treats the final Polish ń as a non-word character.
export function withDamageUnits(text: string): string
{
  return text.replace(/(?<![\d\p{L}]|\d[-+−])([1-4]) obrażeń(?![\p{L}\d])/gu, "$1 pkt obrażeń");
}
