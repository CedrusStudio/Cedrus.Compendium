import { describe, expect, it } from "vitest";
import type { Effect } from "../../effects/Effect";
import { isActionForbidden } from "../actionEconomy";
import { basicAttackPolicy, type ActionPolicy } from "../ai/policy";
import { applyEffects, type EffectContext } from "../applyEffect";
import type { CombatEvent } from "../CombatLog";
import { createRuntime } from "../CombatState";
import { modeDefenseTrace } from "../defenseTrace";
import { modeDamageContributions } from "../modeProvenance";
import type { SnapshotMode } from "../CombatantSnapshot";
import { leaveAllStances, leaveSecondaryStance, queueModeRank, syncStanceSuspension } from "../modeLifecycle";
import { applyModeEffects, beginRoundModes, enterSecondaryStance, flashStances, turnModeEffects } from "../roundModes";
import { makeSnapshot } from "./engineFixtures";

const stat = (physicalDamage: number, duration = 1): Effect =>
  ({ type: "stat", mode: "self", duration, physicalDamage });

const forbidAttack: Effect = { type: "forbidAction", action: "attack", duration: 0 };
const primary: SnapshotMode = { name: "Primary", baseGrade: 1, variantsByGrade: { 1: [stat(1), forbidAttack] } };
const secondary: SnapshotMode = {
  name: "Secondary", tags: ["defensive"], baseGrade: 1, variantsByGrade: { 1: [stat(3), forbidAttack, stat(9, 3)] },
};

function fixture(stance = primary, perfectionStance = secondary)
{
  const actor = createRuntime({ ...makeSnapshot("A"), stance, perfectionStance });
  const opponent = createRuntime(makeSnapshot("B"));
  const events: CombatEvent[] = [];
  const ctx: EffectContext = { random: () => 0.5, log: { push: event => { events.push(event); } } };
  const open = (round: number, policy = basicAttackPolicy) => beginRoundModes(actor, opponent,
    new Map([["A", policy], ["B", basicAttackPolicy]]), ctx, round);
  const buffs = () => actor.activeBuffs.map(buff => [buff.modeSource?.name, buff.profile.offense.damageBonus.bonus]);
  return { actor, opponent, events, ctx, open, buffs };
}

describe("multiple active stances", () =>
{
  it("adds only secondary passives immediately and removes only those passives on exit", () =>
  {
    const { actor, opponent, ctx, open, buffs } = fixture();
    open(1);

    expect(enterSecondaryStance(actor, opponent, secondary, ctx)).toBe(true);
    expect(buffs()).toEqual([["Primary", 1], ["Secondary", 3]]);
    expect(actor.forbiddenActions.map(ban => ban.modeSource?.name)).toEqual(["Primary", "Secondary"]);

    applyModeEffects(turnModeEffects(actor.secondaryStance), "stance", actor, opponent, ctx, false, actor.secondaryStance);
    leaveSecondaryStance(actor, ctx.log, "end");
    expect(buffs()).toEqual([["Primary", 1], ["Secondary", 9]]);
    expect(actor.forbiddenActions.map(ban => ban.modeSource?.name)).toEqual(["Primary"]);
  });

  it("attributes combined attack and defense profiles to each stance by name", () =>
  {
    const guard = (name: string, physicalDamage: number, resistance: number): SnapshotMode =>
      ({ name, baseGrade: 1, variantsByGrade: { 1: [{ type: "stat", mode: "self", duration: 1, physicalDamage, resistance }] } });
    const extra = guard("Secondary", 3, 5);
    const { actor, opponent, ctx, open } = fixture(guard("Primary", 1, 2), extra);
    open(1);
    expect(enterSecondaryStance(actor, opponent, extra, ctx)).toBe(true);

    expect(modeDamageContributions(actor, "melee")).toMatchObject([
      { source: { slot: "stance", name: "Primary" }, values: { damage: 1 } },
      { source: { slot: "stance", name: "Secondary" }, values: { damage: 3 } },
    ]);
    expect(modeDamageContributions(actor, "rangedMagic")).toBeUndefined();
    expect(modeDefenseTrace(actor)).toMatchObject({ resistance: 7, contributions: [
      { source: { slot: "stance", name: "Primary" }, values: { resistance: 2 } },
      { source: { slot: "stance", name: "Secondary" }, values: { resistance: 5 } },
    ] });
  });

  it("suspends both sets of restrictions and only evicts the stance forbidden by a state", () =>
  {
    const { actor, opponent, ctx, open, events } = fixture();
    open(1);
    expect(enterSecondaryStance(actor, opponent, secondary, ctx)).toBe(true);
    actor.statuses.push({ status: "stagger", remaining: 1, stacks: 1 });
    syncStanceSuspension(actor, ctx.log);
    expect(isActionForbidden(actor, "attack")).toBe(false);
    expect(events.filter(event => event.kind === "modeLifecycle" && event.change === "suppressed")).toHaveLength(2);
    actor.statuses = [];

    applyEffects([{ type: "forbidTag", tag: "defensive", scope: "stances", duration: 1 }], actor, opponent,
      { ...ctx, modeSource: { slot: "state", name: "State", grade: 1 } });
    expect(actor.secondaryStance).toBeUndefined();
    expect(actor.activeStance?.mode).toBe(primary);
    expect(isActionForbidden(actor, "attack")).toBe(true);
  });

  it("stacks a flash with accumulation and refreshes each stance without applying the turn effects", () =>
  {
    const ranks = (name: string, value: number): SnapshotMode => ({
      name, baseGrade: 1, variantsByGrade: { 1: [stat(value)], 2: [stat(value + 1)],
        3: [stat(value + 2), stat(9, 3)] },
    });
    const extra = ranks("Secondary", 4);
    const { actor, opponent, ctx, open, buffs } = fixture(ranks("Primary", 1), extra);
    open(1);
    queueModeRank(actor, { type: "stanceRank", delta: 1, duration: 2 });
    expect(enterSecondaryStance(actor, opponent, extra, ctx)).toBe(true);
    open(2);
    expect(buffs()).toEqual([["Primary", 2], ["Secondary", 5]]);

    actor.defenseSpent.parry = 2;
    flashStances(actor, opponent, ctx);
    expect(actor.defenseSpent.parry).toBe(2);
    expect(buffs()).toEqual([["Primary", 3], ["Secondary", 6]]);
    open(3);
    expect(buffs()).toEqual([["Primary", 2], ["Secondary", 5]]);
    open(4);
    expect(buffs()).toEqual([["Primary", 1], ["Secondary", 4]]);
  });

  it.each(["flash", "accumulation"])("exits only the stance excluded by the new rank from %s", source =>
  {
    const mode: SnapshotMode = { ...primary, variantsByGrade: { 1: [stat(1)],
      2: [stat(2), { type: "forbidTag", scope: "stances", tag: "defensive", duration: 0 }] } };
    const { actor, opponent, open, ctx, buffs } = fixture(mode);
    open(1);
    expect(enterSecondaryStance(actor, opponent, secondary, ctx)).toBe(true);
    if (source === "flash") flashStances(actor, opponent, ctx);
    else
    {
      queueModeRank(actor, { type: "stanceRank", delta: 1, duration: 2 });
      open(2);
    }
    expect(actor.secondaryStance).toBeUndefined();
    expect(buffs()).toEqual([["Primary", 2]]);
    expect(isActionForbidden(actor, "attack")).toBe(false);
  });

  it("preserves existing passive rolls when a stance is already at its maximum rank", () =>
  {
    const { actor, opponent, ctx, open, events } = fixture();
    open(1);
    const passive = actor.activeBuffs[0];
    const before = events.length;

    flashStances(actor, opponent, ctx);

    expect(actor.activeBuffs[0]).toBe(passive);
    expect(events).toHaveLength(before);
  });

  it("declares distinct stances and presents the existing secondary stance to the policy", () =>
  {
    const { actor, opponent, ctx, open } = fixture();
    open(1);
    expect(enterSecondaryStance(actor, opponent, secondary, ctx)).toBe(true);
    actor.perfection = { maneuverId: "perfection", ownTurns: 3 };
    const first = { ...primary, name: "New primary" };
    const second = { ...primary, name: "New secondary" };
    actor.snapshot.stanceOptions = [first, second];
    const calls: string[] = [];
    const policy: ActionPolicy = {
      name: "First available change",
      chooseAction(self, _opponent, options) {
        calls.push(self.activeStance?.mode.name ?? "");
        return options.find(action => action.kind === "stanceChange") ?? { kind: "pass" };
      },
    };

    open(2, policy);
    expect(calls).toEqual(["Primary", "Secondary"]);
    expect(actor.activeStance?.mode).toBe(first);
    expect(actor.secondaryStance?.mode).toBe(second);
  });

  it.each([false, true])("uses only the incoming primary's restrictions for the second choice (locked %s)", locked =>
  {
    const oldBan: Effect = { type: "forbidTag", tag: "third", scope: "stances", duration: 0 };
    const { actor, opponent, open, ctx } = fixture({ ...primary, variantsByGrade: { 1: [oldBan] } });
    open(1);
    expect(enterSecondaryStance(actor, opponent, secondary, ctx)).toBe(true);
    actor.perfection = { maneuverId: "perfection", ownTurns: 3 };
    const lock: Effect = { type: "forbidAction", action: "stanceChange", duration: 0 };
    const first = { ...primary, name: "First", variantsByGrade: { 1: [locked ? lock : stat(2)] } };
    const third = { ...secondary, name: "Third", tags: ["third"] };
    actor.snapshot.stanceOptions = [first, third];
    open(2, { name: "first legal", chooseAction: (_actor, _opponent, options) =>
      options.find(action => action.kind === "stanceChange") ?? { kind: "pass" } });

    expect(actor.activeStance?.mode).toBe(first);
    expect(actor.secondaryStance?.mode).toBe(locked ? secondary : third);
    expect(actor.forbiddenTags).toHaveLength(0);
    expect(isActionForbidden(actor, "stanceChange")).toBe(locked);
  });

  it("filters a second replacement against the new primary at its accumulated rank", () =>
  {
    const { actor, opponent, open, ctx } = fixture();
    open(1);
    expect(enterSecondaryStance(actor, opponent, secondary, ctx)).toBe(true);
    actor.perfection = { maneuverId: "perfection", ownTurns: 3 };
    queueModeRank(actor, { type: "stanceRank", delta: 1, duration: 2 });
    const first: SnapshotMode = { name: "First", baseGrade: 1, variantsByGrade: { 1: [stat(1)],
      2: [stat(2), { type: "forbidTag", scope: "stances", tag: "other", duration: 0 }] } };
    const excluded = { ...secondary, name: "Excluded", tags: ["other"] };
    const allowed = { ...secondary, name: "Legal" };
    actor.snapshot.stanceOptions = [first, excluded, allowed];
    open(2, { name: "first legal", chooseAction: (_actor, _opponent, options) =>
      options.find(action => action.kind === "stanceChange") ?? { kind: "pass" } });
    expect(actor.activeStance?.mode).toBe(first);
    expect(actor.secondaryStance?.mode).toBe(allowed);
  });

  it("restores fixed choices only after the lock and keeps a pending reentry through repeated drops", () =>
  {
    const { actor, opponent, ctx, open } = fixture();
    open(1);
    actor.perfection = { maneuverId: "perfection", ownTurns: 3 };
    expect(enterSecondaryStance(actor, opponent, secondary, ctx)).toBe(true);
    leaveAllStances(actor, ctx.log, "dissonance", true);
    leaveAllStances(actor, ctx.log, "dissonance again", true);
    actor.stanceLock = true;
    open(2);
    expect(actor.activeStance).toBeUndefined();
    expect(actor.secondaryStance).toBeUndefined();

    actor.stanceLock = false;
    open(3);
    expect(actor.activeStance?.mode).toBe(primary);
    expect(actor.secondaryStance?.mode).toBe(secondary);
  });

  it("restores only the primary when perfection expires while stances are locked", () =>
  {
    const { actor, opponent, ctx, open } = fixture();
    open(1);
    actor.perfection = { maneuverId: "perfection", ownTurns: 1 };
    expect(enterSecondaryStance(actor, opponent, secondary, ctx)).toBe(true);
    leaveAllStances(actor, ctx.log, "dissonance", true);
    actor.stanceLock = true;
    open(2);

    leaveSecondaryStance(actor, ctx.log, "perfection expired");
    delete actor.perfection;
    delete actor.stanceLock;
    open(3);
    expect(actor.activeStance?.mode).toBe(primary);
    expect(actor.secondaryStance).toBeUndefined();
    expect(actor.stanceReentry).toBeUndefined();
  });
});
