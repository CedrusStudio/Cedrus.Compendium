import { expect, test } from "@playwright/test";
import { characterId, characterName, fixtureCharacter, mockApplication, opponentId } from "./fixtures";
import { expectPageFits } from "./layout";
import { runScriptedDuel } from "./scriptedDuel";
import { trickRanks } from "../src/domain/combat-lab/engine/trickRules";

const entries = trickRanks.filter(r => r.rule === "throatCut" || r.rule === "assassinMove").map(r => ({
  id: r.rule, name: r.name, grade: r.grade, price: 1, description: r.description, castTime: r.castTime,
  cooldown: r.cooldown, tags: [...r.tags], structuredRequirements: [...(r.structuredRequirements ?? [])],
  replaces: [], effects: [],
}));

test("M13 shows a missing phantom die and honors the selected weapon and pool in a duel", async ({ page }) =>
{
  await mockApplication(page);
  const base = fixtureCharacter();
  const foe = "Borowit z Południowej Strażnicy";
  const weapon = { amount: 1, grade: 3, bonus: 1, isPhantom: false, critical: { range: 0, power: 1 } };
  const attack = {
    ...base.offenses[0], id: "pair", name: "Dwa ostrza",
    leadingWeapon: weapon, secondaryWeapon: { ...weapon, grade: 5 },
    damageBonus: { amount: 1, grade: 3, bonus: 0, isPhantom: false },
    additionalDamageBonus: { amount: 1, grade: 2, bonus: 0, isPhantom: false },
  };
  await page.route("**/api/search/" + characterId + "*", route => route.fulfill({ json: {
    ...base, maneuvers: entries, maneuversIds: entries.map(e => e.id), offenses: [attack], defaultOffenseId: attack.id,
    attributes: { ...base.attributes, initiative: { grade: 3, value: 30, bonus: 0, testBonus: 0 } },
  } }));
  await page.route("**/api/search/" + opponentId + "*", route => route.fulfill({ json: {
    ...base, id: opponentId, name: foe, shortName: "Borowit", maneuvers: [], maneuversIds: [],
  } }));

  await page.goto("/combat-lab");
  await page.getByRole("button", { name: characterName, exact: true }).first().click();
  await page.getByRole("button", { name: foe, exact: true }).last().click();
  const weaponChoice = page.getByRole("combobox", { name: "Ruch Skrytobójcy · broń" });
  await expect(weaponChoice).toContainText("Broń główna");
  await expect(page.getByRole("combobox", { name: /Podrzynanie/ })).toHaveCount(0);
  const rules = page.getByRole("button", { name: /Zakres reguł · pominięte/ }).first();
  if (await rules.getAttribute("aria-expanded") !== "true") await rules.click();
  await expect(page.getByText(/Podrzynanie wymaga kości broni i istniejącej widmowej kości obrażeń/).first()).toBeVisible();
  const icon = weaponChoice.locator("svg").last();
  await weaponChoice.scrollIntoViewIfNeeded();
  const bounds = await weaponChoice.boundingBox();
  const arrowBounds = await icon.boundingBox();
  await weaponChoice.click({ position: { x: arrowBounds!.x - bounds!.x + arrowBounds!.width / 2, y: bounds!.height / 2 } });
  await page.getByRole("option", { name: "Broń dodatkowa" }).click();
  const pool = page.getByRole("combobox", { name: "Ruch Skrytobójcy · zamieniana kość" });
  await pool.focus();
  await pool.press("Enter");
  await page.getByRole("option", { name: "Dodatkowe obrażenia" }).waitFor();
  await expect(page.getByRole("option", { name: "Obrażenia", exact: true })).toBeFocused();
  await page.keyboard.press("End");
  await expect(page.getByRole("option", { name: "Dodatkowe obrażenia" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(pool).toContainText("Dodatkowe obrażenia");
  await expect.poll(() => pool.evaluate(el => {
    const box = el.getBoundingClientRect();
    const arrow = el.querySelector("svg")!.getBoundingClientRect();
    const value = el.querySelector("[data-slot=select-value]")!.getBoundingClientRect();
    return box.right - arrow.right >= 11 && arrow.left - value.right >= 7 &&
      Math.abs((arrow.top + arrow.bottom - box.top - box.bottom) / 2) <= 1;
  })).toBe(true);
  await expectPageFits(page);
  await runScriptedDuel(page, "Ruch Skrytobójcy");
  const log = page.getByRole("region", { name: "Dziennik walki" });
  await expect(log.getByRole("listitem").filter({ hasText: /dodatkowe obrażenia k4 → broń dodatkowa k10/ }).first())
    .toBeVisible({ timeout: 20_000 });
  await expectPageFits(page);
});
