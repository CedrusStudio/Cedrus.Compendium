import { expect, test, type Page } from '@playwright/test';
import type { SearchEntityPayload } from '../src/common/global/SearchPayloads';
import { characterId, characterName, fixtureCharacter, mockApplication, opponentId } from './fixtures';
import { expectPageFits } from './layout';

const path = '/compendium/perks';
const perk = (id: string, name: string) => ({
  id, name, grade: 1, price: 2, description: 'Przykładowy opis atutu.',
  tags: ['walka'], structuredRequirements: [], replaces: [], characterIds: [],
});

test.beforeEach(async ({ page }) => {
  await mockApplication(page);
  if (page.viewportSize()?.width === 320) await page.setViewportSize({ width: 320, height: 568 });
  if (page.viewportSize()?.width === 390) await page.setViewportSize({ width: 390, height: 844 });
});

async function selectCharacter(page: Page, name: RegExp) {
  await page.getByRole('button', { name: /^(Wybierz postać|Postać:)/ }).click();
  await page.getByRole('region', { name: 'Wyszukaj postać' }).getByRole('button', { name }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
}

test('M01 latest search combines name, rank and facet; return restores character scope', async ({ page }, testInfo) => {
  let releaseOldSearch!: () => void;
  const oldSearch = new Promise<void>(resolve => { releaseOldSearch = resolve; });

  const result = 'Najnowszy atut';
  await page.route('**/api/search', async route => {
    const body: SearchEntityPayload = route.request().postDataJSON();
    if (body.entity !== 'perk') return route.fallback();
    if (body.search?.name === 'starszy') {
      await oldSearch;
      return route.fulfill({ json: [perk('old', 'Stary wynik')] });
    }
    const matches = body.search?.name === 'najnowszy' && body.search?.grade === 1 &&
      body.tagFacetFilters?.some(filter => filter.tags.includes('defensywa'));
    await route.fulfill({ json: matches ? [perk('latest', result)] : [] });
  });
  await page.goto(path);
  const search = page.getByRole('textbox', { name: 'Szukaj po nazwie...' });
  await expect(page.getByRole('button', { name: 'Switch to jasny' })).toBeVisible();
  try {
    await Promise.all([
      page.waitForRequest(request => new URL(request.url()).pathname === '/api/search' &&
        request.postDataJSON()?.search?.name === 'starszy', { timeout: 10_000 }),
      search.fill('starszy'),
    ]);
    await search.fill('najnowszy');
    await page.getByRole('spinbutton', { name: 'ranga', exact: true }).fill('1');
    await page.getByRole('button', { name: 'Filtry', exact: true }).click();
    await page.getByRole('button', { name: 'Filtruj', exact: true }).click();
    const filter = page.locator('[data-slot="popover-content"]');
    await filter.getByRole('button', { name: /Rola/ }).click();
    await filter.getByRole('button', { name: 'tylko', exact: true }).first().click();
    await page.keyboard.press('Escape');
    await expect(page.getByText(`${result} 1`, { exact: true })).toBeVisible();
  } finally { releaseOldSearch(); }
  await page.waitForLoadState('networkidle');
  await expect(page.getByText('Stary wynik 1', { exact: true })).toHaveCount(0);
  await expectPageFits(page);
  await page.screenshot({ path: testInfo.outputPath('latest-search.png') });
  await selectCharacter(page, /Aldara/);
  const character = page.getByRole('button', { name: `Postać: ${characterName}`, exact: true });
  await character.click();
  await page.getByRole('link', { name: 'Otwórz kartę postaci' }).click();
  await expect(page).toHaveURL(new RegExp(`/characters/${characterId}$`));
  await page.goBack();
  await expect(page).toHaveURL(/\/compendium\/perks\?search=najnowszy$/);
  await expect(character).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden();
  // Browser history restores the prior list and its active filters.
  await expect(search).toHaveValue('najnowszy');
  await expect(page.getByRole('button', { name: 'Rola: defensywa', exact: true })).toBeVisible();
  await expect(page.getByText('Najnowszy atut 1', { exact: true })).toBeVisible();
  await expect(page.getByRole('spinbutton', { name: 'ranga', exact: true })).toHaveValue('1');
  await expectPageFits(page);
});

test('M02 switching a selected character clears stale rows and restarts paging', async ({ page }, testInfo) => {
  const firstOwned = Array.from({ length: 11 }, (_, index) => perk(`owned-a-${index}`, `Atut-A-${index}`));
  const secondOwned = [perk('owned-b', 'Atut-B')];
  const all = [...firstOwned, ...secondOwned];
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: {
    ...fixtureCharacter(), perks: firstOwned, perksIds: firstOwned.map(item => item.id),
  } }));
  let holdOpponent: (() => void) | undefined;
  let delayOpponent = false;
  await page.route(`**/api/search/${opponentId}*`, async route => {
    if (delayOpponent) await new Promise<void>(resolve => { holdOpponent = resolve; });
    await route.fulfill({ json: {
      ...fixtureCharacter(), id: opponentId, name: 'Borowit z Południowej Strażnicy', shortName: 'Borowit',
      perks: secondOwned, perksIds: secondOwned.map(item => item.id),
    } });
  });
  const calls: SearchEntityPayload[] = [];
  await page.route('**/api/search', async route => {
    const body: SearchEntityPayload = route.request().postDataJSON();
    if (body.entity !== 'perk') return route.fallback();
    calls.push(body);
    const ids = body.search?.id;
    const entries = ids && typeof ids === 'object' && 'anyOf' in ids ? all.filter(item => ids.anyOf.includes(item.id)) : all;
    const pagination = body.pagination;
    const offset = pagination && 'pageNumber' in pagination ? (pagination.pageNumber - 1) * pagination.pageSize : 0;
    await route.fulfill({ json: entries.slice(offset, offset + (pagination?.pageSize ?? 10)) });
  });
  await page.goto(path);
  await selectCharacter(page, /Aldara/);
  const owned = page.getByRole('checkbox', { name: 'Tylko posiadane' });
  await owned.check();
  await expect(page.getByText('Atut-A-0 1', { exact: true })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.getByText('Atut-A-10 1', { exact: true })).toBeVisible();
  delayOpponent = true;
  try {
    await selectCharacter(page, /Borowit/);
    await expect.poll(() => !!holdOpponent).toBe(true);
    await expect(page.getByText('Atut-A-0 1', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Atut-A-10 1', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('status').filter({ hasText: 'nie znaleziono' })).toHaveCount(0);
  } finally { holdOpponent?.(); }
  await expect(page.getByText('Atut-B 1', { exact: true })).toBeVisible();
  await expect(owned).toBeChecked();
  const ownedRequest = calls.at(-1)!;
  expect(ownedRequest.search?.id).toEqual({ anyOf: ['owned-b'] });
  expect(ownedRequest.pagination).toMatchObject({ pageNumber: 1 });
  await page.screenshot({ path: testInfo.outputPath('switched-owned-scope.png') });
  await owned.uncheck();
  await expect(page.getByText('Atut-A-0 1', { exact: true })).toBeVisible();
  const unfilteredRequest = calls.at(-1)!;
  expect(unfilteredRequest.search?.id).toBeUndefined();
  expect(unfilteredRequest.pagination).toMatchObject({ pageNumber: 1 });
  await expectPageFits(page);
});

test('M03 validation, rejected draft and single successful retry at a short height', async ({ page, browserName }, testInfo) => {
  const requests: string[] = [];
  let releaseFailure!: () => void;
  const failure = new Promise<void>(resolve => { releaseFailure = resolve; });
  await page.route(`**/api/characters/${characterId}/details`, async route => {
    requests.push(route.request().method());
    if (requests.length > 1) return route.fallback();
    await failure;
    await route.fulfill({ status: 409, json: { message: 'Kontrolowany konflikt formularza' } });
  });
  const original = page.viewportSize()!;
  await page.goto(`/characters/${characterId}/edit?tab=character`);
  const description = page.locator('textarea[name="description"]');
  const save = page.getByRole('button', { name: 'Zapisz', exact: true });
  const text = 'Mobilna zmiana opisu zachowana po odrzuceniu.';
  await description.fill('x');
  await page.setViewportSize({ width: original.width, height: 390 });
  await save.click();
  await expect(description).toBeFocused();
  await expect(page.getByText('Opis musi mieć co najmniej 2 znaki.', { exact: true })).toBeVisible();
  expect(requests).toEqual([]);
  await expectPageFits(page);
  await page.screenshot({ path: testInfo.outputPath('validation.png'), fullPage: true });
  await description.fill(text);
  try {
    if (browserName === 'chromium' && original.width < 640) {
      await save.scrollIntoViewIfNeeded();
      const bounds = (await save.boundingBox())!;
      await page.touchscreen.tap(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      await page.touchscreen.tap(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    } else await save.click();
    await expect(page.getByRole('button', { name: /zapisuję/i })).toBeDisabled();
    expect(requests).toEqual(['PUT']);
  } finally { releaseFailure(); }
  await expect(save).toBeEnabled();
  const rejection = page.getByText('Kontrolowany konflikt formularza', { exact: true });
  await expect(rejection).toBeInViewport();
  await expect.poll(() => rejection.evaluate(element => {
    const bounds = element.getBoundingClientRect();
    return bounds.left >= 0 && bounds.right <= innerWidth + 1;
  })).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('rejected-draft.png') });
  await expect(description).toHaveValue(text);
  const editorUrl = new URL(page.url());
  // Reloading during the post-save refresh can trigger a competing Next.js navigation.
  const [saveResponse, refreshResponse] = await Promise.all([
    page.waitForResponse(response =>
      new URL(response.url()).pathname === `/api/characters/${characterId}/details`
      && response.request().method() === 'PUT'),
    page.waitForResponse(response => {
      const request = response.request();
      const url = new URL(request.url());
      const headers = request.headers();
      return url.origin === editorUrl.origin
        && url.pathname === editorUrl.pathname
        && url.searchParams.get('tab') === editorUrl.searchParams.get('tab')
        && headers.rsc === '1'
        && !headers['next-router-prefetch']
        && !headers['next-router-segment-prefetch'];
    }),
    save.click(),
  ]);
  expect(saveResponse.status()).toBe(200);
  expect(refreshResponse.status()).toBe(200);
  // Chromium may stop consuming the RSC stream after the shell (ERR_ABORTED).
  // WebKit needs the completed response before starting the hard navigation.
  if (browserName === 'webkit') expect(await refreshResponse.finished()).toBeNull();
  await expect(save).toBeEnabled();
  await page.reload();
  await expect(description).toHaveValue(text);
  expect(requests).toEqual(['PUT', 'PUT']);
});

test('M04 character selector scrolls locally and Escape returns focus after rotation', async ({ page }, testInfo) => {
  await page.goto(path);
  const trigger = page.getByRole('button', { name: 'Wybierz postać', exact: true });
  const dialog = page.getByRole('dialog');
  await expect(page.getByRole('button', { name: 'Switch to jasny' })).toBeVisible();
  await trigger.press('Enter');
  await expect(dialog).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await expectPageFits(page);
  await expect.poll(() => dialog.evaluate(element => element.scrollHeight - element.clientHeight)).toBeGreaterThan(0);
  await dialog.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeInViewport();
  await page.keyboard.press('Tab');
  await expect(dialog.locator(':focus')).toHaveCount(1);
  await page.screenshot({ path: testInfo.outputPath('rotated-selector.png') });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expectPageFits(page);
});

test('M05 empty perk search differs from an error and retry clears loading', async ({ page }, testInfo) => {
  let fail = true;
  await page.route('**/api/search', async route => {
    const body: SearchEntityPayload = route.request().postDataJSON();
    if (body.entity !== 'perk') return route.fallback();
    await route.fulfill(fail ? { status: 500, json: { error: 'Kontrolowany błąd wyszukiwania' } } : { json: [] });
  });
  await page.goto(path);
  const error = page.getByRole('alert').filter({ hasText: 'Błąd' });
  const empty = page.getByRole('status').filter({ hasText: 'nie znaleziono' });
  await expect(error).toBeVisible();
  await expect(empty).toHaveCount(0);
  await expectPageFits(page);
  await error.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('search-error.png') });
  fail = false;
  await page.getByRole('button', { name: 'Spróbuj ponownie', exact: true }).click();
  await expect(error).toHaveCount(0);
  await expect(empty).toBeVisible();
  await expectPageFits(page);
  await empty.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('search-empty.png') });
});

test('M06 main controls stay reachable at 200% root text size in light and dark', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(path);
  const search = page.getByRole('textbox', { name: 'Szukaj po nazwie...' });
  await expect(search).toBeVisible();
  // Relative text and spacing scale as with a larger browser default font size.
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  await expectPageFits(page);
  await search.fill('Strażnik');
  const select = page.getByRole('button', { name: 'Wybierz postać', exact: true });
  await select.click();
  const dialog = page.getByRole('dialog');
  await expectPageFits(page);
  const candidate = dialog.getByRole('region', { name: 'Wyszukaj postać' }).getByRole('button', { name: /Aldara/ });
  await candidate.scrollIntoViewIfNeeded();
  await expect(candidate).toBeInViewport();
  await candidate.click();
  const selected = page.getByRole('button', { name: `Postać: ${characterName}`, exact: true });
  await selected.click();
  await expect(dialog.getByRole('link', { name: 'Otwórz kartę postaci', exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Wyczyść wybór', exact: true })).toBeVisible();
  await expectPageFits(page);
  await page.screenshot({ path: testInfo.outputPath('large-text-dark.png') });
  await page.keyboard.press('Escape');
  await expect(selected).toBeFocused();
  await expect(page.getByRole('link', { name: 'Strona główna', exact: true })).toHaveAttribute('href', '/');
  await page.getByRole('button', { name: 'Switch to jasny' }).click();
  await expect(page.locator('html')).toHaveClass(/light/);
  await expect(search).toHaveValue('Strażnik');
  await expectPageFits(page);
  await page.screenshot({ path: testInfo.outputPath('large-text-light.png') });
});

test('M07 named print action opens a locally scrollable A4 preview and returns to the card', async ({ page }, testInfo) => {
  test.skip((page.viewportSize()?.width ?? 390) >= 1024, 'Phone exercises local preview scrolling');
  await page.goto(`/characters/${characterId}`);
  await page.getByRole('link', { name: 'Karta do druku', exact: true }).click();
  const preview = page.getByRole('region', { name: 'Podgląd karty A4 — przewijanie poziome' });
  await expect(preview).toContainText(characterName);
  await expect(preview).toContainText('50');
  await preview.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => preview.evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
  await expectPageFits(page);
  await page.screenshot({ path: testInfo.outputPath('sheet-local-scroll.png') });
  await page.getByRole('link', { name: 'Wróć do postaci', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/characters/${characterId}$`));
  await expect(page.getByRole('heading', { level: 1, name: fixtureCharacter().shortName, exact: true })).toBeVisible();
});
