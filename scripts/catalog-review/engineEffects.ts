import { isDeepStrictEqual } from "node:util";
import { canUseCombatAction } from "@/domain/characters/combat/CombatActions";
import type { Effect, StatBuffEffect } from "@/domain/combat-lab/effects/Effect";
import { groupModeFamilies } from "@/domain/combat-lab/effects/ModeDefinition";
import { availableStanceChanges, isActionForbidden, isTagForbidden } from "@/domain/combat-lab/engine/actionEconomy";
import type { ActionPolicy } from "@/domain/combat-lab/engine/ai/policy";
import { applyEffects } from "@/domain/combat-lab/engine/applyEffect";
import { effectiveDefense, effectiveOffense, effectiveSkills } from "@/domain/combat-lab/engine/buffs";
import { CombatLogBuilder } from "@/domain/combat-lab/engine/CombatLog";
import { activeBuffProfiles, createRuntime, type CombatantRuntime } from "@/domain/combat-lab/engine/CombatState";
import { activeModeEffects, activeModeGrade } from "@/domain/combat-lab/engine/modeLifecycle";
import { rollMeleeDamage } from "@/domain/combat-lab/engine/rollOffense";
import { beginRoundModes, stateStanceExclusion } from "@/domain/combat-lab/engine/roundModes";
import { selectMode } from "@/domain/combat-lab/engine/selectMode";
import { duelStanceOption, modeOmission, ruleNotes } from "@/domain/combat-lab/engine/ruleCoverage";
import { makeOffense, makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import { modeWithEffectsSchema } from "@/persistence/schemas/characters/combat/modeSchema";
import type { RecordData } from "../catalog-local/drafts";

export type Check = { name: string; expected: unknown; observed: unknown; result: "PASS" | "FAIL" };

export function probe(checks: Check[], name: string, observed: unknown, expected: unknown)
{
  const match = isDeepStrictEqual(observed, expected);
  checks.push({ name, expected, observed, result: match ? "PASS" : "FAIL" });
  if (!match) throw new Error(name);
}

export const fixture = (id: string, options: Parameters<typeof makeSnapshot>[1] = {}) =>
  makeSnapshot(id, { maxHp: 500, ...options });

export const random = () => 0.999;
const hold: ActionPolicy = { name: "pass on stance changes", chooseAction: () => ({ kind: "pass" }) };

function openRound(actor: CombatantRuntime, target: CombatantRuntime, log: CombatLogBuilder, round: number)
{
  beginRoundModes(actor, target, new Map([[actor.snapshot.id, hold], [target.snapshot.id, hold]]), { log, random }, round);
}

/** Compare observable stats to the authored deltas using the active engine profiles. */
function statOutcome(checks: Check[], effect: StatBuffEffect, recipient: CombatantRuntime, scope: string)
{
  const profiles = activeBuffProfiles(recipient, "melee");
  const offense = recipient.snapshot.offenses[0]!;
  const defense = recipient.snapshot.defenses[0]!;
  const initial = recipient.snapshot.skills;
  const { attributes, characteristics } = effectiveSkills(initial, profiles);
  const resolvedDefense = effectiveDefense(defense, profiles);
  const rolledParry = 2 * (effect.parryDieGrade ?? 0);
  const rolledDodge = 2 * (effect.dodgeDieGrade ?? 0);
  const expected = {
    block: effect.block ?? 0, parry: (effect.parry ?? 0) + rolledParry, dodge: (effect.dodge ?? 0) + rolledDodge,
    resistance: effect.resistance ?? 0, immunity: effect.immunity ?? 0, bonus: effect.reductionBonus ?? 0,
    fencing: effect.fencing ?? 0, fencingTest: effect.fencingTest ?? 0, reflex: effect.reflex ?? 0,
    willpower: effect.willpower ?? 0, artifice: effect.artifice ?? 0, strength: effect.strength ?? 0,
    constitution: effect.constitution ?? 0, physicalDamage: effect.physicalDamage ?? 0, magicDamage: 0,
  };
  probe(checks, scope, {
    block: resolvedDefense.block, parry: resolvedDefense.parry, dodge: resolvedDefense.dodge,
    resistance: resolvedDefense.resistance, immunity: resolvedDefense.immunity, bonus: resolvedDefense.bonus,
    fencing: attributes.fencing.value - initial.attributes.fencing.value,
    fencingTest: attributes.fencing.testBonus - initial.attributes.fencing.testBonus,
    reflex: attributes.reflex.value - initial.attributes.reflex.value,
    willpower: attributes.willpower.value - initial.attributes.willpower.value,
    artifice: attributes.artifice.value - initial.attributes.artifice.value,
    strength: characteristics.strength.value - initial.characteristics.strength.value,
    constitution: characteristics.constitution.value - initial.characteristics.constitution.value,
    physicalDamage: effectiveOffense(offense, profiles).damageBonus.bonus - offense.damageBonus.bonus,
    magicDamage: effectiveOffense(offense, activeBuffProfiles(recipient, "rangedMagic")).damageBonus.bonus - offense.damageBonus.bonus,
  }, expected);
}

function checkStatFields(checks: Check[], effect: StatBuffEffect)
{
  const recognized = new Set([
    "type", "mode", "duration", "roundEnd", "roundsIncludingCurrent", "refreshGroup", "requiresNoShield",
    "block", "parry", "dodge", "resistance", "immunity", "reductionBonus", "parryDieGrade", "dodgeDieGrade",
    "fencing", "fencingTest", "reflex", "willpower", "artifice", "strength", "constitution", "physicalDamage",
  ]);
  probe(checks, "All stat fields have a fixture", Object.keys(effect).filter(field => !recognized.has(field)), []);
}

export function checkManeuverEffect(checks: Check[], effect: Effect)
{
  const profile = fixture("effect-source", { offense: makeOffense("no-weapon-dice", 0, 3) });
  const actor = createRuntime(profile);
  const target = createRuntime(fixture("effect-target"));
  const log = new CombatLogBuilder(1);
  switch (effect.type)
  {
    case "stat":
    {
      checkStatFields(checks, effect);
      probe(checks, "Stat effect belongs to this fixture's source/target clock", [
        !!effect.requiresNoShield, !!(effect.roundEnd || effect.roundsIncludingCurrent),
      ], [false, true]);
      applyEffects([effect], actor, target, { log, random });
      const recipient = effect.mode === "target" ? target : actor;
      statOutcome(checks, effect, recipient, "Stat deltas reach effective combat values");
      probe(checks, "Stat effect affects only its recipient", (recipient === actor ? target : actor).activeBuffs.length, 0);
      const duration = effect.roundsIncludingCurrent ? effect.duration : 1;
      probe(checks, "Stat effect uses its authored round clock and refresh group",
        recipient.activeBuffs.map(buff => [buff.remaining, !!buff.roundEnd, !!buff.roundsIncludingCurrent, buff.refreshGroup ?? null]),
        [[effect.duration, true, !!effect.roundsIncludingCurrent, effect.refreshGroup ?? null]]);
      const windows = [];
      for (let round = 2; round <= duration + 1; round++)
      {
        openRound(actor, target, log, round);
        windows.push(recipient.activeBuffs.length);
      }
      probe(checks, "Stat effect expires at the expected boundary",
        windows, [...Array.from({ length: duration - 1 }, () => 1), 0]);
      break;
    }
    case "roll":
    {
      probe(checks, "Roll effect is a typed melee damage modifier",
        [effect.modifier, effect.profileDice ?? null], ["meleeDamage", null]);
      applyEffects([effect], actor, target, { log, random });
      probe(checks, "Roll modifier is queued for the caster", [actor.rollMods, target.rollMods], [[effect], []]);
      const offense = profile.offenses[0]!;
      const baseline = rollMeleeDamage(offense, 0, random, []).total;
      const modifier = rollMeleeDamage(offense, 0, random, actor.rollMods).total;
      probe(checks, "Melee damage includes the flat bonus or extra die", modifier - baseline,
        (effect.bonus ?? 0) + 2 * (effect.grade ?? 0));
      break;
    }
    case "save":
    {
      probe(checks, "Save uses the handled Reflex target branch",
        [effect.who, effect.pool, effect.perMarginOfFailure ?? null, effect.onFail.map(branch => branch.type)],
        ["target", { pool: [{ anyOf: [{ group: "attributes", key: "reflex" }] }] }, null, ["stat"]]);
      const branch = effect.onFail[0]!;
      if (branch.type !== "stat") throw new Error("Missing stat save branch.");
      checkStatFields(checks, branch);
      for (const [label, value, fails] of [["below", effect.st - 2, true], ["ties", effect.st - 1, false],
        ["above", effect.st, false]] as const)
      {
        const saveTarget = createRuntime(fixture("save-target", { attributes: { reflex: { grade: 1, value, bonus: 0, testBonus: 0 } } }));
        const saveLog = new CombatLogBuilder(1);
        applyEffects([effect], actor, saveTarget, { log: saveLog, random: () => 0 });
        const event = saveLog.build().events.find(item => item.kind === "saveTest");
        probe(checks, "Reflex " + label + " the threshold", event && [event.targetId, event.st, event.roll, event.failed],
          [saveTarget.snapshot.id, effect.st, value + 1, fails]);
        if (fails) statOutcome(checks, branch, saveTarget, "Failed save applies its target-only debuff");
        else probe(checks, "Success or tie applies no effect", saveTarget.activeBuffs.length, 0);
        probe(checks, "Save never buffs the attacker", actor.activeBuffs.length, 0);
      }
      break;
    }
    case "stanceRank":
    {
      probe(checks, "Rank modifier changes only the stance slot", effect.target, "stance");
      const mode = { name: "Evidence rank ladder", baseGrade: 1, variantsByGrade: { 1: [], 2: [] } };
      const wearer = createRuntime({ ...actor.snapshot, stance: mode, state: mode });
      applyEffects([effect], wearer, target, { log, random });
      const event = log.build().events.find(item => item.kind === "stanceRank");
      probe(checks, "Rank change is pending until next round", [
        wearer.activeStance && activeModeGrade(wearer.activeStance),
        event && [event.delta, event.duration, event.target, event.starts],
      ], [1, [1, effect.duration, "stance", "nextRound"]]);
      const ranks = [];
      for (let round = 2; round <= effect.duration + 2; round++)
      {
        openRound(wearer, target, log, round);
        ranks.push([activeModeGrade(wearer.activeStance!), activeModeGrade(wearer.activeState!)]);
      }
      probe(checks, "Stance rank advances for exactly the stated rounds", ranks,
        [...Array.from({ length: effect.duration }, () => [2, 1]), [1, 1]]);
      break;
    }
    default:
      probe(checks, "An effect-specific engine fixture exists", effect.type, "supported fixture");
  }
}

export function checkMode(
  checks: Check[], collection: "Stance" | "State", record: RecordData, effects: Effect[], manual: boolean,
)
{
  const slot = collection === "Stance" ? "stance" : "state";
  const { simulatable, unsupportedReason, ...fields } = modeWithEffectsSchema.parse({
    ...record, structuredRequirements: record.structuredRequirements ?? undefined, replaces: record.replaces ?? undefined,
  });
  const [family] = groupModeFamilies([{
    ...fields, simulatable: simulatable ?? undefined, unsupportedReason: unsupportedReason ?? undefined,
  }], slot);
  if (!family) throw new Error("Missing mode family.");
  const mode = selectMode(slot, family, fields.grade);
  probe(checks, "Rank family and selection expose only the authored effects",
    [family.variantsByGrade[fields.grade], mode.variantsByGrade[fields.grade]], [effects, effects]);
  for (const usesShield of [false, true, undefined])
  {
    const actor = createRuntime({ ...fixture("mode-source"), [slot]: mode, usesShield });
    const target = createRuntime(fixture("mode-target"));
    const log = new CombatLogBuilder(1);
    openRound(actor, target, log, 1);
    if (manual)
    {
      probe(checks, "Manual mode has a coverage reason and no runtime effects", [
        !!modeOmission(mode), activeModeEffects(slot === "stance" ? actor.activeStance : actor.activeState),
        actor.activeBuffs.length, actor.forbiddenActions.length, actor.forbiddenTags.length,
        ruleNotes(actor.snapshot).map(note => note.support),
      ], [true, [], 0, 0, 0, ["manual"]]);
      if (slot === "stance")
      {
        const alternative = createRuntime({ ...actor.snapshot, stance: undefined, stanceOptions: [duelStanceOption(mode)] });
        probe(checks, "Manual stance cannot be selected as an alternative", availableStanceChanges(alternative), []);
      }
      return;
    }
    for (const effect of effects)
    {
      switch (effect.type)
      {
        case "stat":
          checkStatFields(checks, effect);
          probe(checks, "Mode stat is a passive self effect", [effect.mode, effect.duration, !!effect.roundEnd, !!effect.roundsIncludingCurrent],
            ["self", 0, false, false]);
          if (effect.requiresNoShield && usesShield !== false)
            probe(checks, "Shield or undeclared shield status leaves the mode stat inactive", actor.activeBuffs.length, 0);
          else statOutcome(checks, effect, actor, "Passive mode stat reaches effective combat values");
          break;
        case "forbidAction":
          probe(checks, "Mode bans the authored action for the wearer only", [
            isActionForbidden(actor, effect.action), isActionForbidden(target, effect.action), isActionForbidden(actor, "stanceChange"),
          ], [true, false, false]);
          break;
        case "forbidTag":
        {
          const scope = effect.scope;
          if (scope !== "stances" && scope !== "maneuvers") throw new Error("No fixture for this tag scope.");
          probe(checks, "Mode ban applies only to its authored tag and scope", [
            isTagForbidden(actor, [effect.tag], scope),
            isTagForbidden(actor, ["evidence-unrelated"], scope),
            isTagForbidden(actor, [effect.tag], scope === "stances" ? "maneuvers" : "stances"),
            isTagForbidden(target, [effect.tag], scope),
          ], [true, false, false, false]);
          if (scope === "stances")
          {
            const barred = { name: "evidence-stance", baseGrade: 1, variantsByGrade: { 1: [] }, tags: [effect.tag] };
            const wearer = createRuntime({ ...actor.snapshot, stance: barred });
            openRound(wearer, target, log, 1);
            probe(checks, "State removes the prohibited stance at round start",
              [stateStanceExclusion(barred, mode), wearer.activeStance !== undefined], [effect.tag, false]);
          }
          break;
        }
        default:
          probe(checks, "A mode-specific engine fixture exists", effect.type, "supported fixture");
      }
    }
    probe(checks, "Mode has not spent a combat action or buffed the opponent",
      [canUseCombatAction({ kind: "attack" }, actor.actions), target.activeBuffs.length], [true, 0]);
    if (!effects.some(effect => effect.type === "stat" && effect.requiresNoShield)) return;
  }
}
