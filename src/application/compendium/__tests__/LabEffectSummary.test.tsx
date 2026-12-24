import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { castTimingLabel } from "@/domain/characters/Castable";
import { CastTimingBadge } from "../CastTimingBadge";
import { LabEffectSummary } from "../LabEffectSummary";

it("keeps one accessible timing label even when the visible badge has only an icon", () => {
  render(<CastTimingBadge castTime="Standardowa" cooldown={0} />);
  expect(screen.getByRole("img", { name: "Standardowa · raz na walkę" })).toBeVisible();
  expect(castTimingLabel({ castTime: "Standardowa" })).toBe("Standardowa · raz na walkę");
  expect(castTimingLabel({ castTime: "Standardowa", cooldown: 0 }, "Raz na walkę użyj tarczy.")).toBe("Standardowa");
  expect(castTimingLabel({ castTime: "Standardowa", cooldown: 3 }, "Do końca rundy.")).toBe("Standardowa · odnowienie 3");
});

it("only expands a second interpretation when it carries additional information", () => {
  const { rerender } = render(<LabEffectSummary rule source="Zyskaj  10 pwT." detail="Zyskaj 10 pwT." count={0} />);
  expect(screen.getByText("Reguła Combat Lab")).toBeVisible();
  expect(screen.queryByText("Działanie w Lab")).toBeNull();
  rerender(<LabEffectSummary rule source="Dodaje 10 pwT." detail="Zużyj przed barierą." count={0} />);
  expect(screen.getByText("Działanie w Lab")).toBeVisible();
  expect(screen.getByText("Zużyj przed barierą.").closest("details")).not.toHaveAttribute("open");
  rerender(<LabEffectSummary source="" detail="" count={0} excluded needsProfile reason="Wybierz szpony." />);
  expect(screen.getByText("Wymaga profilu")).toBeVisible();
  expect(screen.queryByText("Działanie w Lab")).toBeNull();
});
