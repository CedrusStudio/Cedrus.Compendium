import { describe, expect, it } from "vitest";
import { pilotReviewSourceRecords } from "@/__tests__/fixtures/pilotReview";
import { preparePilotReview } from "@/domain/data-quality/pilotReview";
import type { ContestedTestEffect, Effect } from "../../effects/Effect";
import { effectsAuthoringSchema } from "../../effects/effectAuthoringSchema";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { groupModeFamilies } from "../../effects/ModeDefinition";
import { basicAttackPolicy, type ActionPolicy } from "../ai/policy";
import type { CombatEvent } from "../CombatLog";
import type { CombatantSnapshot } from "../CombatantSnapshot";
import { runCombat } from "../runCombat";
import { selectMode } from "../selectMode";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

const defensiveRows = preparePilotReview(pilotReviewSourceRecords(), {
  exportCreatedAt: "2026-12-21T08:14:58.467Z",
  sourceRevision: "a".repeat(40),
}).rows.filter(row => row.identityAssertions.name === "Postawa Defensywna");

function selectedMode(kind: "stance" | "state", name: string, grade: number, effects: unknown)
{
  const [family] = groupModeFamilies([{
    id: name, name, grade, description: "", price: 0, tags: [], simulatable: true,
    effects: effectsAuthoringSchema.parse(effects),
  }]);
  return selectMode(kind, family!, grade);
}

function defensiveStance(grade: number)
{
  const row = defensiveRows.find(candidate => candidate.identityAssertions.grade === grade)!;
  return selectedMode("stance", "Postawa Defensywna", grade, row.proposed.effects);
}

// The proposed preview is opt-in. The exported rank has no stored effects.
const offensiveStance = selectedMode("stance", "Postawa Ofensywna", 3, [
  { type: "stat", mode: "self", duration: 0, physicalDamage: 4, reductionBonus: -3 },
]);

function defensiveRhythm(grade: number)
{
  return selectedMode("state", "Defensywny Rytm", grade, [
    { type: "stat", mode: "self", duration: 0, requiresNoShield: true, parry: grade, fencingTest: -grade },
  ]);
}

function flatOffense(bonus: number)
{
  const offense = makeOffense("flat", 0, 0);
  return { ...offense, damageBonus: { ...offense.damageBonus, bonus } };
}

function warrior(id: string, armor: number, initiativeValue = 0)
{
  const sword = makeOffense("swords", 1, 4);
  return {
    ...makeSnapshot(id, {
      maxHp: 500, initiativeValue, precisionValue: 30,
      offense: {
        ...sword,
        secondaryWeapon: { ...sword.leadingWeapon },
        damageBonus: { ...sword.damageBonus, bonus: 16 },
      },
      defense: makeDefense("guard", { parry: 2, protection: armor, resistance: 1, bonus: 1 }),
      attributes: { fencing: { grade: 3, value: 8, bonus: 0, testBonus: 0 } },
    }),
    usesShield: false,
  };
}

function standardManeuver(name: string, effects: Effect[], cooldown = 0)
{
  return toManeuverDefinition({
    id: name, name, grade: 1, description: "", price: 0, tags: [],
    castTime: "Standardowa", cooldown, effects, simulatable: true,
  });
}

const useManeuver: ActionPolicy = {
  name: "declare standard maneuver whenever offered",
  chooseAction(self, opponent, options)
  {
    return options.find(action => action.kind === "maneuver")
      ?? basicAttackPolicy.chooseAction(self, opponent, options);
  },
};

function damageTo(events: CombatEvent[], targetId: string)
{
  return events.filter(event => (event.kind === "attack" || event.kind === "damage") && event.targetId === targetId);
}

function attacksBy(events: CombatEvent[], actorId: string)
{
  return events.filter(event => event.kind === "attack").filter(event => event.actorId === actorId);
}

describe("warrior balance semantics in Combat Lab", () =>
{
  it.each([
    { armor: 2, firstArmor: 0, secondArmor: 0 },
    { armor: 6, firstArmor: 1, secondArmor: 3 },
  ])("separates round reduction, armor and resistance at armor $armor", ({ armor, firstArmor, secondArmor }) =>
  {
    const probe = standardManeuver("independent physical damage", [
      { type: "damage", damage: { amount: 0, grade: 0, bonus: 4 }, damageType: "zwyczajne" },
    ], 1);

    for (const wearerId of ["A", "B"])
    {
      for (const wearerActsFirst of [true, false])
      {
        const otherId = wearerId === "A" ? "B" : "A";
        const wearer = { ...warrior(wearerId, armor, wearerActsFirst ? 20 : -20), maneuvers: [probe] };
        const other = { ...warrior(otherId, armor), maneuvers: [probe] };
        const fight = (stance?: CombatantSnapshot["stance"]) =>
        {
          const selected = { ...wearer, stance };
          const [sideA, sideB] = wearerId === "A" ? [selected, other] as const : [other, selected] as const;
          return runCombat(sideA, sideB, { seed: 39, maxRounds: 2, policyA: useManeuver, policyB: useManeuver }).events;
        };

        const plain = fight();
        const guarded = fight(defensiveStance(3));
        const pressing = fight(offensiveStance);
        const firstId = wearerActsFirst ? wearerId : otherId;
        const secondId = wearerActsFirst ? otherId : wearerId;

        for (const events of [plain, guarded, pressing])
        {
          expect(events.find(event => event.kind === "initiative")).toMatchObject({
            order: [{ id: firstId }, { id: secondId }],
          });
          expect(events.filter(event => event.kind === "turnStart")).toMatchObject([
            { round: 1, actorId: firstId }, { round: 1, actorId: secondId },
            { round: 2, actorId: firstId }, { round: 2, actorId: secondId },
          ]);
        }

        for (const events of [guarded, pressing])
        {
          expect(events.find(event => event.kind === "initiative")).toEqual(plain.find(event => event.kind === "initiative"));
          const roundStart = events.findIndex(event => event.kind === "roundStart");
          const buff = events.findIndex(event => event.kind === "buff" && event.targetId === wearerId);
          const firstTurn = events.findIndex(event => event.kind === "turnStart");
          expect(buff).toBeGreaterThan(roundStart);
          expect(buff).toBeLessThan(firstTurn);
        }

        const rawDamage = attacksBy(plain, otherId).map(event => event.raw);
        expect(rawDamage).toHaveLength(2);
        expect(damageTo(plain, wearerId)).toMatchObject(rawDamage.flatMap(raw => [
          { kind: "damage", amount: 0,
            defense: { source: 1, resistance: 1, spent: { parry: 2, armor: 1, unique: 0 } } },
          { kind: "attack", raw, dealt: raw - armor - 1, resistance: 1, reduction: armor,
            defense: { source: 2, spent: { parry: 0, armor: armor - 1, unique: 1 } } },
        ]));
        expect(damageTo(guarded, wearerId)).toMatchObject(rawDamage.flatMap(raw => [
          { kind: "damage", amount: 0,
            defense: { source: 1, resistance: 4, spent: { parry: 0, armor: 0, unique: 0 } } },
          { kind: "attack", raw, dealt: raw - armor - 8, resistance: 5, reduction: armor + 3,
            defense: { source: 2, spent: { parry: 2, armor, unique: 1 } } },
        ]));
        expect(damageTo(pressing, wearerId)).toMatchObject(rawDamage.flatMap(raw => [
          { kind: "damage", amount: 1 - firstArmor,
            defense: { source: 1, resistance: 1, spent: { parry: 2, armor: firstArmor, unique: 0 } } },
          { kind: "attack", raw, dealt: raw - secondArmor - 1, resistance: 1, reduction: secondArmor,
            defense: { source: 2, spent: { parry: 0, armor: secondArmor, unique: 0 } } },
        ]));
        const plainOutgoing = attacksBy(plain, wearerId).map(event => event.raw);
        expect(attacksBy(guarded, wearerId).map(event => event.raw)).toEqual(plainOutgoing.map(raw => raw - 3));
        expect(attacksBy(pressing, wearerId).map(event => event.raw)).toEqual(plainOutgoing.map(raw => raw + 4));
      }
    }
  });

  it.each([{ armor: 2, remaining: 0 }, { armor: 6, remaining: 3 }])(
    "floors the offensive round pool at zero with armor only ($armor)", ({ armor, remaining }) =>
    {
      const probe = standardManeuver("two incoming sources", [
        { type: "damage", damage: { amount: 0, grade: 0, bonus: 10 }, damageType: "zwyczajne" },
      ], 1);
      const attacker = { ...warrior("attacker", armor, 20), maneuvers: [probe] };
      const target = {
        ...warrior("target", armor),
        defenses: [makeDefense("guard", { protection: armor })],
        stance: offensiveStance,
      };
      const { events } = runCombat(attacker, target, { seed: 5, maxRounds: 2, policyA: useManeuver });

      expect(damageTo(events, target.id)).toMatchObject([1, 2].flatMap(() => [
        { kind: "damage", amount: 10 - remaining, defense: { source: 1, resistance: 0, spent: { armor: remaining, unique: 0 } } },
        { kind: "attack", reduced: 0, defense: { source: 2, resistance: 0, spent: { armor: 0, unique: 0 } } },
      ]));
    },
  );

  it("uses Defensive Stance resistance on the first six sources in each round", () =>
  {
    const blasts = standardManeuver("six independent sources", Array.from({ length: 6 }, () => ({
      type: "damage", damage: { amount: 0, grade: 0, bonus: 16 }, damageType: "zwyczajne",
    })), 1);
    const attacker = { ...warrior("attacker", 6, 20), maneuvers: [blasts] };
    const wearer = { ...warrior("wearer", 6), stance: defensiveStance(3) };
    const { events } = runCombat(attacker, wearer, { seed: 33, maxRounds: 2, policyA: useManeuver });

    expect(damageTo(events, wearer.id)).toMatchObject([1, 2].flatMap(() => [
      { kind: "damage", amount: 2, defense: { source: 1, resistance: 5, spent: { parry: 2, armor: 6, unique: 1 } } },
      ...[2, 3, 4, 5, 6].map(source => ({
        kind: "damage", amount: 11, defense: { source, resistance: 5, spent: { parry: 0, armor: 0, unique: 0 } },
      })),
      { kind: "attack", reduced: 0, defense: { source: 7, resistance: 0, spent: { armor: 0, unique: 0 } } },
    ]));
  });

  it.each([[1, 1], [2, 2], [3, 4], [4, 6], [5, 8], [6, 11]])(
    "applies Defensive Stance %i in its source rank", (grade, resistance) =>
    {
      const wearer = { ...warrior("wearer", 2, -20), defenses: [makeDefense("guard")] };
      const other = { ...warrior("other", 2), offenses: [flatOffense(20)], defaultOffenseId: "flat" };
      const opts = { seed: 11, maxRounds: 1, policyA: basicAttackPolicy, policyB: basicAttackPolicy };
      const plain = runCombat(wearer, other, opts).events;
      const active = runCombat({ ...wearer, stance: defensiveStance(grade) }, other, opts).events;
      expect(damageTo(active, wearer.id)).toMatchObject([
        { raw: 20, dealt: 20 - resistance, resistance, reduction: 0 },
      ]);
      expect(attacksBy(active, wearer.id)[0]!.raw).toBe(attacksBy(plain, wearer.id)[0]!.raw - grade);
    },
  );

  it.each([defensiveStance(3), offensiveStance])(
    "applies the modifier for $name once to a dual-weapon hook and excludes a successful spell", stance =>
    {
      const hook = standardManeuver("Prawy Sierpowy", effectsAuthoringSchema.parse([
        { type: "stat", mode: "self", duration: 1, roundEnd: true, parry: -2 },
        { type: "roll", modifier: "meleeDamage", bonus: 2 },
      ]));
      const caster = warrior("A", 2);
      const other = warrior("B", 2, 20);
      const rules = { seed: 11, maxRounds: 1, policyB: basicAttackPolicy };
      const plain = runCombat(caster, other, { ...rules, policyA: basicAttackPolicy }).events;
      const active = runCombat({ ...caster, maneuvers: [hook], stance }, other, { ...rules, policyA: useManeuver }).events;
      const delta = stance.name === "Postawa Ofensywna" ? 4 : -3;

      expect(attacksBy(active, caster.id)).toMatchObject([
        { raw: attacksBy(plain, caster.id)[0]!.raw + delta + 2 },
      ]);
      expect(active.filter(event => event.kind === "maneuver")).toMatchObject([{ maneuverId: hook.id }]);
      expect(active.filter(event => event.kind === "damage")).toEqual([]);

      const castSpell: ActionPolicy = {
        name: "cast spell",
        chooseAction(self, opponent, options)
        {
          return options.find(action => action.kind === "spell")
            ?? basicAttackPolicy.chooseAction(self, opponent, options);
        },
      };
      const spells = [{ id: "spell", name: "Spell", offense: flatOffense(20), costEssence: 0, castTime: "Standardowa" as const }];
      const cast = (activeStance?: CombatantSnapshot["stance"]) =>
        runCombat({ ...caster, stance: activeStance, spells }, other, { ...rules, policyA: castSpell }).events
          .filter(event => event.kind === "spellCast");

      const plainSpell = cast();
      expect(plainSpell).toMatchObject([{ hit: true, raw: 20 }]);
      expect(cast(stance)).toEqual(plainSpell);
    },
  );

  it("removes stance modifiers at round start and preserves the independent Rhythm state", () =>
  {
    const neutral = selectedMode("stance", "Neutral", 1, []);
    const wearer = {
      ...warrior("A", 2, -20),
      stance: defensiveStance(3), state: defensiveRhythm(3), stanceOptions: [neutral],
    };
    const other = warrior("B", 2);
    const rules = { seed: 23, maxRounds: 2, policyB: basicAttackPolicy };
    let declarations = 0;
    const changeOnRoundTwo: ActionPolicy = {
      name: "leave stance before the second round",
      chooseAction(self, opponent, options)
      {
        const change = options.find(action => action.kind === "stanceChange");
        if (change && ++declarations === 2) return change;
        return basicAttackPolicy.chooseAction(self, opponent, options);
      },
    };
    const plain = runCombat({ ...wearer, stance: undefined }, other, { ...rules, policyA: basicAttackPolicy }).events;
    const active = runCombat(wearer, other, { ...rules, policyA: changeOnRoundTwo }).events;

    expect(active.filter(event => event.kind === "stanceChange")).toMatchObject([
      { from: "Postawa Defensywna", to: "Neutral", actorId: wearer.id, timing: "roundStart" },
    ]);
    const change = active.findIndex(event => event.kind === "stanceChange");
    expect(change).toBeGreaterThan(active.findIndex(event => event.kind === "roundStart" && event.round === 2));
    expect(change).toBeLessThan(active.findIndex(event => event.kind === "turnStart" && event.round === 2));
    expect(damageTo(active, wearer.id)).toMatchObject([
      { resistance: 5, defense: { spent: { parry: 5, armor: 2, unique: 1 } } },
      { resistance: 1, defense: { spent: { parry: 5, armor: 2, unique: 1 } } },
    ]);
    const raw = attacksBy(plain, wearer.id).map(event => event.raw);
    expect(attacksBy(active, wearer.id).map(event => event.raw)).toEqual([raw[0]! - 3, raw[1]]);
  });

  it.each([1, 2, 3])("applies Rhythm %i in actual opposed fencing tests and only without a shield", grade =>
  {
    const fencing: ContestedTestEffect["attacker"] = { pool: [{ anyOf: [{ group: "attributes", key: "fencing" }] }] };
    const test = standardManeuver("opposed fencing", [
      { type: "contested", attacker: fencing, defender: fencing, onWin: [] },
    ]);
    const wearer = { ...warrior("B", 2, -20), maneuvers: [test] };
    const challenger = { ...warrior("A", 2), maneuvers: [test] };
    const opts = { seed: 13, maxRounds: 1, policyA: useManeuver, policyB: useManeuver };
    const baseline = runCombat(challenger, wearer, opts).events;
    const baselineTests = baseline.filter(event => event.kind === "contestedTest");
    expect(baselineTests).toMatchObject([{ sourceId: "A", targetId: "B" }, { sourceId: "B", targetId: "A" }]);

    for (const usesShield of [false, true, undefined])
    {
      const active = runCombat(challenger, { ...wearer, state: defensiveRhythm(grade), usesShield }, opts).events;
      const penalty = usesShield === false ? grade : 0;
      expect(active.filter(event => event.kind === "contestedTest")).toMatchObject([
        { attackerResult: baselineTests[0]!.attackerResult, defenderResult: baselineTests[0]!.defenderResult - penalty },
        { attackerResult: baselineTests[1]!.attackerResult - penalty, defenderResult: baselineTests[1]!.defenderResult },
      ]);
      expect(attacksBy(active, wearer.id)).toEqual(attacksBy(baseline, wearer.id));
      expect(attacksBy(active, challenger.id)).toMatchObject([
        { dealt: attacksBy(baseline, challenger.id)[0]!.dealt - penalty,
          defense: { resistance: 1, spent: { parry: 2 + penalty, armor: 2, unique: 1 } } },
      ]);
    }
    expect(wearer.skills.attributes.fencing).toEqual({ grade: 3, value: 8, bonus: 0, testBonus: 0 });
  });
});
