import { expect, test } from '@playwright/test';
import { characterName, mockApplication } from './fixtures';
import { expectPageFits } from './layout';

const captions: Record<string, { select: string; search: string; open: string; clear: string }> = {
  'pl-PL': { select: 'Wybierz postać', search: 'Szukaj po nazwie...', open: 'Otwórz kartę postaci', clear: 'Wyczyść wybór' },
  'de-DE': { select: 'Charakter wählen', search: 'nach name suchen...', open: 'Charakterbogen öffnen', clear: 'Auswahl aufheben' },
  'fr-FR': { select: 'Choisir un personnage', search: 'rechercher par nom...', open: 'Ouvrir la fiche du personnage', clear: 'Effacer la sélection' },
};
const language = process.env.NEXT_LANGUAGE ?? 'pl-PL';
const labels = captions[language] ?? {
  select: 'compendium_select_character', search: 'searchByName', open: 'compendium_open_character', clear: 'compendium_clear_character',
};

test('configured language survives hydration and the character selector actions fit', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await mockApplication(page);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/compendium/perks');
  await expect(page.locator('html')).toHaveAttribute('lang', language);
  const trigger = page.getByRole('button', { name: labels.select, exact: true });
  await expect(trigger).toBeVisible();
  await trigger.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: new RegExp(characterName) }).last().click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('textbox', { name: labels.search, exact: true })).toBeVisible();
  await page.getByRole('button', { name: new RegExp(characterName) }).first().click();
  await expect(dialog.getByRole('link', { name: labels.open, exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: labels.clear, exact: true })).toBeVisible();
  await expectPageFits(page);
  expect(errors).toEqual([]);
  await page.screenshot({ path: testInfo.outputPath('selector.png') });
});
