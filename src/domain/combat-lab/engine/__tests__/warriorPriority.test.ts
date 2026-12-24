import { describe, expect, it, vi } from "vitest";
import { createDefaultBuffProfile } from "@/domain/characters/buffs/BuffProfile";
import { collectAbilityEvidence } from "../../analysis/abilityEvidence";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { warriorDetails } from "../../replay/warriorDetails";
import { availableProactiveManeuvers, availableReactiveManeuvers } from "../actionEconomy";
import { scriptedPolicy } from "../ai/policy";
import { createRuntime } from "../CombatState";
import { advanceElusiveness, declareElusiveness } from "../elusiveness";
import { priorityRanks, profileRanks } from "../profileRanks";
import { resolveAttack } from "../resolveAttack";
import { resolveRangedAttack } from "../resolveRangedAttack";
import { duelManeuver } from "../ruleCoverage";
import { runCombat } from "../runCombat";
import { estimatedInstinctiveAttackGain } from "../sureBlow";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

const stat = (value: number, bonus = 0, testBonus = 0) => ({ value, grade: 1, bonus, testBonus });
const firstFace = () => 0;

function catalogManeuver(rule: "elusiveness" | "instinctiveAttack", rank = 1, text: "original" | "editorial" | "proposal" = "original")
{
  const review = priorityRanks.find(r => r.rule === rule && r.grade === rank)!;
  return toManeuverDefinition({
    id: rule + rank, name: review.name, description: review[text]!, grade: rank, price: 1,
    tags: [...review.tags!], castTime: review.castTime, cooldown: review.cooldown,
    structuredRequirements: [...review.structuredRequirements!],
  });
}

describe("priority catalog rules", () =>
{
  it("recognizes the qualified, original, and mechanics wording without changing the historical rank set", () =>
  {
    expect(profileRanks).toHaveLength(42);
    for (const review of priorityRanks)
      for (const text of ["original", "editorial", "proposal"] as const)
      {
        const maneuver = catalogManeuver(review.rule as "elusiveness" | "instinctiveAttack", review.grade, text);
        expect(duelManeuver(maneuver)).toMatchObject({ warrior: review.rule, description: review.proposal });
      }
    expect(duelManeuver({ ...catalogManeuver("elusiveness"), description: "Dodaj Zręczność do parowania." }))
      .toMatchObject({ simulatable: false });
    expect(duelManeuver(catalogManeuver("instinctiveAttack", 2), false, true)).not.toHaveProperty("warrior");
  });
});

describe("Nieuchwytność", () =>
{
  const maneuver = duelManeuver(catalogManeuver("elusiveness"));

  it("can begin a dodge bonus at any attack and does not infer a runtime armor requirement", () =>
  {
    const defender = createRuntime({ ...makeSnapshot("defender", { maneuvers: [maneuver] }), usesHeavyArmor: true });
    expect(availableReactiveManeuvers(defender, "zwyczajne")).toEqual([{ kind: "maneuver", maneuver }]);
    for (const window of ["shot", "blokowane", "bezpośrednie", "nieuchronne", "śmiertelne"] as const)
      expect(availableReactiveManeuvers(defender, window)).toEqual([{ kind: "maneuver", maneuver }]);
  });

  it("captures current Dexterity and its bonus, leaving test bonuses and spent dodge out of the granted capacity", () =>
  {
    const actor = createRuntime(makeSnapshot("defender", { characteristics: { dexterity: stat(3, 2, 20) } }));
    const profile = createDefaultBuffProfile();
    profile.characteristics.dexterity.value = 2;
    actor.activeBuffs.push({ profile, remaining: 1 });
    actor.defenseSpent.dodge = 4;
    expect(declareElusiveness(actor)).toEqual({ dodge: 7, ownTurns: 3 });
    expect(actor.defenseSpent.dodge).toBe(4);
    expect(actor.activeBuffs[1]).toMatchObject({ profile: { defense: { dodge: 7 } }, remaining: 3 });
    expect(advanceElusiveness(actor)).toBeUndefined();
    expect(advanceElusiveness(actor)).toBeUndefined();
    expect(advanceElusiveness(actor)).toBe(true);
    expect(actor.activeBuffs).toEqual([{ profile, remaining: 1 }]);
  });

  it.each([[30, 0, 3], [0, 30, 4]])("expires after the third own turn with initiative %i versus %i", (attackInitiative, dodgeInitiative, expiredRound) =>
  {
    const offense = makeOffense("sword", 0, 2);
    offense.damageBonus.bonus = 15;
    const attacker = makeSnapshot("attacker", { offense, maxHp: 120, initiativeValue: attackInitiative });
    const defender = makeSnapshot("defender", {
      maxHp: 120, initiativeValue: dodgeInitiative, maneuvers: [maneuver],
      characteristics: { dexterity: stat(3, 2, 20) },
      defense: makeDefense("guard", { dodge: 1 }),
    });
    const log = runCombat(attacker, defender, { seed: 33, maxRounds: 5, policyB: scriptedPolicy([maneuver.name]) });
    const reaction = log.events.find(event => event.kind === "reaction")!;
    expect(reaction).toMatchObject({ elusiveness: { dodge: 5, ownTurns: 3 }, cooldown: 0 });
    expect(collectAbilityEvidence(log, [attacker, defender]).find(row => row.id === maneuver.id)?.observations)
      .toContainEqual(expect.objectContaining({ kind: "capacity", detail: "elusiveness-dodge-capacity" }));
    expect(warriorDetails(reaction)).toContain("+5 do uników");
    expect(log.events.filter(event => event.kind === "reaction")).toHaveLength(1);
    expect(log.events.filter(event => event.kind === "attack").filter(event => event.targetId === defender.id).map(hit => hit.reduction))
      .toEqual([6, 6, 6, 1, 1]);
    expect(log.events.filter(event => event.kind === "turnEnd" && event.elusivenessExpired))
      .toMatchObject([{ actorId: defender.id, round: expiredRound }]);
  });
});

describe("Instynktowny Atak", () =>
{
  const defender = makeSnapshot("defender");
  const source = makeSnapshot("attacker", { offense: makeOffense("weapon", 1, 1, 3) });
  source.offenses[0]!.leadingWeapon.critical.power = 12;

  it.each([[1, 1], [2, 2], [3, 2]])("sets rank %i's die to %i on k2 and keeps the die's normal bonus", (rank, face) =>
  {
    const random = vi.fn(firstFace);
    const resolved = resolveAttack(source, defender, random, { warriorDice: { instinctiveAttack: rank } });
    expect(resolved).toMatchObject({
      raw: 3 + face, critical: false,
      warriorDice: { instinctiveAttack: { pool: "leadingWeapon", index: 0, grade: 1, rank, face } },
    });
    expect(random).not.toHaveBeenCalled();
  });

  it("omits a fixed weapon result from doubles and preserves a real pair", () =>
  {
    const offense = makeOffense("weapon", 3, 2);
    const attacker = { ...makeSnapshot("attacker", { offense }), followUpStrike: 1 };
    const random = vi.fn(firstFace).mockReturnValueOnce(0.5).mockReturnValueOnce(0.5);
    const resolved = resolveAttack(attacker, defender, random, { warriorDice: { instinctiveAttack: 2 } });
    expect(resolved).toMatchObject({ raw: 10, followUpStrike: { grade: 2, roll: 1 } });
    expect(resolved.followUpStrikePending).toBeUndefined();
    expect(random).toHaveBeenCalledTimes(3);
  });

  it("cannot reroll a fixed result and can place the only surviving phantom die", () =>
  {
    const offense = makeOffense("weapon", 1, 2);
    offense.damageBonus = { amount: 1, grade: 3, bonus: 2, isPhantom: true };
    const attacker = makeSnapshot("attacker", { offense });
    const immune = makeSnapshot("immune", { defense: makeDefense("shield", { immunity: 7 }) });
    const random = vi.fn(firstFace);
    const preciseStrike = vi.fn(() => 4 as const);
    const resolved = resolveAttack(attacker, immune, random, { warriorDice: { instinctiveAttack: 1, preciseStrike } });
    expect(resolved).toMatchObject({
      raw: 5, breakdown: { immunityDice: 1 },
      warriorDice: { instinctiveAttack: { pool: "damageBonus", grade: 3, face: 3 } },
    });
    expect(resolved.warriorDice?.preciseStrike).toBeUndefined();
    expect(preciseStrike).not.toHaveBeenCalled();
    expect(random).not.toHaveBeenCalled();
  });

  it("can place the extra die that survives immunity", () =>
  {
    const offense = makeOffense("weapon", 1, 1);
    const attacker = makeSnapshot("attacker", { offense });
    const immune = makeSnapshot("immune", { defense: makeDefense("shield", { immunity: 1 }) });
    const random = vi.fn(firstFace);
    const resolved = resolveAttack(attacker, immune, random, {
      rollMods: [{ type: "roll", modifier: "extraDie", grade: 3 }], warriorDice: { instinctiveAttack: 3 },
    });
    expect(resolved).toMatchObject({
      raw: 5, breakdown: { immunityDice: 1 },
      warriorDice: { instinctiveAttack: { pool: "extraDie", grade: 3, face: 5 } },
    });
    expect(random).not.toHaveBeenCalled();
  });

  it("chooses the surviving die after a reaction increases immunity", () =>
  {
    const maneuver = duelManeuver(catalogManeuver("instinctiveAttack", 2));
    const source = profileRanks.find(rank => rank.rule === "awareness")!;
    const awareness = duelManeuver(toManeuverDefinition({
      id: "awareness", name: source.name, grade: source.grade, price: 1,
      description: source.original, castTime: source.castTime, cooldown: source.cooldown,
      tags: [...source.tags!], structuredRequirements: [...source.structuredRequirements!],
    }));
    const offense = makeOffense("weapon", 1, 1);
    offense.damageBonus = { amount: 1, grade: 3, bonus: 0, isPhantom: true };
    const attacker = makeSnapshot("attacker", { offense, initiativeValue: 30, maneuvers: [maneuver] });
    const target = makeSnapshot("defender", { maneuvers: [awareness] });
    expect(resolveAttack(attacker, target, firstFace, { warriorDice: { instinctiveAttack: 2 } }))
      .toMatchObject({ warriorDice: { instinctiveAttack: { pool: "leadingWeapon" } } });

    const { events } = runCombat(attacker, target, {
      seed: 1, maxRounds: 1, policyA: scriptedPolicy([maneuver.name]), policyB: scriptedPolicy([awareness.name]),
    });
    expect(events.filter(event => event.kind === "reaction" || (event.kind === "attack" && event.actorId === attacker.id)))
      .toMatchObject([
        { kind: "reaction", maneuverId: awareness.id, awareness: true },
        { kind: "attack", immunityDice: 1, raw: 4, warriorDice: { instinctiveAttack: { pool: "damageBonus", face: 4 } } },
      ]);
  });

  it("selects the most valuable expected replacement with stable tie order", () =>
  {
    const offense = makeOffense("weapon", 1, 2, 5);
    offense.leadingWeapon.critical.power = 4;
    offense.damageBonus = { amount: 1, grade: 5, bonus: 0, isPhantom: false };
    const attacker = makeSnapshot("attacker", { offense });
    expect(estimatedInstinctiveAttackGain(createRuntime(attacker), createRuntime(defender), 2)).toBe(0.5);
    expect(resolveAttack(attacker, defender, firstFace, { warriorDice: { instinctiveAttack: 2 } })).toMatchObject({
      raw: 12, warriorDice: { instinctiveAttack: { pool: "damageBonus", face: 6 } },
    });
  });

  it("breaks ties in pool order when identical dice have different weapon bonuses", () =>
  {
    const offense = makeOffense("weapons", 1, 3);
    offense.leadingWeapon.critical.power = 2;
    offense.secondaryWeapon = { ...offense.leadingWeapon, bonus: 20 };
    const attacker = makeSnapshot("attacker", { offense });

    expect(resolveAttack(attacker, defender, firstFace, { warriorDice: { instinctiveAttack: 2 } })).toMatchObject({
      raw: 25, warriorDice: { instinctiveAttack: { pool: "leadingWeapon", face: 4 } },
    });
  });

  it("uses the placed die only after a physical shot hits", () =>
  {
    const offense = makeOffense("bow", 1, 3);
    const archer = makeSnapshot("archer", { attackKind: "rangedPhysical", offense, precisionValue: 20 });
    const random = vi.fn(firstFace);
    const options = { category: "bezpośrednie", distanceST: 5, warriorDice: { instinctiveAttack: 2 } } as const;
    expect(resolveRangedAttack(archer, defender, random, options)).toMatchObject({
      hit: true, raw: 4, warriorDice: { instinctiveAttack: { pool: "leadingWeapon", face: 4 } },
    });
    expect(random).toHaveBeenCalledTimes(1);
    const miss = resolveRangedAttack({ ...archer, precision: stat(0) }, defender, random, options);
    expect(miss).toMatchObject({ hit: false, raw: 0 });
    expect(miss.warriorDice).toBeUndefined();
    expect(random).toHaveBeenCalledTimes(2);
  });

  it("is offered for fists and shots, and omitted for magical attacks", () =>
  {
    const maneuver = duelManeuver(catalogManeuver("instinctiveAttack", 2));
    const attacker = { ...source, unarmedOffenseId: source.defaultOffenseId, maneuvers: [maneuver] };
    const target = createRuntime(defender);
    for (const attackKind of ["melee", "rangedPhysical"] as const)
      expect(availableProactiveManeuvers(createRuntime({ ...attacker, attackKind }), target)).toEqual([{ kind: "maneuver", maneuver }]);
    expect(availableProactiveManeuvers(createRuntime({ ...attacker, attackKind: "rangedMagic" }), target)).toEqual([]);
  });

  it("records the selected die on one declared hit and keeps four-round cooldown", () =>
  {
    const maneuver = duelManeuver(catalogManeuver("instinctiveAttack", 2));
    const attacker = { ...source, initiative: stat(30), maxHp: 120, maneuvers: [maneuver] };
    const target = makeSnapshot("durable", { maxHp: 250 });
    const log = runCombat(attacker, target, { seed: 55, maxRounds: 5, policyA: scriptedPolicy([maneuver.name]) });
    const attacks = log.events.filter(event => event.kind === "attack" && event.actorId === attacker.id);
    expect(attacks).toHaveLength(5);
    expect(attacks.map(event => "warriorDice" in event ? event.warriorDice?.instinctiveAttack?.face : undefined))
      .toEqual([2, undefined, undefined, undefined, 2]);
    const evidence = collectAbilityEvidence(log, [attacker, target]).find(row => row.id === maneuver.id);
    expect(evidence?.observations.filter(item => item.kind === "effect" && item.detail === "instinctiveAttack"))
      .toHaveLength(2);
    expect(warriorDetails(attacks[0]!)).toContain("ustawiono 2");
  });
});
