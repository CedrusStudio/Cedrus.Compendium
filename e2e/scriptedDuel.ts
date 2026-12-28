import { expect, type Page } from '@playwright/test';

export async function runScriptedDuel(page: Page, maneuvers: string) {
  const strategy = page.getByRole('combobox', { name: 'Strategia A', exact: true });
  await strategy.click();
  await page.getByRole('option', { name: 'Skryptowana (sekwencja manewrów)', exact: true }).click();
  // The closing select restores focus asynchronously. An immediate fill can
  // otherwise leave WebKit running a duel with an empty sequence.
  await expect(strategy).toBeFocused();
  const sequence = page.getByRole('textbox', { name: 'Strategia A · Sekwencja manewrów', exact: true });
  await sequence.click();
  await sequence.fill(maneuvers);
  const count = page.getByRole('spinbutton', { name: 'Liczba walk', exact: true });
  await count.fill('1');
  await expect(sequence).toHaveValue(maneuvers);
  await expect(count).toHaveValue('1');
  await page.getByRole('button', { name: 'Uruchom symulację', exact: true }).click();
}
