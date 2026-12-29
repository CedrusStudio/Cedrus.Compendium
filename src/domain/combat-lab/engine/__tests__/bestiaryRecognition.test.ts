import { describe, expect, it } from "vitest";
import { createDefaultBuffProfile } from "@/domain/characters/buffs/BuffProfile";
import type { BuffEffect } from "../../effects/Effect";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { canReplay, reproduceFight } from "../../persistence/reproduceFight";
import { COMBAT_RULES_VERSION, DUEL_23_RULES_VERSION, type SavedSimulationConfiguration } from "../../persistence/SavedSimulation";
import { exportStudy, replayStudy } from "../../analysis/designer/receipt";
import { runStudy } from "../../analysis/designer/study";
import { buildVariants, comparisonManeuvers } from "../../analysis/designer/variants";
import { designerExamples } from "../../analysis/designer/examples";
import { collectAbilityEvidence } from "../../analysis/abilityEvidence";
import { describeEvent } from "../../replay/describeEvent";
import { runCombat } from "../runCombat";
import { declaredThreat } from "../ai/declaredThreat";
import { scriptedPolicy, valuePolicy } from "../ai/policy";
import { reactionProjection } from "../ai/reactionProjection";
import { availableActions, availableReactiveManeuvers } from "../actionEconomy";
import { createRuntime } from "../CombatState";
import { duelManeuver, maneuverOmission, ruleNotes } from "../ruleCoverage";
import { bestiaryDescription, bestiaryRanks } from "../bestiaryRules";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";

function definition(row: typeof bestiaryRanks[number])
{
  const { name, grade, castTime, cooldown, tags, structuredRequirements } = row;
  return toManeuverDefinition({
    id: name + grade, name, grade, castTime, cooldown, price: 2, tags: [...tags],
    description: bestiaryDescription(name, grade)!,
    structuredRequirements: structuredRequirements && [...structuredRequirements],
  });
}

function saved(): SavedSimulationConfiguration
{
  return {
    a: makeSnapshot("A", { initiativeValue: 30 }), b: makeSnapshot("B"), seedStart: 4, count: 1,
    maxRounds: 2, rulesVersion: COMBAT_RULES_VERSION, policyA: { name: "value" },
  };
}

describe("M11 reviewed bestiary definitions", () =>
{
  it("limits recognition to the reviewed fifteen families", () =>
  {
    expect(bestiaryRanks).toHaveLength(22);
    expect(new Set(bestiaryRanks.map(rank => rank.name)).size).toBe(15);
    expect(bestiaryRanks.filter(rank => rank.rule !== "perfection")).toHaveLength(19);
    expect(bestiaryRanks.some(rank => rank.name === "Perfekcja W Harmonii")).toBe(false);
  });

  it.each(bestiaryRanks)("projects $name $grade once and protects the catalog boundary", row =>
  {
    const input = definition(row);
    const copy = structuredClone(input);
    const projected = duelManeuver(input);
    expect(projected.warrior).toBe(row.rule);
    expect(duelManeuver(projected)).toEqual(projected);
    expect(input).toEqual(copy);
    expect(duelManeuver(input, false, true).warrior).toBeUndefined();
    for (const patch of [
      { cooldown: 77 }, { description: input.description + " +1" }, { grade: 17 }, { tags: [] },
      { castTime: "Pełnorundowa" as const }, { cost: { ...input.cost, essence: 1 } }, { replaces: ["another"] },
      { structuredRequirements: [{ kind: "rankless" as const, text: "Nowe wymaganie" }] },
      { unsupportedReason: "Ręcznie" }, { simulatable: false }, { simulatable: true },
      { effects: [{ type: "heal" as const, amount: { amount: 0, grade: 0, bonus: 5 } }] },
    ])
    {
      const candidate = duelManeuver({ ...input, ...patch });
      expect(candidate.warrior).toBeUndefined();
      expect(maneuverOmission(candidate)).toBeTruthy();
    }
  });

  it("offers a single Cry in the combined menu while preserving the reaction", () =>
  {
    const cry = duelManeuver(definition(bestiaryRanks.find(r => r.rule === "bansheeCry")!));
    const runtime = createRuntime(makeSnapshot("banshee", { maneuvers: [cry] }));
    expect(availableActions(runtime).filter(a => a.kind === "maneuver")).toHaveLength(1);
    expect(availableReactiveManeuvers(runtime)).toHaveLength(1);
    runtime.forbiddenActions.push({ action: "attack", remaining: 1 });
    expect(availableReactiveManeuvers(runtime)).toHaveLength(0);
    expect(availableActions(runtime).filter(a => a.kind === "maneuver")).toHaveLength(0);
  });

  it.each(bestiaryRanks)("keeps $name $grade out of archived snapshots", row =>
  {
    const config = saved();
    const raw = definition(row);
    config.a.maneuvers = [raw];
    config.rulesVersion = DUEL_23_RULES_VERSION;
    expect(canReplay(config)).toBe(true);
    expect(reproduceFight(config, 4).events.some(e => e.kind === "maneuver" || e.kind === "reaction")).toBe(false);
    const projected = duelManeuver(raw);
    config.a.maneuvers = [projected];
    expect(canReplay(config)).toBe(false);
    config.rulesVersion = "duel-24";
    expect(canReplay(config)).toBe(!["perfection", "flash", "dissonanceShot"].includes(row.rule));
    config.rulesVersion = COMBAT_RULES_VERSION;
    expect(canReplay(config)).toBe(true);
    expect(reproduceFight(JSON.parse(JSON.stringify(config)), 4)).toEqual(reproduceFight(config, 4));
    config.a.maneuvers = [{ ...projected, cost: { ...projected.cost, essence: 1 } }];
    expect(canReplay(config)).toBe(false);
    config.a.maneuvers = [{ ...projected, grade: 23 }];
    expect(canReplay(config)).toBe(false);
  });

  it("freezes the selected glove trait and all M11.4 ranks in Designer studies", () =>
  {
    const [subject, opponent] = designerExamples();
    subject.maneuvers = bestiaryRanks.filter(row => ["chessSwap", "gatherStrength", "gloveGuard"].includes(row.rule))
      .map(row => duelManeuver(definition(row)));
    subject.gloveGuard = "dexterity";
    const study = runStudy({
      subject, opponent, source: "examples", policyA: "balanced", policyB: "balanced", seedStart: 10, count: 8, maxRounds: 10,
      change: { kind: "protection", delta: 1 },
    });
    const text = exportStudy({ study, note: "M11.4" });
    expect(exportStudy(replayStudy(text))).toEqual(text);
    expect(canReplay({ ...saved(), a: { ...saved().a, gloveGuard: "strength" }, rulesVersion: DUEL_23_RULES_VERSION })).toBe(false);
    const malformed = JSON.parse(text);
    malformed.input.subject.gloveGuard = "constitution";
    expect(() => replayStudy(JSON.stringify(malformed))).toThrow();
  });

  it("round trips a Designer comparison with both new markers and a selected damage pool", () =>
  {
    const [base, opponent] = designerExamples();
    const subject = structuredClone(base);
    subject.maneuvers = bestiaryRanks.filter(r => r.rule === "rend" || r.rule === "devilPunishment")
      .map(row => duelManeuver(definition(row)));
    subject.offenses[0]!.additionalDamageBonus = { amount: 1, grade: 4, bonus: 0, isPhantom: true };
    subject.devilPool = "additionalDamageBonus";
    const study = runStudy({
      subject, opponent, source: "examples", policyA: "balanced", policyB: "balanced", seedStart: 201, count: 10, maxRounds: 8,
      change: { kind: "maneuvers", firstId: subject.maneuvers[0]!.id, secondId: subject.maneuvers[1]!.id },
    });
    const text = exportStudy({ study, note: "M11", hypotheticalPrice: 0 });
    expect(exportStudy(replayStudy(text))).toEqual(text);
  });
});

describe("conditional bestiary maneuver coverage", () =>
{
  const devil = duelManeuver(definition(bestiaryRanks.find(rank => rank.rule === "devilPunishment")!));
  const rend = duelManeuver(definition(bestiaryRanks.find(rank => rank.rule === "rend")!));
  const profile = createDefaultBuffProfile();
  profile.offense.damageBonus = { amount: 1, grade: 3, bonus: 0 };
  const buff: BuffEffect = { type: "buff", profile: { profileId: profile.id }, duration: 3 };
  const setup = toManeuverDefinition({
    id: "setup", name: "Zyskaj kość", grade: 1, price: 2, tags: [], description: "",
    castTime: "Standardowa", cooldown: 0, effects: [buff],
  });
  function subject()
  {
    return makeSnapshot("A", { offense: makeOffense("flat", 0, 0), buffProfiles: [profile],
      maneuvers: [devil, rend], initiativeValue: 30 });
  }

  it("includes Devil Punishment in Designer when a retained maneuver gives it a die", () =>
  {
    const fighter = { ...subject(), maneuvers: [devil, rend, setup] };
    const [baseline, variant] = buildVariants(fighter, { kind: "maneuvers", firstId: devil.id, secondId: rend.id });
    expect(variant.maneuvers).toContainEqual(setup);
    expect(ruleNotes(baseline)).toContainEqual(expect.objectContaining({ name: devil.name, support: "partial" }));

    const log = runCombat(baseline, makeSnapshot("B"), {
      seed: 1, maxRounds: 2, policyA: scriptedPolicy([setup.name, devil.name]),
    });
    expect(log.events.find(event => event.kind === "attack" && event.devilPunishment))
      .toMatchObject({ devilPunishment: { pool: "damageBonus", grade: 3 } });
  });

  it.each(["stance", "state"] as const)("includes Devil Punishment when a selected %s gives it a die", slot =>
  {
    const fighter = { ...subject(), [slot]: { name: "Premia do kości", baseGrade: 1,
      variantsByGrade: { 1: [{ ...buff, duration: 1 }] } } };
    expect(comparisonManeuvers(fighter)).toContainEqual(devil);
    const log = runCombat(fighter, makeSnapshot("B"), {
      seed: 1, maxRounds: 1, policyA: scriptedPolicy([devil.name]),
    });
    expect(log.events.find(event => event.kind === "attack" && event.devilPunishment))
      .toMatchObject({ devilPunishment: { pool: "damageBonus", grade: 3 } });
  });

  it("keeps Devil Punishment omitted without a usable source for the selected pool", () =>
  {
    const fighter = subject();
    expect(comparisonManeuvers(fighter)).not.toContainEqual(devil);
    const otherPool = { ...fighter, maneuvers: [...fighter.maneuvers, setup], devilPool: "additionalDamageBonus" as const };
    expect(comparisonManeuvers(otherPool)).not.toContainEqual(devil);
  });

  it("reports zero starting Endurance without treating a test bonus as current Endurance", () =>
  {
    const adrenaline = duelManeuver(definition(bestiaryRanks.find(rank => rank.rule === "adrenaline")!));
    const fighter = makeSnapshot("A", { maneuvers: [adrenaline],
      attributes: { fortitude: { grade: 3, value: 0, bonus: 0, testBonus: 20 } } });
    expect(availableActions(createRuntime(fighter))).not.toContainEqual({ kind: "maneuver", maneuver: adrenaline });
    expect(ruleNotes(fighter)).toContainEqual(expect.objectContaining({ name: adrenaline.name, support: "partial" }));
    fighter.skills.attributes.fortitude.bonus = 1;
    expect(availableActions(createRuntime(fighter))).toContainEqual({ kind: "maneuver", maneuver: adrenaline });
    expect(ruleNotes(fighter)).toEqual([]);
  });
});

describe("bestiary defense decisions", () =>
{
  const actor = createRuntime(makeSnapshot("actor", { attackKind: "rangedPhysical", precisionValue: -30 }));
  const anti = duelManeuver(definition(bestiaryRanks.find(r => r.rule === "antiCleave")!));
  const defender = createRuntime(makeSnapshot("defender", { maneuvers: [anti] }));

  it("holds the cooldown against a guaranteed miss and accounts for earlier responses", () =>
  {
    const threat = { source: "attack", expectedDamage: 29, window: "shot", controlRisk: false, possibleFollowUp: 0 } as const;
    const available = availableReactiveManeuvers(defender, "shot");
    const context = { kind: "shotReaction", distanceST: 5, threat } as const;
    expect(available).toHaveLength(1);
    expect(valuePolicy.chooseAction(defender, actor, [{ kind: "pass" }, ...available], context).kind).toBe("pass");
    const pending = reactionProjection(defender, actor, { ...context, antiCleaveActive: true }, 29);
    expect(pending.projection(defender)).toEqual(pending.projection(defender, false, true));
    expect(pending.projection(defender).dealt).toBeLessThan(reactionProjection(defender, actor, context, 29).projection(defender).dealt);
  });

  it("projects a second die before immunity and keeps unavoidable damage outside ordinary reduction", () =>
  {
    const offense = makeOffense("claw", 0, 0);
    offense.damageBonus = { amount: 1, grade: 3, bonus: 0, isPhantom: false };
    const source = createRuntime(makeSnapshot("user", { offense }));
    const target = createRuntime(makeSnapshot("victim", { defense: makeDefense("plain", { immunity: 1 }) }));
    function estimate(rule: "devilPunishment" | "foulBreath")
    {
      const supplement = duelManeuver(definition(bestiaryRanks.find(r => r.rule === rule)!));
      const threat = declaredThreat(source, target, "zwyczajne", { kind: "attack", action: { kind: "attack" }, supplement, last: true }, 5);
      return reactionProjection(target, source, { kind: "reaction", threat }, threat.expectedDamage);
    }
    const devil = estimate("devilPunishment");
    // The defense projection rounds the surviving d6 mean to whole HP.
    expect(devil.projection(target).wound).toBe(4);
    expect(devil.projection(target, true).wound).toBe(0);
    const breath = estimate("foulBreath");
    expect(breath.projection(target).wound).toBeGreaterThan(0);
    expect(breath.projection(target).wound).toEqual(breath.projection(target, false, true).wound);
  });
});

describe("M11.4 profile eligibility and strategy", () =>
{
  const swap = duelManeuver(definition(bestiaryRanks.find(r => r.rule === "chessSwap")!));
  const gather = duelManeuver(definition(bestiaryRanks.find(r => r.rule === "gatherStrength")!));
  const glove = duelManeuver(definition(bestiaryRanks.find(r => r.rule === "gloveGuard")!));
  const offense = {
    ...makeOffense("swords", 1, 3),
    secondaryWeapon: makeOffense("side", 1, 4).leadingWeapon,
  };
  const attacker = makeSnapshot("A", { offense, initiativeValue: 30, maneuvers: [swap] });

  it("keeps a zero trait, unarmed profile, shot, spell and missing glove out of the corresponding choices", () =>
  {
    const unarmed = { ...attacker, unarmedOffenseId: offense.id };
    for (const profile of [
      unarmed, { ...attacker, attackKind: "rangedPhysical" as const }, { ...attacker, attackKind: "rangedMagic" as const },
      { ...attacker, offenses: [makeOffense(offense.id, 0, 0)] },
    ])
    {
      expect(maneuverOmission(swap, profile)).toBeTruthy();
      expect(availableActions(createRuntime(profile)).some(a => a.kind === "maneuver")).toBe(false);
    }
    const zero = { ...unarmed, maneuvers: [gather, glove] };
    expect(maneuverOmission(glove, zero)).toContain("rękawicy");
    expect(availableActions(createRuntime(zero)).some(a => a.kind === "maneuver")).toBe(false);
    const enabled = structuredClone(zero);
    enabled.skills.characteristics.strength.bonus = 1;
    expect(availableActions(createRuntime(enabled))).toContainEqual({ kind: "maneuver", maneuver: gather });
    expect(availableActions(createRuntime({ ...enabled, attackKind: "rangedMagic" })).some(a => a.kind === "maneuver")).toBe(false);
  });

  it("forecasts the shortened weapons and surviving spectral dice without spending or rolling them", () =>
  {
    const opponent = makeSnapshot("B", { defense: makeDefense("armor", { immunity: 2 }) });
    const actor = createRuntime(attacker);
    const target = createRuntime(opponent);
    const threat = declaredThreat(actor, target, "zwyczajne", { kind: "attack", action: { kind: "attack" }, supplement: swap, last: true }, 5);
    expect(threat.expectedDamage).toBe(8);
    expect(reactionProjection(target, actor, { kind: "reaction", threat }, threat.expectedDamage).projection(target).dealt).toBe(4);
    expect(actor.actions).toEqual([]);
    const log = runCombat(attacker, opponent, { seed: 1, maxRounds: 2, policyA: valuePolicy });
    const hit = log.events.find(event => event.kind === "attack" && event.chessSwap)!;
    expect(hit).toMatchObject({ immunityDice: 2, chessSwap: { phantomRolls: [expect.any(Number), expect.any(Number)] } });
    expect(describeEvent(hit, id => id)).toContain("Szachowa Podmiana");
    expect(collectAbilityEvidence(log, [attacker, opponent]).find(row => row.id === swap.id)?.observations.map(o => o.kind))
      .toEqual(["declared", "effect"]);
    expect(log.events.filter(event => event.kind === "attack" && event.chessSwap)).toHaveLength(1);
  });
});
