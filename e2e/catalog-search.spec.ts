import { expect, test, type Page } from '@playwright/test';
import { mockApplication } from './fixtures';
import { expectPageFits } from './layout';
import { defaultManeuver, type Maneuver } from '../src/domain/characters/combat/Maneuver';
import { defaultPerk } from '../src/domain/characters/Perk';
import { defaultStance, defaultState } from '../src/domain/characters/combat/Mode';
import { CreateDefaultSpell } from '../src/domain/characters/combat/Power';
import { bestiaryDescription, bestiaryRanks } from '../src/domain/combat-lab/engine/bestiaryRules';
import { duelRanks } from '../src/domain/combat-lab/engine/duelRules';
import type { SearchEntityPayload } from '../src/common/global/SearchPayloads';

type CatalogRow = { id: string; name: string };

async function mockCatalog<T extends CatalogRow>(page: Page, entity: string, rows: T[]) {
  await mockApplication(page, { admin: false });
  const requests: SearchEntityPayload[] = [];
  await page.route('**/api/search', route => {
    const request = route.request().postDataJSON() as SearchEntityPayload;
    if (request.entity !== entity) return route.fallback();
    requests.push(request);
    const name = request.search?.name;
    const results = typeof name === 'string'
      ? rows.filter(row => row.name.toLowerCase().includes(name.toLowerCase()))
      : typeof name === 'object' && name !== null && 'anyOf' in name
        ? rows.filter(row => name.anyOf.includes(row.name))
        : rows;
    const pagination = request.pagination;
    if (!pagination || !('pageNumber' in pagination)) return route.fulfill({ json: results });
    const start = (pagination.pageNumber - 1) * pagination.pageSize;
    return route.fulfill({ json: results.slice(start, start + pagination.pageSize) });
  });
  return requests;
}

const nameSearch = (page: Page) => page.getByRole('textbox', { name: 'Szukaj po nazwie...' });

const deepLinks = [
  { section: 'maneuvers', entity: 'maneuver', name: 'Bariera Wampiryzmu', base: defaultManeuver },
  { section: 'maneuvers', entity: 'maneuver', name: 'Przeszycie', base: defaultManeuver },
  { section: 'perks', entity: 'perk', name: 'Czyrakownik', base: defaultPerk },
  { section: 'stances', entity: 'stance', name: 'Postawa Wojmistrza', base: defaultStance },
  { section: 'states', entity: 'state', name: 'Wir Walki', base: defaultState },
  { section: 'spells', entity: 'spell', name: 'Płaszcz Mocy', base: CreateDefaultSpell() },
];

for (const { section, entity, name, base } of deepLinks) {
  test(`${section} opens ${name} with the first client search narrowed`, async ({ page }) => {
    const requests = await mockCatalog(page, entity, [
      { ...base, id: 'target', name, grade: 1 },
      { ...base, id: 'unrelated', name: 'Inny wpis', grade: 1 },
    ]);
    await page.goto(`/compendium/${section}?search=${encodeURIComponent(name)}`);
    await expect(nameSearch(page)).toHaveValue(name);
    await expect(page.getByText(`${name} 1`, { exact: true })).toBeVisible();
    expect(requests[0]).toMatchObject({ search: { name }, pagination: { pageNumber: 1 } });
    await expect(page.getByText('Inny wpis 1', { exact: true })).toHaveCount(0);
  });
}

test('scoping an uncached perk group leaves its ranks expanded', async ({ page }) => {
  await mockCatalog(page, 'perk', [1, 2].map(grade => ({
    ...defaultPerk, id: 'rank-' + grade, name: 'Czyrakownik', grade,
  })));
  await page.goto('/compendium/perks');
  await expect(page.getByText('Czyrakownik 1', { exact: true })).toBeVisible();
  await page.getByTitle('Grupuj według nazwy').click();
  await page.getByRole('button', { name: 'Zawęź do grupy „Czyrakownik”' }).click();
  await expect(page.getByRole('button', { name: 'Wybrana grupa „Czyrakownik”' })).toBeDisabled();
  await expect(page.getByText('Czyrakownik 2', { exact: true })).toBeVisible();
});

test('quick rank edits keep the first page and block stale filtered pagination', async ({ page }) => {
  const requests = await mockCatalog(page, 'maneuver', Array.from({ length: 10 }, (_, index) => ({
    ...defaultManeuver, id: 'rank-' + index, name: 'Manewr ' + index, grade: 1,
  })));
  await page.goto('/compendium/maneuvers');
  await expect(page.getByText('Manewr 0 1', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Filtry' }).click();
  await page.getByRole('combobox', { name: 'Załadowane manewry' }).selectOption('stored');
  const more = page.getByRole('button', { name: 'Wczytaj więcej manewrów' });
  await expect(more).toBeEnabled();
  const rank = page.getByRole('spinbutton');
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 2000));
  await rank.fill('2');
  await expect(more).toBeDisabled();
  await rank.fill('');
  await expect(page.getByText('Manewr 0 1', { exact: true })).toBeVisible();
  await expect(more).toBeEnabled();
  await rank.fill('1');
  await page.clock.resume();
  await expect.poll(() => requests.length).toBe(2);
  expect(requests[1]?.pagination).toMatchObject({ pageNumber: 1 });
});

test('catalog history restores text, exact groups and cleared searches', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && /hydration|cannot update a component/i.test(message.text())) errors.push(message.text());
  });
  const rows = ['Przeszycie', 'Przeszycie księżycowe', 'Łaska', 'Łaska władcy'].map((name, index) => ({
    ...defaultManeuver, id: `history-${index}`, name,
  }));
  const requests = await mockCatalog(page, 'maneuver', rows);
  await page.goto('/compendium/maneuvers?search=Przeszycie&source=fixture#catalog');
  await expect(page.getByText('Przeszycie księżycowe 1', { exact: true })).toBeVisible();
  await page.getByTitle('Grupuj według nazwy').click();
  await page.getByRole('button', { name: 'Zawęź do grupy „Przeszycie”' }).click();
  await expect(page.getByRole('button', { name: 'Wybrana grupa „Przeszycie”' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Zawęź do grupy „Przeszycie księżycowe”' })).toHaveCount(0);
  await expect.poll(() => requests.at(-1)).toMatchObject({
    search: { name: { anyOf: ['Przeszycie'] } }, pagination: { pageNumber: 1 },
  });
  expect(new URL(page.url()).searchParams.get('group')).toBe('1');

  await nameSearch(page).fill('Łaska');
  await expect(page.getByRole('button', { name: 'Zawęź do grupy „Łaska władcy”' })).toBeVisible();
  expect(new URL(page.url()).searchParams.get('search')).toBe('Łaska');
  expect(new URL(page.url()).searchParams.has('group')).toBe(false);
  await nameSearch(page).fill('');
  await expect(page.getByRole('button', { name: 'Zawęź do grupy „Przeszycie księżycowe”' })).toBeVisible();
  expect(new URL(page.url()).searchParams.has('search')).toBe(false);
  expect(new URL(page.url()).searchParams.get('source')).toBe('fixture');
  expect(new URL(page.url()).hash).toBe('#catalog');

  await page.goBack();
  await expect(nameSearch(page)).toHaveValue('Łaska');
  await expect(page.getByRole('button', { name: 'Zawęź do grupy „Łaska władcy”' })).toBeVisible();
  await page.goBack();
  await expect(nameSearch(page)).toHaveValue('Przeszycie');
  await expect(page.getByRole('button', { name: 'Wybrana grupa „Przeszycie”' })).toBeDisabled();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Wybrana grupa „Przeszycie”' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Zawęź do grupy „Przeszycie księżycowe”' })).toHaveCount(0);
  await page.goForward();
  await expect(nameSearch(page)).toHaveValue('Łaska');
  await page.goForward();
  await expect(nameSearch(page)).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Zawęź do grupy „Przeszycie księżycowe”' })).toBeVisible();
  await expectPageFits(page);
  expect(errors).toEqual([]);
});

test('catalog bars share edges and controls with and without ranks', async ({ page }) => {
  await mockApplication(page, { admin: false });
  const unranked = ['powers', 'races', ...['weapons', 'armors', 'shields', 'inventory', 'mounts'].map(name => 'equipment/' + name)];
  const width = page.viewportSize()!.width;
  const inset = width >= 640 ? 16 : 12;
  for (const section of ['maneuvers', 'perks', 'spells', 'stances', 'states', ...unranked]) {
    await test.step(section, async () => {
      await page.goto('/compendium/' + section);
      const bar = page.locator('[data-slot="list-header"]').filter({ visible: true });
      const filters = bar.getByRole('button', { name: 'Filtry', exact: true });
      await expect(filters).toHaveAttribute('aria-expanded', 'false');
      await expect(bar.getByRole('spinbutton')).toHaveCount(unranked.includes(section) ? 0 : 1);
      await expect.poll(() => bar.evaluate(header => {
        const name = header.querySelector('input[name=search]')?.getBoundingClientRect();
        const add = header.querySelector('[data-slot=sheet-trigger]')?.getBoundingClientRect();
        const toggle = header.querySelector('button[aria-controls]')?.getBoundingClientRect();
        return name && add && toggle && [name.left, innerWidth - add.right, name.height - add.height, name.height - toggle.height];
      })).toEqual([inset, inset, 0, 0]);
      await filters.click();
      const quickTags = bar.getByRole('button', { name: 'Szybkie tagi' });
      await expect(quickTags).toBeVisible();
      await quickTags.click();
      // A hidden quick tag section must not reserve a trailing row gap.
      await expect.poll(() => filters.evaluate(toggle => {
        const panel = document.getElementById(toggle.getAttribute('aria-controls')!)?.firstElementChild;
        if (!panel) return null;
        const rows = [...panel.children].filter(row => row.getClientRects().length);
        const box = panel.getBoundingClientRect();
        const top = rows[0].getBoundingClientRect().top - box.top;
        const bottom = box.bottom - rows.at(-1)!.getBoundingClientRect().bottom;
        return top === bottom && top > 0 && top <= 9;
      })).toBe(true);
      await expectPageFits(page);
      await filters.click();
      await expect(bar.getByRole('button', { name: 'Szybkie tagi' })).toBeHidden();
    });
  }
});

test('the weapon style selection narrows results and can be removed from the compact bar', async ({ page }) => {
  const requests = await mockCatalog(page, 'weapon', []);
  await page.goto('/compendium/equipment/weapons');
  const filters = page.getByRole('button', { name: /^Filtry/ });
  await filters.click();
  const style = page.getByRole('combobox', { name: 'Styl broni' });
  await style.selectOption('Półtoraręczny');
  await expect.poll(() => requests.at(-1)?.search?.style).toBe('Półtoraręczny');
  await filters.click();
  await expect(filters).toHaveAccessibleName('Filtry (1)');
  await page.getByRole('button', { name: 'Usuń filtr Półtoraręczny' }).click();
  await filters.click();
  await expect(style).toHaveValue('All');
  await expectPageFits(page);
});

test('the compact bar keeps selections visible and allows keyboard dismissal', async ({ page }) => {
  await mockCatalog(page, 'maneuver', [{ ...defaultManeuver, id: 'arrow', name: 'Strzał' }]);
  await page.goto('/compendium/maneuvers?search=Strzał');
  const filters = page.getByRole('button', { name: /^Filtry/ });
  const loaded = page.getByRole('combobox', { name: 'Załadowane manewry' });
  await expect(filters).toHaveAttribute('aria-expanded', 'false');
  await expect(loaded).toBeHidden();
  await filters.click();
  await page.getByRole('button', { name: 'Standardowa', exact: true }).click();
  await loaded.selectOption('stored');
  await loaded.press('Escape');
  await expect(filters).toBeFocused();
  await expect(filters).toHaveAccessibleName('Filtry (2)');
  await expect(loaded).toBeHidden();
  await expectPageFits(page);
  await page.getByRole('button', { name: 'Usuń filtr Standardowa' }).click();
  await expect(filters).toHaveAccessibleName('Filtry (1)');
  await expect(page.getByRole('button', { name: 'Usuń filtr Bez zapisanych efektów' })).toBeVisible();
  await page.getByRole('button', { name: 'Wyczyść filtry' }).click();
  await expect(filters).toHaveAccessibleName('Filtry');
  await expect(nameSearch(page)).toHaveValue('Strzał');
  await page.getByRole('button', { name: 'Wyczyść nazwę' }).click();
  await expect(nameSearch(page)).toBeFocused();
  await expect(nameSearch(page)).toHaveValue('');
  await expect(page).toHaveURL(/\/compendium\/maneuvers$/);
});

test('maneuver filters distinguish a Lab rule from missing stored effects', async ({ page }) => {
  const rank = bestiaryRanks.find(item => item.rule === 'impale')!;
  const jager = duelRanks.find(item => item.rule === 'jager' && item.grade === 1)!;
  const damage = { type: 'damage', damage: { amount: 0, grade: 0, bonus: 1 }, damageType: 'zwyczajne' } as const;
  const rows: Maneuver[] = [
    { ...defaultManeuver, id: 'impale', name: rank.name, grade: rank.grade, castTime: rank.castTime,
      cooldown: rank.cooldown, tags: [...rank.tags], description: bestiaryDescription(rank.name, rank.grade)! },
    { ...defaultManeuver, id: 'authored', name: 'Próba z efektem', effects: [damage] },
    { ...defaultManeuver, id: 'profile', name: 'Chwytne Szpony', cooldown: 3, effects: [damage],
      description: 'Zadaje 1 obrażeń za każdą kość broni i obrażeń twoją i atakowanego przeciwnika.' },
    { ...defaultManeuver, id: 'rejected', name: rank.name, grade: 2, effects: [damage] },
    { ...defaultManeuver, id: 'manual', name: 'Próba bez reguły' },
    { ...defaultManeuver, ...jager, id: 'jager', tags: [...jager.tags],
      structuredRequirements: [...(jager.structuredRequirements ?? [])], simulatable: false, unsupportedReason: jager.historicalReason },
  ];
  await mockCatalog(page, 'maneuver', rows);
  await page.goto('/compendium/maneuvers');
  await page.getByRole('button', { name: 'Filtry', exact: true }).click();
  const filter = page.getByRole('combobox', { name: 'Załadowane manewry' });
  for (const name of ['Przeszycie 1', 'Jager 1']) {
    const card = page.locator('[data-slot="compendium-card"]').filter({ has: page.getByText(name, { exact: true }) });
    await expect(card.getByText('Reguła Combat Lab', { exact: true })).toBeVisible();
  }
  await expect(page.getByText('Efekty w Lab · 1', { exact: true })).toBeVisible();
  await expect(page.getByText('Wymaga profilu', { exact: true })).toBeVisible();
  await expect(page.getByText('Poza symulacją', { exact: true })).toBeVisible();
  await filter.selectOption({ label: 'Bez zapisanych efektów' });
  await expect(page.getByText('Przeszycie 1', { exact: true })).toBeVisible();
  await expect(page.getByText('Jager 1', { exact: true })).toBeVisible();
  await expect(page.getByText('Próba bez reguły 1', { exact: true })).toBeVisible();
  await expect(page.getByText('Przeszycie 2', { exact: true })).toHaveCount(0);
  await filter.selectOption({ label: 'Wymaga ręcznego rozliczenia' });
  const spacing = await filter.evaluate(select => {
    const field = select.getBoundingClientRect();
    const arrow = select.parentElement!.querySelector('svg')!.getBoundingClientRect();
    const inset = field.right - arrow.right;
    return {
      inset,
      labelGap: parseFloat(getComputedStyle(select).paddingInlineEnd) - inset - arrow.width,
      centerOffset: Math.abs(arrow.top + arrow.height / 2 - field.top - field.height / 2),
    };
  });
  expect(spacing.inset).toBeGreaterThanOrEqual(10);
  expect(spacing.labelGap).toBeGreaterThanOrEqual(8);
  expect(spacing.centerOffset).toBeLessThanOrEqual(1);
  await expect(page.getByText('Przeszycie 2', { exact: true })).toBeVisible();
  await expect(page.getByText('Próba bez reguły 1', { exact: true })).toBeVisible();
  await expect(page.getByText('Przeszycie 1', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Jager 1', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Próba z efektem 1', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Chwytne Szpony 1', { exact: true })).toHaveCount(0);
  await expectPageFits(page);
});
