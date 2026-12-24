import { allowedCastTimes, type CastTime } from "@/domain/characters/Castable";

type CatalogDescriptionFields = {
  description: string;
  name: string;
  grade?: number;
  castTime?: CastTime;
  cooldown?: number | null;
  price?: number;
};

export type CatalogDescriptionWarning =
  | "copied-header"
  | "action-repeat"
  | "action-conflict"
  | "cooldown-repeat"
  | "cooldown-conflict"
  | "price-repeat"
  | "price-conflict";

const actionStem = "(?:pełnorundow|całorundow|standardow|(?:nad|ponad)?natychmiastow)";
const header = new RegExp(String.raw`\((${actionStem}a)(?:, odnowienie (\d+))?(?:, \d+ esencji)?\)`, "iu");
const metadata = /(?:odnowieni|raz na (?:całą )?walk|raz na \d+ rund|(?:nad|ponad)?natychmiastow[aąy]|(?:pełno|cało)rundow[aąy]|akcj\p{L}* standardow[aąy]|cena[: ]+\d)/iu;
const standaloneAction = new RegExp(String.raw`^(?:(?:rodzaj akcji|akcja)\s*:\s*|akcja\s+|(?:to|jest) akcj[ąa]\s+)?(${actionStem})[aą]$`, "iu");
const ownAction = new RegExp(`^(?:ten manewr|to zaklęcie) (?:to|jest) akcj[ąa] (${actionStem})[aą]$`, "iu");
const ownActionAs = new RegExp(String.raw`^(?:gdy [^,]+, )?(?:(?:możesz|można) wykonać|wykonaj) ten manewr jako akcję (${actionStem})ą(?!\p{L})`, "iu");
const actionWithTrigger = new RegExp(String.raw`^akcja (${actionStem})a po (?:wygranym |przegranym )?teście(?!\p{L})`, "iu");
const standaloneOnce = /^(?:tylko |maksymalnie )?raz na (?:całą )?walkę$/iu;
const ownOnce = /^(?:(?:tylko )?raz na (?:całą )?walkę\s+)?(?:możesz|można) (?:wykonać|użyć|rzucić) (?:ten manewr|tego manewru|to zaklęcie|tego zaklęcia)(?!\p{L})/iu;
const oncePrefix = /^(?:tylko )?raz na (?:całą )?walkę /iu;
const ownReactionCadence = /^(?:gdy [^,]+, )?raz na (?:całą )?walkę możesz (?:zareagować na atak|zadeklarować (?:ten )?manewr)(?!\p{L})/iu;
// Imperatives used by the reviewed zero-cooldown ranks. A reference to using
// another named maneuver once is a separate rule and stays outside this check.
const ownEffectCadence = /^raz na (?:całą )?walkę (?:zareaguj na atak|przy ciosie wręcz|w reakcji na atak|wybierz jedną broń|oblicz jedną trzecią|dodaj bazowy)(?!\p{L})/iu;
const onceSuffix = /^ (?:tylko )?raz na (?:całą )?walkę(?!\p{L})/iu;
const grades = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

export function normalizeCatalogDescription(text: string): string
{
  return text.normalize("NFC").trim().replace(/\s+/gu, " ");
}

/** Broad audit signals also include references to other abilities. */
export function hasCatalogDescriptionHeader(text: string): boolean
{
  return header.test(text);
}

export function hasCatalogMetadataReference(text: string): boolean
{
  return metadata.test(text);
}

function castTimeFromStem(stem: string): CastTime | undefined
{
  const normalized = stem.toLowerCase()
    .replace(/^całorundow$/u, "pełnorundow")
    .replace(/^ponadnatychmiastow$/u, "nadnatychmiastow");
  return allowedCastTimes.find(value => value.toLowerCase() === normalized + "a");
}

function withoutTitle(text: string, name: string, grade: number | undefined): string
{
  const title = normalizeCatalogDescription(name);
  if (!title || !text.toLowerCase().startsWith(title.toLowerCase())) return text;
  const suffix = text.slice(title.length);
  if (/^[\p{L}\d]/u.test(suffix)) return text;

  const rank = grade === undefined ? "" : grades[grade];
  const rankPrefix = suffix.match(/^\s+([IVX]+|\d+)(?=\s|[:(·—–.-]|$)/iu);
  const rest = rankPrefix && (rankPrefix[1].toUpperCase() === rank || rankPrefix[1] === String(grade))
    ? suffix.slice(rankPrefix[0].length)
    : suffix;
  return rest.replace(/^[\s:·—–-]+/u, "");
}

/** Only reports recognizable metadata for this entry. Rule prose remains authored text. */
export function findCatalogDescriptionWarnings(fields: CatalogDescriptionFields): CatalogDescriptionWarning[]
{
  const { castTime, cooldown, price } = fields;
  const findings = new Set<CatalogDescriptionWarning>();
  const checkAction = (stem: string) => {
    const mentioned = castTimeFromStem(stem);
    if (castTime !== undefined && mentioned !== undefined)
      findings.add(mentioned === castTime ? "action-repeat" : "action-conflict");
  };
  const checkCooldown = (mentioned: number) => {
    if (castTime !== undefined && Number.isInteger(cooldown ?? 0))
      findings.add(mentioned === (cooldown ?? 0) ? "cooldown-repeat" : "cooldown-conflict");
  };

  const [firstLine, ...remainingLines] = fields.description.trim().split(/\r?\n/u).map(normalizeCatalogDescription);
  const first = withoutTitle(firstLine, fields.name, fields.grade);
  const copied = first.match(header);
  if (copied?.index === 0)
  {
    findings.add("copied-header");
    checkAction(copied[1].slice(0, -1));
    if (copied[2] !== undefined) checkCooldown(Number(copied[2]));
  }

  const statements = [first, ...remainingLines].join("\n").split(/(?<!\d)\.|\.(?!\d)|[!?\n]+/u);
  for (const part of statements)
  {
    const statement = part.trim();
    const action = statement.match(standaloneAction) ?? statement.match(ownAction) ?? statement.match(ownActionAs)
      ?? statement.match(actionWithTrigger);
    if (action) checkAction(action[1]);

    const statedCooldown = statement.match(/^odnowienie[: ]+(\d+)(?: rund(?:y|ę|a)?)?$/iu)
      ?? statement.match(/^raz na (\d+) rund(?:y|ę|a)?$/iu);
    if (statedCooldown) checkCooldown(Number(statedCooldown[1]));

    const cadence = statement.match(ownOnce);
    if (standaloneOnce.test(statement) || ownReactionCadence.test(statement) || ownEffectCadence.test(statement)
      || (cadence && (oncePrefix.test(cadence[0]) || onceSuffix.test(statement.slice(cadence[0].length)))))
      checkCooldown(0);

    const statedPrice = statement.match(/^cena[: ]+(\d+)$/iu);
    if (price !== undefined && Number.isInteger(price) && statedPrice)
      findings.add(Number(statedPrice[1]) === price ? "price-repeat" : "price-conflict");
  }

  return [...findings];
}
