import { describe, expect, it, vi } from "vitest";
import { CombatLogBuilder } from "../CombatLog";
import { createRuntime, toActiveMode } from "../CombatState";
import { applyDissonance, dissonanceFailureChance, resolveDissonance } from "../dissonance";
import { makeSnapshot } from "./engineFixtures";

describe("Strzał Dysonansu I", () =>
{
  it.each([[0, 3], [4, 3], [5, 4], [9, 4], [10, 5]])(
    "tests even after %i HP lost, with difficulty %i and the default k6",
    (hpLost, st) =>
    {
      const target = createRuntime(makeSnapshot("B"));
      const random = vi.fn(() => 0.4);
      expect(resolveDissonance(target, hpLost, random)).toEqual({
        hpLost, st, roll: 3, failed: true, failMargin: st - 3, balanceFallback: true,
      });
      expect(random).toHaveBeenCalledTimes(1);
      expect(dissonanceFailureChance(target, hpLost)).toBe(st / 6);
      expect(dissonanceFailureChance(target, 100)).toBe(1);
    },
  );

  it("uses the chosen balance variant or a recorded die and requires a strict win", () =>
  {
    const snapshot = makeSnapshot("B");
    const variant = createRuntime({ ...snapshot, balance: { grade: 3, bonus: 3 }, balanceVariant: true });
    const recorded = createRuntime({ ...snapshot, balance: { grade: 4, bonus: 0 } });
    const log = new CombatLogBuilder(0);
    expect(dissonanceFailureChance(variant, 0)).toBe(0);
    expect(dissonanceFailureChance(recorded, 0)).toBe(3 / 8);
    expect(resolveDissonance(variant, 5, () => 0)).toMatchObject({
      roll: 4, failed: true, failMargin: 0, balanceVariantBonus: 3,
    });
    const success = resolveDissonance(recorded, 0, () => 0.99);
    expect(success).toEqual({ hpLost: 0, st: 3, roll: 8, failed: false, failMargin: 0 });
    applyDissonance(recorded, success, log);
    expect(recorded.stanceLock).toBeUndefined();
    expect(log.build().events).toEqual([]);
  });

  it("drops both stances while keeping the independent state and Perfekcja timer", () =>
  {
    const stance = { name: "primary", baseGrade: 1, variantsByGrade: { 1: [] } };
    const target = createRuntime({ ...makeSnapshot("B"), stance, state: { ...stance, name: "state" } });
    target.secondaryStance = toActiveMode({ ...stance, name: "secondary" });
    target.perfection = { maneuverId: "perfection", ownTurns: 1 };
    const log = new CombatLogBuilder(0);
    const receipt = resolveDissonance(target, 0, () => 0);

    expect(receipt.droppedStances).toEqual(["primary", "secondary"]);
    expect(log.build().events).toEqual([]);
    expect(target.activeStance).toBeDefined();
    expect(target.secondaryStance).toBeDefined();

    applyDissonance(target, receipt, log);

    expect(target.activeStance).toBeUndefined();
    expect(target.secondaryStance).toBeUndefined();
    expect(target.stanceLock).toBe(true);
    expect(target.stanceReentry).toEqual({ primary: true, secondary: true });
    expect(target.activeState?.mode.name).toBe("state");
    expect(target.perfection).toEqual({ maneuverId: "perfection", ownTurns: 1 });
    expect(log.build().events).toMatchObject([
      { kind: "modeLifecycle", change: "left", modeSource: { name: "primary" }, reason: "Strzał Dysonansu I" },
      { kind: "modeLifecycle", change: "left", modeSource: { name: "secondary" }, reason: "Strzał Dysonansu I" },
    ]);
  });

  it("locks entry on failure even when no stance was active", () =>
  {
    const target = createRuntime(makeSnapshot("B"));
    const log = new CombatLogBuilder(0);
    const receipt = resolveDissonance(target, 0, () => 0);
    expect(receipt.droppedStances).toBeUndefined();
    applyDissonance(target, receipt, log);
    expect(target.stanceLock).toBe(true);
    expect(log.build().events).toEqual([]);
  });
});
