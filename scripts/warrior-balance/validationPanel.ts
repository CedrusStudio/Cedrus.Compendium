import { buildVariants } from "@/domain/combat-lab/analysis/designer/variants";
import { designerExamples } from "@/domain/combat-lab/analysis/designer/examples";
import { prepareStudy } from "@/domain/combat-lab/analysis/designer/study";
import { selectDefaultDefense, type CombatantSnapshot } from "@/domain/combat-lab/engine/CombatantSnapshot";
import type { TacticalPolicyName } from "@/domain/combat-lab/engine/ai/policyNames";
import { fighter, study } from "./scenario";
import type { Timing } from "./guardTiming";
import type { WarriorProfile } from "./profiles";
import type { measureCase } from "./panel";

export const range = { seedStart: 230001, count: 512 };
export const caps = [8, 16];
type Policy = TacticalPolicyName | "basicAttack";
const policies: Policy[] = ["balanced", "aggressive", "tacticalDefense", "conserve"];
type Arm = {
  label: string;
  a: CombatantSnapshot;
  b: CombatantSnapshot;
  policy: Policy;
  guardId?: string;
  timing?: Timing;
};
export type Comparison = {
  kind: "guard" | "build" | "example" | "stance";
  subject: number;
  rival: number;
  arms: Arm[];
  pair?: number;
};

type Screening = ReturnType<typeof measureCase>;

function competitiveCases(profiles: WarriorProfile[], archive: Screening[])
{
  const selected = archive.flatMap(test => {
    const subject = profiles[test.position - 1];
    if (subject.unresolved) return [];
    const balanced = test.screening.contexts.filter(row => row.policy === "balanced");
    return [...new Set(balanced.map(c => c.rival))].flatMap(index => {
      const rival = profiles[index - 1];
      const seats = balanced.filter(c => c.rival === index);
      if (seats.length !== 2) throw new Error("Incomplete W18 seats.");
      const rate = seats.reduce((sum, c) => sum + c.neither.outcomes.eliminationWin, 0) / (2 * test.screening.count);
      return !rival.unresolved && rate >= 0.2 && rate <= 0.8 ? [{ subject, rival, test }] : [];
    });
  });
  if (selected.length !== 14) throw new Error("Missing W18 comparisons.");
  return selected;
}

function buildArms(subject: WarriorProfile, rival: WarriorProfile)
{
  const a = subject.snapshot;
  const b = rival.snapshot;
  const arms: Arm[] = policies.map(policy => ({ a, b, label: policy, policy }));
  for (const kind of ["damage", "protection"] as const)
    arms.push({ a: buildVariants(a, { kind, delta: 2 })[1], b, label: kind, policy: "balanced" });

  for (const [side, profile] of [["a", subject], ["b", rival]] as const)
  {
    const snapshot = profile.snapshot;
    const defense = selectDefaultDefense(snapshot);
    function declare(label: string, change: Partial<CombatantSnapshot>)
    {
      arms.push({ a, b, [side]: { ...snapshot, ...change }, label: side + "-" + label, policy: "balanced" });
    }
    if (defense && defense.block > 0) declare("shield", { usesShield: true });
    if (defense && defense.protection >= 10 && snapshot.maneuvers.some(m => m.warrior === "steelClad"))
      declare("heavy", { usesHeavyArmor: true });
    if (profile.flags.includes("ranged-card-projected-as-melee")) declare("shot", { attackKind: "rangedPhysical" });
  }
  return arms;
}

function guardArms(subject: WarriorProfile, rival: WarriorProfile, test: Screening)
{
  const { firstId, secondId } = test;
  const b = rival.snapshot;
  const study = prepareStudy({
    subject: subject.snapshot, opponent: b, source: "roster", policyA: "balanced", policyB: "balanced",
    ...range, maxRounds: caps[0], change: { kind: "maneuvers", firstId, secondId },
  });
  if (!study.control) throw new Error("Missing control.");
  const neither = study.control.configuration.a;
  const guard = study.variant.a;
  return policies.flatMap((policy): Arm[] => [
    { label: "neither", a: neither, b, policy },
    { label: "attack", a: study.baseline.a, b, policy },
    { label: "native", a: guard, b, policy, guardId: secondId },
    { label: "early", a: guard, b, policy, guardId: secondId, timing: "early" },
    { label: "reserve", a: guard, b, policy, guardId: secondId, timing: "reserve" },
  ]);
}

export function comparisons(profiles: WarriorProfile[], archive: Screening[])
{
  const cases: Comparison[] = [];
  for (const { subject, rival, test } of competitiveCases(profiles, archive))
  {
    const ids = { subject: subject.position, rival: rival.position };
    if (!cases.some(c => c.kind === "build" && c.subject === ids.subject && c.rival === ids.rival))
      cases.push({ ...ids, kind: "build", arms: buildArms(subject, rival) });
    if (subject.snapshot.maneuvers.some(m => m.id === test.secondId && m.warrior === "guard"))
      cases.push({ ...ids, kind: "guard", pair: test.pair, arms: guardArms(subject, rival, test) });
  }
  if (cases.filter(c => c.kind === "guard").length !== 6 || cases.filter(c => c.kind === "build").length !== 8)
    throw new Error("Unexpected W18 panel.");

  const examples = designerExamples();
  examples.forEach((a, i) => examples.forEach((b, j) => {
    if (i < j) cases.push({ kind: "example", subject: i + 1, rival: j + 1, arms: [{ label: "balanced", a, b, policy: "balanced" }] });
  }));
  for (const armor of study.protections)
    cases.push({
      kind: "stance", subject: armor, rival: 5,
      arms: study.stances.map(label => ({
        label, a: fighter("focal", armor, label), b: fighter("opponent", 5, "none"), policy: "basicAttack",
      })),
    });
  return cases;
}
