import { describe, expect, it } from "vitest";
import { pilotReviewSourceRecords } from "@/__tests__/fixtures/pilotReview";
import { effectsAuthoringSchema } from "@/domain/combat-lab/effects/effectAuthoringSchema";
import { toManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import { applyEffects } from "@/domain/combat-lab/engine/applyEffect";
import { activeBuffProfiles, createRuntime } from "@/domain/combat-lab/engine/CombatState";
import { CombatLogBuilder } from "@/domain/combat-lab/engine/CombatLog";
import { effectiveDefense, effectiveSkills } from "@/domain/combat-lab/engine/buffs";
import { basicAttackPolicy, type ActionPolicy } from "@/domain/combat-lab/engine/ai/policy";
import { makeDefense, makeOffense, makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";
import { resolveAttack } from "@/domain/combat-lab/engine/resolveAttack";
import { prepareDataChangeSet } from "../dataChangeSet";
import { preparePilotReview } from "../pilotReview";

const revision = { exportCreatedAt: "2026-12-21T08:15:00.409Z", sourceRevision: "a".repeat(40) };

function records()
{
  const catalog = pilotReviewSourceRecords();
  const maneuvers = catalog.get("Maneuver")!;
  for (const row of maneuvers) Object.assign(row, { castTime: "Natychmiastowa", cooldown: 0 });
  let key = 100;
  const id = () => String(++key).padStart(26, "0");
  const damage = (grade: number) => ({
    type: "damage", damage: { amount: grade ? 1 : 0, grade, bonus: grade ? 0 : 2 }, damageType: "zwyczajne",
  });
  for (const [name, description, die] of [
    ["Pełniejsza Zasłona", "Dodaje 1k2 parowania.", 1],
    ["Instynktowny Unik", "Dodaje 1k6 do uników.", 3],
    ["Lewy Sierpowy", "Dodaje 1k2 obrażeń, odejmuje 1 parowania.", 1],
    ["Prawy Sierpowy", "Dodaje 2 obrażenia, odejmuje 2 parowania.", 0],
  ] as const)
  {
    maneuvers.push({
      id: id(), name, grade: 1, description, effects: [damage(die)], simulatable: true,
      castTime: die === 3 ? "Natychmiastowa" : "Standardowa", cooldown: 0,
    });
  }
  for (const grade of [1, 2, 3])
  {
    catalog.get("State")!.push({
      structuredRequirements: [{ kind: "rankless", text: "brak tarczy" }],
      id: id(), name: "Defensywny Rytm", grade, description: `Testy fechtunku -${grade}, parowanie +${grade}`,
    });
    maneuvers.push({
      id: id(), name: "Jager", grade, castTime: "Standardowa", cooldown: 6 - grade, simulatable: true,
      description: grade === 1
        ? "Pozwala dodać wybraną widmową kość obrażeń, ale odejmuje (ragnę tej kości)-2 precyzji, to znaczy że na przykład dodając kość 1k10 do strzału podlegasz karze 5-2=3 precyzji."
        : `Pozwala dodać wybraną kość obrażeń ale odejmuje maksymalną wartość kości dzieloną na dwa precyzji, to znaczy że na przykład dodając kość 1k10 do strzału podlegasz karze 5 precyzji (Max Kość 1k${grade * 10}).`,
      effects: grade === 1 ? [damage(5)] : [damage(5), damage(grade * 5)],
    });
  }
  return catalog;
}

const draft = preparePilotReview(records(), revision, "warriors");
function proposal(name: string, grade: number)
{
  return draft.rows.find(row => row.identityAssertions.name === name && row.identityAssertions.grade === grade)!;
}

function maneuver(name: string, grade = 1)
{
  const { id, context, proposed } = proposal(name, grade);
  return toManeuverDefinition({
    id, name, grade, price: 0, description: "", tags: [], cooldown: 0,
    castTime: context.castTime === "Natychmiastowa" ? "Natychmiastowa" : "Standardowa",
    simulatable: proposed.simulatable === true, effects: effectsAuthoringSchema.parse(proposed.effects),
  });
}

function once(): ActionPolicy
{
  let used = false;
  return {
    name: "once",
    chooseAction(self, opponent, actions)
    {
      const offer = actions.find(action => action.kind === "maneuver");
      if (offer && !used) { used = true; return offer; }
      return basicAttackPolicy.chooseAction(self, opponent, actions);
    },
  };
}

function flat(bonus: number)
{
  const offense = makeOffense("flat", 0, 0);
  offense.damageBonus.bonus = bonus;
  return offense;
}

describe("reviewed warrior catalog candidates", () =>
{
  it("preserves source identity, omits private relations and requires both reviews", () =>
  {
    expect(draft.rows).toHaveLength(20);
    expect(draft.rows.every(row => row.proposed.description === undefined)).toBe(true);
    expect(draft.rows.every(row => row.review.content.decision === "pending" && row.review.application.decision === "pending")).toBe(true);
    expect(JSON.stringify(draft)).not.toContain("private-character");
    expect(() => prepareDataChangeSet(draft)).toThrow("Review is not ready");
    for (const grade of [1, 2, 3]) expect(maneuver("Jager", grade).effects).toEqual([]);
  });

  it.each(["wrong timing", "different mapping", "missing rank", "extra rank", "changed stance amount"])("blocks %s", reason =>
  {
    const data = records();
    const item = data.get("Maneuver")!.find(row => row.name === "Pełniejsza Zasłona")!;
    if (reason === "wrong timing") item.castTime = "Natychmiastowa";
    if (reason === "different mapping") item.effects = [];
    if (reason === "changed stance amount") data.get("Stance")![4]!.description = "Zwiększa odporność o 80, zmniejsza obrażenia o 5.";
    if (reason === "missing rank") data.get("State")!.pop();
    if (reason === "extra rank") data.get("Maneuver")!.push({ ...item, grade: 2 });
    expect(() => preparePilotReview(data, revision, "warriors")).toThrow();
  });

  it.each([1, 2, 3])("limits Defensive Rhythm %i to parry and fencing tests", grade =>
  {
    const effects = effectsAuthoringSchema.parse(proposal("Defensywny Rytm", grade).proposed.effects);
    const actor = createRuntime({ ...makeSnapshot("actor"), usesShield: false });
    const observe = () => {
      const profiles = activeBuffProfiles(actor);
      const skills = effectiveSkills(actor.snapshot.skills, profiles);
      return [skills.attributes.fencing.value, skills.attributes.fencing.testBonus,
        effectiveDefense(actor.snapshot.defenses[0]!, profiles).parry];
    };
    expect(observe()).toEqual([0, 0, 0]);
    applyEffects(effects, actor, createRuntime(makeSnapshot("other")), { log: new CombatLogBuilder(0), random: () => 0 });
    expect(observe()).toEqual([0, -grade, grade]);
  });

  it.each([1, 2, 3])("withholds both Rhythm %i modifiers when using a shield or when unknown", grade =>
  {
    const effects = effectsAuthoringSchema.parse(proposal("Defensywny Rytm", grade).proposed.effects);
    const state = { name: "Rhythm", baseGrade: grade, variantsByGrade: { [grade]: effects } };
    for (const usesShield of [true, undefined, false])
    {
      const a = { ...makeSnapshot("A", { maxHp: 200, initiativeValue: -30 }), state, usesShield };
      const b = makeSnapshot("B", { maxHp: 200, offense: flat(20) });
      const { events } = runCombat(a, b, { seed: 1, maxRounds: 2 });
      const enabled = usesShield === false;
      expect(events.filter(e => e.kind === "buff" && e.targetId === "A")).toHaveLength(enabled ? 2 : 0);
      const dealt = 20 - (enabled ? grade : 0);
      expect(events.filter(e => e.kind === "attack" && e.targetId === "A")).toMatchObject([{ dealt }, { dealt }]);
    }
  });

  it("blocks an automatic mapping when the source no longer requires fighting without a shield for Rhythm", () =>
  {
    const data = records();
    data.get("State")!.find(row => row.name === "Defensywny Rytm")!.structuredRequirements = [];
    expect(() => preparePilotReview(data, revision, "warriors")).toThrow("Shield requirement changed");
  });

  it.each([1, 2, 3])("covers the triggering hit only in its round and refreshes Cat Instinct %i", grade =>
  {
    const cat = maneuver("Koci Instynkt", grade);
    for (const initiativeValue of [-30, 30])
    {
      const a = makeSnapshot("A", { initiativeValue, maneuvers: [cat], maxHp: 100 });
      const b = makeSnapshot("B", { offense: makeOffense("blade", 2, 5, 6), maxHp: 100 });
      const { events } = runCombat(a, b, { seed: 11, policyA: once(), maxRounds: 2 });
      expect(events.filter(e => e.kind === "attack" && e.targetId === "A")).toMatchObject([
        { immunityDice: 1, resistance: grade }, { immunityDice: 0, resistance: 0 },
      ]);
      const runtime = createRuntime(a);
      applyEffects([...cat.effects, ...cat.effects], runtime, createRuntime(b), { random: () => 0, log: new CombatLogBuilder(0) });
      expect(activeBuffProfiles(runtime)).toHaveLength(1);
      expect(activeBuffProfiles(runtime)[0]!.defense).toMatchObject({ immunity: 1, resistance: grade });
    }
  });

  it("refreshes the same family across ranks without duplicating immunity or replacing unrelated bonuses", () =>
  {
    const actor = createRuntime(makeSnapshot("A"));
    const effects = [
      { type: "stat" as const, mode: "self" as const, roundEnd: true, duration: 1, immunity: 1, resistance: 1 },
      ...maneuver("Koci Instynkt", 1).effects, ...maneuver("Koci Instynkt", 3).effects,
    ];
    applyEffects(effects, actor, createRuntime(makeSnapshot("B")), { random: () => 0, log: new CombatLogBuilder(0) });
    expect(activeBuffProfiles(actor)).toHaveLength(2);
    expect(effectiveDefense(actor.snapshot.defenses[0]!, activeBuffProfiles(actor))).toMatchObject({ immunity: 2, resistance: 4 });
  });

  it("applies defensive bonuses even without a saved defense profile", () =>
  {
    const wearer = { ...makeSnapshot("A", { maxHp: 120, maneuvers: [maneuver("Koci Instynkt", 2)] }), defenses: [] };
    const foe = makeSnapshot("B", { initiativeValue: 30, offense: makeOffense("sword", 2, 5, 6) });
    const { events } = runCombat(wearer, foe, { seed: 11, policyA: once(), maxRounds: 1 });
    expect(events.find(e => e.kind === "attack")).toMatchObject({ immunityDice: 1, resistance: 2 });
  });

  it.each(["Pełniejsza Zasłona", "Instynktowny Unik"])("rolls %s once and never deals separate damage", name =>
  {
    for (const initiativeValue of [-30, 30])
    {
      const a = makeSnapshot("A", { initiativeValue, maneuvers: [maneuver(name)], maxHp: 100 });
      const b = makeSnapshot("B", { offense: flat(20), maxHp: 100 });
      const fight = () => runCombat(a, b, { seed: 11, maxRounds: 2, policyA: once() });
      const { events } = fight();
      expect(fight().events).toEqual(events);
      expect(events.some(event => event.kind === "damage")).toBe(false);
      const rolls = events.flatMap(event => event.kind === "buff" && event.rolledDefense ? Object.values(event.rolledDefense) : []);
      expect(rolls).toHaveLength(1);
      expect(rolls[0]).toBeGreaterThan(0);
      expect(rolls[0]).toBeLessThanOrEqual(name === "Pełniejsza Zasłona" ? 2 : 6);
      const applied = name === "Instynktowny Unik" || initiativeValue > 0;
      expect(events.filter(e => e.kind === "attack" && e.targetId === "A")).toMatchObject([
        { dealt: applied ? 20 - rolls[0]! : 20 }, { dealt: 20 },
      ]);
    }
  });

  it.each([["Lewy Sierpowy", 1], ["Prawy Sierpowy", 2]] as const)("adds %s to just one attack, charging parry even when no blow lands", (name, penalty) =>
  {
    const hook = maneuver(name);
    const a = makeSnapshot("A", {
      initiativeValue: 30, maxHp: 100, offense: flat(12),
      defense: makeDefense("guard", { parry: 5 }), maneuvers: [hook],
    });
    const b = makeSnapshot("B", { maxHp: 100, offense: flat(10), defense: makeDefense("armor", { protection: 4 }) });
    for (const forbid of [true, false])
    {
      const active = { ...a, maneuvers: [{ ...hook, effects: forbid
        ? [...hook.effects, { type: "forbidAction" as const, action: "attack" as const, duration: 1 }]
        : hook.effects }] };
      const { events } = runCombat(active, b, { seed: 7, policyA: once(), maxRounds: 2 });
      expect(events.some(event => event.kind === "damage")).toBe(false);
      expect(events.filter(e => e.kind === "attack" && e.actorId === "B")).toMatchObject([
        { dealt: 5 + penalty }, { dealt: 5 },
      ]);
      const attacks = events.filter(e => e.kind === "attack").filter(e => e.actorId === "A");
      expect(attacks).toHaveLength(forbid ? 1 : 2);
      expect(attacks.at(-1)).toMatchObject({ raw: 12, dealt: 8 });
      if (!forbid)
      {
        expect(attacks[0]!.raw).toBeGreaterThanOrEqual(12 + penalty);
        expect(attacks[0]!.raw).toBeLessThanOrEqual(14);
        expect(attacks[0]!.dealt).toBe(attacks[0]!.raw - 4);
      }
    }
    const immune = makeSnapshot("immune", { defense: makeDefense("immune", { immunity: 1 }) });
    expect(resolveAttack(a, immune, () => 0, {
      rollMods: hook.effects.filter(effect => effect.type === "roll"),
    }).raw).toBe(penalty === 1 ? 12 : 14);
  });
});
