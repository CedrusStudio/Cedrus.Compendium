import { expect, it } from "vitest";
import { tacticalPolicy } from "../../engine/ai/tacticalPolicy";
import { runSimulation } from "../../simulation/runSimulation";
import { designerExamples } from "./examples";
import { buildVariants, comparisonManeuvers } from "./variants";

it("offers reproducible synthetic matchups with meaningful archetype and maneuver differences", () =>
{
  const [subject, opponent, replacement] = designerExamples();
  const options = {
    count: 32, seedStart: 1, maxRounds: 30,
    policyA: tacticalPolicy("balanced"), policyB: tacticalPolicy("balanced"),
  };
  const fight = (a: typeof subject) => runSimulation({ ...options, a, b: opponent }).summary;
  const [baseline, alternate] = buildVariants(subject, { kind: "archetype", replacement });
  const primary = fight(baseline);
  const secondary = fight(alternate);
  expect(primary.winRates[subject.id]).toBeGreaterThan(0.1);
  expect(primary.winRates[opponent.id]).toBeGreaterThan(0.1);
  expect(secondary.winRates[subject.id]).toBeGreaterThan(0.1);
  expect(secondary.winRates[opponent.id]).toBeGreaterThan(0.1);
  expect(secondary.averageRounds).toBeGreaterThan(primary.averageRounds);

  const [first, second] = comparisonManeuvers(subject);
  expect(first!.price).toBe(second!.price);
  const [firstArm, secondArm] = buildVariants(subject, {
    kind: "maneuvers", firstId: first!.id, secondId: second!.id,
  });
  const firstUsage = fight(firstArm).maneuverUsage;
  const secondUsage = fight(secondArm).maneuverUsage;
  expect(firstUsage[first!.name]).toBeGreaterThan(options.count);
  expect(firstUsage[second!.name]).toBeUndefined();
  expect(secondUsage[second!.name]).toBeGreaterThan(options.count);
  expect(secondUsage[first!.name]).toBeUndefined();

  subject.maneuvers.length = 0;
  expect(designerExamples()[0].maneuvers).toHaveLength(2);
});
