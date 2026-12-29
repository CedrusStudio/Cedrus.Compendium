import { expect, test } from '@playwright/test';
import { characterId, characterName, fixtureCharacter, mockApplication } from './fixtures';

test('opens a character from the keyboard and returns to the list', async ({ page }, testInfo) => {
  await mockApplication(page);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/characters');
  const link = page.locator(`a[href="/characters/${characterId}"]`).filter({ hasText: characterName });
  if (process.env.E2E_PRODUCTION === '1') {
    const prefetch = page.waitForRequest(request =>
      new URL(request.url()).pathname === `/characters/${characterId}` &&
      request.headers()['next-router-prefetch'] === '1');
    await Promise.all([prefetch, link.focus()]);
  } else {
    await link.focus();
  }
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/characters/${characterId}$`));
  const heading = page.getByRole('heading', { level: 1, name: fixtureCharacter().shortName, exact: true });
  await expect(heading).toBeVisible();
  await expect(page.getByRole('tabpanel').getByText(characterName, { exact: true })).toBeVisible();
  await expect(heading).toHaveCSS('text-align', 'center');
  const identity = page.getByRole('tabpanel').locator('header').filter({ has: heading });
  await identity.screenshot({ path: testInfo.outputPath('character-identity.png') });
  await page.goBack();
  await expect(link).toBeVisible();
  expect(errors).toEqual([]);
});

test('the shared save icon beside Back submits only the active character section', async ({ page }) => {
  await mockApplication(page);
  const character = { ...fixtureCharacter(), maneuvers: [], maneuversIds: [] };
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: character }));
  await page.goto(`/characters/${characterId}/edit`);

  const tabs = [
    [/^statystyki$/i, 'statistics'], [/^postać$/i, 'details'], [/^walka$/i, 'combat'],
    [/^wzmocnienia$/i, 'buffs'], [/^umiejętności$/i, 'talents'], [/^ekwipunek$/i, 'equipment'],
  ] as const;
  const save = page.getByRole('button', { name: 'Zapisz', exact: true });
  const back = page.getByRole('link', { name: 'Cofnij', exact: true });
  for (const [name, section] of tabs) {
    await page.getByRole('tab', { name }).click();
    const panel = page.getByRole('tabpanel');
    await expect(save).toHaveCount(1);
    await expect(panel.getByRole('button', { name: 'Zapisz', exact: true })).toHaveCount(0);
    await expect(save).toBeInViewport();
    await expect(back).toBeInViewport();
    const saveBox = (await save.boundingBox())!, backBox = (await back.boundingBox())!;
    expect(Math.abs(saveBox.y - backBox.y)).toBeLessThan(2);
    expect(backBox.x - saveBox.x - saveBox.width).toBeCloseTo(8, 0);
    await expect(back).toHaveAttribute('href', `/characters/${characterId}?tab=${section === 'details' ? 'character' : section}`);
    await expect(save.locator('svg.lucide-save')).toHaveCount(1);
    expect(await save.evaluate(button => (button as HTMLButtonElement).form === document.querySelector('[role="tabpanel"][data-state="active"] form'))).toBe(true);
    await save.hover();
    await save.focus();
    expect(await save.getAttribute('title')).toBeNull();
    expect(await save.getAttribute('aria-describedby')).toBeNull();
    await expect(page.getByRole('tooltip')).toHaveCount(0);

    const url = `/api/characters/${characterId}/${section}`;
    const { promise: release, resolve: finish } = Promise.withResolvers<void>();
    await page.route(`**${url}`, async route => {
      await release;
      await route.fallback();
    }, { times: 1 });
    try {
      const request = page.waitForRequest(request => request.method() === 'PUT');
      await save.press('Enter');
      expect(new URL((await request).url()).pathname).toBe(url);
      const saving = page.getByRole('button', { name: 'Zapisuję...' });
      await expect(saving).toBeDisabled();
      if (section === 'statistics') {
        await page.getByRole('tab', { name: /^postać$/i }).click();
        await expect(save).toBeEnabled();
        await page.getByRole('tab', { name }).click();
        await expect(saving).toBeDisabled();
      }
    } finally {
      finish();
    }
    await expect(save).toBeEnabled();
  }
  await back.click();
  await expect(page).toHaveURL(`/characters/${characterId}?tab=equipment`);
});

test('equipment add controls are named and append each draft item from the keyboard', async ({ page }, testInfo) => {
  await mockApplication(page);
  if (page.viewportSize()?.width === 320) await page.setViewportSize({ width: 320, height: 568 });
  const writes: string[] = [];
  page.on('request', request => {
    if (request.method() === 'PUT' && new URL(request.url()).pathname.endsWith('/equipment')) writes.push(request.url());
  });
  await page.goto(`/characters/${characterId}/edit?tab=equipment`);
  await expect(page.getByRole('button', { name: 'Switch to jasny' })).toBeVisible();
  const panel = page.getByRole('tabpanel');
  await expect(panel.getByRole('heading', { name: 'bronie', exact: true })).toBeVisible();

  const actions = [
    ['bronie', 'Nowa broń', 'Enter'],
    ['zbroje', 'Nowa zbroja', 'Space'],
    ['tarcze', 'Nowa tarcza', 'Enter'],
    ['wyposażenie', 'Nowy przedmiot', 'Space'],
    ['wierzchowce', 'Nowy wierzchowiec', 'Enter'],
  ] as const;
  const addControl = (category: string) => panel.getByRole('button', { name: `dodawanie — ${category}`, exact: true });
  for (const [category] of actions) {
    await expect.soft(addControl(category)).toHaveCount(1, { timeout: 1_000 });
  }
  expect(testInfo.errors).toHaveLength(0);

  for (const [category, item, key] of actions) {
    const add = addControl(category);
    await add.focus();
    await expect(add).toBeFocused();
    await page.keyboard.press(key);
    await expect(panel.getByText(item, { exact: true })).toHaveCount(1);
  }
  expect(writes).toEqual([]);
});
