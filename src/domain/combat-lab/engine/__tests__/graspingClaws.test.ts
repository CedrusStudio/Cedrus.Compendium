import { describe, expect, it } from "vitest";
import { CreateEmptyCharacter } from "@/domain/characters/Character";
import { createDefaultBuffProfile } from "@/domain/characters/buffs/BuffProfile";
import type { CastTime } from "@/domain/characters/Castable";
import type { Maneuver } from "@/domain/characters/combat/Maneuver";
import type { Offense } from "@/domain/characters/combat/Offense";
import { buildReplayFrames } from "@/domain/combat-lab/replay/buildReplayFrames";
import { describeManeuver } from "../../effects/describeManeuver";
import type { Effect } from "../../effects/Effect";
import type { ManeuverDefinition } from "../../effects/ManeuverDefinition";
import { reproduceFight } from "../../persistence/reproduceFight";
import { COMBAT_RULES_VERSION, DUEL_13_RULES_VERSION } from "../../persistence/SavedSimulation";
import { availableProactiveManeuvers } from "../actionEconomy";
import { basicAttackPolicy, greedyDamagePolicy, valuePolicy, type ActionPolicy } from "../ai/policy";
import type { CombatEvent, CombatLog } from "../CombatLog";
import { toCombatantSnapshot, type SnapshotOptions } from "../CombatantSnapshot";
import { createRuntime } from "../CombatState";
import { clawsDice } from "../graspingClaws";
import { ruleNotes } from "../ruleCoverage";
import { runCombat } from "../runCombat";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

const claws: Maneuver = {
  id: "DRBWDNE1XXG0W60YZJEME3NF8R",
  name: "Chwytne Szpony",
  grade: 1,
  castTime: "Standardowa",
  cooldown: 3,
  description: "Zadaje 1 obrażeń za każdą kość broni i obrażeń twoją i atakowanego przeciwnika.",
  structuredRequirements: [{ kind: "ranked", group: "equipment", targetKey: "weapon.szpony", value: 1 }],
  price: 6,
  tags: ["ofensywa", "potwory"],
  effects: [{ type: "damage", damage: { amount: 0, grade: 0, bonus: 1 }, damageType: "zwyczajne" }],
  simulatable: true,
};

function threeDice(id: string): Offense
{
  return { ...makeOffense(id, 2, 4, 3), damageBonus: { amount: 1, grade: 2, bonus: 10, isPhantom: false } };
}

const declaredClaws: SnapshotOptions = { attackKind: "melee", clawsOffenseId: "claws" };

function selectedFighter(options: SnapshotOptions = declaredClaws, maneuver = claws)
{
  const sheet = CreateEmptyCharacter({ name: "A", shortName: "A", tags: [], description: "" });
  return toCombatantSnapshot({
    ...sheet,
    id: "A",
    health: { ...sheet.health, vitality: 500 },
    attributes: { ...sheet.attributes, initiative: { grade: 3, value: 30, bonus: 0, testBonus: 0 } },
    offenses: [threeDice("claws"), makeOffense("other", 1, 2)],
    defaultOffenseId: "claws",
    maneuvers: [maneuver],
  }, options);
}

function ordinaryAttacks(log: CombatLog, actorId: string)
{
  return log.events.filter((event): event is Extract<CombatEvent, { kind: "attack" }> =>
    event.kind === "attack" && event.actorId === actorId);
}

function testManeuver(id: string, castTime: CastTime, effect: Effect): ManeuverDefinition
{
  return { id, name: id, castTime, effects: [effect], cooldown: 1, cost: { castTime },
    grade: 1, tags: [], hardRequirements: [], description: "", price: 1 };
}

function ordinaryDamage(bonus: number): Effect
{
  return { type: "damage", damage: { amount: 0, grade: 0, bonus }, damageType: "zwyczajne" };
}

describe("Chwytne Szpony in Combat Lab", () =>
{
  const manualCases: { label: string; options: SnapshotOptions; maneuver?: Maneuver }[] = [
    { label: "missing declaration", options: { attackKind: "melee" } },
    { label: "a different selected offense", options: { ...declaredClaws, offenseId: "other" } },
    { label: "an unknown declaration", options: { ...declaredClaws, clawsOffenseId: "unknown" } },
    { label: "a ranged attack", options: { ...declaredClaws, attackKind: "rangedPhysical" } },
    { label: "a different rank", options: declaredClaws, maneuver: { ...claws, grade: 2 } },
    { label: "a different description retaining the old projection", options: declaredClaws,
      maneuver: { ...claws, description: "Zadaje 1 obrażenie." } },
  ];

  it.each(manualCases)("leaves the maneuver manual with $label", ({ options, maneuver }) =>
  {
    const snapshot = selectedFighter(options, maneuver);
    expect(ruleNotes(snapshot)).toContainEqual(expect.objectContaining({
      name: claws.name, grade: maneuver?.grade ?? claws.grade, support: "manual", reason: expect.any(String),
    }));
    expect(availableProactiveManeuvers(createRuntime(snapshot))).toEqual([]);
  });

  it("explains the dynamic amount before a roll and the one-hit duration in replay", () =>
  {
    const a = selectedFighter();
    const label = describeManeuver(a.maneuvers[0]!);
    expect(label).toContain("Do ciosu +1 za każdą pozostałą kość");
    expect(label).not.toContain("undefined");
    const log = runCombat(a, makeSnapshot("B", { offense: threeDice("target") }),
      { seed: 7, maxRounds: 1, policyA: greedyDamagePolicy });
    const modifier = buildReplayFrames(log).find(f => f.event.kind === "buff" && f.event.profileId === "roll:meleeDamage");
    expect(modifier?.label).toContain("dodatek do najbliższego ciosu");
  });

  it("uses the current profile grades when stagger can discard a phantom weapon before immunity", () =>
  {
    const offense = makeOffense("claws", 1, 2);
    offense.secondaryWeapon = { ...offense.leadingWeapon, isPhantom: true, grade: 3 };
    const self = createRuntime(makeSnapshot("A", { offense }));
    const target = createRuntime(makeSnapshot("B", { defense: makeDefense("guard", { immunity: 1 }) }));
    self.statuses.push({ status: "stagger", remaining: 1, stacks: 1 });
    expect(clawsDice(self, target).own).toBe(1);
    const buff = createDefaultBuffProfile();
    buff.offense.leadingWeapon.grade = 2;
    self.activeBuffs.push({ profile: buff, remaining: 1 });
    expect(clawsDice(self, target).own).toBe(0);
    expect(offense.leadingWeapon.grade).toBe(2);
  });

  it("preserves an explicitly authored alternative and an explicit exclusion", () =>
  {
    const authored: Maneuver = { ...claws, effects: [{ type: "roll", modifier: "meleeDamage", bonus: 2 }] };
    const custom = selectedFighter(declaredClaws, authored);
    expect(custom.maneuvers.find(maneuver => maneuver.id === claws.id)?.effects).toEqual(authored.effects);

    const excluded = selectedFighter(declaredClaws, { ...claws, simulatable: false, unsupportedReason: "Wyłączono" });
    expect(availableProactiveManeuvers(createRuntime(excluded))).toEqual([]);
    expect(ruleNotes(excluded)).toContainEqual(expect.objectContaining({ name: claws.name, reason: "Wyłączono" }));
  });

  it.each([greedyDamagePolicy, valuePolicy])("adds exactly six on rounds 1, 4 and 7 with $name", policy =>
  {
    const a = selectedFighter();
    const b = makeSnapshot("B", { offense: threeDice("target"), maxHp: 500 });
    expect(ruleNotes(a)).not.toContainEqual(expect.objectContaining({ name: claws.name, support: "manual" }));

    const options = { seed: 7, maxRounds: 8, policyB: basicAttackPolicy };
    const baseline = runCombat(a, b, { ...options, policyA: basicAttackPolicy });
    const withClaws = runCombat(a, b, { ...options, policyA: policy });

    const ordinary = ordinaryAttacks(baseline, "A");
    const enhanced = ordinaryAttacks(withClaws, "A");
    expect(ordinary).toHaveLength(8);
    expect(enhanced.map((attack, index) => attack.raw - ordinary[index]!.raw)).toEqual([6, 0, 0, 6, 0, 0, 6, 0]);
    expect(enhanced.map(attack => attack.claws)).toEqual([
      { own: 3, opponent: 3 }, undefined, undefined, { own: 3, opponent: 3 },
      undefined, undefined, { own: 3, opponent: 3 }, undefined,
    ]);
    expect(withClaws.events.filter(event => event.kind === "maneuver")).toMatchObject(
      Array.from({ length: 3 }, () => ({ actorId: "A", maneuverId: claws.id, castTime: "Standardowa", cooldown: 3 })),
    );
    expect(withClaws.events.some(event => event.kind === "damage")).toBe(false);
  });

  it.each([greedyDamagePolicy, valuePolicy])("scores the current dice count against another maneuver with $name", policy =>
  {
    const supplemental = testManeuver("five-point supplement", "Standardowa", { type: "roll", modifier: "meleeDamage", bonus: 5 });
    const a = selectedFighter();
    const subject = createRuntime({ ...a, maneuvers: [supplemental, ...a.maneuvers] });
    const many = createRuntime(makeSnapshot("B", { offense: threeDice("target") }));
    const few = createRuntime(makeSnapshot("B", {
      offense: makeOffense("target", 1, 2), defense: makeDefense("guard", { immunity: 2 }),
    }));
    const choices = [{ kind: "pass" as const }, ...availableProactiveManeuvers(subject)];

    expect(policy.chooseAction(subject, many, choices)).toMatchObject({ kind: "maneuver", maneuver: { id: claws.id } });
    expect(policy.chooseAction(subject, few, choices)).toMatchObject({ kind: "maneuver", maneuver: { id: supplemental.id } });
  });

  it("opens one reaction window and spends each defense layer once in replay", () =>
  {
    const a = selectedFighter();
    const first = testManeuver("first reaction", "Natychmiastowa", ordinaryDamage(1));
    const second = testManeuver("second reaction", "Nadnatychmiastowa", ordinaryDamage(2));
    const b = makeSnapshot("B", {
      maxHp: 500,
      offense: threeDice("target"),
      defense: makeDefense("guard", { resistance: 4, parry: 1, dodge: 2, block: 3, protection: 4, bonus: 1 }),
      maneuvers: [first, second],
    });
    let reactionChoices = 0;
    const react: ActionPolicy = {
      name: "hold the second reaction for a second incoming source",
      chooseAction(self, opponent, choices)
      {
        const response = choices.find(choice => choice.kind === "maneuver");
        if (!response) return basicAttackPolicy.chooseAction(self, opponent, choices);
        reactionChoices++;
        return response.maneuver.id === first.id || self.defenseSpent.sources > 0
          ? response : { kind: "pass" };
      },
    };
    const log = runCombat(a, b, { seed: 7, maxRounds: 1, policyA: valuePolicy, policyB: react });

    expect(reactionChoices).toBe(2);
    expect(log.events.filter(event => event.kind === "reaction")).toMatchObject([{ actorId: "B", maneuverId: first.id }]);
    expect(log.events.filter(event => event.kind === "damage" && event.targetId === "B")).toEqual([]);
    const [attack] = ordinaryAttacks(log, "A");
    expect(attack).toMatchObject({
      claws: { own: 3, opponent: 3 }, castTime: "Standardowa",
      defense: { source: 1, resistance: 4, spent: { parry: 1, dodge: 2, block: 3, armor: 4, unique: 1 } },
    });
    expect(attack!.raw - attack!.dealt).toBe(15);

    const restored: CombatLog = JSON.parse(JSON.stringify(log));
    const frame = buildReplayFrames(restored).find(entry => entry.event.kind === "attack" && entry.event.actorId === "A");
    expect(frame).toMatchObject({ round: 1, event: attack });
    expect(frame?.label).toContain("kości własne 3, przeciwnika 3 → +6 obr. do ciosu");
    expect(frame?.combatants.find(combatant => combatant.id === "B")?.hp).toBe(500 - attack!.dealt);
  });

  it("counts physical shots but omits spell profiles, preserving the old count in a frozen fight", () =>
  {
    const a = selectedFighter();
    const b = makeSnapshot("B", { offense: threeDice("target"), maxHp: 500, attackKind: "rangedMagic" });
    const config = {
      a, b, rulesVersion: COMBAT_RULES_VERSION, count: 1, seedStart: 7, maxRounds: 1,
      policyA: { name: "scripted" as const, sequence: [claws.name] },
    };
    const [current] = ordinaryAttacks(reproduceFight(config, 7), a.id);
    const [legacy] = ordinaryAttacks(reproduceFight({ ...config, rulesVersion: DUEL_13_RULES_VERSION }, 7), a.id);
    const [physical] = ordinaryAttacks(reproduceFight({ ...config, b: { ...b, attackKind: "rangedPhysical" } }, 7), a.id);

    expect(current?.claws).toEqual({ own: 3, opponent: 0 });
    expect(legacy?.claws).toEqual({ own: 3, opponent: 3 });
    expect(physical?.claws).toEqual({ own: 3, opponent: 3 });
    expect(legacy!.raw - current!.raw).toBe(3);
  });

  it("counts both selected profiles after immunity and opponent stagger, including phantom dice", () =>
  {
    const base = threeDice("selected");
    const phantomDamage = { amount: 1, grade: 2, bonus: 0, isPhantom: true };
    const selfOffense = {
      ...base,
      secondaryWeapon: { ...base.leadingWeapon, amount: 1, isPhantom: true },
      additionalDamageBonus: phantomDamage,
    };
    const otherOffense = { ...base, additionalDamageBonus: phantomDamage };
    const self = createRuntime(makeSnapshot("A", { offense: selfOffense, defense: makeDefense("guard", { immunity: 1 }) }));
    const other = createRuntime(makeSnapshot("B", { offense: otherOffense, defense: makeDefense("guard", { immunity: 2 }) }));
    self.snapshot.offenses.unshift(makeOffense("unselected", 10, 4));
    other.snapshot.offenses.unshift(makeOffense("unselected", 10, 4));
    expect(clawsDice(self, other)).toEqual({ own: 3, opponent: 3 });

    other.statuses.push({ status: "stagger", remaining: 1, stacks: 1 });
    expect(clawsDice(self, other)).toEqual({ own: 3, opponent: 2 });

    self.rollMods.push({ type: "roll", modifier: "meleeDamage", grade: 2 });
    const profile = createDefaultBuffProfile();
    profile.offense.damageBonus.amount = 2;
    other.activeBuffs.push({ profile, remaining: 1 });
    expect(clawsDice(self, other)).toEqual({ own: 3, opponent: 2 });
  });

  it("cannot use the maneuver while staggered but still makes the ordinary attack", () =>
  {
    const a = selectedFighter();
    const stagger = testManeuver("stagger", "Standardowa", { type: "status", status: "stagger", duration: 1 });
    const b = makeSnapshot("B", { initiativeValue: 60, maxHp: 500, maneuvers: [stagger] });
    const chooseStagger: ActionPolicy = {
      name: "apply stagger",
      chooseAction: (self, opponent, choices) =>
        choices.find(choice => choice.kind === "maneuver") ?? basicAttackPolicy.chooseAction(self, opponent, choices),
    };
    const log = runCombat(a, b, { seed: 7, maxRounds: 1, policyA: valuePolicy, policyB: chooseStagger });

    expect(log.events.filter(event => event.kind === "maneuver")).toMatchObject([{ actorId: "B", maneuverId: stagger.id }]);
    expect(ordinaryAttacks(log, "A")).toMatchObject([{ staggered: true }]);
    expect(ordinaryAttacks(log, "A")[0]?.claws).toBeUndefined();
  });
});
