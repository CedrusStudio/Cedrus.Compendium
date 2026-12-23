import assert from "node:assert/strict";
import type { CombatEvent, CombatLog } from "@/domain/combat-lab/engine/CombatLog";
import type { SavedSimulationConfiguration } from "@/domain/combat-lab/persistence/SavedSimulation";
import { focalId, openingId, opponentId, type Initiative } from "./design";

export function normalizeSeating(log: CombatLog): CombatLog
{
  return { ...log, events: log.events.map(event =>
  {
    if (event.kind === "combatStart")
      return { ...event, combatants: [...event.combatants].sort((a, b) => a.id.localeCompare(b.id)) };
    if (event.kind === "initiative")
      return { ...event, order: event.order.map(entry => ({ ...entry, roll: 0 })) };
    return event;
  }) };
}

type EndEvent = Extract<CombatEvent, { kind: "combatEnd" }>;
type Decision = Extract<CombatEvent, { kind: "decision" }>;

function isDecisive(reason: EndEvent["reason"]): boolean
{
  return reason === "knockout" || reason === "lethal";
}

function isLostTurn(event: CombatEvent): boolean
{
  return event.kind === "pass" && event.actorId === focalId &&
    (event.reason === "controlled" || event.reason === "wstawanie po obaleniu");
}

function increment(counts: Record<string, number>, key: string): void
{
  counts[key] = (counts[key] ?? 0) + 1;
}

export function readFight(log: CombatLog, config: SavedSimulationConfiguration, initiative: Initiative)
{
  const initiator = initiative === "focal-first" ? focalId : opponentId;
  const focal = config.a.id === focalId ? config.a : config.b;
  const opponent = config.a.id === opponentId ? config.a : config.b;
  let finalHp = focal.maxHp;
  let opponentFinalHp = opponent.maxHp;
  let roundsWithBothThreats = 0;
  let roundsWithOpening = 0;
  let roundsWithWeapon = 0;
  let deniedWeaponReactions = 0;
  let openingControlRounds = 0;
  let lostTurns = 0;
  let reactionCount = 0;
  let spentOnOpening = 0;
  let spentOnWeapon = 0;
  let heldOnOpening = 0;
  let heldOnWeapon = 0;
  let initiativeEvents = 0;
  let inOpponentTurn = false;
  let openingResolved = false;
  let openingDeclared = false;
  let openingControlled = false;
  let weaponResolved = false;
  let reactedThisRound = false;
  let reactionDecision: Decision | undefined;
  const actionCosts: Record<string, number> = {};
  const actions: Record<string, number> = {};
  const stances: Record<string, number> = {};
  const reactions: Record<string, number> = {};

  for (const event of log.events)
  {
    if (event.kind === "initiative")
    {
      initiativeEvents++;
      assert.equal(event.order[0]?.id, initiator);
      assert.equal(event.order.length, 2);
      assert.notEqual(event.order[0]!.roll, event.order[1]!.roll);
      assert.ok(event.order.every(entry => !entry.tieBreaks?.length));
    }
    if (event.kind === "roundStart") reactedThisRound = false;
    if (event.kind === "turnStart")
    {
      inOpponentTurn = event.actorId === opponentId;
      openingResolved = false;
      openingDeclared = false;
      openingControlled = false;
      weaponResolved = false;
      reactionDecision = undefined;
    }
    if (event.kind === "maneuver" && event.actorId === opponentId && event.maneuverId === openingId)
    {
      assert.ok(inOpponentTurn && !weaponResolved && !openingDeclared, "Opening must precede the weapon");
      openingDeclared = true;
    }
    if (inOpponentTurn && event.kind === "damage" && event.sourceId === opponentId && event.targetId === focalId)
    {
      assert.ok(openingDeclared && !weaponResolved && !openingResolved, "Independent damage must precede the weapon");
      openingResolved = true;
      roundsWithOpening++;
    }
    if (inOpponentTurn && event.kind === "control" && event.control === "stun" &&
      event.sourceId === opponentId && event.targetId === focalId)
    {
      assert.ok(openingResolved && !weaponResolved, "Opening stun must precede the weapon");
      openingControlled = true;
      openingControlRounds++;
    }
    if (event.kind === "decision" && event.actorId === focalId && event.phase === "reaction")
    {
      reactionDecision = event;
      if (event.declined && !event.unavailable)
      {
        if (event.threat?.source === "maneuver") heldOnOpening++;
        if (event.threat?.source === "attack") heldOnWeapon++;
      }
    }
    if (event.kind === "reaction" && event.actorId === focalId)
    {
      assert.ok(inOpponentTurn && !reactedThisRound, "Focal reactions share one immediate slot per round");
      assert.ok(reactionDecision && !reactionDecision.declined, "A spent reaction must have a decision");
      reactedThisRound = true;
      reactionCount++;
      if (reactionDecision.threat?.source === "maneuver") spentOnOpening++;
      else
      {
        assert.equal(reactionDecision.threat?.source, "attack");
        spentOnWeapon++;
      }
      increment(reactions, event.maneuverId);
    }
    if (event.kind === "attack" && event.actorId === opponentId)
    {
      assert.ok(inOpponentTurn && !weaponResolved);
      weaponResolved = true;
      roundsWithWeapon++;
      if (openingResolved) roundsWithBothThreats++;
      if (openingControlled && !reactedThisRound)
      {
        assert.ok(reactionDecision?.unavailable && reactionDecision.threat?.source === "attack",
          "A stun-denied weapon reaction must be explained");
        deniedWeaponReactions++;
      }
    }
    if ("remainingHp" in event)
    {
      if (event.targetId === focalId) finalHp = event.remainingHp;
      if (event.targetId === opponentId) opponentFinalHp = event.remainingHp;
    }
    if (isLostTurn(event)) lostTurns++;
    if (event.kind === "stanceChange" && event.actorId === focalId) increment(stances, event.to);
    if ("actorId" in event && event.actorId === focalId)
    {
      if (event.kind === "maneuver") increment(actions, event.maneuverId);
      if (event.kind === "attack" || event.kind === "rangedAttack") increment(actions, "weapon");
      if (event.kind === "maneuver" || event.kind === "reaction" || event.kind === "spellCast")
      {
        increment(actionCosts, event.castTime ?? "unknown");
      }
      if (event.kind === "attack" || event.kind === "rangedAttack")
      {
        increment(actionCosts, "weapon (Standardowa)");
      }
    }
  }

  assert.ok(initiativeEvents > 0);
  const end = log.events.at(-1);
  assert.ok(end?.kind === "combatEnd");
  assert.ok(isDecisive(end.reason) || end.reason === "timeout" || end.reason === "draw");
  return {
    seed: log.seed,
    outcome: end.reason,
    winnerId: end.winnerId,
    rounds: end.rounds,
    survived: finalHp > 0,
    decisiveWin: isDecisive(end.reason) && end.winnerId === focalId,
    finalHp,
    opponentFinalHp,
    lostTurns,
    reactionCount,
    spentOnOpening,
    spentOnWeapon,
    heldOnOpening,
    heldOnWeapon,
    deniedWeaponReactions,
    openingControlRounds,
    roundsWithOpening,
    roundsWithWeapon,
    roundsWithBothThreats,
    actionCosts,
    actions,
    stances,
    reactions,
  };
}

export type Fight = ReturnType<typeof readFight>;
