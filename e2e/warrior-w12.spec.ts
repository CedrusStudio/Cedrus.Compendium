import { expect, test, type Page } from '@playwright/test';
import type { Maneuver } from '../src/domain/characters/combat/Maneuver';
import { characterId, characterName, fixtureCharacter, mockApplication, opponentId } from './fixtures';
import { expectPageFits } from './layout';
import { w12WarriorManeuverReviews } from '../src/domain/combat-lab/engine/warriorManeuvers';

const maneuvers = (['feint', 'trickKick'] as const).map(rule => {
  const { name, grade, castTime, cooldown, original, structuredRequirements } =
    w12WarriorManeuverReviews.find(rank => rank.rule === rule)!;
  return {
    id: rule, name, grade, castTime, cooldown, description: original, tags: [], price: 1,
    structuredRequirements: [...structuredRequirements],
  } satisfies Maneuver;
});

const opponentName = 'Borowit z Południowej Strażnicy';

async function openLabTab(page: Page, name: string) {
  const mobileTabs = page.getByRole('combobox', { name: 'Widok laboratorium', exact: true });
  const desktopTab = page.getByRole('tab', { name, exact: true });
  await expect(mobileTabs.or(desktopTab).first()).toBeVisible();
  if (await mobileTabs.isVisible()) {
    await mobileTabs.click();
    await page.getByRole('option', { name, exact: true }).click();
  } else {
    await desktopTab.click();
  }
}

async function checkReplay(page: Page) {
  const events = page.getByRole('listitem');
  const contests = events.filter({ hasText: `Test sporny ${characterName} vs ${opponentName}` });
  await expect(contests).toHaveCount(2);
  await expect(contests.first()).toContainText('Finta · Fortel +1 przeciw Fortelowi');
  await expect(contests.last()).toContainText('Podstępne Kopnięcie · Fortel przeciw Fortelowi · +2 obr.');
  const strike = events.filter({ hasText: `${characterName} atakuje ${opponentName}` });
  await expect(strike).toHaveCount(1);
  await expect(strike).toContainText('źródło nr 1');
  await expectPageFits(page);
}

test('W12 shows the two contests, single hit and saved replay in Combat Lab', async ({ page }) => {
  await mockApplication(page);
  const character = fixtureCharacter();
  const offense = {
    id: 'weapon-damage',
    name: 'Cios bronią',
    leadingWeapon: { amount: 1, grade: 1, bonus: 8, isPhantom: false, critical: { power: 0, range: 0 } },
    damageBonus: { amount: 0, grade: 0, bonus: 0, isPhantom: false },
  };
  const defense = {
    ...character.defenses[0],
    immunity: 0, resistance: 2, protection: 0, block: 0, parry: 1, dodge: 0, bonus: 0,
  };
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: {
    ...character,
    attributes: {
      ...character.attributes,
      initiative: { grade: 1, value: 30, bonus: 0, testBonus: 0 },
      artifice: { grade: 1, value: 12, bonus: 1, testBonus: 1 },
    },
    offenses: [offense],
    defaultOffenseId: offense.id,
    maneuvers,
    maneuversIds: maneuvers.map(m => m.id),
  } }));
  await page.route(`**/api/search/${opponentId}*`, route => route.fulfill({ json: {
    ...character,
    id: opponentId, name: opponentName, shortName: 'Borowit',
    attributes: {
      ...character.attributes,
      initiative: { grade: 1, value: 0, bonus: 0, testBonus: 0 },
      fencing: { grade: 1, value: 0, bonus: 0, testBonus: 0 },
      artifice: { grade: 1, value: 3, bonus: 1, testBonus: 2 },
    },
    health: { ...character.health, vitality: 8, barrier: 2 },
    defenses: [defense],
    defaultDefenseId: defense.id,
    maneuvers: [],
    maneuversIds: [],
  } }));

  await page.goto('/combat-lab');
  await page.getByRole('button', { name: characterName, exact: true }).first().click();
  await page.getByRole('button', { name: opponentName, exact: true }).last().click();
  await page.getByRole('button', { name: /^Statystyki A/ }).click();
  for (const m of maneuvers) await expect(page.getByText(m.name, { exact: true }).first()).toBeVisible();
  await expect(page.getByText('brak efektów (nie zostanie użyty)', { exact: false })).toHaveCount(0);

  await page.getByRole('combobox', { name: 'Strategia A', exact: true }).click();
  await page.getByRole('option', { name: 'Skryptowana (sekwencja manewrów)', exact: true }).click();
  await page.getByPlaceholder('Manewry po przecinku…').fill(maneuvers.map(m => m.name).join(', '));
  await page.getByRole('spinbutton', { name: 'Liczba walk', exact: true }).fill('1');
  await page.getByRole('button', { name: 'Uruchom symulację', exact: true }).click();
  await expect(page.getByText('Wyniki (1 walk)', { exact: true })).toBeVisible({ timeout: 30_000 });
  await checkReplay(page);

  const runName = 'W12 Finta i Kopnięcie';
  await page.getByPlaceholder(`${characterName} vs ${opponentName}`).fill(runName);
  const savedRun = page.waitForRequest(request =>
    request.method() === 'POST' && new URL(request.url()).pathname === '/api/combat-lab/simulations');
  await page.getByRole('button', { name: 'Zapisz bieg', exact: true }).click();
  const { configuration, result } = (await savedRun).postDataJSON();
  expect(configuration.rulesVersion).toBe('duel-16');
  expect(configuration.a.maneuvers.map((m: { warrior: string }) => m.warrior)).toEqual(['feint', 'trickKick']);
  expect(result.maneuverUses).toEqual(expect.arrayContaining(maneuvers.map(m =>
    expect.objectContaining({ name: m.name, side: 'A', kind: 'maneuver', count: 1 }))));
  await expect(page.getByText('Zapisano bieg symulacji.', { exact: true }).first()).toBeVisible();

  await page.reload();
  await openLabTab(page, 'Zapisane biegi');
  await page.getByRole('button', { name: new RegExp(runName) }).click();
  await expect(page.getByRole('heading', { name: runName, exact: true })).toBeVisible();
  await checkReplay(page);
  await expectPageFits(page);

  const report = page.getByRole('link', { name: 'Raport / PDF', exact: true });
  await expect(report).toHaveAttribute('href', '/combat-lab/report/mobile-run');
  await page.goto('/combat-lab/report/mobile-run');
  await expect(page.getByRole('heading', { name: runName, exact: true })).toBeVisible();
  await expect(page.getByText('Wersja reguł: duel-16', { exact: true })).toBeVisible();
  for (const m of maneuvers) await expect(page.getByText(`${m.name} · strona A · manewr: 1`, { exact: true })).toBeVisible();
  await expectPageFits(page);
});

test('W12 publishes the new examples in the combat chapter', async ({ page }) => {
  await mockApplication(page);
  await page.goto('/rulebook/system-walki/manewry');
  for (const phrase of ['Na k8 wyniki 1–4 dają 4', 'Z 29 obrażeń otrzymujesz 31', 'Możesz połączyć Fintę', 'Wyniki 7 i 10 dają 9'])
    await expect(page.getByText(phrase).first()).toBeVisible();
  await expectPageFits(page);
});
