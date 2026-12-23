import { expect, test } from '@playwright/test';
import { characterId, characterName, fixtureCharacter, mockApplication, opponentId } from './fixtures';
import { expectPageFits } from './layout';

test('W8 carries Zapał Wojownika from the character through the saved replay', async ({ page }) => {
  await mockApplication(page);
  const character = fixtureCharacter();
  const maneuver = {
    ...character.maneuvers[0],
    id: 'legacy-zeal',
    name: 'Zapał Wojownika',
    grade: 1,
    castTime: 'Standardowa',
    cooldown: 4,
    description: 'Dodaje +1 do obrażeń kości broni i kości obrażeń.',
    effects: [],
  };
  const offense = {
    id: 'two-weapon-dice',
    name: 'Dwie kości broni',
    leadingWeapon: { amount: 2, grade: 1, bonus: 3, isPhantom: false, critical: { power: 0, range: 0 } },
    damageBonus: { amount: 1, grade: 1, bonus: 1, isPhantom: false },
  };
  const opponentName = 'Borowit z Południowej Strażnicy';
  const defense = {
    ...character.defenses[0],
    immunity: 0, resistance: 2, protection: 0, block: 0, parry: 1, dodge: 0, bonus: 0,
  };
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: {
    ...character,
    attributes: { ...character.attributes, initiative: { grade: 1, value: 30, bonus: 0, testBonus: 0 } },
    offenses: [offense],
    defaultOffenseId: offense.id,
    maneuvers: [maneuver],
    maneuversIds: [maneuver.id],
  } }));
  await page.route(`**/api/search/${opponentId}*`, route => route.fulfill({ json: {
    ...character,
    id: opponentId, name: opponentName, shortName: 'Borowit',
    health: { ...character.health, vitality: 10 },
    defenses: [defense],
    defaultDefenseId: defense.id,
    maneuvers: [],
    maneuversIds: [],
  } }));

  await page.goto('/combat-lab');
  await page.getByRole('button', { name: characterName, exact: true }).first().click();
  await page.getByRole('button', { name: opponentName, exact: true }).last().click();
  await page.getByRole('button', { name: /^Statystyki A/ }).click();
  await expect(page.getByText('Zapał Wojownika', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('brak efektów (nie zostanie użyty)', { exact: false })).toHaveCount(0);

  await page.getByRole('combobox', { name: 'Strategia A', exact: true }).click();
  await page.getByRole('option', { name: 'Skryptowana (sekwencja manewrów)', exact: true }).click();
  await page.getByPlaceholder('Manewry po przecinku…').fill(maneuver.name);
  await page.getByRole('spinbutton', { name: 'Liczba walk', exact: true }).fill('1');
  await page.getByRole('button', { name: 'Uruchom symulację', exact: true }).click();
  await expect(page.getByText('Wyniki (1 walk)', { exact: true })).toBeVisible({ timeout: 30_000 });

  const hit = page.getByRole('listitem').filter({ hasText: /atakuje .*wyrzucono 13.*zredukowano 3.*zadano 10/ });
  await expect(hit).toBeVisible();
  await expect(hit).toContainText('źródło nr 1');
  await expect(hit).toContainText('Zapał Wojownika · 3 kości → +3');
  await expect(hit).toContainText('odporność −2');
  await expect(hit).toContainText('parowanie −1');
  await expect(page.getByRole('listitem').filter({ hasText: /używa: Zapał Wojownika/ })).toHaveCount(1);

  const runName = 'W8 Zapał Wojownika';
  await page.getByPlaceholder(`${characterName} vs ${opponentName}`).fill(runName);
  const savedRun = page.waitForRequest(request =>
    request.method() === 'POST' && new URL(request.url()).pathname === '/api/combat-lab/simulations');
  const save = page.getByRole('button', { name: 'Zapisz bieg', exact: true });
  await save.click();
  const { configuration } = (await savedRun).postDataJSON();
  expect(configuration.a.maneuvers).toMatchObject([{ id: maneuver.id, warrior: 'zeal', effects: [] }]);
  await expect(page.getByText('Zapisano bieg symulacji.', { exact: true }).first()).toBeVisible();

  const mobileTabs = page.getByRole('combobox', { name: 'Widok laboratorium', exact: true });
  if (await mobileTabs.isVisible()) {
    await mobileTabs.click();
    await page.getByRole('option', { name: 'Zapisane biegi', exact: true }).click();
  } else {
    await page.getByRole('tab', { name: 'Zapisane biegi', exact: true }).click();
  }
  await page.getByRole('button', { name: new RegExp(runName) }).click();
  await expect(hit).toBeVisible();
  await expect(hit).toContainText('źródło nr 1');
  await expectPageFits(page);
});
