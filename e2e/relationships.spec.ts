import { test, expect, type Page } from '@playwright/test';
import { mockApplication, characterName } from './fixtures';
import { expectPageFits } from './layout';

async function chooseCharacter(page: Page, path: string) {
  await mockApplication(page);
  await page.goto(`/compendium/${path}`);
  // The selector is server-rendered. Wait for the client controls before interacting.
  await expect(page.getByRole('button', { name: 'Switch to jasny' })).toBeVisible();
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

async function addPower(page: Page) {
  await page.getByRole('button', { name: /^(Utwórz moc lub więź|Zarządzaj mocami):/ }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: /nazwa/i }).fill('Północ');
  await dialog.getByRole('button', { name: 'Utwórz', exact: true }).click();
  await expect(dialog).toHaveCount(0);
}

test('power instances of the same specification have separate identities', async ({ page }, info) => {
  await chooseCharacter(page, 'powers');
  const dialog = page.getByRole('dialog');
  const writes: string[] = [];
  page.on('request', request => {
    if (request.url().includes('/compendium-powers/')) writes.push(request.url().split('/').at(-1)!);
  });
  await addPower(page);
  await addPower(page);
  expect(writes[0]).not.toBe(writes[1]);
  const open = page.getByRole('button', { name: /^Zarządzaj mocami:/ }).first();
  await open.click();
  await expectPageFits(page);
  await expect(page.locator('[data-sonner-toast][data-type=success]')).toHaveCount(0);
  await page.screenshot({ animations: 'disabled', path: info.outputPath('powers.png') });
  await dialog.getByRole('button', { name: 'Utwórz', exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ animations: 'disabled', path: info.outputPath('power-fields.png') });
  await dialog.getByRole('button', { name: /^Usuń tę instancję: #2/ }).click();
  await page.screenshot({ animations: 'disabled', path: info.outputPath('power-confirm.png') });
  await dialog.getByRole('button', { name: 'Usuń tę instancję', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await open.click();
  await dialog.getByRole('button', { name: /^Usuń tę instancję: #1/ }).click();
  await dialog.getByRole('button', { name: 'Usuń tę instancję', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Utwórz moc lub więź:/ }).first()).toBeEnabled();
  expect(writes).toEqual([writes[0], writes[1], writes[1], writes[0]]);
});

test('one spell belongs to two powers until its last assignment is detached', async ({ page }, info) => {
  await chooseCharacter(page, 'spells');
  const dialog = page.getByRole('dialog');
  const spell = page.getByRole('button', { name: /^(Przypisz zaklęcie|Przypisania zaklęcia):/ }).first();
  await spell.click();
  await dialog.getByRole('link', { name: 'Utwórz moc lub więź' }).click();
  await expect(page).toHaveURL(/\/compendium\/powers$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/compendium\/spells$/);
  await expect(dialog).toHaveCount(0);
  await spell.click();
  await dialog.getByRole('link', { name: 'Utwórz moc lub więź' }).click();
  await addPower(page);
  await addPower(page);
  await page.goto('/compendium/spells');

  const writes: string[] = [];
  page.on('request', request => {
    if (request.url().includes('/compendium-powers/') && request.url().includes('/spells/')) {
      writes.push(request.url().split('/').at(-3)!);
    }
  });
  const choose = async (label: RegExp) => {
    await spell.click();
    await dialog.getByRole('button', { name: label }).click();
    await expect(dialog).toHaveCount(0);
  };
  await choose(/^Dodaj do mocy: #1/);
  await choose(/^Dodaj do mocy: #2/);
  await expect(page.getByText('Na postaci · 2')).toBeVisible();

  await page.goto('/compendium/powers');
  await page.getByRole('button', { name: /^Zarządzaj mocami:/ }).first().click();
  await expect(dialog.getByRole('link', { name: 'Edytuj moce postaci' })).toHaveCount(2);
  await expect(dialog.getByRole('button', { name: /Usuń tę instancję/ })).toHaveCount(0);
  await expect(dialog).toContainText('Najpierw odepnij zaklęcia');
  await page.keyboard.press('Escape');
  await page.goto('/compendium/spells');
  const filter = page.getByRole('checkbox', { name: 'Tylko posiadane' });
  await filter.check();
  await choose(/^Odepnij od mocy: #1/);
  await expect(page.getByText('Na postaci · 1')).toBeVisible();
  await spell.click();
  await expect(dialog.getByRole('button', { name: /^Dodaj do mocy: #1/ })).toBeVisible();
  await expectPageFits(page);
  await expect(page.locator('[data-sonner-toast][data-type=success]')).toHaveCount(0);
  await page.screenshot({ animations: 'disabled', path: info.outputPath('spell-assignments.png') });
  await dialog.getByRole('button', { name: /^Odepnij od mocy: #2/ }).click();
  await expect(page.getByText('Ta postać nie ma elementów w tej kategorii.')).toBeVisible();
  await expect(filter).toBeFocused();
  await page.keyboard.press('Space');
  await expect(filter).not.toBeChecked();
  expect(writes[0]).not.toBe(writes[1]);
  expect(writes).toEqual([writes[0], writes[1], writes[0], writes[1]]);
});

for (const kind of ['races', 'powers'] as const) {
  test(`restore focus when the last owned row disappears in ${kind}`, async ({ page }) => {
    await chooseCharacter(page, kind);
    const dialog = page.getByRole('dialog');
    const filter = page.getByRole('checkbox', { name: 'Tylko posiadane' });
    if (kind === 'races') {
      await page.getByRole('button', { name: /^Ustaw rasę: Leśni/ }).click();
      await dialog.getByRole('button', { name: 'Ustaw rasę' }).click();
      await expect(dialog).toHaveCount(0);
    } else await addPower(page);
    await filter.check();
    const open = page.getByRole('button', { name: kind === 'races' ? /^Usuń rasę z postaci:/ : /^Zarządzaj mocami:/ }).first();
    await open.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(open).toBeFocused();
    await open.click();
    if (kind === 'powers') await dialog.getByRole('button', { name: /^Usuń tę instancję: #1/ }).click();
    await dialog.getByRole('button', { name: kind === 'races' ? 'Usuń rasę z postaci' : 'Usuń tę instancję', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('Ta postać nie ma elementów w tej kategorii.')).toBeVisible();
    await expect(filter).toBeFocused();
    await page.keyboard.press('Space');
    await expect(filter).not.toBeChecked();
  });
}
