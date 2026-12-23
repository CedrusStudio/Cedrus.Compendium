import { describe, expect, it } from "vitest";
import { toManeuverDefinition } from "../../effects/ManeuverDefinition";
import { describeManeuver } from "../../effects/describeManeuver";
import { buildReplayFrames } from "../../replay/buildReplayFrames";
import { validateManeuvers } from "../../validation/rulesValidator";
import { basicAttackPolicy, greedyDamagePolicy, scriptedPolicy, valuePolicy } from "../ai/policy";
import { availableProactiveManeuvers, availableReactiveManeuvers, availableRerolls } from "../actionEconomy";
import { loadPlugins } from "../../plugins/loadPlugins";
import { dealDamage } from "../damage";
import { createRuntime } from "../CombatState";
import { makeDefense, makeOffense, makeSnapshot } from "./engineFixtures";
import { duelManeuver, maneuverOmission, ruleNotes } from "../ruleCoverage";
import { runCombat } from "../runCombat";
import { warriorManeuverReviews } from "../warriorManeuvers";

function source(rule: typeof warriorManeuverReviews[number]["rule"], grade = 1)
{
  const review = warriorManeuverReviews.find(r => r.rule === rule && r.grade === grade)!;
  return toManeuverDefinition({
    id: rule + grade, name: review.name, description: review.original, grade, castTime: review.castTime,
    cooldown: review.cooldown, tags: ["combat"], price: 1,
  });
}

const zeal = duelManeuver(source("zeal"));
const echo = duelManeuver(source("echo"));
const revenge = duelManeuver(source("revenge", 3));
const guard = duelManeuver(source("guard", 3));
const precise = duelManeuver(source("preciseStrike", 4));
const foe = makeSnapshot("target", { maxHp: 500, offense: makeOffense("sword", 2, 4) });

describe("W8 combat boundaries", () =>
{
  it("keeps historical snapshots inert and strips an untrusted runtime marker from a catalog row", () =>
  {
    const historical = source("zeal");
    const a = makeSnapshot("actor", { maneuvers: [historical] });
    const options = { seed: 479, policyA: valuePolicy, maxRounds: 3 };
    const original = runCombat(a, foe, options);
    expect(maneuverOmission(historical)).toBeTruthy();
    expect(original.events.some(e => e.kind === "maneuver")).toBe(false);
    expect(duelManeuver(historical)).toEqual(zeal);
    expect(runCombat(JSON.parse(JSON.stringify(a)), foe, options)).toEqual(original);
    const forged = { ...historical, name: "Other", warrior: "zeal" as const };
    expect(toManeuverDefinition(forged)).not.toHaveProperty("warrior");
    expect(runCombat({ ...a, maneuvers: [zeal] }, foe, { ...options, policyA: basicAttackPolicy })).toEqual(original);
  });

  it("keeps snapshot coverage, preview and static validation consistent", () =>
  {
    const maneuvers = [zeal, echo, revenge, guard, precise];
    for (const maneuver of maneuvers)
    {
      expect(maneuverOmission(maneuver)).toBeUndefined();
      expect(describeManeuver(maneuver)).toContain(maneuver.description);
    }
    expect(validateManeuvers(maneuvers).filter(issue => issue.code === "no-effects")).toEqual([]);
  });

  it("distinguishes a reroll from a reaction and honors the shared ledger and bans", () =>
  {
    const actor = createRuntime(makeSnapshot("actor", { maneuvers: [precise, guard] }));
    expect(availableProactiveManeuvers(actor)).toEqual([]);
    expect(availableReactiveManeuvers(actor)).toEqual([{ kind: "maneuver", maneuver: guard }]);
    expect(availableRerolls(actor)).toEqual([{ kind: "maneuver", maneuver: precise }]);
    actor.actions.push({ kind: "spell", castTime: "Nadnatychmiastowa", id: "another" });
    expect(availableRerolls(actor)).toEqual([]);
    actor.actions.push("end");
    actor.forbiddenTags.push({ tag: "combat", scope: "maneuvers", remaining: 1 });
    expect(availableRerolls(actor)).toEqual([]);
    actor.forbiddenTags = [];
    actor.statuses.push({ status: "stagger", remaining: 1, stacks: 1 });
    expect(availableRerolls(actor)).toEqual([]);
    expect(availableReactiveManeuvers(actor)).toEqual([]);
  });

  it("does not allow a spell or a power attack to consume the warrior roll", () =>
  {
    const actor = makeSnapshot("actor", { maneuvers: [zeal, echo, revenge, precise], attackKind: "rangedMagic",
      precisionValue: 30, maxHp: 500 });
    const settings = { seed: 4, policyA: valuePolicy, maxRounds: 3 };
    const magic = runCombat(actor, foe, settings);
    expect(magic.events.some(e => e.kind === "rangedAttack" && e.hit)).toBe(true);
    expect(magic).toEqual(runCombat({ ...actor, maneuvers: [] }, foe, settings));
  });

  it.each([zeal, echo, revenge])("spends $name but loses its bonus when a counter staggers the attacker", supplement =>
  {
    const counter = toManeuverDefinition({
      id: "counter", name: "Kontra", description: "", grade: 1, price: 1, tags: [], castTime: "Natychmiastowa",
      effects: [{ type: "status", status: "stagger", duration: 1 }],
    });
    const actor = makeSnapshot("actor", { maxHp: 500, maneuvers: [supplement], offense: makeOffense("sword", 2, 1) });
    const opponent = { ...foe, initiative: { ...foe.initiative, value: 30 }, maneuvers: [counter] };
    const settings = { seed: 1, maxRounds: 2, policyB: scriptedPolicy([counter.name]) };
    const run = runCombat(actor, opponent, { ...settings, policyA: scriptedPolicy([supplement.name]) });
    const baseline = runCombat({ ...actor, maneuvers: [] }, opponent, settings);
    const blows = (log: typeof run) => log.events.filter(e => e.kind === "attack" && e.actorId === actor.id);

    expect(run.events.filter(e => e.kind === "maneuver" && e.actorId === actor.id))
      .toMatchObject([{ maneuverId: supplement.id, cooldown: supplement.cooldown }]);
    expect(run.events.filter(e => e.kind === "reaction")).toMatchObject([{ maneuverId: counter.id }]);
    expect(blows(run)).toHaveLength(2);
    expect(blows(run)[0]).toMatchObject({ staggered: true });
    expect(blows(run)).toEqual(blows(baseline));
  });

  it("uses a single physical hit after a successful shot and spends no reroll on a miss", () =>
  {
    const profile = makeOffense("bow", 2, 4, 3);
    profile.damageBonus = { amount: 1, bonus: 2, grade: 4, isPhantom: true };
    const actor = makeSnapshot("actor", { maneuvers: [zeal, precise], attackKind: "rangedPhysical",
      precisionValue: 30, maxHp: 500, offense: profile });
    const settings = { seed: 27, policyA: greedyDamagePolicy, maxRounds: 1 };
    const victim = { ...foe, defenses: [makeDefense("guard", { resistance: 4 })] };
    const hit = runCombat(actor, victim, settings);
    const shot = hit.events.find(e => e.kind === "rangedAttack");
    expect(shot).toMatchObject({ hit: true, warriorDice: { zeal: { dice: 3, bonus: 3 } },
      defense: { source: 1, resistance: 4 } });
    expect(buildReplayFrames(hit).some(frame => frame.label.includes("Zapał Wojownika · 3 kości → +3"))).toBe(true);
    const miss = runCombat(actor, { ...victim, reflex: { ...victim.reflex, value: 100 } }, settings);
    expect(miss.events.some(e => e.kind === "maneuver" && e.maneuverId === precise.id)).toBe(false);
    const missed = miss.events.find(e => e.kind === "rangedAttack");
    expect(missed).toMatchObject({ hit: false, dealt: 0 });
    expect(missed).not.toHaveProperty("warriorDice");
  });

  it("does not grant a parry for a shot bypassing parry", () =>
  {
    const actor = makeSnapshot("actor", { attackKind: "rangedPhysical", precisionValue: 30 });
    const target = makeSnapshot("foe", { maneuvers: [guard],
      attributes: { fencing: { grade: 4, value: 5, bonus: 1, testBonus: 4 } } });
    const log = runCombat(actor, target, { seed: 2, policyB: scriptedPolicy([guard.name]), maxRounds: 1 });
    expect(log.events.some(e => e.kind === "reaction")).toBe(false);
  });

  it("uses a single wound once even after the cooldown and attributes plugin damage to the attacker", () =>
  {
    loadPlugins();
    const drain = {
      ...source("zeal"), name: "Drain", cooldown: 12,
      effects: [{ type: "custom" as const, effectType: "lifesteal", data: { amount: 4 } }],
    };
    const wounded = makeSnapshot("warrior", { maneuvers: [revenge], maxHp: 500 });
    const opponent = makeSnapshot("enemy", {
      initiativeValue: 30, maxHp: 500, maneuvers: [drain], offense: makeOffense("flat", 0, 0),
    });
    const { events } = runCombat(wounded, opponent, {
      seed: 1, policyA: valuePolicy, policyB: scriptedPolicy([drain.name]), maxRounds: 8,
    });
    const returns = events.filter(e => e.kind === "attack" && e.actorId === wounded.id);
    expect(returns).toHaveLength(8);
    expect(returns[0]).toMatchObject({ revenge: 3 });
    expect(returns.filter(e => "revenge" in e)).toHaveLength(1);
    expect(events.filter(e => e.kind === "maneuver" && e.maneuverId === revenge.id)).toHaveLength(1);
  });

  it("attributes a delayed wound after the barrier and can reopen Odwet during its cooldown", () =>
  {
    const poison = {
      ...source("echo"), name: "Poison", cooldown: 12,
      effects: [{
        type: "status" as const, status: "poisoned" as const, duration: 3,
        tick: { damageType: "zwyczajne" as const, damage: { amount: 0, grade: 0, bonus: 2 } },
      }],
    };
    const actor = makeSnapshot("warrior", { maneuvers: [revenge], barrier: 2 });
    const opponent = makeSnapshot("enemy", {
      initiativeValue: 30, maxHp: 500, maneuvers: [poison], offense: makeOffense("flat", 0, 0),
    });
    const { events } = runCombat(actor, opponent, {
      seed: 1, policyA: valuePolicy, policyB: scriptedPolicy([poison.name]), maxRounds: 8,
    });
    const hits = events.filter(e => e.kind === "attack" && e.actorId === actor.id);
    expect(events.filter(e => e.kind === "statusTick").map(e => e.remainingHp)).toEqual([40, 38, 36]);
    expect(hits.flatMap((e, i) => "revenge" in e ? [i + 1] : [])).toEqual([2, 5]);
  });

  it("requires the actual opponent to wound the actor and never treats self harm as revenge", () =>
  {
    const actor = createRuntime(makeSnapshot("actor", { maneuvers: [revenge], barrier: 4 }));
    const opponent = createRuntime(foe);
    dealDamage(actor, 4, false, foe.id);
    dealDamage(actor, 4, false, actor.snapshot.id);
    dealDamage(actor, 4, false, "another");
    expect(actor.hurtBy).toEqual(new Set(["another"]));
    expect(availableProactiveManeuvers(actor, opponent)).toEqual([]);
    dealDamage(actor, 1, false, foe.id);
    expect(availableProactiveManeuvers(actor, opponent)).toEqual([{ kind: "maneuver", maneuver: revenge }]);
  });

  it("carries the exact cost to the next physical miss, then clears it even when no dice were rolled", () =>
  {
    const archer = makeSnapshot("archer", {
      initiativeValue: 40, attackKind: "rangedPhysical", maxHp: 500, maneuvers: [guard, precise],
      attributes: { fencing: { grade: 4, value: 5, bonus: 2, testBonus: 7 } },
    });
    const target = makeSnapshot("foe", { reflexValue: 100 });
    const decisions: string[] = [];
    const policyA = {
      ...valuePolicy,
      chooseAction(...args: Parameters<typeof valuePolicy.chooseAction>)
      {
        for (const option of args[2]) if (option.kind === "maneuver") decisions.push(option.maneuver.name);
        return valuePolicy.chooseAction(...args);
      },
    };
    const { events } = runCombat(archer, target, { seed: 33, maxRounds: 3, policyA });
    const shots = events.filter(e => e.kind === "rangedAttack");
    expect(shots).toMatchObject([{ hit: false }, { hit: false, guardPenalty: 7 }, { hit: false }]);
    expect(shots[0]).not.toHaveProperty("guardPenalty");
    expect(shots[2]).not.toHaveProperty("guardPenalty");
    expect(decisions).toEqual([guard.name]);
  });

  it("reports conditional dice and separate damage limits only on affected combinations", () =>
  {
    const actor = makeSnapshot("actor", { maneuvers: [guard, precise] });
    expect(ruleNotes(actor)).toEqual([]);
    const special = {
      ...source("echo"), name: "Separate",
      effects: [{ type: "damage" as const, damage: { amount: 0, grade: 0, bonus: 7 }, damageType: "zwyczajne" as const }],
    };
    const combined = { ...actor, followUpStrike: 1, maneuvers: [guard, precise, special] };
    expect(ruleNotes(combined)).toMatchObject([
      { name: guard.name, area: "cost", support: "partial" },
      { name: precise.name, area: "doubles", support: "partial" },
    ]);
    expect(ruleNotes({ ...combined, attackKind: "rangedPhysical" })).toHaveLength(1);
    expect(ruleNotes({ ...combined, maneuvers: [guard, duelManeuver(source("preciseStrike", 2))] })).toEqual([]);
  });

  it("does not declare a dice maneuver on a flat profile and flags ineligible profiles in analysis", () =>
  {
    const actor = makeSnapshot("actor", { maneuvers: [zeal, echo], offense: makeOffense("flat", 0, 0) });
    const runtime = createRuntime(actor);
    expect(availableProactiveManeuvers(runtime)).toEqual([]);
    runtime.rollMods.push({ type: "roll", modifier: "extraDie", grade: 3 });
    expect(availableProactiveManeuvers(runtime)).toHaveLength(2);
    expect(maneuverOmission(zeal, { ...actor, attackKind: "rangedMagic" })).toContain("fizycznego");
    expect(maneuverOmission(precise, { ...actor, offenses: [] })).toContain("fizycznego");
    expect(maneuverOmission(guard, { ...actor, offenses: [] })).toBeUndefined();
  });
});
