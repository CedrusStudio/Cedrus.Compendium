import { z } from "zod";
import { calculateTotalHealth } from "@/domain/characters/combat/Health";
import { canFocusOffense } from "@/domain/characters/combat/warriorPerks";
import type { PerkEffect, PerkEffectRank, PerkSheetContribution } from "@/domain/characters/combat/perkEffects";

const id = z.string().min(1);
const statistic = z.object({ grade: z.number().int(), value: z.number().int(), bonus: z.number().int(), testBonus: z.number().int() });
const dice = z.object({ grade: z.number().int(), amount: z.number().int(), bonus: z.number().int(), isPhantom: z.boolean() });
const weapon = dice.extend({ critical: z.object({ range: z.number().int(), power: z.number().int() }) });

export const perkEffectCardSchema = z.object({
  id,
  name: z.string(),
  perksIds: z.array(id),
  maneuversIds: z.array(id),
  attributes: z.partialRecord(z.enum(["fencing", "artifice", "precision", "initiative", "martialArt", "fortitude", "reflex", "willpower", "horsemanship"]), statistic),
  characteristics: z.object({ constitution: statistic }),
  health: z.object({ vitality: z.number().int(), recoveryLevel: z.number().int(), toughness: z.number().int(),
    barrier: z.number().int(), lethalHealth: z.number().int(), lethalRounds: z.number().int(), bonus: z.number().int() }),
  defenses: z.array(z.object({ id, block: z.number().int(), parry: z.number().int(), dodge: z.number().int(), resistance: z.number().int() })),
  offenses: z.array(z.object({ id, name: z.string(), leadingWeapon: weapon, secondaryWeapon: weapon.nullish().transform(value => value ?? undefined),
    damageBonus: dice, additionalDamageBonus: dice.nullish().transform(value => value ?? undefined) })),
  powers: z.array(z.object({ id, type: z.string(), essence: z.number().int(), level: z.number().int() })),
});

const focusChoiceSchema = z.strictObject({
  profileId: id,
  attack: z.enum(["armedMelee", "ranged", "unarmed", "spell"]),
  entry: z.enum(["included", "omitted"]),
});

const baselineSchema = z.strictObject({
  perkId: id,
  field: z.string().min(1),
  valueWithoutPerk: z.number().int(),
});

export const perkEffectCardChoicesSchema = z.strictObject({
  characterId: id,
  weaponFocus: z.array(focusChoiceSchema).optional(),
  maneuverSpecialization: id.optional(),
  sheetBaselines: z.array(baselineSchema).optional(),
});

type Card = z.infer<typeof perkEffectCardSchema>;
type CardChoices = z.infer<typeof perkEffectCardChoicesSchema>;
type EffectAt<A extends PerkEffect["application"]> = Extract<PerkEffect, { application: A }>;
type RankIdentity = Pick<PerkEffectRank, "id" | "name" | "grade">;
type Candidate = { field: string; value: number; scope: "direct" | "needsProfileOrPowerDeclaration" };
type Attribution = { field: string; expected?: number; stored?: number; status: "confirmed" | "differs" | "unavailable" };
type ChoiceCheck =
  | { kind: "weaponFocus"; profileId: string; status: "ambiguousProfile" | "ineligible" }
  | { kind: "weaponFocus"; profileId: string; status: "included" | "optionalAddition"; addedPerWeaponDie: number }
  | { kind: "maneuverSpecialization"; maneuverId: string; status: "confirmedTarget" | "unassignedOrMissing" };

function enteredFields(card: Card, contribution: PerkSheetContribution): Candidate[]
{
  const { target } = contribution;
  const direct = (field: string, value: number): Candidate => ({ field, value, scope: "direct" });
  const candidate = (field: string, value: number): Candidate => ({ field, value, scope: "needsProfileOrPowerDeclaration" });
  switch (target)
  {
    case "attribute": {
      const { attribute, field } = contribution;
      const statistic = card.attributes[attribute];
      return statistic ? [direct(`attributes.${attribute}.${field}`, statistic[field])] : [];
    }
    case "health": {
      const { field } = contribution;
      if (field !== "totalHealth") return [direct(`health.${field}`, card.health[field])];
      const fortitude = card.attributes.fortitude;
      return fortitude ? [direct("health.total", calculateTotalHealth(card.health, card.characteristics.constitution, fortitude))] : [];
    }
    case "defense":
      return card.defenses.map(profile => candidate(`defenses.${profile.id}.${contribution.field}`, profile[contribution.field]));
    case "power":
      return card.powers
        .filter(power => contribution.scope === "moc" ? power.type === "moc"
          : contribution.scope === "any" || power.type === "wiez")
        .map(power => candidate(`powers.${power.id}.${contribution.field}`, power[contribution.field]));
    case "offense":
      // A stored bonus can come from several dice pools. Without a declaration
      // the verifier cannot assign a flat damage contribution to any one field.
      if (contribution.field === "damage") return [];
      return card.offenses.flatMap(profile => {
        const field = contribution.field;
        return (["leadingWeapon", "secondaryWeapon"] as const).flatMap(hand => {
          const weapon = profile[hand];
          if (!weapon) return [];
          const stored = field === "weaponDice" ? weapon.amount : field === "weaponDieGrade" ? weapon.grade
            : field === "criticalRange" ? weapon.critical.range : weapon.critical.power;
          return [candidate(`offenses.${profile.id}.${hand}.${field}`, stored)];
        });
      });
    case "harmony":
    case "harmonyPoints":
      return [];
  }
}

function inspectChoice(card: Card, effect: EffectAt<"choice">, choices: CardChoices | undefined, maneuvers: ReadonlySet<string>): ChoiceCheck[]
{
  if (effect.kind === "maneuverSpecialization")
  {
    const maneuverId = choices?.maneuverSpecialization;
    if (!maneuverId) return [];
    return [{ kind: effect.kind, maneuverId, status: card.maneuversIds.includes(maneuverId) && maneuvers.has(maneuverId)
      ? "confirmedTarget" : "unassignedOrMissing" }];
  }
  return (choices?.weaponFocus ?? []).map(({ profileId, attack, entry }) => {
    if (attack === "unarmed" || attack === "spell") return { kind: effect.kind, profileId, status: "ineligible" };
    if (!canFocusOffense(card.offenses, profileId)) return { kind: effect.kind, profileId, status: "ambiguousProfile" };
    return entry === "included"
      ? { kind: effect.kind, profileId, status: "included", addedPerWeaponDie: 0 }
      : { kind: effect.kind, profileId, status: "optionalAddition", addedPerWeaponDie: effect.amountPerDie };
  });
}

function baselinesFor(
  perkId: string, candidates: Candidate[], amount: number, choices: CardChoices | undefined, checkedBaselines: Set<string>,
): Attribution[]
{
  return (choices?.sheetBaselines ?? []).flatMap<Attribution>(baseline => {
    if (baseline.perkId !== perkId) return [];
    const key = JSON.stringify([baseline.perkId, baseline.field]);
    const matching = candidates.filter(candidate => candidate.field === baseline.field);
    if (!matching.length) return [];
    checkedBaselines.add(key);
    if (matching.length !== 1) return [{ field: baseline.field, status: "unavailable" }];
    const expected = baseline.valueWithoutPerk + amount;
    const stored = matching[0].value;
    return [{ field: baseline.field, expected, stored, status: stored === expected ? "confirmed" : "differs" }];
  });
}

export function inspectPerkEffectCard(
  card: Card, ranks: ReadonlyMap<string, PerkEffectRank>, maneuvers: ReadonlySet<string>, choices?: CardChoices,
)
{
  const seen = new Set<string>();
  const duplicateIds = new Set<string>();
  const unknownIds: string[] = [];
  const heldByFamily = new Map<string, PerkEffectRank>();
  const shadowedIds: string[] = [];
  for (const perkId of card.perksIds)
  {
    if (seen.has(perkId))
    {
      duplicateIds.add(perkId);
      continue;
    }
    seen.add(perkId);
    const rank = ranks.get(perkId);
    if (!rank)
    {
      unknownIds.push(perkId);
      continue;
    }
    const selected = heldByFamily.get(rank.name);
    if (!selected || rank.grade > selected.grade)
    {
      if (selected) shadowedIds.push(selected.id);
      heldByFamily.set(rank.name, rank);
    }
    else shadowedIds.push(rank.id);
  }

  type Entry<E extends PerkEffect> = { perk: RankIdentity; effect: E };
  const sheet: (Entry<EffectAt<"sheet">> & { enteredFields: Candidate[]; baselineChecks: Attribution[] })[] = [];
  const statics: Entry<EffectAt<"static">>[] = [];
  const events: Entry<EffectAt<"event">>[] = [];
  const choicesToReview: (Entry<EffectAt<"choice">> & { checks: ChoiceCheck[] })[] = [];
  const unsupported: Entry<EffectAt<"unsupported">>[] = [];
  const checkedBaselines = new Set<string>();
  const held = [...heldByFamily.values()];
  for (const { id, name, grade, effects } of held)
  {
    const perk = { id, name, grade };
    for (const effect of effects)
    {
      switch (effect.application)
      {
        case "sheet": {
          const candidates = enteredFields(card, effect.contribution);
          const baselineChecks = baselinesFor(id, candidates, effect.contribution.amount, choices, checkedBaselines);
          sheet.push({ perk, effect, enteredFields: candidates, baselineChecks });
          break;
        }
        case "static": statics.push({ perk, effect }); break;
        case "event": events.push({ perk, effect }); break;
        case "choice":
          choicesToReview.push({ perk, effect, checks: inspectChoice(card, effect, choices, maneuvers) });
          break;
        case "unsupported": unsupported.push({ perk, effect }); break;
      }
    }
  }

  const unmatchedChoices: string[] = [];
  if (choices?.weaponFocus?.length && !choicesToReview.some(item => item.effect.kind === "weaponFocus"))
    unmatchedChoices.push("weaponFocus");
  if (choices?.maneuverSpecialization && !choicesToReview.some(item => item.effect.kind === "maneuverSpecialization"))
    unmatchedChoices.push("maneuverSpecialization");
  const unmatchedBaselines = (choices?.sheetBaselines ?? [])
    .filter(({ perkId, field }) => !checkedBaselines.has(JSON.stringify([perkId, field])))
    .map(({ perkId, field }) => ({ perkId, field }));

  return {
    id: card.id, name: card.name, assigned: card.perksIds.length,
    active: held.map(({ id, name, grade, coverage }) => ({ id, name, grade, coverage })),
    shadowedIds, duplicateIds: [...duplicateIds], unknownIds, unmatchedChoices, unmatchedBaselines,
    sheet, statics, events, choices: choicesToReview, unsupported,
  };
}
