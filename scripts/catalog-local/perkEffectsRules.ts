import { followUpStrikeDamageGrade } from "@/domain/characters/combat/followUpStrike";
import { m6EditorialWording } from "@/domain/characters/combat/m6EditorialWording";
import { acceptsPerkWording, perkWording } from "@/domain/characters/combat/perkWording";
import type { Perk } from "@/domain/characters/Perk";
import type { PerkEffect, PerkSheetContribution } from "@/domain/characters/combat/perkEffects";
import { legacyCzyrakownikDescription, perkPatch } from "./perks";

type Source = Pick<Perk, "name" | "description" | "grade">;
type Attribute = Extract<PerkSheetContribution, { target: "attribute" }>["attribute"];
type Situation = Extract<PerkEffect, { kind: "situationalBonus" }>["situation"];
const attributeNames = new Map<string, Attribute>([
  ["Fechtunek", "fencing"], ["Fortel", "artifice"], ["Precyzja", "precision"], ["Inicjatywa", "initiative"],
  ["Walka Wręcz", "martialArt"], ["Wytrwałość", "fortitude"], ["Refleks", "reflex"], ["Wola", "willpower"],
  ["Fechtunku", "fencing"], ["Fortelu", "artifice"], ["Precyzji", "precision"], ["Inicjatywy", "initiative"],
  ["Walki Wręcz", "martialArt"], ["Wytrwałości", "fortitude"], ["Refleksu", "reflex"], ["Woli", "willpower"],
]);

const missing = (reason: string): PerkEffect => ({ kind: "unmapped", application: "unsupported", reason });
const sheet = (contribution: PerkSheetContribution): PerkEffect => ({ kind: "sheetContribution", application: "sheet", contribution });
const situational = (situation: Situation, amount: number): PerkEffect => ({
  kind: "situationalBonus", application: "static", situation, amount,
});

function exactReviewed({ name, grade, description }: Source, original: string): boolean
{
  return description === original || description === perkPatch({ name, grade, description: original }).description;
}

function reviewed(source: Source): PerkEffect[] | undefined
{
  const { name, grade, description } = source;
  const wording = perkWording(name, grade);
  if (wording)
  {
    if (!acceptsPerkWording(name, grade, description)) return [missing("The wording differs from the reviewed trigger or scope.")];
    switch (name)
    {
      case "Defensywna walka wręcz":
        return [{ kind: "unarmedParry", application: "static", amount: grade, when: "bothUnarmed", enteredByDefault: true }];
      case "Riposta":
        return [{ kind: "riposte", application: "event", amount: grade, trigger: "loseForcedFencingContest", target: "sameOpponent",
          window: "nextOwnTurn", appliesTo: "eachLandedPhysicalAttack", stacking: "refresh", expiresOnLostTurn: true }];
      case "Stalowy Opór":
        return [{ kind: "steelResistance", application: "event", amount: grade, trigger: "winForcedStrengthContest", target: "sameOpponent",
          window: "nextAttackEligibleForReductionIncludingCurrent", order: "afterResistanceBeforeOtherReduction", stacking: "refresh", consumedOnMiss: true }];
      case "Cios za ciosem": {
        if (description.trim().replace(/\s+/gu, " ") === wording.revised)
          return [missing("Version 1 does not represent the rule for matching retained natural dice across weapons.")];
        const dieGrade = followUpStrikeDamageGrade(grade);
        if (dieGrade === undefined) break;
        const sides = dieGrade * 2;
        if (sides !== 4 && sides !== 6 && sides !== 8) throw new Error("Unsupported follow-up strike die.");
        return [{ kind: "followUpStrike", application: "event", trigger: "singlePairOnSameMeleeWeapon",
          count: 1, sides, resolution: "addToSameAttack", otherRepeats: "manual" },
          missing("Triples, multiple pairs and matches spanning two weapons still require adjudication.")];
      }
    }
  }

  const editorial = m6EditorialWording("Perk", name, grade);
  const reviewedEditorial = editorial && [editorial.original, editorial.m5, editorial.revised].includes(description);
  switch (name)
  {
    case "Defensywna walka wręcz":
    case "Riposta":
    case "Stalowy Opór":
    case "Cios za ciosem":
      break;
    case "Skupienie na Broni":
      if (reviewedEditorial)
        return [{ kind: "weaponFocus", application: "choice", amountPerDie: grade, subject: "offenseProfile", default: "alreadyEntered",
          eligible: "armedPhysicalIncludingPhantom", excludes: ["unarmed", "spell", "additionalDamageDice"] }];
      break;
    case "Wyszkolenie w unikaniu":
      if (grade >= 1 && grade <= 3 && exactReviewed(source, `Dodaje ${Math.min(grade, 2)} unikania`))
        return [sheet({ target: "defense", field: "dodge", scope: "all", amount: grade })];
      break;
    case "Trwałość Więzi":
      if (grade >= 1 && grade <= 10)
      {
        const rankIncrement = 55 - 5 * grade;
        if (exactReviewed(source, `Dodaje ${rankIncrement} esencji`))
          return [sheet({ target: "power", field: "essence", scope: "wiez", amount: grade * (50 + rankIncrement) / 2, rankIncrement })];
      }
      break;
    case "Specjalizacja w Manewrach":
      if (grade === 1 || grade === 2)
      {
        const rounds = grade === 1 ? 4 : 3;
        if (exactReviewed(source, `Zmniejsza czas odnowienia konkretnego manewru o 1 (minimum 1//${rounds}).`))
          return [{ kind: "maneuverSpecialization", application: "choice", subject: "knownManeuver", cooldownReductionRounds: 1,
            minimumRoundsBetweenUses: rounds }];
      }
      break;
    case "Czyrakownik":
      if (grade === 1 && (description === editorial?.m5 || description === editorial?.revised || description === legacyCzyrakownikDescription))
        return [{ kind: "damagePerHealthLost", application: "event", healthLostPerStep: 5, damagePerStep: 2, resolution: "manual" }];
      break;
    default:
      return undefined;
  }
  return [missing("The rank or wording differs from the reviewed rule.")];
}

function baseAttribute(text: string): PerkEffect[] | undefined
{
  const match = /^(.+?) \(wartość bazowa\) \+([1-9]\d*)\.(?: (.+))?$/u.exec(text);
  if (!match) return;
  const [, label, quantity, rest] = match;
  const amount = Number(quantity);
  const attribute = attributeNames.get(label);
  const scopes = { Więź: "wiez", Moc: "moc", Arkana: "arkana", Wiara: "wiara" } as const;
  const scope = Object.hasOwn(scopes, label) ? scopes[label as keyof typeof scopes] : undefined;
  const effect = attribute ? sheet({ target: "attribute", attribute, field: "value", amount })
    : scope ? sheet({ target: "power", field: "level", scope, amount })
      : label === "Harmonia" ? sheet({ target: "harmony", amount }) : undefined;
  if (!effect) return;
  if (!rest) return [effect];
  return [effect, missing(rest.startsWith("Koszt ") || rest.startsWith("Dodatkowy koszt ")
    ? "The additional purchase cost belongs to the prerequisite and purchase review."
    : "The additional reference requires a separate rule review.")];
}

const sheetModifiers: readonly (readonly [RegExp, (amount: number) => PerkSheetContribution])[] = [
  [/^Zdrowie \+([1-9]\d*)\.$/u, amount => ({ target: "health", field: "totalHealth", amount })],
  [/^Poziom leczenia \+([1-9]\d*)\.$/u, amount => ({ target: "health", field: "recoveryLevel", amount })],
  [/^Bazowa twardość o ([1-9]\d*)\.$/u, amount => ({ target: "health", field: "toughness", amount })],
  [/^Punkty Harmonii \+([1-9]\d*)\.$/u, amount => ({ target: "harmonyPoints", amount })],
  [/^Blokowanie \+([1-9]\d*)\.$/u, amount => ({ target: "defense", field: "block", scope: "all", amount })],
  [/^Blokowanie tarczą \+([1-9]\d*)\.$/u, amount => ({ target: "defense", field: "block", scope: "shield", amount })],
  [/^Parowanie \+([1-9]\d*)\.$/u, amount => ({ target: "defense", field: "parry", scope: "all", amount })],
  [/^Dodaje ([1-9]\d*) odporności\.$/u, amount => ({ target: "defense", field: "resistance", scope: "all", amount })],
  [/^Ranga kości broni \+([1-9]\d*)\.$/u, amount => ({ target: "offense", field: "weaponDieGrade", scope: "weapon", amount })],
  [/^Dodaje ([1-9]\d*) koś(?:ć|ci) broni w Walce Wręcz\.$/u, amount => ({ target: "offense", field: "weaponDice", scope: "unarmed", amount })],
  [/^Obrażenia w walce wręcz \+([1-9]\d*)\.$/u, amount => ({ target: "offense", field: "damage", scope: "unarmed", amount })],
  [/^Obrażenia ataków strzeleckich \+([1-9]\d*)\.$/u, amount => ({ target: "offense", field: "damage", scope: "ranged", amount })],
  [/^\+ ?([1-9]\d*) szansa krytyka\.$/u, amount => ({ target: "offense", field: "criticalRange", scope: "weapon", amount })],
  [/^\+ ?([1-9]\d*) siła krytyka\.$/u, amount => ({ target: "offense", field: "criticalPower", scope: "weapon", amount })],
];

const situationalModifiers: readonly (readonly [RegExp, Situation])[] = [
  [/^Dodaje ([1-9]\d*) do uników przeciw jednemu przeciwnikowi jeśli walczy się z jednym przeciwnikiem\.$/u, "soleOpponentDodge"],
  [/^Dodaje premie? \+([1-9]\d*) do testów siłowych w walce wręcz\.$/u, "unarmedStrengthTest"],
  [/^Testy Fortelu w walce wręcz \+([1-9]\d*)\.$/u, "unarmedArtificeTest"],
  [/^Dodaje ([1-9]\d*) do testów przeciw fortelowi spowodowanych przez walkę wręcz\.$/u, "opposeUnarmedArtifice"],
  [/^Testy Precyzji na trafienie zaklęciem \+([1-9]\d*)\.$/u, "spellPrecisionTest"],
  [/^Zwiększa o ([1-9]\d*) rangę testów precyzji w testach trafienia zaklęciem\.$/u, "spellPrecisionDieGrade"],
  [/^Testy przeciw magii \+([1-9]\d*)\.$/u, "opposeMagic"],
  [/^Testy sporne przeciw Fortelowi \+([1-9]\d*)\.$/u, "opposeArtifice"],
  [/^Dodaje \+([1-9]\d*) do rzutów przeciw strachowi\.$/u, "opposeFear"],
  [/^Zmniejsza karę do precyzji za zasięg o ([1-9]\d*)\.$/u, "rangedDistancePenaltyReduction"],
  [/^Obrażenia ataków przeciw flankowanym wrogom \+([1-9]\d*)\.$/u, "flankedTargetDamage"],
  [/^Dodaje redukcję na krytyki ([1-9]\d*)\.$/u, "criticalReduction"],
  [/^Testy rozpraszania zaklęć wykonujesz z premią \+([1-9]\d*)\.$/u, "dispelSpellTest"],
  [/^Dodaje ([1-9]\d*) przeciw testom rozproszenia zaklęć\.$/u, "resistDispelTest"],
  [/^Rzuty sporne okrzyków \+([1-9]\d*)\.$/u, "contestedShout"],
];

function simpleModifiers(source: Source, text: string): PerkEffect[] | undefined
{
  const { name } = source;
  const health = /^Zdrowie \+([1-9]\d*)\. Poziom leczenia \+([1-9]\d*)\.$/u.exec(text);
  if (health)
    return [
      sheet({ target: "health", field: name === "Żywotność" ? "vitality" : "totalHealth", amount: Number(health[1]) }),
      sheet({ target: "health", field: "recoveryLevel", amount: Number(health[2]) }),
    ];
  const essence = /^Esencja \+([1-9]\d*)\.$/u.exec(text);
  if (essence)
    return [sheet({ target: "power", field: "essence", scope: name === "Biegłość w Mocy" ? "moc" : "any", amount: Number(essence[1]) })];
  const test = /^(Testy|Ranga kości testów) (.+?) \+([1-9]\d*)\.$/u.exec(text);
  const attribute = test && attributeNames.get(test[2]);
  if (test && attribute)
    return [sheet({ target: "attribute", attribute, field: test[1] === "Testy" ? "testBonus" : "grade", amount: Number(test[3]) })];

  const exactDie = /^Zwiększa o ([1-9]\d*) rangę kości w testach (refleksu|woli)\.$/u.exec(text);
  if (exactDie)
    return [sheet({ target: "attribute", attribute: exactDie[2] === "refleksu" ? "reflex" : "willpower", field: "grade", amount: Number(exactDie[1]) })];

  const parry = name === "Parowanie Dwoma Brońmi" && /^Dodaje ([1-9]\d*) do parowania\.$/u.exec(text);
  if (parry) return [sheet({ target: "defense", field: "parry", scope: "twoWeapons", amount: Number(parry[1]) })];

  for (const [pattern, modifier] of sheetModifiers)
  {
    const match = pattern.exec(text);
    if (match) return [sheet(modifier(Number(match[1])))];
  }
  for (const [pattern, situation] of situationalModifiers)
  {
    const match = pattern.exec(text);
    if (match) return [situational(situation, Number(match[1]))];
  }
}

export function compilePerkRank(source: Source): PerkEffect[]
{
  const known = reviewed(source);
  if (known) return known;
  const text = source.description.normalize("NFC").trim().replace(/\s+/gu, " ");
  return baseAttribute(text) ?? simpleModifiers(source, text) ?? [
    missing(/^Obrażenia(?: ataku)? \+/u.test(text)
      ? "The description leaves the eligible profile or damage component open."
      : "This rank has no complete reviewed structural rule in version 1."),
  ];
}
