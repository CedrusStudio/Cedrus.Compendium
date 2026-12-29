import type { AbilityObservationKind } from "./abilityEvidence";
import type { CombatantSnapshot } from "../engine/CombatantSnapshot";
import type { CombatEvent } from "../engine/CombatLog";
import type { AssassinDiceReceipt, CriticalChange } from "../engine/assassinDice";
import type { ManeuverDefinition } from "../effects/ManeuverDefinition";
import type { Effect } from "../effects/Effect";

export type ManeuverFrame = {
  source: CombatantSnapshot;
  targetId: string;
  maneuver: ManeuverDefinition;
  index: number;
  effects: Effect[];
  resolutionSeen?: boolean;
  pendingHit?: number;
};

type Observe = (frame: ManeuverFrame, index: number, kind: AbilityObservationKind, detail: string) => void;

type ArtificeWindow = { frame: ManeuverFrame; amount: number; used: boolean };

/** Carry receipts across the end of the triggering attack, including the defender's next turn. */
export function trickEvidence(observe: Observe)
{
  const artifice = new Map<string, ManeuverFrame>();
  const active = new Map<string, ArtificeWindow>();
  const feints = new Map<string, ManeuverFrame>();
  const wounds = new Map<string, ManeuverFrame>();
  const bleeding = new Map<string, { frame: ManeuverFrame; turns: number }[]>();

  function observeArtifice(window: ArtificeWindow, index: number, detail: string)
  {
    window.used = true;
    observe(window.frame, index, "effect", detail);
  }

  function followArtificeContest(event: Extract<CombatEvent, { kind: "contestedTest" }>, index: number)
  {
    const attacker = active.get(event.sourceId);
    const defender = active.get(event.targetId);
    if (!attacker && !defender) return;

    const warrior = event.warriorContest;
    // These fixed attack pools predate the optional pool receipts.
    const attackUsesArtifice = warrior?.attackerPool?.skills.includes("artifice")
      ?? (warrior?.kind === "feint" || warrior?.kind === "trickKick");
    const defenseUsesArtifice = warrior?.defenderPool?.skills.includes("artifice")
      ?? (warrior?.defense ?? event.piercing?.defense ?? event.bestiaryContest?.defense) === "artifice";

    if (attacker && attackUsesArtifice)
    {
      // The attacker uses a fixed pool. With the recorded die faces and the
      // opponent held fixed, removing this bonus reduces the margin by its amount.
      const changed = event.win && event.margin > 0 && event.margin <= attacker.amount;
      observeArtifice(attacker, index, changed ? "artifice-contest-win-changed" : "artifice-contest");
    }
    // Without the bonus the defender might have chosen a different pool and die.
    if (defender && defenseUsesArtifice) observeArtifice(defender, index, "artifice-contest");
  }

  function contest(frame: ManeuverFrame, event: Extract<CombatEvent, { kind: "contestedTest" }>, index: number)
  {
    frame.resolutionSeen = true;
    if (!event.win)
    {
      observe(frame, index, "failed", "trick-contest");
      return;
    }
    const rule = frame.maneuver.warrior;
    if (rule === "falseFeint")
    {
      if (!event.warriorContest?.falseFeint?.reduction)
      {
        observe(frame, index, "limited", "false-feint-zero");
        return;
      }
      feints.set(event.sourceId, frame);
    }
    if (rule === "cunningTurn") artifice.set(event.sourceId, frame);
    if (rule === "bleedingStrike") wounds.set(event.targetId, frame);
    observe(frame, index, rule === "falseFeint" || rule === "cunningTurn" ? "capacity" : "active",
      rule === "cunningTurn" ? "artifice-bonus-queued" : "trick-contest");
  }

  function follow(event: CombatEvent, index: number)
  {
    if (event.kind === "turnEnd" || event.kind === "turnStart") wounds.clear();
    if (event.kind === "roundStart") feints.clear();
    if (event.kind === "artificeBonus")
    {
      const grant = artifice.get(event.actorId);
      if (event.change === "active" && grant && event.amount > 0)
      {
        active.set(event.actorId, { frame: grant, amount: event.amount, used: false });
        artifice.delete(event.actorId);
        observe(grant, index, "active", "artifice-bonus-active");
      }
      if (event.change === "expired")
      {
        const window = active.get(event.actorId);
        if (window)
        {
          if (!window.used) observe(window.frame, index, "limited", "artifice-bonus-expired-unused");
          active.delete(event.actorId);
        }
      }
    }
    if (event.kind === "contestedTest") followArtificeContest(event, index);
    if (event.kind === "reaction" && (event.cunningReduction ?? 0) > 0)
    {
      const window = active.get(event.actorId);
      if (window) observeArtifice(window, index, "artifice-cunning-reduction");
    }
    if ("defense" in event && event.defense?.falseFeint?.used)
    {
      const frame = feints.get(event.targetId);
      if (frame) observe(frame, index, "effect", "false-feint-spent");
    }
    if (event.kind === "statusApplied" && event.bleedingStrike)
    {
      const frame = wounds.get(event.targetId);
      if (frame && event.sourceId === frame.source.id)
      {
        const turns = event.bleedingStrike.addedTurns;
        observe(frame, index, turns ? "capacity" : "limited", "bleeding-applied");
        const queue = bleeding.get(event.targetId) ?? [];
        if (turns) queue.push({ frame, turns });
        bleeding.set(event.targetId, queue);
        wounds.delete(event.targetId);
      }
    }
    if (event.kind === "statusTick" && event.bleedingStrike)
    {
      const queue = bleeding.get(event.targetId);
      const span = queue?.[0];
      if (span)
      {
        observe(span.frame, index, event.amount > 0 ? "effect" : "limited", "bleeding-hp");
        if (--span.turns === 0) queue!.shift();
      }
    }
    if (event.kind === "statusExpired" && event.bleedingStrike) bleeding.delete(event.targetId);
  }
  return { contest, follow };
}

type Report = (warrior: NonNullable<ManeuverDefinition["warrior"]>, kind: AbilityObservationKind, detail: string) => void;

function observedCriticalChange(dice: AssassinDiceReceipt, changes: readonly CriticalChange[], critical: boolean)
{
  const changed = changes.some(({ before, after }) => before.range !== after.range || before.power !== after.power);
  return {
    changed,
    gained: changed && (dice.criticalImpact ? dice.criticalImpact.gained > dice.criticalImpact.lost : changes.length === 1 && critical),
    lost: changed && (dice.criticalImpact?.lost ?? 0) > 0,
  };
}

export function observeAssassinDice(event: Extract<CombatEvent, { kind: "attack" | "rangedAttack" }>, report: Report)
{
  const dice = event.assassinDice;
  if (!dice) return;
  if (dice.assassinMove)
    report("assassinMove", dice.assassinMove.survived ? "effect" : "limited", "converted-die");
  if (dice.weakPoint)
    report("weakPoint", dice.weakPoint.faces.length ? "effect" : "limited", "weak-point-dice");
  if (dice.throatCut)
  {
    report("throatCut", "capacity", "phantom-critical");
    if (dice.throatCut.criticalDamage) report("throatCut", "effect", "phantom-critical-damage");
  }
  for (const rule of ["allIn", "deadlyPrecision"] as const)
  {
    const changes = dice[rule]?.changes;
    if (!changes) continue;
    const { changed, gained, lost } = observedCriticalChange(dice, changes, event.critical);
    report(rule, changed ? "capacity" : "limited", "critical-profile");
    if (gained) report(rule, "effect", "critical-triggered");
    if (lost) report(rule, "cost", "critical-damage-lost");
  }
}
