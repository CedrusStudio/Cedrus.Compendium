import { expect, test, type Page } from '@playwright/test';
import type { Maneuver } from '../src/domain/characters/combat/Maneuver';
import { characterId, characterName, fixtureCharacter, mockApplication, opponentId } from './fixtures';
import { expectPageFits } from './layout';

const maneuver: Maneuver = {
  id: '01K9Z6YGZ5VZV5CT6EJZVR4P56',
  name: 'Przebijające Uderzenie',
  grade: 2,
  castTime: 'Standardowa',
  cooldown: 4,
  price: 2,
  tags: ['fechtunek', 'ofensywa'],
  description: 'Wygrany test sporny fechtunku +1 vs fechtunek lub fortel zadaje obrażenia równe 1 za każde 2 oczka różnicy.',
  structuredRequirements: [{ kind: 'ranked', group: 'perks', targetKey: 'Większy Fechtunek', value: 4 }],
};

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

async function expectPiercingReplay(page: Page) {
  const events = page.getByRole('listitem');
  const declaration = events.filter({ hasText: 'używa: Przebijające Uderzenie' });
  await expect(declaration).toHaveCount(1);

  const contest = events.filter({ hasText: `Test sporny ${characterName} vs ${opponentName}` });
  await expect(contest).toHaveCount(1);
  await expect(contest).toContainText('16 vs 7 (margines +9) → wygrana');
  await expect(contest).toContainText('Przebijające Uderzenie · Fechtunek +1 przeciw Fortelowi · +4 obr. do ciosu');

  const strike = events.filter({ hasText: `${characterName} atakuje ${opponentName}` });
  await expect(strike).toHaveCount(1);
  await expect(strike).toContainText('wyrzucono 13');
  await expect(strike).toContainText('zredukowano 3');
  await expect(strike).toContainText('zadano 10 → 0 HP');
  await expect(strike).toContainText('Przebijające Uderzenie +4 obr.');
  await expect(strike).toContainText('odporność −2');
  await expect(strike).toContainText('parowanie −1');
  await expect(strike).toContainText('bariera −2, zostało 0');
  await expect(events.filter({ hasText: /źródło nr \d+/ })).toHaveCount(1);
  await expect(strike).toContainText('źródło nr 1');
}

test('W9 carries Przebijające Uderzenie from a character into the worker, saved replay and report', async ({ page }) => {
  await mockApplication(page);
  const character = fixtureCharacter();
  const perk = {
    id: 'greater-fencing-4',
    name: 'Większy Fechtunek',
    grade: 4,
    price: 0,
    tags: [],
    description: 'Premia jest już ujęta w Fechtunku na karcie.',
  };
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
      fencing: { grade: 1, value: 12, bonus: 1, testBonus: 1 },
    },
    offenses: [offense],
    defaultOffenseId: offense.id,
    maneuvers: [maneuver],
    maneuversIds: [maneuver.id],
    perks: [perk],
    perksIds: [perk.id],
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
  await expect(page.getByText(maneuver.name, { exact: true }).first()).toBeVisible();
  await expect(page.getByText('brak efektów (nie zostanie użyty)', { exact: false })).toHaveCount(0);

  await page.getByRole('combobox', { name: 'Strategia A', exact: true }).click();
  await page.getByRole('option', { name: 'Skryptowana (sekwencja manewrów)', exact: true }).click();
  await page.getByPlaceholder('Manewry po przecinku…').fill(maneuver.name);
  await page.getByRole('spinbutton', { name: 'Liczba walk', exact: true }).fill('1');
  await page.getByRole('button', { name: 'Uruchom symulację', exact: true }).click();
  await expect(page.getByText('Wyniki (1 walk)', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expectPiercingReplay(page);

  const runName = 'W9 Przebijające Uderzenie';
  await page.getByPlaceholder(`${characterName} vs ${opponentName}`).fill(runName);
  const savedRun = page.waitForRequest(request =>
    request.method() === 'POST' && new URL(request.url()).pathname === '/api/combat-lab/simulations');
  await page.getByRole('button', { name: 'Zapisz bieg', exact: true }).click();
  const { configuration, result } = (await savedRun).postDataJSON();
  expect(configuration.rulesVersion).toBe('duel-22');
  expect(configuration.a.maneuvers).toMatchObject([{
    id: maneuver.id, warrior: 'piercingStrike', structuredRequirements: maneuver.structuredRequirements, effects: [],
  }]);
  expect(result).toMatchObject({
    count: 1,
    winRates: { [characterId]: 1 },
    maneuverUses: [{ name: maneuver.name, side: 'A', kind: 'maneuver', count: 1 }],
  });
  await expect(page.getByText('Zapisano bieg symulacji.', { exact: true }).first()).toBeVisible();

  await page.reload();
  await openLabTab(page, 'Zapisane biegi');
  await page.getByRole('button', { name: new RegExp(runName) }).click();
  await expect(page.getByRole('heading', { name: runName, exact: true })).toBeVisible();
  await expectPiercingReplay(page);
  await expectPageFits(page);

  const report = page.getByRole('link', { name: 'Raport / PDF', exact: true });
  await expect(report).toHaveAttribute('href', '/combat-lab/report/mobile-run');
  await page.goto('/combat-lab/report/mobile-run');
  await expect(page.getByRole('heading', { name: runName, exact: true })).toBeVisible();
  await expect(page.getByText('Wersja reguł: duel-22', { exact: true })).toBeVisible();
  await expect(page.getByText('Przebijające Uderzenie · strona A · manewr: 1', { exact: true })).toBeVisible();
  await expectPageFits(page);
});

test('W9 resolves one shared Zamaszysty Cios roll locally for multiple targets', async ({ page }) => {
  await mockApplication(page);
  const writes: string[] = [];
  page.on('request', request => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method())
      && new URL(request.url()).pathname.startsWith('/api/combat-lab/simulations')) {
      writes.push(request.method());
    }
  });

  await page.goto('/combat-lab');
  await openLabTab(page, 'Zamaszysty Cios');
  const panel = page.getByRole('region', { name: 'Zamaszysty Cios', exact: true });
  const targetCount = panel.getByRole('combobox', { name: 'Liczba celów', exact: true });
  await expect(targetCount.locator('option')).toHaveText(['2']);
  await panel.getByRole('combobox', { name: 'Ranga manewru', exact: true }).selectOption('2');
  await targetCount.selectOption('3');

  const roll = panel.getByRole('group', { name: 'Wspólny rzut', exact: true });
  const seed = roll.getByLabel('Ziarno losowania', { exact: true });
  await seed.fill('1');
  await roll.getByLabel('Stała premia do ciosu', { exact: true }).fill('2');
  const dice = [
    { face: '5', bonus: '1', critical: '2' },
    { face: '7', bonus: '2', critical: '1', phantom: true },
    { face: '4', bonus: '3', critical: '0' },
    { face: '3', bonus: '0', critical: '0' },
  ];
  for (const [index, die] of dice.entries()) {
    if (index > 0) await roll.getByRole('button', { name: 'Dodaj kość', exact: true }).click();
    const group = roll.getByRole('group', { name: `Kość ${index + 1}`, exact: true });
    await group.getByLabel('Wynik kości', { exact: true }).fill(die.face);
    await group.getByLabel('Premia na kość', { exact: true }).fill(die.bonus);
    await group.getByLabel('Premia krytyczna', { exact: true }).fill(die.critical);
    if (die.phantom) await group.getByRole('checkbox', { name: 'Kość widmowa', exact: true }).check();
  }

  const targets = [
    { name: 'Cel główny', immunity: '1', barrier: '5' },
    { name: 'Cel dodatkowy 1', immunity: '2', barrier: '4' },
    { name: 'Cel dodatkowy 2', immunity: '3', barrier: '0' },
  ];
  for (const { name, immunity, barrier } of targets) {
    const target = panel.getByRole('group', { name, exact: true });
    await target.getByLabel('Aktualne PŻ', { exact: true }).fill('20');
    await target.getByLabel('Niewrażliwość', { exact: true }).fill(immunity);
    await target.getByLabel('Aktualna bariera', { exact: true }).fill(barrier);
  }
  const main = panel.getByRole('group', { name: targets[0].name, exact: true });
  await main.getByLabel('Odporność', { exact: true }).fill('2');
  await main.getByText('Redukcja', { exact: true }).click();
  await main.getByLabel('Parowanie', { exact: true }).fill('2');
  await main.getByLabel('Zużycie · Parowanie', { exact: true }).fill('1');
  await expectPageFits(page);

  const resolve = panel.getByRole('button', { name: 'Rozlicz cios', exact: true });
  await resolve.click();
  const outcome = panel.getByRole('status');
  const resultsHeading = outcome.getByRole('heading', { name: 'Wyniki ciosu', exact: true });
  const values = (label: string) => outcome.getByText(label, { exact: true }).locator('..').locator('dd');
  await expect(resultsHeading).toBeVisible();
  await expect(values('Pominięte kości')).toHaveText(['3', '3, 1', '3, 1, 4']);
  await expect(values('Zachowane premie kości')).toHaveText(['3', '2', '2']);
  await expect(values('Zachowane premie krytyczne')).toHaveText(['3', '1', '1']);
  await expect(values('Obrażenia przed obroną')).toHaveText(['23', '15', '12']);
  await expect(values('Zużyta odporność')).toHaveText(['2', '0', '0']);
  await expect(values('Zużyta redukcja')).toHaveText(['1', '0', '0']);
  await expect(values('Ubytek bariery')).toHaveText(['5', '4', '0']);
  await expect(values('Ubytek PŻ')).toHaveText(['7', '5', '6']);
  await expect(values('Pozostałe PŻ')).toHaveText(['13', '15', '14']);
  await expectPageFits(page);

  await seed.fill('0');
  await expect(resultsHeading).toHaveCount(0);
  await resolve.click();
  await expect(values('Pominięte kości')).toHaveText(['1', '1, 3', '1, 3, 4']);
  await expect(panel.getByRole('button', { name: 'Zapisz bieg', exact: true })).toHaveCount(0);
  await openLabTab(page, 'Zapisane biegi');
  await expect(page.getByText(/^Brak zapisanych biegów/)).toBeVisible();
  expect(writes).toEqual([]);
});
