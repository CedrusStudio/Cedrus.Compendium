import type { Mode } from "@/domain/characters/combat/Mode";
import type { Requirement } from "@/domain/requirements/Requirement";
import { requirementsEqual } from "@/domain/requirements/applyStructuredRequirement";
import { flattenEffects, type Effect, type ForbidTagEffect, type StatBuffEffect } from "./Effect";
import type { ManeuverDefinition } from "./ManeuverDefinition";

export type ModeSlot = "stance" | "state";
type Passive = Extract<Effect, { type: "stat" | "forbidTag" | "forbidAction" }>;
type Rank = { text: string; effects: Passive[]; requirements: Requirement[] };

function passive(text: string, delta: Partial<StatBuffEffect>, requirements: Requirement[] = [], extra: Passive[] = []): Rank
{
  return { text, effects: [{ type: "stat", mode: "self", duration: 0, ...delta }, ...extra], requirements };
}

/** The same reviewed values feed the offline proposal and the in-memory duel. */
export function warriorModeRank(slot: ModeSlot, name: string, grade: number): Rank | undefined
{
  if (!Number.isInteger(grade) || grade < 1) return;
  if (slot === "state")
  {
    if (name === "Ostrość Umysłu" && grade === 1)
      return passive("Dodaje +2 do obrażeń.", { physicalDamage: 2 });
    if (name === "Defensywny Rytm" && grade <= 3)
      return passive(`Testy fechtunku -${grade}, parowanie +${grade}`,
        { requiresNoShield: true, parry: grade, fencingTest: -grade }, [
          { kind: "rankless", text: "brak tarczy" },
          { kind: "ranked", group: "stances", targetKey: "Postawa Defensywna", value: 3 },
          { kind: "ranked", group: "maneuvers", targetKey: "Garda", value: 2 },
          { kind: "ranked", group: "perks", targetKey: "Większy Fechtunek", value: grade + 4 },
          { kind: "ranked", group: "stances", targetKey: "Postawa Szermierska", value: grade },
        ]);
    if (name === "Wir Walki" && grade <= 4)
    {
      const strength = [1, 2, 2, 3][grade - 1]!;
      const constitution = [1, 1, 2, 3][grade - 1]!;
      const gain = grade === 2 ? "siłę o 2 i budowę o 1" : `siłę i budowę o ${strength}`;
      return passive(`Zwiększa ${gain}, zmniejsza redukcję o 1. Uniemożliwia defensywne postawy.`,
        { strength, constitution, reductionBonus: -1 }, [],
        [{ type: "forbidTag", tag: "defensywa", scope: "stances", duration: 0 }]);
    }
    return;
  }

  const amount = [1, 2, 4, 6, 8, 11][grade - 1];
  const special: Requirement[] = grade >= 5 ? [{ kind: "rankless", text: "specjalne" }] : [];
  if (name === "Postawa Defensywna" && amount)
    return passive(`Zwiększa odporność o ${amount}, zmniejsza obrażenia o ${grade}.`,
      { resistance: amount, physicalDamage: -grade }, special);
  if (name === "Postawa Ofensywna" && amount)
    return passive(`Zwiększa obrażenia o ${amount}, zmniejsza redukcję o ${grade}.`,
      { physicalDamage: amount, reductionBonus: -grade }, special);
  if (name === "Postawa Pełna Defensywna" && grade <= 5)
    return passive(`Nie można atakować, dodaje ${grade} redukcji i ${grade + 1} odporności. Nie może być użyta do odpoczynku.`,
      { reductionBonus: grade, resistance: grade + 1 }, [], [
        { type: "forbidAction", action: "attack", duration: 0 },
        { type: "forbidAction", action: "spells", duration: 0 },
        { type: "forbidTag", tag: "ofensywa", scope: "maneuvers", duration: 0 },
      ]);
  if (name === "Postawa Fechmistrza" && grade <= 4)
    return passive(`Zwiększa fechtunek o ${grade}.`, { fencing: grade });
  if (name === "Postawa Kruka" && grade <= 4)
    return passive(`Zwiększa fortel o ${grade}.`, { artifice: grade });
}

function sameRequirements(actual: Requirement[] | undefined, expected: Requirement[]): boolean
{
  const requirements = actual ?? [];
  return requirements.length === expected.length &&
    expected.every(rule => requirements.some(item => requirementsEqual(rule, item)));
}

/** Never overwrite authored effects or infer behavior from a partial description. */
export function projectWarriorMode(slot: ModeSlot, mode: Mode): Effect[] | undefined
{
  if (mode.simulatable != null || mode.unsupportedReason != null || mode.effects?.length || mode.replaces?.length) return;
  const rank = warriorModeRank(slot, mode.name, mode.grade);
  if (rank && rank.text === mode.description && sameRequirements(mode.structuredRequirements, rank.requirements))
    return rank.effects;
}

export function matchesTagBan(
  tags: readonly string[] | undefined, ban: Pick<ForbidTagEffect, "tag" | "scope">, scope: "stances" | "maneuvers",
): boolean
{
  if (ban.scope && ban.scope !== "all" && ban.scope !== scope) return false;
  const forbidden = ban.tag.trim().toLowerCase();
  return tags?.some(tag => tag.trim().toLowerCase() === forbidden) === true;
}

export function includesAttack(effects: Effect[], legacyW16 = false, legacyTargetPenalties = false): boolean
{
  const includesDamageOrRoll = flattenEffects(effects).some(effect => effect.type === "damage" || effect.type === "roll");
  if (includesDamageOrRoll || legacyW16) return includesDamageOrRoll;

  // Conditions can apply control and status to the user instead of the opponent.
  const affectsOpponent = (effect: Effect) =>
    (effect.type !== "contested" || effect.onWinTarget !== "self") &&
    (effect.type !== "save" || effect.who !== "self");
  return flattenEffects(effects, affectsOpponent).some(effect => {
    if (effect.type === "control" || effect.type === "status") return true;
    if (legacyTargetPenalties || effect.type !== "stat" || effect.mode !== "target") return false;
    // Stat deltas are flat signed values. The duration is a clock, not a penalty.
    return effect.critDisabled || Object.entries(effect).some(([key, value]) =>
      key !== "duration" && typeof value === "number" && value < 0);
  });
}

export function prepareStanceAccumulation(m: ManeuverDefinition): ManeuverDefinition
{
  if (m.name !== "Akumulacja Postaw" || m.effects.length || m.simulatable != null || m.unsupportedReason != null) return m;
  const count = ["dwóch", "trzech", "czterech"][m.grade - 1];
  if (!count || m.castTime !== "Standardowa" || m.cost.castTime !== m.castTime || m.cooldown !== 6 ||
    m.cost.essence != null || m.hardRequirements.length || m.replaces?.length ||
    m.description !== `W kolejnych ${count} rundach podnosisz rangę postaw o 1.` ||
    !sameRequirements(m.structuredRequirements, m.grade === 1 ? [
      { kind: "ranked", group: "maneuvers", targetKey: "Przebłysk", value: 1 },
      { kind: "ranked", group: "maneuvers", targetKey: "Przejrzenie Postawy", value: 1 },
    ] : [])) return m;
  return { ...m, effects: [{ type: "stanceRank", target: "stance", delta: 1, duration: m.grade + 1 }] };
}
