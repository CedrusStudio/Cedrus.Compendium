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
  await page.getByTitle('Switch to grouped view').click();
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
  await expect(page.getByText('Przeszycie 2', { exact: true })).toBeVisible();
  await expect(page.getByText('Próba bez reguły 1', { exact: true })).toBeVisible();
  await expect(page.getByText('Przeszycie 1', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Jager 1', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Próba z efektem 1', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Chwytne Szpony 1', { exact: true })).toHaveCount(0);
  await expectPageFits(page);
});
