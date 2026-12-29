import assert from "node:assert/strict";
import { collectAbilityEvidence } from "@/domain/combat-lab/analysis/abilityEvidence";
import { summarizeFight } from "@/domain/combat-lab/analysis/designer/pairedComparison";
import { firstPairedDifference } from "@/domain/combat-lab/analysis/designer/pairedEvents";
import { decisionPhase } from "@/domain/combat-lab/engine/ai/decisionPhase";
import { scriptedPolicy, valuePolicy, type ActionPolicy } from "@/domain/combat-lab/engine/ai/policy";
import type { CombatLog } from "@/domain/combat-lab/engine/CombatLog";
import type { CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { ManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";
import { COMBAT_RULES_VERSION, type SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";

export const policyNames = ["scripted", "value"] as const;
export const sides = ["A", "B"] as const;
type Strategy = typeof policyNames[number];
type Side = typeof sides[number];

export function config(
  focal: CombatantSnapshot, opponent: CombatantSnapshot, maneuver: ManeuverDefinition,
  side: Side, strategy: Strategy, count: number, seedStart: number, followUp?: string,
): SavedSimulationConfiguration
{
  const sequence = followUp ? [maneuver.name, followUp] : [maneuver.name];
  const subjectPolicy = strategy === "scripted" ? { name: strategy, sequence } : { name: strategy };
  const adversary = { name: "value" };
  return { rulesVersion: COMBAT_RULES_VERSION, maxRounds: 20, count, seedStart,
    ...(side === "A" ? { a: focal, b: opponent, policyA: subjectPolicy, policyB: adversary }
      : { a: opponent, b: focal, policyA: adversary, policyB: subjectPolicy }),
  };
}

export function run(configuration: SavedSimulationConfiguration, seed: number, side: Side, maneuverId: string)
{
  const { a, b, maxRounds, policyA, policyB } = configuration;
  const ownPolicy = side === "A" ? policyA : policyB;
  const strategy = ownPolicy?.name === "scripted" ? scriptedPolicy(ownPolicy.sequence ?? []) : valuePolicy;
  const offers: Record<string, number> = {};
  const picks: Record<string, number> = {};
  const tracked: ActionPolicy = {
    name: strategy.name,
    chooseAction: strategy.chooseAction,
    forFight(legacy) {
      const delegate = strategy.forFight?.(legacy) ?? strategy;
      const choose: NonNullable<ActionPolicy["decide"]> = (actor, opponent, actions, context) => {
        const phase = decisionPhase(actions, context);
        if (actions.some(action => action.kind === "maneuver" && action.maneuver.id === maneuverId))
          offers[phase] = (offers[phase] ?? 0) + 1;
        const decision = delegate.decide?.(actor, opponent, actions, context)
          ?? { action: delegate.chooseAction(actor, opponent, actions, context), reason: "" };
        if (decision.action.kind === "maneuver" && decision.action.maneuver.id === maneuverId)
          picks[phase] = (picks[phase] ?? 0) + 1;
        return decision;
      };
      return { ...delegate, ...(delegate.decide && { decide: choose }), chooseAction: (...args) => choose(...args).action };
    },
  };
  const log = runCombat(a, b, { seed, maxRounds, distanceST: configuration.distanceST,
    policyA: side === "A" ? tracked : valuePolicy, policyB: side === "B" ? tracked : valuePolicy });
  return { log, offers, picks };
}

export function outcomes(log: CombatLog, configuration: SavedSimulationConfiguration, side: Side)
{
  const { a, b } = configuration;
  const focal = side === "A" ? a : b;
  const foe = side === "A" ? b : a;
  const metrics = summarizeFight(log, focal, foe);
  const hp = { focal: focal.maxHp, opponent: foe.maxHp };
  const turns = { focal: 0, opponent: 0 };
  const exchanges = { shotAttempts: 0, reloads: 0, armorSpent: 0, blockSpent: 0 };
  for (const event of log.events)
  {
    if ("remainingHp" in event) hp[event.targetId === focal.id ? "focal" : "opponent"] = event.remainingHp;
    if (event.kind === "turnStart") turns[event.actorId === focal.id ? "focal" : "opponent"]++;
    if (event.kind === "rangedAttack") exchanges.shotAttempts++;
    if (event.kind === "pass" && event.reason === "przerwa po strzale") exchanges.reloads++;
    if ("defense" in event)
    {
      exchanges.armorSpent += event.defense?.spent.armor ?? 0;
      exchanges.blockSpent += event.defense?.spent.block ?? 0;
    }
  }
  return { outcome: metrics.outcome, rounds: metrics.rounds, hp, turns, exchanges,
    hpLost: { focal: metrics.hpLost.A, opponent: metrics.hpLost.B },
    lostTurns: { focal: metrics.lostTurns.A, opponent: metrics.lostTurns.B } };
}

export function useEvidence(log: CombatLog, configuration: SavedSimulationConfiguration, side: Side, maneuver: ManeuverDefinition)
{
  const focal = side === "A" ? configuration.a : configuration.b;
  const row = collectAbilityEvidence(log, [configuration.a, configuration.b]).find(evidence =>
    evidence.combatantId === focal.id && evidence.id === maneuver.id && evidence.kind === "maneuver");
  assert(row, `Missing evidence row for ${maneuver.id}.`);
  const observations = row.observations;
  const declarations = log.events.filter(event => (event.kind === "maneuver" || event.kind === "reaction") &&
    event.actorId === focal.id && event.maneuverId === maneuver.id).length;
  const receipts = { criticalModifierApplications: 0, criticalsOnModifiedAttacks: 0, falseFeintReductionUsed: 0,
    sixthSenseExtraDiceRemoved: 0, sixthSenseRaisedDieRolls: 0 };
  for (const event of log.events)
  {
    // The rank/marker receipt is stronger than inferring the change from an
    // attack following the declaration. Critical is a separate attack result.
    if ((event.kind === "attack" || event.kind === "rangedAttack") && event.actorId === focal.id)
    {
      const allIn = event.assassinDice?.allIn;
      const changes = maneuver.warrior === "allIn" && allIn?.rank === maneuver.grade ? allIn.changes
        : maneuver.warrior === "deadlyPrecision" ? event.assassinDice?.deadlyPrecision?.changes : undefined;
      if (changes?.some(({ before, after }) => before.range !== after.range || before.power !== after.power))
      {
        receipts.criticalModifierApplications++;
        if (event.critical) receipts.criticalsOnModifiedAttacks++;
      }
    }
    if (maneuver.warrior === "falseFeint" && "defense" in event && event.targetId === focal.id)
      receipts.falseFeintReductionUsed += event.defense?.falseFeint?.used ?? 0;
    if (maneuver.warrior === "sixthSense" && (event.kind === "attack" || event.kind === "rangedAttack") && event.targetId === focal.id)
    {
      const die = event.assassinDice?.sixthSense;
      receipts.sixthSenseExtraDiceRemoved += die?.extraRemoved ?? 0;
      if (die?.face !== undefined) receipts.sixthSenseRaisedDieRolls++;
    }
  }
  const tests = new Set<number>();
  const wins = new Set<number>();
  const ties = new Set<number>();
  const wounds = new Set<number>();
  const changes = new Set<number>();
  const criticalHits = new Set<number>();
  const details: Record<string, number> = {};
  const hp: Record<string, number> = { [configuration.a.id]: configuration.a.maxHp, [configuration.b.id]: configuration.b.maxHp };
  const hpDeltas = log.events.map(event => {
    if (!("remainingHp" in event)) return 0;
    const before = hp[event.targetId] ?? event.remainingHp;
    hp[event.targetId] = event.remainingHp;
    return Math.max(0, before - event.remainingHp);
  });
  for (const observation of observations)
  {
    const { eventIndex, kind, detail } = observation;
    const event = log.events[eventIndex];
    const key = `${kind}:${detail}`;
    details[key] = (details[key] ?? 0) + 1;
    if (event?.kind === "contestedTest" && event.sourceId === focal.id &&
      (maneuver.warrior === undefined || event.warriorContest?.kind === maneuver.warrior))
    {
      tests.add(eventIndex);
      if (event.win) wins.add(eventIndex);
      if (event.margin === 0) ties.add(eventIndex);
    }
    if (kind === "effect")
    {
      changes.add(eventIndex);
      if (event && "remainingHp" in event && event.targetId !== focal.id && (hpDeltas[eventIndex] ?? 0) > 0) wounds.add(eventIndex);
      if (event?.kind === "attack" && event.actorId === focal.id && event.critical) criticalHits.add(eventIndex);
    }
  }
  return { declarations, tests: tests.size, wins: wins.size, ties: ties.size, effectEvents: changes.size,
    associatedWounds: wounds.size, associatedHpLost: [...wounds].reduce((sum, index) => sum + hpDeltas[index]!, 0),
    criticalHits: criticalHits.size, receipts, details, observations };
}

export function divergence(baseline: CombatLog, variant: CombatLog)
{
  const first = firstPairedDifference(baseline, variant);
  if (!first) return null;
  const clean = (log: CombatLog) => {
    const kept = log.events.map((event, index) => ({ event: event.kind === "combatEnd"
      ? { ...event, eliminations: event.eliminations?.map(({ targetId }) => ({ targetId })) } : event, index }))
      .filter(({ event }) => event.kind !== "decision");
    return { log: { ...log, events: kept.map(({ event }) => event) }, kept };
  };
  const before = clean(baseline);
  const after = clean(variant);
  const mechanics = firstPairedDifference(before.log, after.log);
  return { first, mechanics: mechanics && { baselineIndex: before.kept[mechanics.index]?.index ?? null,
    variantIndex: after.kept[mechanics.index]?.index ?? null, baselineKind: mechanics.baselineKind, variantKind: mechanics.variantKind } };
}
