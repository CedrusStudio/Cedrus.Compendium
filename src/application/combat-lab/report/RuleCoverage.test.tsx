import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { toManeuverDefinition } from "@/domain/combat-lab/effects/ManeuverDefinition";
import { makeSnapshot } from "@/domain/combat-lab/engine/__tests__/engineFixtures";
import { duelManeuver } from "@/domain/combat-lab/engine/ruleCoverage";
import { w10WarriorManeuverReviews } from "@/domain/combat-lab/engine/warriorManeuvers";
import { RuleCoverage } from "./RuleCoverage";

const review = w10WarriorManeuverReviews.find(item => item.rule === "shieldAttack")!;
const shield = duelManeuver(toManeuverDefinition({
  id: "shield", name: review.name, description: review.original, grade: review.grade,
  cooldown: review.cooldown, castTime: review.castTime, tags: [], price: 1,
  structuredRequirements: [...review.structuredRequirements],
}));
const opponent = { ...makeSnapshot("shield", { maneuvers: [shield] }), usesShield: true };
const defender = makeSnapshot("defender");

it("marks missing data only when the opponent can use Shield Attack", () =>
{
  const { rerender } = render(<RuleCoverage snapshot={defender} opponent={opponent} />);
  expect(screen.getByText(/brak danych, założono k6/)).toHaveTextContent(/minimalnego ST 8/);
  rerender(<RuleCoverage snapshot={defender} opponent={{ ...opponent, usesShield: false }} />);
  expect(screen.queryByText(/Zachowanie Równowagi/)).toBeNull();
});

it("distinguishes a recorded roll that cannot beat the margin from a playable comparison", () =>
{
  const { rerender } = render(
    <RuleCoverage snapshot={{ ...defender, balance: { grade: 4, bonus: 0 } }} opponent={opponent} />,
  );
  expect(screen.getByText(/karta k8/)).toHaveTextContent(/minimalnego ST 8/);
  const variant = { ...defender, balanceVariant: true as const, balance: { grade: 3, bonus: 3 } };
  rerender(<RuleCoverage snapshot={variant} opponent={opponent} />);
  expect(screen.getByText(/wariant k6/)).not.toHaveTextContent(/minimalnego ST/);
  rerender(<RuleCoverage snapshot={variant} />);
  expect(screen.getByText(/wariant k6/)).toBeVisible();
});
