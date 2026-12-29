/**
 * Reconstruct a scrubbable timeline from a `CombatLog`. Because the log records
 * `remainingHp` on every damaging event and status apply/expire events, replay
 * needs to re-run NOTHING — it just folds the events into one frame per event,
 * each carrying the full combatant view at that moment. This is what powers
 * "przewijanie tura po turze".
 */

import type { CombatLog, CombatEvent } from "@/domain/combat-lab/engine/CombatLog";
import type { StatusId } from "@/domain/combat-lab/effects/Effect";
import { describeEvent } from "@/domain/combat-lab/replay/describeEvent";

export type CombatantView =
{
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  temporaryHp: number;
  statuses: StatusId[];
};

export type ReplayFrame =
{
  index: number;
  round: number;
  event: CombatEvent;
  label: string;
  combatants: CombatantView[];
};

type MutableView =
{
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  temporaryHp: number;
  statuses: Set<StatusId>;
  bleedingStrike?: true;
};

export function buildReplayFrames(log: CombatLog): ReplayFrame[]
{
  const views = new Map<string, MutableView>();
  const nameOf = (id: string): string => views.get(id)?.name ?? id;

  const frames: ReplayFrame[] = [];
  let round = 0;

  log.events.forEach((event, index) =>
  {
    applyToViews(event, views);
    if (event.kind === "roundStart" || event.kind === "turnStart") round = event.round;

    frames.push({
      index,
      round,
      event,
      label: describeEvent(event, nameOf),
      combatants: snapshotViews(views),
    });
  });

  return frames;
}

function applyToViews(event: CombatEvent, views: Map<string, MutableView>): void
{
  switch (event.kind)
  {
    case "combatStart":
      for (const c of event.combatants)
      {
        views.set(c.id, { id: c.id, name: c.name, hp: c.maxHp, maxHp: c.maxHp, temporaryHp: 0, statuses: new Set() });
      }
      break;
    case "roundStart":
      for (const view of views.values()) view.temporaryHp = 0;
      break;
    case "reaction":
    {
      const view = views.get(event.actorId);
      if (view && event.vampireBarrier) view.temporaryHp = event.vampireBarrier.remaining;
      break;
    }
    case "attack":
    case "rangedAttack":
    case "spellCast":
    case "damage":
    case "statusTick":
    {
      const view = views.get(event.targetId);
      if (!view) break;
      view.hp = event.remainingHp;
      if (event.defense?.temporaryBarrier) view.temporaryHp = event.defense.temporaryBarrier.remaining;
      break;
    }
    case "heal":
    {
      const view = views.get(event.targetId);
      if (view) view.hp = event.remainingHp;
      break;
    }
    case "adrenaline":
    {
      const view = views.get(event.targetId);
      if (!view) break;
      view.hp = event.remainingHp;
      view.maxHp = event.maxHp;
      break;
    }
    case "statusApplied":
    {
      const view = views.get(event.targetId);
      if (!view) break;
      if (event.bleedingStrike) view.bleedingStrike = true;
      else view.statuses.add(event.status);
      break;
    }
    case "statusExpired":
    {
      const view = views.get(event.targetId);
      if (!view) break;
      if (event.bleedingStrike) delete view.bleedingStrike;
      else view.statuses.delete(event.status);
      break;
    }
    default:
      break;
  }
}

function snapshotViews(views: Map<string, MutableView>): CombatantView[]
{
  return [...views.values()].map(v => ({
    id: v.id,
    name: v.name,
    hp: v.hp,
    maxHp: v.maxHp,
    temporaryHp: v.temporaryHp,
    statuses: [...v.statuses, ...(v.bleedingStrike && !v.statuses.has("bleeding") ? ["bleeding" as const] : [])],
  }));
}
