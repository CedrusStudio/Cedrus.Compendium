import { expect, test } from '@playwright/test';
import { characterId, fixtureCharacter, mockApplication } from './fixtures';
import { expectPageFits } from './layout';

test('character actions fit one row and shields preview remaining reduction before choosing a hit', async ({ page }, testInfo) => {
  await mockApplication(page);
  const c = fixtureCharacter();
  const defense = {
    ...c.defenses[0], name: 'Królewska Smocza Zbroja', description: '',
    immunity: 2, resistance: 22, parry: 14, dodge: 10, block: 3, protection: 9, bonus: 0,
  };
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: {
    ...c, defenses: [defense, { ...defense, id: 'alternate', name: 'Lekka zbroja' }],
  } }));
  await page.goto(`/characters/${characterId}`);
  await page.getByRole('tab', { name: /^walka$/i }).click();
  const tabs = page.getByRole('tablist');
  const toolbar = tabs.locator('..');
  const actions = toolbar.locator('a, button:not([role="tab"])');
  await expect(actions).toHaveCount(6);
  await expect(toolbar.getByRole('link', { name: 'Duplikuj postać' })).toBeVisible();
  const tops = await actions.evaluateAll(items => items.map(el => el.getBoundingClientRect().top));
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(2);
  const layout = page.locator('[data-slot="character-layout"]');
  const top = await layout.evaluate(el => el.getBoundingClientRect().top);
  expect(await tabs.evaluate(el => el.getBoundingClientRect().top) - top).toBeLessThan(2);
  await page.screenshot({ path: testInfo.outputPath('character-header.png'), scale: 'css' });

  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const selector = page.getByRole('combobox', { name: /^Redukcja / });
  const card = page.locator('[data-slot="card"]').filter({ has: selector });
  await expect(selector).toHaveAccessibleName('Redukcja pełna: 36');
  await button('Zwiększ redukcję').click();
  await expect(selector).toHaveText('37');
  await card.screenshot({ path: testInfo.outputPath('defense.png'), scale: 'css' });

  const arrow = selector.locator('svg');
  await expect(arrow).toHaveCount(1);
  const trigger = await selector.boundingBox();
  const icon = await arrow.boundingBox();
  if (!trigger || !icon) throw new Error('Expected the reduction picker and its arrow');
  expect(trigger.x + trigger.width - icon.x - icon.width).toBeGreaterThanOrEqual(8);
  await selector.click({ position: { x: icon.x + icon.width / 2 - trigger.x, y: trigger.height / 2 } });
  const options = page.getByRole('listbox').getByRole('option', { name: /^Redukcja / });
  await expect(options).toHaveCount(3);
  for (const [index, label] of ['pełna: 37', 'blokowalna: 13', 'bezpośrednia: 10'].entries()) {
    const option = options.nth(index);
    await expect(option).toHaveAccessibleName(`Redukcja ${label}`);
    await expect(option.locator('svg:not(.lucide-check)')).toBeVisible();
  }
  await expectPageFits(page);
  await page.screenshot({ path: testInfo.outputPath('shields.png'), scale: 'css', animations: 'disabled' });
  await page.keyboard.press('Escape');
  await expect(selector).toBeFocused();
  await expect(selector).toHaveText('37');
  await selector.press('Enter');
  await page.getByRole('option', { name: 'Redukcja blokowalna: 13' }).click();
  await expect(selector).toHaveAccessibleName('Redukcja blokowalna: 13');
  await button('Otwórz rozliczenie trafienia').click();
  const sheet = page.getByRole('dialog', { name: 'Rozliczenie trafienia' });
  await expect(sheet.getByLabel('Rodzaj obrażeń')).toHaveValue('blokowane');
  await expect(sheet.getByLabel('Premia ogólna do redukcji')).toHaveValue('1');
  await sheet.getByLabel('Rodzaj obrażeń').selectOption('bezpośrednie');
  await page.keyboard.press('Escape');
  await expect(selector).toHaveAccessibleName('Redukcja bezpośrednia: 10');
  await button('Przywróć redukcję z profilu').click();
  await expect(selector).toHaveText('9');

  await button('Otwórz rozliczenie trafienia').click();
  await sheet.getByLabel('Obrażenia przed redukcją').fill('25');
  await sheet.getByRole('button', { name: 'Rozlicz trafienie' }).click();
  await expect(sheet.getByRole('status')).toContainText('redukcja 3');
  await page.keyboard.press('Escape');
  await expect(selector).toHaveText('6');
  await page.getByRole('checkbox', { name: 'Oszołomienie', exact: true }).check();
  await selector.press('Enter');
  await expect(options).toHaveCount(3);
  await expect(options.nth(0)).toHaveAccessibleName('Redukcja pełna: 19');
  await expect(options.nth(1)).toHaveAccessibleName('Redukcja blokowalna: 7');
  await expect(options.nth(2)).toHaveAccessibleName('Redukcja bezpośrednia: 6');
  await page.setViewportSize({ width: 1024, height: 768 });
  // Radix dismisses an open select on resize and returns focus to the trigger.
  await expect(options).toHaveCount(0);
  await expect(selector).toBeFocused();
  await expect(selector).toHaveAccessibleName('Redukcja bezpośrednia: 6');
  await expectPageFits(page);
  await selector.press('Enter');
  await expect(options.nth(2)).toBeFocused();
  await page.keyboard.press('Home');
  await expect(options.nth(0)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(selector).toHaveAccessibleName('Redukcja pełna: 19');
  await expect(selector).toBeFocused();
  const number = await selector.getByText('19', { exact: true }).boundingBox();
  const chevron = await arrow.boundingBox();
  if (!number || !chevron) throw new Error('Expected the amount and its arrow after resizing');
  expect(chevron.x - number.x - number.width).toBeGreaterThanOrEqual(8);
  expect(number.height).toBeLessThanOrEqual(trigger.height);
  await card.screenshot({ path: testInfo.outputPath('landscape-defense.png'), scale: 'css' });
});
