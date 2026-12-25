import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import CombatVitals from "@/application/characters/combat/CombatVitals";
import { makeAttributes, makeCharacteristics, makeDefense } from "@/domain/combat-lab/engine/__tests__/engineFixtures";

describe("CombatVitals", () =>
{
  it("applies the same barrier and HP loss as Lab and keeps both when a new round starts", async () =>
  {
    const user = userEvent.setup();
    const onVitalsChange = vi.fn();
    const character = {
      health: { barrier: 5, vitality: 100, toughness: 0, recoveryLevel: 0, lethalHealth: 0, lethalRounds: 0, bonus: 0 },
      attributes: makeAttributes(),
      characteristics: makeCharacteristics(),
      defenses: [makeDefense("armor", { protection: 12 })],
    };
    const { rerender } = render(<CombatVitals character={character} round={1} onVitalsChange={onVitalsChange} />);
    await user.click(screen.getByRole("button", { name: "Otwórz rozliczenie trafienia" }));
    const amount = screen.getByRole("spinbutton", { name: "Obrażenia przed redukcją" });

    async function applyDamage(value: string)
    {
      await user.clear(amount);
      await user.type(amount, value);
      await user.click(screen.getByRole("button", { name: "Rozlicz trafienie" }));
    }

    expect(onVitalsChange).toHaveBeenLastCalledWith({ hp: 100, barrier: 5 });
    await applyDamage("10");
    await applyDamage("21");
    expect(onVitalsChange).toHaveBeenLastCalledWith({ hp: 86, barrier: 0 });

    rerender(<CombatVitals character={character} round={2} onVitalsChange={onVitalsChange} />);
    await applyDamage("21");
    expect(onVitalsChange).toHaveBeenLastCalledWith({ hp: 77, barrier: 0 });
  });

  it("passes lethal damage to HP with no defense profile and preserves the barrier", async () =>
  {
    const user = userEvent.setup();
    const onVitalsChange = vi.fn();
    const character = {
      health: { barrier: 5, vitality: 2, toughness: 0, recoveryLevel: 0, lethalHealth: 5, lethalRounds: 2, bonus: 0 },
      attributes: makeAttributes(),
      characteristics: makeCharacteristics(),
      defenses: [],
    };
    render(<CombatVitals character={character} round={1} onVitalsChange={onVitalsChange} />);
    await user.click(screen.getByRole("button", { name: "Otwórz rozliczenie trafienia" }));
    const amount = screen.getByRole("spinbutton", { name: "Obrażenia przed redukcją" });
    await user.clear(amount);
    await user.type(amount, "8");
    await user.selectOptions(screen.getByRole("combobox", { name: "Rodzaj obrażeń" }), "śmiertelne");
    await user.click(screen.getByRole("button", { name: "Rozlicz trafienie" }));

    expect(onVitalsChange).toHaveBeenLastCalledWith({ hp: -6, barrier: 5 });
  });
});
