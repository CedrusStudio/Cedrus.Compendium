import { expect, test } from "@playwright/test";
import { mockApplication } from "./fixtures";

test("description warnings follow the draft without blocking a save", async ({ page }) => {
  await mockApplication(page, { admin: true });
  await page.goto("/compendium/maneuvers");
  await page.getByRole("button", { name: /^dodaj manewr$/i }).click();

  const editor = page.getByRole("dialog");
  await editor.locator('input[name="name"]').fill("Próba lodu");
  const description = editor.getByRole("textbox").and(editor.locator('[name="description"]'));
  const actionConflict = editor.getByText("Rodzaj akcji w opisie różni się od wybranego w formularzu.");
  const repeatedCooldown = editor.getByText("Opis powtarza odnowienie lub limit użycia wynikający z formularza.");
  const original = "Próba lodu (Nadnatychmiastowa, odnowienie 4). Efekt trwa do końca rundy.";
  await editor.locator('input[name="cooldown"]').fill("4");
  await description.fill(original);
  await expect(editor.getByText("Opis wygląda na skopiowany nagłówek.", { exact: false })).toBeVisible();
  await expect(actionConflict).toBeVisible();
  await expect(repeatedCooldown).toBeVisible();
  await expect(description).toHaveValue(original);

  await description.fill("Skróć odnowienie Uniku o 4 rundy. Efekt trwa do końca rundy.");
  await expect(actionConflict).toHaveCount(0);
  await expect(repeatedCooldown).toHaveCount(0);

  await description.fill(original);
  const saved = page.waitForRequest(request => new URL(request.url()).pathname === "/api/maneuvers" && request.method() === "POST");
  await editor.locator('button[type="submit"]').click();
  expect((await saved).postDataJSON()).toMatchObject({ description: original, cooldown: 4 });
});
