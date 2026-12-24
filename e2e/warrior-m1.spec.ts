import { expect, test } from '@playwright/test';
import { characterId, characterName, fixtureCharacter, mockApplication, opponentId } from './fixtures';
import { expectPageFits } from './layout';
import { restoredRanks } from '../src/domain/combat-lab/engine/restoredManeuvers';

test('M1 shares essence with spells and shows the cost of the declared defense', async ({ page }) => {
  await mockApplication(page);
  const base = fixtureCharacter();
  const rank = restoredRanks.find(r => r.rule === 'devilAegis')!;
  const maneuver = {
    id: 'm1-egida', name: rank.name, grade: 1, price: 12, castTime: rank.castTime,
    cooldown: rank.cooldown, description: rank.original, tags: rank.tags,
    effects: [rank.legacyEffect], simulatable: true,
  };
  const attacker = 'Borowit z Południowej Strażnicy';
  const attack = {
    id: 'm1-weapon', name: 'Cios',
    leadingWeapon: { amount: 2, grade: 3, bonus: 9, isPhantom: false, critical: { power: 0, range: 0 } },
    damageBonus: { amount: 0, grade: 0, bonus: 0, isPhantom: false },
  };
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: {
    ...base, maneuvers: [maneuver], maneuversIds: [maneuver.id],
    attributes: { ...base.attributes, initiative: { grade: 1, value: 0, bonus: 0, testBonus: 0 } },
  } }));
  await page.route(`**/api/search/${opponentId}*`, route => route.fulfill({ json: {
    ...base, id: opponentId, name: attacker, shortName: 'Borowit', maneuvers: [], maneuversIds: [],
    offenses: [attack], defaultOffenseId: attack.id,
    attributes: { ...base.attributes, initiative: { grade: 1, value: 30, bonus: 0, testBonus: 0 } },
  } }));

  await page.goto('/combat-lab');
  await page.getByRole('button', { name: characterName, exact: true }).first().click();
  await page.getByRole('button', { name: attacker, exact: true }).last().click();
  const essence = page.getByRole('spinbutton', { name: 'Startowa esencja' }).first();
  await expect(essence).toHaveAttribute('placeholder', '0');
  const warning = page.getByText(/Diabelska Egida wymaga 10 esencji/).first();
  await essence.fill('9');
  await expect(warning).toBeVisible();
  await essence.fill('13');
  await expect(warning).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Strategia A', exact: true }).click();
  await page.getByRole('option', { name: 'Skryptowana (sekwencja manewrów)', exact: true }).click();
  await page.getByPlaceholder('Manewry po przecinku…').fill(maneuver.name);
  await page.getByRole('spinbutton', { name: 'Liczba walk', exact: true }).fill('1');
  await page.getByRole('button', { name: 'Uruchom symulację', exact: true }).click();
  await expect(page.getByText('Wyniki (1 walk)', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('listitem').filter({ hasText: 'koszt 10 es., pozostało 3 es.' })).toHaveCount(1);
  await expectPageFits(page);
});
