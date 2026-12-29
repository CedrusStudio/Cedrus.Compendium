import type { CombatEvent, CombatLog } from "../engine/CombatLog";
import type { CombatantSnapshot } from "../engine/CombatantSnapshot";
import type { ModeSource } from "../engine/modeProvenance";
import { duelParticipants } from "../engine/participants";
import { isUnarmedAttack } from "../engine/unarmed";
import { followUpStrikeDamageGrade } from "@/domain/characters/combat/followUpStrike";
import { maneuverEvidenceReader } from "./abilityManeuverEvidence";

export type AbilityKind = "maneuver" | "stance" | "state" | "perk";
export type AbilityObservationKind = "declared" | "reactive" | "active" | "capacity" | "cost" | "effect" | "failed" | "interrupted" | "limited";

export type AbilityObservation =
{
  /** Zero-based index in this fight's CombatLog.events. */
  eventIndex: number;
  kind: AbilityObservationKind;
  /** Identifies what the event records, independently of display language. */
  detail: string;
  /** Effective mode rank, which can differ from the frozen selection. */
  grade?: number;
  choice?: ModeSource["choice"];
  /** Declaration or trigger that ties this record to the ability. */
  relatedEventIndex?: number;
};

export type AbilityEvidence =
{
  combatantId: string;
  kind: AbilityKind;
  id?: string;
  name: string;
  grade: number;
  /** A mode family can enter with different starting grades or choices. */
  family?: boolean;
  /** An empty list means no event establishes use or a limitation in this fight. */
  observations: AbilityObservation[];
};

type Reference = Omit<AbilityEvidence, "combatantId" | "observations">;

const perkNames = {
  riposte: "Riposta",
  steelResistance: "Stalowy Opór",
  followUpStrike: "Cios za ciosem",
  weaponFocus: "Skupienie na Broni",
  greaterFencing: "Większy Fechtunek",
  defensiveMartialRank: "Defensywna walka wręcz",
} as const;

export function snapshotAbilities(snapshot: CombatantSnapshot): Reference[]
{
  const result: Reference[] = snapshot.maneuvers.map(({ id, name, grade }) => ({ kind: "maneuver", id, name, grade }));
  // A lifecycle receipt identifies the family and effective rank. It cannot
  // distinguish re-entry at rank II from a temporary promotion from rank I.
  const stances = new Map<string, Reference>();
  for (const stance of [snapshot.stance, snapshot.perfectionStance, ...(snapshot.stanceOptions ?? [])])
  {
    if (!stance) continue;
    const existing = stances.get(stance.name);
    if (existing) existing.family = true;
    else stances.set(stance.name, { kind: "stance", name: stance.name, grade: stance.baseGrade });
  }
  result.push(...stances.values());
  if (snapshot.state) result.push({ kind: "state", name: snapshot.state.name, grade: snapshot.state.baseGrade });
  for (const { name, grade } of snapshot.eventNotes ?? []) result.push({ kind: "perk", name, grade });
  const perkRanks = {
    riposte: snapshot.riposte,
    steelResistance: snapshot.steelResistance,
    followUpStrike: snapshot.followUpStrike,
    defensiveMartialRank: snapshot.defensiveMartialRank,
    weaponFocus: snapshot.warriorPerks?.weaponFocus,
    greaterFencing: snapshot.warriorPerks?.greaterFencing,
  };
  for (const key of Object.keys(perkNames) as (keyof typeof perkNames)[])
  {
    const grade = perkRanks[key];
    if (grade) result.push({ kind: "perk", name: perkNames[key], grade });
  }
  return result;
}

function hasReceiptEffect(event: CombatEvent): AbilityObservationKind | undefined
{
  switch (event.kind)
  {
    case "damage": return event.amount !== 0 ? "effect" : "limited";
    case "heal": return "limited"; // Rolled amount can be capped at full HP.
    // These records can also be emitted for an absent profile, a queued
    // change or a resource for which the engine has no economic effect.
    case "buff":
    case "stanceRank":
    case "multiplier": return "limited";
    case "resource": return event.resource === "essence" && event.delta > 0 ? "effect" : "limited";
    case "control":
    case "statusApplied": return event.duration > 0 ? "effect" : "limited";
    case "contestedTest": return event.win ? "active" : "failed";
    case "saveTest": return event.failed ? "active" : "failed";
    case "chanceRolled": return event.passed ? "active" : "failed";
  }
}

/** Read the original receipts and frozen participant data without replaying combat. */
export function collectAbilityEvidence(log: CombatLog, snapshots: readonly CombatantSnapshot[]): AbilityEvidence[]
{
  const duel = snapshots.length === 2 ? duelParticipants(snapshots[0]!, snapshots[1]!) : undefined;
  const participants = new Map((duel ? [duel.a, duel.b] : snapshots).map(snapshot => [snapshot.id, snapshot]));
  const rowsById = new Map<string, AbilityEvidence[]>();
  const recorded = new Map<AbilityEvidence, Set<string>>();
  const add = (row: AbilityEvidence | undefined, observation: AbilityObservation) => {
    if (!row) return;
    const seen = recorded.get(row) ?? new Set<string>();
    const key = observation.eventIndex + ":" + observation.kind + ":" + observation.detail;
    if (seen.has(key)) return;
    seen.add(key);
    recorded.set(row, seen);
    row.observations.push(observation);
  };
  for (const [combatantId, snapshot] of participants)
  {
    const references = new Map(snapshotAbilities(snapshot).map(ability =>
      [JSON.stringify([ability.kind, ability.id, ability.name, ability.grade]), ability]));
    rowsById.set(combatantId, [...references.values()].map(ability => ({ combatantId, ...ability, observations: [] })));
  }

  function maneuverRow(actorId: string, maneuverId: string): AbilityEvidence | undefined
  {
    const matching = rowsById.get(actorId)?.filter(row => row.kind === "maneuver" && row.id === maneuverId);
    return matching?.length === 1 ? matching[0] : undefined;
  }

  function perkRow(wearerId: string, perk: keyof typeof perkNames, rank: number): AbilityEvidence | undefined
  {
    return rowsById.get(wearerId)?.find(row => row.kind === "perk" && row.name === perkNames[perk] && row.grade === rank);
  }

  function observeMode(ownerId: string | undefined, source: ModeSource, eventIndex: number, kind: AbilityObservationKind, detail: string): void
  {
    if (!ownerId || (source.ownerId !== undefined && ownerId !== source.ownerId)) return;
    const mode = rowsById.get(ownerId)?.find(row => row.kind === source.slot && row.name === source.name);
    add(mode, { eventIndex, kind, detail, grade: source.grade, choice: source.choice });
  }

  const end = log.events.at(-1);
  const lethalDamage = new Map<number, string>();
  if (end?.kind === "combatEnd")
    for (const { causeEventIndex, targetId } of end.eliminations ?? [])
      if (causeEventIndex !== undefined) lethalDamage.set(causeEventIndex, targetId);
  const readManeuver = maneuverEvidenceReader(participants, lethalDamage, (actorId, maneuverId, observation) =>
    add(maneuverRow(actorId, maneuverId), observation));
  const pendingPerk = new Map<string, { eventIndex: number; applied: boolean }>();
  const perkKey = (perk: "riposte" | "steelResistance", wearerId: string, initiatorId: string, rank: number) =>
    JSON.stringify([perk, wearerId, initiatorId, rank]);

  log.events.forEach((event, eventIndex) => {
    readManeuver(event, eventIndex);
    if (event.kind === "modeLifecycle")
    {
      const blocksMode = event.change === "suppressed" || event.change === "left" || event.change === "effectExpired" || !!event.reason;
      observeMode(event.actorId, event.modeSource, eventIndex, blocksMode ? "limited" : "active", event.change);
    }
    else if (event.kind === "stanceChange")
    {
      observeMode(event.actorId, event.modeSource ?? { slot: "stance", name: event.to, grade: event.grade },
        eventIndex, "active", event.kind);
    }
    else if (event.modeSource)
    {
      const kind = hasReceiptEffect(event);
      const ownerId = event.modeSource.ownerId ?? ("sourceId" in event ? event.sourceId : undefined);
      if (kind) observeMode(ownerId, event.modeSource, eventIndex, kind,
        event.kind === "buff" && event.profileId.startsWith("roll:") ? "roll-queued" : event.kind);
    }

    if ("attackModifiers" in event)
      for (const { source, values } of event.attackModifiers ?? [])
        if (Object.values(values).some(value => value !== 0))
          observeMode(source.ownerId, source, eventIndex, "effect", "attack-modifier");
    if ("defense" in event)
      for (const { source, values } of event.defense?.modes?.contributions ?? [])
        if (Object.values(values).some(value => value !== 0))
          // The trace describes available layers. Spending from the same
          // layer does not identify which modifier covered the damage.
          observeMode(source.ownerId, source, eventIndex, "capacity", "defense-modifier");

    if ("opponentPerk" in event && event.opponentPerk)
    {
      const { perk, wearerId, initiatorId, rank, refreshed } = event.opponentPerk;
      if (wearerId !== initiatorId && event.targetId === wearerId && (!event.sourceId || event.sourceId === initiatorId))
      {
        const key = perkKey(perk, wearerId, initiatorId, rank);
        const row = perkRow(wearerId, perk, rank);
        const relatedEventIndex = pendingPerk.get(key)?.eventIndex;
        add(row, { eventIndex, kind: "active", detail: refreshed ? "trigger-refreshed" : "trigger", relatedEventIndex });
        pendingPerk.set(key, { eventIndex, applied: false });
      }
    }
    if ((event.kind === "attack" || (event.kind === "rangedAttack" && event.hit)) && event.riposte)
    {
      const { wearerId, initiatorId, rank, amount } = event.riposte;
      if (wearerId === event.actorId && initiatorId === event.targetId && wearerId !== initiatorId && amount > 0)
      {
        const trigger = pendingPerk.get(perkKey("riposte", wearerId, initiatorId, rank));
        add(perkRow(wearerId, "riposte", rank), { eventIndex, kind: "effect", detail: "riposte-damage",
          relatedEventIndex: trigger?.eventIndex });
        if (trigger) trigger.applied = true;
      }
    }
    if ("steelResistance" in event && event.steelResistance)
    {
      const { wearerId, initiatorId, rank, amount } = event.steelResistance;
      const attackerId = "actorId" in event ? event.actorId : "sourceId" in event ? event.sourceId : undefined;
      if (wearerId === event.targetId && initiatorId === attackerId && wearerId !== initiatorId)
      {
        const key = perkKey("steelResistance", wearerId, initiatorId, rank);
        add(perkRow(wearerId, "steelResistance", rank), { eventIndex,
          kind: amount > 0 ? "effect" : "limited", detail: amount > 0 ? "steel-reduction" : "steel-consumed",
          relatedEventIndex: pendingPerk.get(key)?.eventIndex });
        pendingPerk.delete(key);
      }
    }
    if (event.kind === "turnEnd")
    {
      for (const { wearerId, initiatorId, rank } of event.expiredRiposte ?? [])
      {
        if (wearerId !== event.actorId || wearerId === initiatorId) continue;
        const key = perkKey("riposte", wearerId, initiatorId, rank);
        const trigger = pendingPerk.get(key);
        if (!trigger?.applied)
          add(perkRow(wearerId, "riposte", rank), { eventIndex, kind: "limited", detail: "riposte-expired",
            relatedEventIndex: trigger?.eventIndex });
        pendingPerk.delete(key);
      }
    }
    if ((event.kind === "attack" || event.kind === "rangedAttack") && event.weaponFocus)
    {
      const { added, dice, grade } = event.weaponFocus;
      add(perkRow(event.actorId, "weaponFocus", grade), { eventIndex,
        kind: added && dice > 0 ? "effect" : "limited",
        detail: !added ? "focus-entered-profile" : dice > 0 ? "focus-dice" : "focus-no-dice" });
    }
    if (event.kind === "attack")
    {
      const attacker = participants.get(event.actorId);
      const defender = participants.get(event.targetId);
      const followUp = attacker?.followUpStrike;
      if (followUp && (event.followUpStrikePending ||
        (event.followUpStrike && event.followUpStrike.grade === followUpStrikeDamageGrade(followUp))))
        add(perkRow(event.actorId, "followUpStrike", followUp), { eventIndex,
          kind: event.followUpStrikePending ? "limited" : "effect",
          detail: event.followUpStrikePending ? "follow-up-manual" : "follow-up-die" });
      const martialRank = defender?.defensiveMartialRank;
      if (attacker && defender && isUnarmedAttack(defender) && martialRank && event.martialParry !== undefined)
      {
        const perkDelta = (isUnarmedAttack(attacker) ? martialRank : 0) - (defender.defensiveMartialMissing ? 0 : martialRank);
        if (perkDelta && !defender.addMartialParry && event.martialParry === perkDelta)
          add(perkRow(event.targetId, "defensiveMartialRank", martialRank), { eventIndex, kind: "capacity",
            detail: perkDelta > 0 ? "martial-parry-added" : "martial-parry-removed" });
        else if (perkDelta && defender.addMartialParry)
          add(perkRow(event.targetId, "defensiveMartialRank", martialRank), { eventIndex, kind: "limited", detail: "martial-parry-combined" });
      }
    }
  });

  const rows = [...rowsById.values()].flat();
  for (const { observations } of rows) observations.sort((a, b) => a.eventIndex - b.eventIndex);
  return rows;
}
