import { test, expect, type Page } from '@playwright/test';
import { mockApplication, characterName } from './fixtures';
import { expectPageFits } from './layout';

async function chooseCharacter(page: Page, path: string) {
  await mockApplication(page);
  await page.goto(`/compendium/${path}`);
  await page.getByRole('button', { name: 'Wybierz postać', exact: true }).click();
  await page.getByRole('region', { name: 'Wyszukaj postać' }).getByRole('button', { name: new RegExp(characterName) }).click();
}

for (const kind of ['weapons', 'armors', 'shields', 'inventory', 'mounts']) {
  test(`attach, filter and detach ${kind} without deleting the entry`, async ({ page }, info) => {
    await chooseCharacter(page, `equipment/${kind}`);
    const add = page.getByRole('button', { name: /^Przypisz do postaci:.*Aldara/ }).first();
    const detach = page.getByRole('button', { name: /^Odepnij od postaci:.*Aldara/ }).first();
    const writes: string[] = [];
    page.on('request', request => {
      if (['PUT', 'DELETE'].includes(request.method())) writes.push(request.method());
    });
    await add.click();
    await expect(detach).toBeEnabled();
    const filter = page.getByRole('checkbox', { name: 'Tylko posiadane' });
    await filter.check();
    await expect(detach).toBeEnabled();
    await expectPageFits(page);
    await page.screenshot({ path: info.outputPath(`${kind}.png`) });
    await detach.focus();
    await detach.press('Enter');
    await expect(page.getByText('Ta postać nie ma elementów w tej kategorii.')).toBeVisible();
    await expect(filter).toBeFocused();
    await expect(detach).toHaveCount(0);
    await filter.uncheck();
    await expect(add).toBeEnabled();
    expect(writes).toEqual(['PUT', 'PUT']);
  });
}

test('confirm, cancel, replace and clear the character race', async ({ page }, info) => {
  await chooseCharacter(page, 'races');
  const dialog = page.getByRole('dialog');
  const writes: { raceId: string | null; expectedRaceId: string | null }[] = [];
  page.on('request', request => {
    if (request.url().endsWith('/compendium-race')) writes.push(request.postDataJSON());
  });
  const forest = page.getByRole('button', { name: /^Ustaw rasę: Leśni/ });
  await expectPageFits(page);
  await expect.poll(() => page.locator('table').evaluateAll(tables =>
    tables.every(table => table.getBoundingClientRect().left >= 0 && table.getBoundingClientRect().right <= innerWidth)
  )).toBe(true);
  await forest.click();
  await dialog.getByRole('button', { name: 'Ustaw rasę' }).click();
  await expect(page.getByRole('button', { name: /^Usuń rasę z postaci: Leśni/ })).toBeFocused();
  const mountain = page.getByRole('button', { name: /^Zmień rasę: Górale/ });
  await mountain.click();
  await expect(dialog).toContainText('Leśni → Górale');
  await expectPageFits(page);
  await page.screenshot({ path: info.outputPath('race.png') });
  await page.keyboard.press('Escape');
  await expect(mountain).toBeFocused();
  expect(writes).toHaveLength(1);
  await mountain.click();
  await dialog.getByRole('button', { name: 'Zmień rasę' }).click();
  await page.getByRole('button', { name: /^Usuń rasę z postaci: Górale/ }).click();
  await expect(dialog).toContainText('Górale → Bez rasy');
  await dialog.getByRole('button', { name: 'Usuń rasę z postaci' }).click();
  await expect(forest).toBeEnabled();
  await expect(page.getByRole('button', { name: /^Ustaw rasę: Górale/ })).toBeFocused();
  expect(writes).toEqual([
    { raceId: expect.any(String), expectedRaceId: null },
    { raceId: expect.any(String), expectedRaceId: writes[0].raceId },
    { raceId: null, expectedRaceId: writes[1].raceId },
  ]);
});
