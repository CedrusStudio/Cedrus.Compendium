import { describe, expect, it } from "vitest";
import { observe } from "../../../scripts/warrior-balance/observe";
import { configurations, fighter, study } from "../../../scripts/warrior-balance/scenario";
import { rollOffense } from "@/domain/combat-lab/engine/rollOffense";
import { runCombat } from "@/domain/combat-lab/engine/runCombat";
import { basicAttackPolicy } from "@/domain/combat-lab/engine/ai/policy";

describe("W6 measurement", () =>
{
  it("uses the registered critical faces and per-die bonuses for all 1152 triples", () =>
  {
    const sword = fighter("focal", 2, "none").offenses[0]!;
    let total = 0;
    for (let x = 1; x <= 12; x++)
      for (let y = 1; y <= 12; y++)
        for (let z = 1; z <= 8; z++)
        {
          const draws = [(x - 0.5) / 12, (y - 0.5) / 12, (z - 0.5) / 8];
          const roll = rollOffense(sword, () => draws.shift()!);
          expect(roll.total).toBe(x + y + z + 13 + 3 * (Number(x >= 11) + Number(y >= 11)));
          expect(draws).toHaveLength(0);
          total += roll.total;
        }
    expect(total / 1152).toBe(31.5);
  });

  it("pairs the full grid on the same initiative and only changes the designated effects", () =>
  {
    const cases = configurations();
    expect(new Set(cases.map(c => [c.armor, c.role, c.stance].join())).size).toBe(12);
    const starts = new Map<string, number>();
    const rolls = new Map<string, number>();
    for (const c of cases)
    {
      const log = c.fight(37);
      const measured = observe(log);
      starts.set(c.role, measured.first);
      const attacks = log.events.filter(e => e.kind === "attack").slice(0, 2);
      expect(attacks).toHaveLength(2);
      for (const attack of attacks)
      {
        const focal = attack.actorId === "focal";
        const bonus = c.stance === "none" ? 0 : c.stance === "offensive" ? 4 : -3;
        const raw = attack.raw - (focal ? bonus : 0);
        const key = c.role + attack.actorId;
        if (!rolls.has(key)) rolls.set(key, raw);
        expect(raw).toBe(rolls.get(key));
        const resistance = !focal && c.stance === "defensive" ? 4 : 0;
        const penalty = !focal && c.stance === "offensive" ? 3 : 0;
        expect(attack.resistance).toBe(resistance);
        expect(attack.dealt).toBe(Math.max(0, attack.raw - resistance - 16 - (focal ? 5 : c.armor) + penalty));
      }
    }
    expect(starts.get("A")! + starts.get("B")!).toBe(1);
  });

  it.each([
    [0, 0, "draw"], [1, 0, "pointsWin"], [0, 2, "pointsLoss"], [5, 0, "win"], [0, 5, "loss"],
  ] as const)("separates the round ten result at %i vs %i HP per turn", (ours, theirs, outcome) =>
  {
    const a = fighter("focal", 2, "none");
    const b = fighter("opponent", 5, "none");
    for (const [actor, damage] of [[a, ours + 21], [b, theirs + 18]] as const)
    {
      actor.offenses[0]!.leadingWeapon.amount = 0;
      actor.offenses[0]!.damageBonus = { amount: 0, grade: 1, bonus: damage, isPhantom: false };
    }
    const log = runCombat(a, b, {
      seed: 1, maxRounds: study.rounds, policyA: basicAttackPolicy, policyB: basicAttackPolicy,
    });
    expect(observe(log)).toMatchObject({
      outcome, hp: Math.min(47, 10 * theirs), enemyHp: Math.min(47, 10 * ours), rounds: 10,
    });
    const final = log.events.at(-1)!;
    if (final.kind !== "combatEnd") throw new Error("Missing verdict");
    final.winnerId = "invalid";
    expect(() => observe(log)).toThrow("Inconsistent");
  });
});
