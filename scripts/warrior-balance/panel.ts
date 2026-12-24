import { prepareStudy, runStudy, type DesignerInput } from "@/domain/combat-lab/analysis/designer/study";
import { DUEL_20_RULES_VERSION } from "@/domain/combat-lab/persistence/SavedSimulation";
import { comparisonManeuvers } from "@/domain/combat-lab/analysis/designer/variants";
import { estimate, measureArm, reviewGates, type Context, type Seat } from "./measure";
import type { WarriorProfile } from "./profiles";

type Pair = WarriorProfile["pairs"][number];
export type Assignment = { subject: number; pair: number; confirm: boolean };
const seats: Seat[] = ["A", "B"];
export const panel = {
  screening: { seedStart: 180001, count: 128 },
  confirmation: { seedStart: 181001, count: 512 },
  offsets: [1, 7, 19], policies: ["balanced", "aggressive", "tacticalDefense", "conserve"],
  maxRounds: 8, policyB: "balanced",
};

function input(subject: WarriorProfile, rival: WarriorProfile, pair: Pair, policyA: string,
  range: { seedStart: number; count: number }): DesignerInput
{
  return {
    subject: subject.snapshot, opponent: rival.snapshot, source: "roster", policyA, policyB: panel.policyB,
    ...range, maxRounds: panel.maxRounds, change: { kind: "maneuvers", firstId: pair.firstId, secondId: pair.secondId },
  };
}

function shortlisted(subject: WarriorProfile, rival: WarriorProfile, pair: Pair)
{
  const args = input(subject, rival, pair, "balanced", { seedStart: 15001, count: 4 });
  const study = runStudy(args, DUEL_20_RULES_VERSION);
  return !subject.unresolved && !rival.unresolved &&
    [study.evidence.baseline, study.evidence.variant].every((rows, i) =>
      rows.some(row => row.combatantId === subject.snapshot.id && row.kind === "maneuver" &&
        row.id === (i === 0 ? pair.firstId : pair.secondId) && row.effectFights > 0));
}

export function assign(profiles: WarriorProfile[]): Assignment[]
{
  const cases = profiles.flatMap((subject, i) => subject.pairs.map((pair, j) => ({
    subject: i, pair: j, confirm: j === 0 && shortlisted(subject, profiles[(i + 1) % profiles.length], pair),
  })));
  return cases.sort((a, b) => Number(b.confirm) - Number(a.confirm));
}

function measureContext(subject: WarriorProfile, rival: WarriorProfile, pair: Pair, policy: string,
  range: { seedStart: number; count: number }): Context[]
{
  const args = input(subject, rival, pair, policy, range);
  const plan = prepareStudy(args, DUEL_20_RULES_VERSION);
  const control = plan.control;
  if (!control || control.price !== pair.price) throw new Error("Missing price control.");
  return seats.map(seat => ({
    rival: rival.position, policy, seat,
    first: measureArm(plan.baseline, seat, pair.firstId),
    second: measureArm(plan.variant, seat, pair.secondId),
    neither: measureArm(control.configuration, seat),
  }));
}

export function measureCase(profiles: WarriorProfile[], assignment: Assignment)
{
  const subject = profiles[assignment.subject];
  const pair = subject.pairs[assignment.pair];
  const rivals = panel.offsets.map(offset => profiles[(assignment.subject + offset) % profiles.length]);
  function batch(range: { seedStart: number; count: number })
  {
    const contexts = rivals.flatMap(rival => panel.policies.flatMap(policy =>
      measureContext(subject, rival, pair, policy, range)));
    return { ...range, estimate: estimate(contexts, pair.price), contexts };
  }

  const screening = batch(panel.screening);
  const confirmation = assignment.confirm ? batch(panel.confirmation) : undefined;
  const numericalGates = reviewGates(screening.estimate, confirmation?.estimate);
  const affected = [subject, ...rivals].filter(fighter => fighter.unresolved > 0).map(fighter => fighter.position);
  const eligible = subject.unarmed && comparisonManeuvers(subject.unarmed);
  const unarmed = subject.unarmed && eligible?.some(m => m.id === pair.firstId) &&
    eligible.some(m => m.id === pair.secondId)
    ? measureContext({ ...subject, snapshot: subject.unarmed }, rivals[0], pair, "balanced", panel.screening)
    : undefined;
  return { position: subject.position, pair: assignment.pair + 1, ...pair, affected, numericalGates, screening, confirmation, unarmed };
}

export function guardChecks(profiles: WarriorProfile[])
{
  const wearers = profiles.filter(profile => profile.unarmed);
  if (wearers.length === 1) throw new Error("Need a distinct rival for the guard control.");
  return wearers.map((wearer, i) => {
    const actor = wearer.unarmed!;
    const rival = wearers[(i + 1) % wearers.length];
    const guards = actor.maneuvers.filter(m => m.warrior === "boxerGuard");
    if (guards.length !== 1) throw new Error("Ambiguous guard rank.");
    const guard = guards[0];
    const without = { ...actor, maneuvers: actor.maneuvers.filter(m => m.id !== guard.id) };
    const settings = [rival.snapshot, rival.unarmed!].map((opponent, j) => {
      const args: DesignerInput = {
        source: "roster", subject: actor, opponent, change: { kind: "damage", delta: 0 },
        policyA: "balanced", policyB: "balanced", maxRounds: panel.maxRounds, ...panel.screening,
      };
      const { baseline } = prepareStudy(args, DUEL_20_RULES_VERSION);
      return {
        rivalUnarmed: j === 1, seats: seats.map(seat => {
          const included = measureArm(baseline, seat, guard.id);
          if (j === 0 && included.uses) throw new Error("Guard fired in the armed negative control.");
          return { seat, included, removed: measureArm({ ...baseline, a: without }, seat) };
        }),
      };
    });
    return { position: wearer.position, rival: rival.position, settings };
  });
}
