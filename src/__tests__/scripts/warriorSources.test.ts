import { describe, expect, it } from "vitest";
import { configurations as baseline } from "../../../scripts/warrior-balance/scenario";
import { observe as original } from "../../../scripts/warrior-balance/observe";
import { configurations } from "../../../scripts/warrior-sources/scenario";
import { observe, verifyPair } from "../../../scripts/warrior-sources/observe";

describe("W7 source experiment", () =>
{
  const seed = 59;
  it.each([1, 3] as const)("checks all pairs and controls with cooldown %i", cooldown =>
  {
    const cases = configurations(cooldown);
    expect(cases).toHaveLength(16);
    for (const a of cases.filter(c => c.variant === "joined"))
    {
      const same = (c: Pick<typeof a, "role" | "armor" | "stance">) =>
        c.role === a.role && c.armor === a.armor && c.stance === a.stance;
      const b = cases.find(c => same(c) && c.variant === "split")!;
      const joined = observe(a.fight(seed), a);
      const split = observe(b.fight(seed), b);
      verifyPair(joined, split);
      if (a.stance === "none") expect(split).toEqual(joined);
      if (cooldown === 1)
      {
        const control = baseline().find(c => c.stance !== "offensive" &&
          same({ ...c, stance: c.stance }))!.fight(seed);
        expect(joined).toMatchObject(original(control));
        expect(joined.raw).toEqual(control.events.flatMap(e => e.kind === "attack" ? [e.raw] : []));
      }
    }
  });

  it("rejects mismatched draws, cadence and spent layers before export", () =>
  {
    const a = configurations(1)[0]!;
    const log = a.fight(seed);
    const result = observe(log, a);
    expect(() => verifyPair(result, { ...result, raw: [-1] })).toThrow(/raw totals/);
    expect(() => observe(log, { ...a, cooldown: 3 })).toThrow(/action/);
    const init = log.events[1];
    if (init?.kind !== "initiative") throw new Error("Missing initiative");
    init.order[0]!.roll++;
    expect(() => observe(log, a)).toThrow(/initiative/);
    init.order[0]!.roll--;
    const hit = log.events.find(e => e.kind === "attack" && e.targetId === "focal");
    if (hit?.kind !== "attack" || !hit.defense) throw new Error("Missing incoming damage");
    hit.defense.spent.dodge++;
    expect(() => observe(log, a)).toThrow(/breakdown/);
  });
});
