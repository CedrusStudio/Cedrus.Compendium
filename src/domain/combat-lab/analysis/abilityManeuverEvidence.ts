import { observeAssassinDice, trickEvidence, type ManeuverFrame as Frame } from "./trickEvidence";
import { flattenEffects } from "../effects/Effect";
import { SENSIBLE_SHOT_MARGIN } from "../engine/advancedShots";
import type { ManeuverDefinition } from "../effects/ManeuverDefinition";
import { canApplyStatEffect } from "../effects/statBuff";
import { usesClaws } from "../engine/graspingClaws";
import type { DecisionEvent } from "../engine/ai/decisionTrace";
import { scriptedManeuverPhase } from "../engine/ai/decisionPhase";
import type { CombatEvent } from "../engine/CombatLog";
import { isDuelContest, isPhysicalTrickContest } from "../engine/duelContestRules";
import { selectDefaultOffense, type CombatantSnapshot } from "../engine/CombatantSnapshot";
import type { AbilityObservation, AbilityObservationKind } from "./abilityEvidence";

type Warrior = NonNullable<ManeuverDefinition["warrior"]>;
type RelentlessSpan = { frame?: Frame; contestIndex: number; untilRound: number };
type RelentlessWindow = { targetId: string; spans: RelentlessSpan[] };
type TemporaryBarrier = { frame: Frame; remaining: number; relatedEventIndex?: number };

type RecordObservation = (actorId: string, maneuverId: string, observation: AbilityObservation) => void;

function one<T>(values: readonly T[]): T | undefined
{
  return values.length === 1 ? values[0] : undefined;
}

function unavailableStep(event: DecisionEvent, participant?: CombatantSnapshot): ManeuverDefinition | undefined
{
  if (event.policy !== "scripted" || !event.declined) return;
  // Older decision records contain a scripted name in the reason, without
  // an ID, grade or individual eligibility trace. Require an exact unique name.
  const reason = event.reason;
  const name = reason.match(/^Krok \d+ z \d+ · (.+)\. Manewr niedostępny, pomiń krok\.$/)?.[1]
    ?? reason.match(/(?:^| )Pominięty krok · (.+)\. Brak dostępnego manewru w tej fazie\.$/)?.[1]
    ?? reason.match(/(?:^| )Pominięty krok · (.+)\.$/)?.[1];
  if (!name) return;
  return one((participant?.maneuvers ?? []).filter(maneuver => maneuver.name === name && scriptedManeuverPhase(maneuver) === event.phase));
}

type EffectOutcome = [kind: AbilityObservationKind, detail: string];

/** Read an effect receipt inside a known action and check its shape against that action. */
function authoredOutcome(event: CombatEvent, frame: Frame, previousHp: number | undefined): EffectOutcome | undefined
{
  const actorId = frame.source.id;
  const { targetId, effects } = frame;
  if (("sourceId" in event && event.sourceId !== undefined && event.sourceId !== actorId) ||
    ("targetId" in event && event.targetId !== actorId && event.targetId !== targetId)) return;
  switch (event.kind)
  {
    case "damage":
      if (effects.some(e => e.type === "damage" && e.damageType === event.damageType))
        return [event.amount !== 0 ? "effect" : "limited", event.kind];
      break;
    case "heal":
      if (event.targetId === actorId && effects.some(e => e.type === "heal"))
        return [event.amount > 0 && previousHp !== undefined && event.remainingHp > previousHp ? "effect" : "limited", event.kind];
      break;
    case "control":
      if (effects.some(e => e.type === "control" && e.control === event.control && e.duration === event.duration))
        return ["effect", event.kind];
      break;
    case "statusApplied":
      if (effects.some(e => e.type === "status" && e.status === event.status && e.duration === event.duration))
        return ["effect", event.kind];
      break;
    case "chanceRolled":
      if (effects.some(e => e.type === "chance" && e.chance === event.chance))
        return [event.passed ? "active" : "failed", event.kind];
      break;
    case "contestedTest":
      if (!event.warriorContest && !event.bestiaryContest && !event.shieldAttack && !event.piercing && effects.some(e => e.type === "contested"))
        return [event.win ? "active" : "failed", event.kind];
      break;
    case "saveTest":
      if (!event.shieldAttack && effects.some(e => e.type === "save" && event.targetId === (e.who === "self" ? actorId : targetId)))
        return [event.failed ? "active" : "failed", event.kind];
      break;
    case "buff":
      if (event.targetId === actorId && event.mode === "buff" && event.duration === 0 &&
        effects.some(e => e.type === "roll" && event.profileId === "roll:" + e.modifier))
        return ["limited", "roll-queued"];
      if (effects.some(e => e.type === "stat" && e.duration === event.duration &&
        canApplyStatEffect(e, frame.source.usesShield) && event.profileId.startsWith("stat:" + e.mode + ":")))
        return ["effect", event.kind];
      if (effects.some(e => e.type === event.mode && e.duration === event.duration && e.profile.profileId === event.profileId)
        && frame.source.buffProfiles.some(profile => profile.id === event.profileId))
        return ["effect", event.kind];
      break;
    case "multiplier":
      if (effects.some(e => e.type === "multiplier" && e.duration === event.duration &&
        e.factor === event.factor && e.target === event.multiplierTarget))
        return [event.factor === 1 ? "limited" : "effect", event.kind];
      break;
    case "resource":
      if (effects.some(e => e.type === "resource" && e.resource === event.resource && e.delta === event.delta &&
        event.targetId === (e.delta >= 0 ? actorId : targetId)))
        return [event.resource === "essence" && event.delta > 0 ? "effect" : "limited", event.kind];
      break;
    case "stanceRank":
      if (event.actorId === actorId && effects.some(e => e.type === "stanceRank" && e.delta === event.delta &&
        e.duration === event.duration && (e.target ?? "stance") === event.target))
        return [event.delta && event.duration > 0 ? "active" : "limited", "rank-queued"];
      break;
  }
}

function disablesActor(event: CombatEvent, id: string): boolean
{
  return (event.kind === "statusApplied" && event.targetId === id && (event.status === "stagger" || event.status === "stun")) ||
    (event.kind === "control" && event.targetId === id && event.control === "stun");
}

/** Follow declaration and reaction windows while preserving explicit owner IDs. */
export function maneuverEvidenceReader(
  participants: ReadonlyMap<string, CombatantSnapshot>, lethalDamage: ReadonlyMap<number, string>, record: RecordObservation,
)
{
  let primary: Frame | undefined;
  let reaction: Frame | undefined;
  let antiCleave: Frame | undefined;
  let diceDefense: Frame | undefined;
  let lastReactionIndex: number | undefined;
  let shieldSave: Frame | undefined;
  let foulBreathSave: Frame | undefined;
  let bestiarySaveDamage: Frame | undefined;
  let queuedAddition: { frame: Frame; index: number } | undefined;
  let queuedRolls = 0;
  let interrupted: number | undefined;
  let reactingToManeuver = false;
  let round = 0;
  const pending = new Map<Warrior, Frame>();
  const tricks = trickEvidence(observe);
  const relentless = new Map<string, RelentlessWindow>();
  const hp = new Map<string, number>();
  const strengthWindows = new Map<string, Frame>();
  const adrenalineWindows = new Map<string, Frame>();
  const perfectionWindows = new Map<string, Frame>();
  const guardCosts = new Map<string, { frame: Frame; amount: number }[]>();
  const temporaryBarriers = new Map<string, TemporaryBarrier>();

  function observe(frame: Frame, eventIndex: number, kind: AbilityObservationKind, detail: string, relatedEventIndex = frame.index): void
  {
    record(frame.source.id, frame.maneuver.id, { eventIndex, kind, detail,
      ...(relatedEventIndex !== eventIndex && { relatedEventIndex }) });
  }

  function trackGuard(frame: Frame, kind: "guard" | "boxerGuard", amount: number | undefined): void
  {
    if (!amount || frame.maneuver.warrior !== kind) return;
    const key = JSON.stringify([frame.source.id, kind]);
    const costs = guardCosts.get(key) ?? [];
    costs.push({ frame, amount });
    guardCosts.set(key, costs);
  }

  function grantTemporaryBarrier(frame: Frame, gained: number, remaining: number): void
  {
    const actorId = frame.source.id;
    const previous = temporaryBarriers.get(actorId);
    if (gained > 0 && gained === remaining)
      temporaryBarriers.set(actorId, { frame, remaining, relatedEventIndex: frame.index });
    else if (gained > 0 && previous?.remaining === remaining - gained && previous.frame.maneuver.id === frame.maneuver.id)
      // Pooling a top-up preserves the maneuver ID. A spend cannot identify the exact activation.
      temporaryBarriers.set(actorId, { frame, remaining });
    else temporaryBarriers.delete(actorId);
  }

  function spendTemporaryBarrier(actorId: string, spent: number, remaining: number, index: number): void
  {
    const barrier = temporaryBarriers.get(actorId);
    if (!barrier || spent <= 0) return;
    if (barrier.remaining !== spent + remaining)
    {
      temporaryBarriers.delete(actorId);
      return;
    }
    observe(barrier.frame, index, "effect", "vampire-barrier-spent", barrier.relatedEventIndex ?? index);
    if (remaining === 0) temporaryBarriers.delete(actorId);
    else barrier.remaining = remaining;
  }

  function consumeGuard(
    actorId: string, kind: "guard" | "boxerGuard", amount: number | undefined, index: number, hit: boolean,
  ): void
  {
    if (!amount) return;
    const key = JSON.stringify([actorId, kind]);
    const costs = guardCosts.get(key);
    guardCosts.delete(key);
    if (!costs?.length || costs.reduce((total, cost) => total + cost.amount, 0) !== amount) return;
    for (const { frame } of costs)
      observe(frame, index, "cost", hit ? "guard-attack-cost" : "guard-cost-consumed");
  }

  function closeAction(): void
  {
    reactingToManeuver = false;
    primary = undefined;
    reaction = undefined;
    diceDefense = undefined;
    antiCleave = undefined;
    lastReactionIndex = undefined;
    interrupted = undefined;
  }

  function flush(eventIndex: number, detail: string, endTurn = false): void
  {
    if (diceDefense)
      observe(diceDefense, interrupted ?? eventIndex, interrupted === undefined ? "limited" : "interrupted", "dice-defense-interrupted");
    if (antiCleave)
    {
      if (interrupted !== undefined) observe(antiCleave, interrupted, "interrupted", "reaction-interruption");
      else observe(antiCleave, eventIndex, "limited", detail);
    }
    for (const frame of pending.values())
    {
      if (frame.resolutionSeen || frame.maneuver.warrior === "tailTuck") continue;
      if (interrupted !== undefined) observe(frame, interrupted, "interrupted", "reaction-interruption");
      else observe(frame, eventIndex, "limited", detail);
    }
    if (interrupted !== undefined && queuedAddition && !queuedAddition.frame.resolutionSeen)
      observe(queuedAddition.frame, interrupted, "interrupted", "reaction-interruption");
    pending.clear();
    closeAction();
    queuedRolls = 0;
    queuedAddition = undefined;
    if (endTurn)
    {
      shieldSave = undefined;
      if (foulBreathSave) observe(foulBreathSave, eventIndex, "limited", "no-effect-receipt");
      foulBreathSave = undefined;
      bestiarySaveDamage = undefined;
    }
  }

  return (event: CombatEvent, index: number): void => {
    tricks.follow(event, index);
    const previousHp = event.kind === "heal" ? hp.get(event.targetId) : undefined;
    if ("remainingHp" in event) hp.set(event.targetId, event.remainingHp);
    if ("defense" in event && event.defense?.temporaryBarrier)
    {
      const { spent, remaining } = event.defense.temporaryBarrier;
      spendTemporaryBarrier(event.targetId, spent, remaining, index);
    }
    if (diceDefense && (event.kind === "attack" || event.kind === "rangedAttack") &&
      event.targetId === diceDefense.source.id && event.actorId === diceDefense.targetId)
    {
      if (event.kind === "rangedAttack" && !event.hit)
        observe(diceDefense, index, "limited", "dice-defense-miss");
      else if (diceDefense.maneuver.warrior === "sixthSense")
      {
        const die = event.assassinDice?.sixthSense;
        if (die?.face !== undefined) observe(diceDefense, index, "cost", "sixth-sense-raised-die");
        observe(diceDefense, index, die && die.extraRemoved > 0 ? "effect" : "limited", "sixth-sense-removal");
      }
      else if (diceDefense.maneuver.warrior === "strikeDeflection")
        observe(diceDefense, index, event.deflectedWeapon ? "effect" : "limited", "deflection-weapon");
      else
      {
        if (event.antiZeal?.dice) observe(diceDefense, index, "capacity", "anti-zeal-capacity");
        observe(diceDefense, index, event.antiZeal?.used ? "effect" : "limited", "anti-zeal-reduction");
      }
      diceDefense = undefined;
    }
    if (antiCleave && (event.kind === "attack" || event.kind === "rangedAttack" || event.kind === "spellCast" || event.kind === "damage")
      && event.targetId === antiCleave.source.id
      && (event.kind === "damage" ? event.sourceId : event.actorId) === antiCleave.targetId)
    {
      if (event.antiCleave?.maneuverId === antiCleave.maneuver.id)
        observe(antiCleave, index, event.antiCleave.reduction ? "effect" : "limited", "anti-cleave-reduction");
      else if ("hit" in event && !event.hit)
        observe(antiCleave, index, "limited", "anti-cleave-missed");
      antiCleave = undefined;
    }
    switch (event.kind)
    {
      case "roundStart":
        round = event.round;
        temporaryBarriers.clear();
        for (const [actorId, window] of relentless)
        {
          window.spans = window.spans.filter(span => span.untilRound > round);
          if (!window.spans.length) relentless.delete(actorId);
        }
        flush(index, "no-resolved-attack", true);
        return;
      case "combatStart":
        for (const { id, maxHp } of event.combatants) hp.set(id, maxHp);
        temporaryBarriers.clear();
        flush(index, "no-resolved-attack", true);
        return;
      case "turnEnd":
      {
        const frame = perfectionWindows.get(event.actorId);
        if (frame && event.perfectionRemaining === 0)
        {
          observe(frame, index, "effect", "perfection-expired");
          perfectionWindows.delete(event.actorId);
        }
        flush(index, "no-resolved-attack", true);
        return;
      }
      case "turnStart":
      case "combatEnd":
        flush(index, "no-resolved-attack", true);
        return;
      case "pass":
        if (event.reason === "attackForbidden" && primary?.source.id === event.actorId)
        {
          if (queuedAddition?.frame.source.id === event.actorId)
            observe(queuedAddition.frame, index, "interrupted", "attack-forbidden");
          for (const frame of pending.values())
            if (!frame.resolutionSeen && frame.maneuver.warrior !== "tailTuck")
            {
              observe(frame, index, "interrupted", "attack-forbidden");
              frame.resolutionSeen = true;
            }
        }
        flush(index, "no-resolved-attack");
        return;
      case "decision":
      {
        const maneuver = unavailableStep(event, participants.get(event.actorId));
        if (maneuver) record(event.actorId, maneuver.id, { eventIndex: index, kind: "limited", detail: "scripted-unavailable" });
        // A reaction choice begins its own short effect window. An attack
        // choice ends the prior maneuver's immediate effects.
        reaction = undefined;
        reactingToManeuver = event.phase === "reaction" && event.threat?.source === "maneuver";
        if (event.phase === "attack" || event.phase === "beforeAttack" || event.phase === "beforeMelee" || event.phase === "reroll")
          primary = undefined;
        return;
      }
      case "maneuver":
      case "reaction":
      {
        const source = participants.get(event.actorId);
        const maneuver = one((source?.maneuvers ?? []).filter(m => m.id === event.maneuverId));
        if (event.kind === "reaction")
        {
          reaction = undefined;
          lastReactionIndex = index;
        }
        else
        {
          primary = undefined;
          reaction = undefined;
        }
        if (!source || !maneuver || maneuver.name !== event.maneuverName) return;
        const frame: Frame = { source, targetId: event.targetId, maneuver, index, effects: flattenEffects(maneuver.effects) };
        if (event.kind === "maneuver")
        {
          primary = frame;
          observe(frame, index, "declared", event.kind);
          if (maneuver.warrior) pending.set(maneuver.warrior, frame);
          if (maneuver.warrior === "perfection" && event.perfection)
          {
            frame.resolutionSeen = true;
            perfectionWindows.set(event.actorId, frame);
            observe(frame, index, "effect", "perfection-entered");
          }
          if (event.reductionChange)
            observe(frame, index, event.reductionChange > 0 ? "capacity" : "cost", "declaration-reduction");
          if (event.tailBlock !== undefined)
            observe(frame, index, event.tailBlock > 0 ? "capacity" : "limited", "tail-block-capacity");
          if (maneuver.warrior === "wingSpread" && event.wingSpread)
          {
            const { resistance, initiativeDelta } = event.wingSpread;
            if (resistance > 0) observe(frame, index, "capacity", "wing-spread-resistance");
            if (initiativeDelta < 0) observe(frame, index, "cost", "wing-spread-initiative");
            frame.resolutionSeen = true;
          }
        }
        else
        {
          reaction = frame;
          if (maneuver.warrior === "antiZeal" || maneuver.warrior === "sixthSense") diceDefense = frame;
          if (maneuver.warrior === "antiCleave") antiCleave = frame;
          observe(frame, index, "reactive", event.kind);
          const receipts = {
            "duel-dodge-capacity": event.dodgeGrant,
            "elusiveness-dodge-capacity": event.elusiveness?.dodge,
            "power-reduction-capacity": event.powerReduction,
            "awareness-immunity": event.awareness ? 1 : undefined,
            "glove-guard-capacity": event.gloveGuard?.reduction,
            "cunning-reduction-capacity": event.cunningReduction,
            "boxer-parry-capacity": event.boxerParry,
            "cover-block-capacity": event.coverBlock,
            "secret-parry-capacity": event.secretParry,
            "guard-parry-capacity": event.guardParry,
          };
          for (const [detail, amount] of Object.entries(receipts))
            if (amount !== undefined) observe(frame, index, amount > 0 ? "capacity" : "limited", detail);
          if (event.steelCost !== undefined)
            observe(frame, index, event.steelCost > 0 ? "cost" : "limited", "steel-protection-cost");
          if (maneuver.warrior === "vampireBarrier" && event.vampireBarrier)
          {
            const { gained, remaining } = event.vampireBarrier;
            if (gained > 0) observe(frame, index, "capacity", "vampire-barrier-capacity");
            grantTemporaryBarrier(frame, gained, remaining);
          }
          if (maneuver.warrior === "devilAegis" && event.devilAegis)
          {
            if (event.devilAegis.immunity > 0) observe(frame, index, "capacity", "devil-aegis-immunity");
            if (event.devilAegis.costEssence > 0) observe(frame, index, "cost", "devil-aegis-essence");
          }
          trackGuard(frame, "guard", event.guardParry);
          trackGuard(frame, "boxerGuard", event.boxerParry);
        }
        if (maneuver.warrior === "flash" && event.flash)
        {
          frame.resolutionSeen = true;
          observe(frame, index, event.flash.some(rank => rank.to > rank.from) ? "effect" : "limited", "flash-rank");
        }
        return;
      }
      case "adrenaline":
      {
        if (event.change === "applied")
        {
          const frame = pending.get("adrenaline");
          if (frame?.source.id === event.targetId && frame.maneuver.id === event.maneuverId)
          {
            frame.resolutionSeen = true;
            adrenalineWindows.set(event.targetId, frame);
            observe(frame, index, "effect", "adrenaline-applied");
          }
        }
        else
        {
          const frame = adrenalineWindows.get(event.targetId);
          if (frame?.maneuver.id === event.maneuverId)
            observe(frame, index, "effect", "adrenaline-expired");
          adrenalineWindows.delete(event.targetId);
        }
        return;
      }
      case "attack":
      case "rangedAttack":
      {
        const { actorId, targetId } = event;
        function report(warrior: Warrior, kind: AbilityObservationKind = "effect", detail: string = warrior): Frame | undefined
        {
          const frame = pending.get(warrior);
          if (!frame || frame.source.id !== actorId || frame.targetId !== targetId) return;
          frame.resolutionSeen = true;
          observe(frame, index, kind, detail);
          return frame;
        }
        observeAssassinDice(event, report);
        if (interrupted === undefined && !event.assassinDice?.weakPoint)
        {
          if (event.kind === "rangedAttack" && !event.hit)
            report("weakPoint", "failed", "weak-point-missed");
          else if ((event.kind === "attack" ? event.immunityDice : event.immunityRemoved) === 0)
            report("weakPoint", "limited", "weak-point-no-removed-dice");
        }
        const dice = event.warriorDice;
        if (dice?.echo) report("echo", dice.echo.kept !== dice.echo.faces[0] ? "effect" : "limited");
        if (dice?.zeal) report("zeal", dice.zeal.bonus > 0 ? "effect" : "limited");
        if (dice?.preciseStrike)
          report("preciseStrike", dice.preciseStrike.rerolls.some(roll => roll.kept !== roll.before) ? "effect" : "limited");
        if (dice?.instinctiveAttack) report("instinctiveAttack");
        if (dice?.sureBlow)
          report("sureBlow", dice.sureBlow.kept !== dice.sureBlow.face || dice.sureBlow.criticalSuppressed ? "effect" : "limited");
        if (event.revenge !== undefined) report("revenge", event.revenge > 0 ? "effect" : "limited");
        if (event.rend) report("rend", event.rend.bonus ? "effect" : "limited", "rend-bonus");
        if (event.devilPunishment)
          report("devilPunishment", event.devilPunishment.roll !== undefined ? "effect" : "limited",
            event.devilPunishment.roll !== undefined ? "devil-punishment-die" : "devil-punishment-immunity");
        if (event.impale) report("impale", event.impale.extraHpLoss ? "effect" : "limited", "impale-health-loss");
        if (event.kind === "rangedAttack" && !event.hit)
        {
          report("devilPunishment", "failed", "shot-missed");
          report("impale", "failed", "shot-missed");
          report("dissonanceShot", "failed", "dissonance-missed");
        }
        if (event.kind === "rangedAttack" && event.hit && event.dissonance)
          report("dissonanceShot", event.dissonance.failed ? "effect" : "failed", "dissonance-test");
        const hit = event.kind === "attack" || event.hit;
        if (event.kind === "attack" && event.chessSwap)
          report("chessSwap", "effect", "chess-swap-dice");
        if (event.gatherStrength)
        {
          const declaration = pending.get("gatherStrength");
          if (declaration?.source.id === actorId && declaration.maneuver.id === event.gatherStrength.maneuverId)
          {
            declaration.resolutionSeen = true;
            strengthWindows.set(actorId, declaration);
            observe(declaration, index, "active", "gather-strength-active");
          }
          const frame = strengthWindows.get(actorId);
          if (frame && frame.maneuver.id === event.gatherStrength.maneuverId)
          {
            if (!hit) observe(frame, index, "failed", "shot-missed");
            else if (event.raw <= 0) observe(frame, index, "limited", "gather-strength-clamped");
            else observe(frame, index, "effect", "gather-strength-hit");
          }
        }
        const breath = pending.get("foulBreath");
        if (breath?.source.id === actorId && breath.targetId === targetId)
        {
          if (interrupted !== undefined || event.staggered)
            observe(breath, interrupted ?? index, "interrupted", "bestiary-save-interrupted");
          else if (!hit)
            observe(breath, index, "failed", "shot-missed");
          else
          {
            if (lethalDamage.get(index) === targetId) observe(breath, index, "limited", "bestiary-save-eliminated");
            else foulBreathSave = breath;
          }
          breath.resolutionSeen = true;
        }
        for (const warrior of ["ferocity", "ambush"] as const)
        {
          const frame = pending.get(warrior);
          const testIndex = frame?.pendingHit;
          if (frame?.source.id !== actorId || frame.targetId !== targetId || testIndex === undefined) continue;
          const applied = hit && event.raw > 0;
          frame.resolutionSeen = true;
          observe(frame, index, applied ? "effect" : "limited", applied ? "contest-hit" : hit ? "contest-clamped" : "contest-missed", testIndex);
        }
        if (hit && event.snakeMove && (event.snakeMove.criticalPowerBonus > 0 || event.snakeMove.criticalRangeBonus > 0))
          report("snakeMove", "effect", "snake-move-critical");
        consumeGuard(actorId, "guard", event.guardPenalty, index, hit);
        consumeGuard(actorId, "boxerGuard", event.boxerPenalty, index, hit);
        if (event.kind === "attack")
        {
          for (const [warrior, frame] of pending)
          {
            const testIndex = frame.pendingHit;
            if (!isDuelContest(warrior) || frame.source.id !== actorId || frame.targetId !== targetId || testIndex === undefined)
              continue;
            frame.resolutionSeen = true;
            if (event.contestDie && (event.contestDie.roll === undefined || event.contestDie.roll + event.contestDie.bonus === 0))
            {
              observe(frame, index, "limited", event.contestDie.roll === undefined ? "duel-contest-immunity" : "duel-contest-zero", testIndex);
              continue;
            }
            const barrierLoss = event.defense?.barrierLoss ?? 0;
            const wound = event.dealt > barrierLoss;
            observe(frame, index, wound ? "effect" : "limited",
              wound ? "duel-contest-hit" : barrierLoss > 0 ? "duel-contest-barrier" : "duel-contest-mitigated", testIndex);
          }
          if (event.attributeHit) report(event.attributeHit.kind, event.attributeHit.damage ? "effect" : "limited");
          if (event.meleeManeuver)
            report(event.meleeManeuver.kind, event.immunityDice || event.staggered ? "limited" : "effect");
          if (event.cleaveBonus !== undefined) report("cleave", event.cleaveBonus !== 0 ? "effect" : "limited");
          if (event.knightWeapon !== undefined)
            report("knightlyMove", event.immunityDice === 0 && !event.staggered ? "effect" : "limited");
          if (event.piercingBonus !== undefined && event.piercingBonus !== 0) report("piercingStrike");
          if (event.shieldBonus !== undefined && event.shieldBonus !== 0) shieldSave = report("shieldAttack");
          for (const warrior of ["feint", "trickKick", "heavyBlow", "shatter"] as const)
          {
            const frame = pending.get(warrior);
            const testIndex = frame?.pendingHit;
            if (frame && testIndex !== undefined && frame.source.id === actorId && frame.targetId === targetId &&
              interrupted === undefined && (lastReactionIndex === undefined || lastReactionIndex < testIndex) &&
              !event.staggered && selectDefaultOffense(frame.source))
            {
              frame.resolutionSeen = true;
              observe(frame, index, event.raw > 0 ? "effect" : "limited",
                event.raw > 0 ? "contest-hit" : "contest-clamped", testIndex);
            }
          }
          const ongoing = relentless.get(actorId);
          const span = ongoing?.targetId === targetId ? ongoing.spans[0] : undefined;
          if (event.relentlessBonus && span?.frame && span.untilRound > round)
            observe(span.frame, index, event.raw > 0 ? "effect" : "limited", "relentless-hit", span.contestIndex);
          const addition = queuedAddition?.frame;
          if (queuedRolls === 1 && addition && event.claws && addition.source.id === actorId && addition.targetId === targetId &&
            addition.effects.some(usesClaws))
          {
            observe(addition, index, event.claws.own + event.claws.opponent > 0 ? "effect" : "limited", "claws-profile-dice");
            addition.resolutionSeen = true;
          }
          // A single, plain melee addition is used by the next matching hit
          // when there is no intervening reaction, stagger or removed die.
          // The roll's share of final HP loss is not present in the receipt.
          if (queuedRolls === 1 && addition && addition.source.id === event.actorId && addition.targetId === event.targetId &&
            !addition.resolutionSeen && lastReactionIndex === undefined && !event.staggered && event.immunityDice === 0 && selectDefaultOffense(addition.source))
          {
            observe(addition, index, "effect", "melee-addition", queuedAddition!.index);
            addition.resolutionSeen = true;
          }
        }
        if (event.kind === "rangedAttack" && event.shotTest)
        {
          const shot = event.warriorShot;
          const advanced = shot?.advanced;
          if (advanced)
          {
            const resolved = advanced.phantomDie?.face !== undefined || !!advanced.placedWeapon;
            const detail = !event.hit ? "shot-missed" : advanced.placedWeapon ? "shot-placed-weapon" : resolved ? "shot-phantom-die"
              : event.shotTest.maneuver === "masterShot" ? "shot-no-full-margin"
              : advanced.margin < SENSIBLE_SHOT_MARGIN ? "shot-insufficient-margin" : "shot-no-surviving-weapon";
            report(event.shotTest.maneuver, !event.hit ? "failed" : resolved ? "effect" : "limited", detail);
          }
          else
          {
            const resolved = !shot || shot.maneuver === "preciseShot" || shot.maneuver === "excellentShot" ||
              shot.maneuver === "scatterShot" || shot.damageBonus || shot.weaponGradeBonus ||
              shot.criticalPowerBonus || shot.criticalRangeBonus;
            report(event.shotTest.maneuver, !event.hit ? "failed" : resolved ? "effect" : "limited",
              !event.hit ? "shot-missed" : resolved ? "shot-test" : "shot-no-adjustment");
          }
        }
        flush(index, "no-effect-receipt");
        return;
      }
      case "spellCast":
        if (interrupted !== undefined) flush(index, "no-effect-receipt");
        else
        {
          // A separate spell closes the reaction window. Physical maneuver
          // markers remain pending until an eligible hit or the turn boundary.
          closeAction();
          queuedRolls = event.retainedMeleeRolls ?? 0;
          if (!queuedRolls || queuedAddition?.frame.source.id !== event.actorId || queuedAddition.frame.targetId !== event.targetId)
            queuedAddition = undefined;
        }
        return;
    }

    if (event.kind === "contestedTest" && !event.modeSource && event.bestiaryContest)
    {
      const { kind, maneuverId, damage } = event.bestiaryContest;
      const frame = pending.get(kind);
      if (frame?.source.id === event.sourceId && frame.targetId === event.targetId && frame.maneuver.id === maneuverId)
      {
        observe(frame, index, !event.win ? "failed" : damage ? "active" : "limited", damage || !event.win ? "bestiary-contest" : "contest-zero");
        frame.pendingHit = damage ? index : undefined;
        frame.resolutionSeen = !damage;
      }
      return;
    }
    if (event.kind === "contestedTest" && !event.modeSource)
    {
      const warrior = event.warriorContest?.kind ?? (event.shieldAttack ? "shieldAttack" : event.piercing ? "piercingStrike" : undefined);
      if (warrior === "falseFeint")
      {
        if (reaction?.maneuver.warrior === warrior && reaction.source.id === event.sourceId && reaction.targetId === event.targetId)
          tricks.contest(reaction, event, index);
        return;
      }
      if (warrior === "strikeDeflection")
      {
        if (reaction?.maneuver.warrior === warrior && reaction.source.id === event.sourceId && reaction.targetId === event.targetId)
        {
          if (event.win) diceDefense = reaction;
          observe(reaction, index, event.win ? "active" : "failed", "deflection-contest");
          reaction.resolutionSeen = true;
        }
        return;
      }
      const declaration = warrior && pending.get(warrior);
      const frame = declaration && declaration.source.id === event.sourceId && declaration.targetId === event.targetId
        ? declaration : undefined;
      const duration = event.warriorContest?.duration ?? 0;
      if (frame && isPhysicalTrickContest(warrior))
      {
        tricks.contest(frame, event, index);
        return;
      }
      if (frame && event.warriorContest && isDuelContest(warrior))
      {
        const { damage, phantomGrade, damageType } = event.warriorContest;
        const applied = event.win && (damage !== 0 || !!phantomGrade || !!damageType || warrior === "lowKick");
        observe(frame, index, applied ? "active" : event.win ? "limited" : "failed",
          event.win && !applied ? "duel-contest-zero" : "duel-contest");
        frame.pendingHit = applied ? index : undefined;
        frame.resolutionSeen = !applied;
        return;
      }
      if (warrior === "relentlessBlows" && event.win && duration > 0)
      {
        const previous = relentless.get(event.sourceId);
        const spans = previous?.targetId === event.targetId ? previous.spans : [];
        const untilRound = round + duration;
        const previousEnd = spans.at(-1)?.untilRound ?? round;
        const extended = untilRound > previousEnd;
        // An equal-duration win leaves the prior source in place. A refresh
        // earns coverage only for the rounds beyond what was already active.
        if (extended) spans.push({ frame, contestIndex: index, untilRound });
        relentless.set(event.sourceId, { targetId: event.targetId, spans });
        if (frame) observe(frame, index, "active", extended ? "relentless-duration" : "relentless-kept");
      }
      else if (frame)
        observe(frame, index, event.win ? "active" : "failed", "warrior-contest");
      if (frame)
      {
        const queuesHit = (warrior === "feint" || warrior === "trickKick" || warrior === "heavyBlow" || warrior === "shatter") && event.win && (event.warriorContest?.damage ?? 0) > 0;
        frame.pendingHit = queuesHit ? index : undefined;
        frame.resolutionSeen = !queuesHit;
      }
    }
    if (event.kind === "saveTest" && event.shieldAttack && shieldSave?.source.id === event.sourceId &&
      shieldSave?.targetId === event.targetId)
    {
      if (shieldSave) observe(shieldSave, index, event.failed ? "effect" : "failed", "shield-knockdown");
      shieldSave = undefined;
    }
    if (event.kind === "saveTest" && event.bestiarySave)
    {
      const { marker, maneuverId } = event.bestiarySave;
      const frame = marker === "foulBreath" ? foulBreathSave
        : reaction?.source.id === event.sourceId ? reaction : pending.get("bansheeCry");
      if (frame && frame.source.id === event.sourceId && frame.targetId === event.targetId && frame.maneuver.id === maneuverId)
      {
        observe(frame, index, event.failed ? "active" : "failed", "bestiary-save");
        frame.resolutionSeen = true;
        bestiarySaveDamage = event.failed ? frame : undefined;
      }
      if (marker === "foulBreath") foulBreathSave = undefined;
      return;
    }

    if (event.kind === "buff" && event.profileId.startsWith("roll:")) queuedRolls++;

    // Mode events and later status ticks have separate provenance.
    if (event.modeSource) return;
    if (reaction && "sourceId" in event && event.sourceId === reaction.source.id &&
      (disablesActor(event, reaction.targetId) || lethalDamage.get(index) === reaction.targetId))
    {
      interrupted = index;
      if (reactingToManeuver && primary?.source.id === reaction.targetId &&
        (primary.maneuver.warrior === "bansheeCry" || primary.effects.some(effect => effect.type === "damage")))
      {
        observe(primary, index, "interrupted", "reaction-interruption");
        if (primary.maneuver.warrior === "bansheeCry") primary.resolutionSeen = true;
      }
    }
    if (event.kind === "damage" && event.bestiarySave)
    {
      const frame = bestiarySaveDamage;
      if (frame && frame.source.id === event.sourceId && frame.targetId === event.targetId &&
        frame.maneuver.id === event.bestiarySave.maneuverId)
      {
        const absorbed = event.amount <= (event.defense?.barrierLoss ?? 0);
        observe(frame, index, absorbed ? "limited" : "effect", absorbed ? "bestiary-save-barrier" : "bestiary-save-damage");
      }
      bestiarySaveDamage = undefined;
      return;
    }
    if (reaction && "sourceId" in event && event.sourceId !== undefined && event.sourceId !== reaction.source.id)
      reaction = undefined;

    const frames = [primary, reaction].filter((frame): frame is Frame => !!frame);
    if (frames.length > 1 && (!("sourceId" in event) || event.sourceId === undefined)) return;
    const matches = frames.flatMap(frame => {
      const outcome = authoredOutcome(event, frame, previousHp);
      return outcome ? [{ frame, outcome }] : [];
    });
    const match = one(matches);
    if (match)
      observe(match.frame, index, ...match.outcome);
    if (event.kind === "buff" && event.profileId.startsWith("roll:"))
    {
      if (match?.frame === primary && primary && event.profileId === "roll:meleeDamage")
      {
        const plain = one(primary.maneuver.effects);
        if (plain?.type === "roll" && plain.modifier === "meleeDamage" &&
          (usesClaws(plain) || (plain.bonus ?? 0) > 0 || (plain.grade ?? 0) > 0))
          queuedAddition = { frame: primary, index };
      }
    }
  };
}
