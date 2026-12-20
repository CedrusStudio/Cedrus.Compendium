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
