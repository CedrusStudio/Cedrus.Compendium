import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { SweepingStrikePanel } from "./SweepingStrikePanel";

it("resolves one entered roll for the chosen targets and changes the limit with the rank", async () =>
{
  const user = userEvent.setup();
  render(<SweepingStrikePanel />);

  const rank = screen.getByRole("combobox", { name: "Ranga manewru" });
  const targets = screen.getByRole("combobox", { name: "Liczba celów" });
  expect(within(targets).getAllByRole("option").map(option => option.textContent)).toEqual(["2"]);
  await user.selectOptions(rank, "3");
  await user.selectOptions(targets, "4");
  expect(screen.getByRole("group", { name: "Cel dodatkowy 3" })).toBeVisible();
  await user.selectOptions(rank, "1");
  expect(targets).toHaveValue("2");
  expect(screen.queryByRole("group", { name: "Cel dodatkowy 2" })).not.toBeInTheDocument();

  const submit = screen.getByRole("button", { name: "Rozlicz cios" });
  await user.click(submit);
  expect(screen.getByRole("alert")).toHaveTextContent("Wpisz wynik każdej dodanej kości");

  const first = within(screen.getByRole("group", { name: "Kość 1" }));
  fireEvent.change(first.getByLabelText("Wynik kości"), { target: { value: "7" } });
  fireEvent.change(first.getByLabelText("Premia na kość"), { target: { value: "2" } });
  fireEvent.change(first.getByLabelText("Premia krytyczna"), { target: { value: "3" } });
  await user.click(screen.getByRole("button", { name: "Dodaj kość" }));
  const second = within(screen.getByRole("group", { name: "Kość 2" }));
  fireEvent.change(second.getByLabelText("Wynik kości"), { target: { value: "4" } });
  await user.click(second.getByLabelText("Kość widmowa"));
  fireEvent.change(screen.getByLabelText("Stała premia do ciosu"), { target: { value: "1" } });

  const main = within(screen.getByRole("group", { name: "Cel główny" }));
  fireEvent.change(main.getByLabelText("Niewrażliwość"), { target: { value: "1" } });
  fireEvent.change(main.getByLabelText("Aktualne PŻ"), { target: { value: "10" } });
  fireEvent.change(main.getByLabelText("Aktualna bariera"), { target: { value: "1" } });
  const extra = within(screen.getByRole("group", { name: "Cel dodatkowy 1" }));
  fireEvent.change(extra.getByLabelText("Aktualne PŻ"), { target: { value: "9" } });
  fireEvent.change(extra.getByLabelText("Odporność"), { target: { value: "2" } });
  fireEvent.change(extra.getByLabelText("Redukcja krytyka"), { target: { value: "2" } });

  await user.click(submit);
  expect(screen.queryByRole("alert")).toBeNull();
  const results = within(screen.getByRole("status"));
  expect(results.getByRole("heading", { name: "Wyniki ciosu" })).toBeVisible();
  expect(results.getAllByText("Pominięte kości").map(term => term.nextElementSibling?.textContent)).toEqual(["1", "Brak"]);
  expect(results.getAllByText("Ubytek bariery").map(term => term.nextElementSibling?.textContent)).toEqual(["1", "0"]);
  expect(results.getAllByText("Obrażenia przed redukcją krytyka").map(term => term.nextElementSibling?.textContent)).toEqual(["5", "17"]);
  expect(results.getAllByText("Obrażenia przed obroną").map(term => term.nextElementSibling?.textContent)).toEqual(["5", "15"]);
  expect(results.getAllByText("Pozostałe PŻ").map(term => term.nextElementSibling?.textContent)).toEqual(["8", "3"]);

  await user.click(second.getByRole("button", { name: "Usuń kość 2" }));
  expect(screen.queryByRole("heading", { name: "Wyniki ciosu" })).toBeNull();
  expect(screen.queryByRole("group", { name: "Kość 2" })).toBeNull();
});

it("reports an out-of-range sum and lets the user correct the roll", async () =>
{
  const user = userEvent.setup();
  render(<SweepingStrikePanel />);
  const flatBonus = screen.getByLabelText("Stała premia do ciosu");
  fireEvent.change(flatBonus, { target: { value: String(Number.MAX_SAFE_INTEGER) } });
  fireEvent.change(screen.getByLabelText("Wynik kości"), { target: { value: "1" } });
  fireEvent.change(screen.getByLabelText("Premia na kość"), { target: { value: "1" } });
  for (const health of screen.getAllByLabelText("Aktualne PŻ"))
    fireEvent.change(health, { target: { value: "0" } });

  const submit = screen.getByRole("button", { name: "Rozlicz cios" });
  await user.click(submit);
  expect(screen.getByRole("alert")).toHaveTextContent("Suma lub wynik przekracza zakres dokładnych liczb całkowitych");
  expect(screen.queryByRole("heading", { name: "Wyniki ciosu" })).toBeNull();

  fireEvent.change(flatBonus, { target: { value: "0" } });
  await user.click(submit);
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getAllByText("Pozostałe PŻ").map(term => term.nextElementSibling?.textContent)).toEqual(["-1", "-1"]);
});
