import { describe, expect, it } from "vitest";
import { effectsAuthoringSchema } from "../../effects/effectAuthoringSchema";
import type { StatBuffEffect } from "../../effects/Effect";
import { describeEvent } from "../../replay/describeEvent";
import { applyEffects, type EffectContext } from "../applyEffect";
import { basicAttackPolicy } from "../ai/policy";
import { createRuntime } from "../CombatState";
import type { CombatEvent } from "../CombatLog";
import { beginRoundModes } from "../roundModes";
import { makeSnapshot } from "./engineFixtures";

function fixture()
{
  const actor = createRuntime(makeSnapshot("A"));
  const other = createRuntime(makeSnapshot("B"));
  const events: CombatEvent[] = [];
  const ctx: EffectContext = { random: () => 0.3, log: { push: event => events.push(event) } };
  const policies = new Map([["A", basicAttackPolicy], ["B", basicAttackPolicy]]);
  const advance = (round: number) => beginRoundModes(actor, other, policies, ctx, round);
  advance(1);
  return { actor, events, advance, use: (effect: StatBuffEffect) => applyEffects([effect], actor, other, ctx) };
}

const resistance: StatBuffEffect = {
  type: "stat", mode: "self", resistance: 3, duration: 2, roundsIncludingCurrent: true, refreshGroup: "ethereality",
};

describe("defensive bonuses with an inclusive clock", () =>
{
  it.each([1, 2, 3])("expires after %i rounds including the current one", duration =>
  {
    const { actor, events, advance, use } = fixture();
    const effect = { ...resistance, duration };
    expect(effectsAuthoringSchema.parse([effect])).toEqual([effect]);
    use(effect);
    const event = events.find(e => e.kind === "buff")!;
    expect(describeEvent(event, id => id)).toContain(duration === 1 ? "do końca rundy" : "łącznie z bieżącą");
    for (let round = 1; round <= duration; round++)
    {
      expect(actor.activeBuffs).toHaveLength(1);
      expect(actor.activeBuffs[0].profile.defense.resistance).toBe(3);
      advance(round + 1);
    }
    expect(actor.activeBuffs).toHaveLength(0);
  });

  it("reuses the family bonus and extends the remaining time without stacking", () =>
  {
    const { actor, advance, use } = fixture();
    use(resistance);
    advance(2);
    use({ ...resistance, duration: 3 });
    expect(actor.activeBuffs).toHaveLength(1);
    expect(actor.activeBuffs[0].remaining).toBe(3);
    advance(3);
    advance(4);
    expect(actor.activeBuffs).toHaveLength(1);
    advance(5);
    expect(actor.activeBuffs).toHaveLength(0);
  });

  it.each([true, false])("refreshes different clocks in one family using real remaining time, legacy first %s", oldFirst =>
  {
    const { actor, advance, use } = fixture();
    const legacy = { ...resistance, roundsIncludingCurrent: undefined, roundEnd: true, duration: 99 };
    for (const effect of oldFirst ? [legacy, resistance] : [resistance, legacy]) use(effect);
    expect(actor.activeBuffs).toHaveLength(1);
    expect(actor.activeBuffs[0].remaining).toBe(2);
    advance(2);
    expect(actor.activeBuffs).toHaveLength(1);
    advance(3);
    expect(actor.activeBuffs).toHaveLength(0);
  });

  it("rejects ambiguous clocks and retains the old explicit end-of-round override", () =>
  {
    for (const change of [{ duration: 0 }, { roundEnd: true }, { mode: "target" }])
      expect(effectsAuthoringSchema.safeParse([{ ...resistance, ...change }]).success).toBe(false);
    const { actor, advance, use } = fixture();
    use({ type: "stat", mode: "self", resistance: 3, duration: 3, roundEnd: true });
    advance(2);
    expect(actor.activeBuffs).toHaveLength(0);
  });
});
