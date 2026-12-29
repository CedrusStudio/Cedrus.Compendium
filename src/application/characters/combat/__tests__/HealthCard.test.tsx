import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { displayedText } from "@/common/translations";
import { createCombatVitals } from "@/application/characters/combat/combatVitalState";
import HealthCard from "@/application/characters/combat/HealthCard";

describe("HealthCard", () =>
{
  it("renders the recovery level badge in the card header", () =>
  {
    const health = { barrier: 2, vitality: 12, toughness: 2, recoveryLevel: 4, lethalHealth: 1, lethalRounds: 3, bonus: 2 };
    const pool = createCombatVitals({ hp: 26, barrier: 2 }).hp;
    render(<HealthCard health={health} pool={pool} onChange={vi.fn()} onReset={vi.fn()} />);

    expect(screen.getByText("PL 4")).toBeInTheDocument();
    expect(screen.getByLabelText(`${displayedText.recoveryLevel}: 4`)).toBeInTheDocument();
  });
});
