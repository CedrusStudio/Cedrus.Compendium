import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import CombatVitals from "@/application/characters/combat/CombatVitals";
import { CombatRoundControls, CombatRoundProvider } from "@/application/characters/combat/CombatRound";
import { applyCombatVitals, barrierAvailable, createCombatVitals, rebaseCombatVitals, type VitalTotals } from "@/application/characters/combat/combatVitalState";
import { displayedText } from "@/common/translations";
import { makeDefense } from "@/domain/combat-lab/engine/__tests__/engineFixtures";

const health = { barrier: 5, vitality: 100, toughness: 0, recoveryLevel: 0, lethalHealth: 0, lethalRounds: 0, bonus: 0 };

function VitalsHarness({ hp = 100, defenses = [makeDefense("armor", { protection: 12 })] } = {})
{
  const [vitals, setVitals] = useState(() => createCombatVitals({ hp, barrier: 5 }));

  function changeVitals(next: VitalTotals)
  {
    setVitals(applyCombatVitals(vitals, next));
    return () => setVitals(vitals);
  }

  return (
    <CombatRoundProvider>
      <CombatRoundControls />
      <CombatVitals character={{ health, defenses }} vitals={vitals} onVitalsChange={changeVitals} />
    </CombatRoundProvider>
  );
}

function expectCurrent(resource: "health" | "barrier", current: number)
{
  const card = screen.getByRole("group", { name: displayedText[resource] });
  expect(card.firstElementChild?.firstElementChild).toHaveTextContent(new RegExp(`^${current}$`));
}

describe("CombatVitals", () =>
{
  it("uses one mobile numeric input to preview both directions and resets it after a valid action", async () =>
  {
    const user = userEvent.setup();
    render(<VitalsHarness />);
    const amount = screen.getByRole("textbox", { name: "O ile zmienić zdrowie" });
    const add = screen.getByRole("button", { name: "Dodaj zdrowie" });
    const subtract = screen.getByRole("button", { name: "Odejmij zdrowie" });

    expect(amount).toHaveAttribute("inputmode", "numeric");
    expect(amount).toHaveValue("1");
    await user.click(amount);
    await user.keyboard("15");
    expect(amount).toHaveValue("15");
    expect(screen.getByText("− → 85")).toBeVisible();
    expect(screen.getByText("+ → 115")).toBeVisible();
    await user.click(subtract);
    expectCurrent("health", 85);
    expect(amount).toHaveValue("1");

    for (const invalid of ["", "0", "-1", "1.5", "1e2"])
    {
      await user.clear(amount);
      if (invalid) await user.type(amount, invalid);
      expect(add).toBeDisabled();
      expect(subtract).toBeDisabled();
    }
    await user.clear(amount);
    await user.type(amount, "20");
    await user.click(add);
    expectCurrent("health", 105);
    expect(amount).toHaveValue("1");
    expect(screen.queryByRole("button", { name: "Ostatnia walka" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Zacznij walkę" }));
    expectCurrent("health", 105);
    expect(screen.getByRole("button", { name: "Cofnij" })).toBeDisabled();
  });

  it("clamps barrier at zero and never subtracts the excess from a later gain", async () =>
  {
    const user = userEvent.setup();
    render(<VitalsHarness />);
    await user.click(screen.getByRole("button", { name: "Zacznij walkę" }));
    await user.click(screen.getByRole("textbox", { name: "O ile zmienić barierę" }));
    await user.keyboard("15");
    expect(screen.getByText("− → 0")).toBeVisible();
    expect(screen.getByText("+ → 20")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Odejmij barierę" }));
    expectCurrent("barrier", 0);
    await user.click(screen.getByRole("button", { name: "Dodaj barierę" }));
    expectCurrent("barrier", 1);

    const undo = screen.getByRole("button", { name: "Cofnij" });
    await user.click(undo);
    expectCurrent("barrier", 0);
    await user.click(undo);
    expectCurrent("barrier", 5);
    expect(undo).toBeDisabled();
  });

  it("keeps a spent barrier at zero when a temporary capacity bonus is removed and reapplied", () =>
  {
    const bases = { hp: 100, barrier: 10 };
    const spent = applyCombatVitals(createCombatVitals(bases), { hp: 100, barrier: 0 });
    const withdrawn = rebaseCombatVitals(spent, { hp: 100, barrier: 5 });
    expect(barrierAvailable(withdrawn.barrier)).toBe(0);
    const afterHit = applyCombatVitals(withdrawn, { hp: 99, barrier: 0 });
    expect(barrierAvailable(rebaseCombatVitals(afterHit, bases).barrier)).toBe(0);
  });

  it("undoes the whole hit, restores the prior result and renews protection next round", async () =>
  {
    const user = userEvent.setup();
    render(<VitalsHarness />);
    await user.click(screen.getByRole("button", { name: "Zacznij walkę" }));
    const open = screen.getByRole("button", { name: "Otwórz rozliczenie trafienia" });
    await user.click(open);

    async function applyDamage(value: string)
    {
      const dialog = within(screen.getByRole("dialog", { name: "Rozliczenie trafienia" }));
      const amount = dialog.getByRole("spinbutton", { name: "Obrażenia przed redukcją" });
      await user.clear(amount);
      await user.type(amount, value);
      await user.click(dialog.getByRole("button", { name: "Rozlicz trafienie" }));
    }

    await applyDamage("10");
    await applyDamage("21");
    await user.keyboard("{Escape}");
    expectCurrent("health", 86);
    expectCurrent("barrier", 0);
    await user.click(screen.getByRole("button", { name: "Cofnij" }));
    expectCurrent("health", 100);
    expectCurrent("barrier", 5);

    await user.click(open);
    expect(screen.getByText("Obrażenia po redukcji: 0")).toBeVisible();
    await applyDamage("21");
    expect(screen.getByText("Obrażenia po redukcji: 19")).toBeVisible();
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Następna runda" }));

    await user.click(open);
    expect(screen.queryByText(/Obrażenia po redukcji:/)).not.toBeInTheDocument();
    await applyDamage("21");
    expect(screen.getByText("Obrażenia po redukcji: 9")).toBeVisible();
    await user.keyboard("{Escape}");
    expectCurrent("health", 77);
    expectCurrent("barrier", 0);
  });

  it("passes lethal damage to HP with no defense profile and preserves the barrier", async () =>
  {
    const user = userEvent.setup();
    render(<VitalsHarness hp={2} defenses={[]} />);
    await user.click(screen.getByRole("button", { name: "Zacznij walkę" }));
    await user.click(screen.getByRole("button", { name: "Otwórz rozliczenie trafienia" }));
    const amount = screen.getByRole("spinbutton", { name: "Obrażenia przed redukcją" });
    await user.clear(amount);
    await user.type(amount, "8");
    await user.selectOptions(screen.getByRole("combobox", { name: "Rodzaj obrażeń" }), "śmiertelne");
    await user.click(screen.getByRole("button", { name: "Rozlicz trafienie" }));
    await user.keyboard("{Escape}");

    expectCurrent("health", -6);
    expectCurrent("barrier", 5);
  });
});
