import { expect, test } from '@playwright/test';
import { characterId, characterName, fixtureCharacter, mockApplication, opponentId } from './fixtures';
import { expectPageFits } from './layout';
import { runScriptedDuel } from './scriptedDuel';
import { m10Description } from '../src/domain/combat-lab/effects/m10Description';

test('M11 runs a selected spectral damage die in the worker and shows its roll', async ({ page }) => {
  await mockApplication(page);
  const base = fixtureCharacter();
  const foe = 'Borowit z Południowej Strażnicy';
  const maneuver = {
    id: 'm11-devil', name: 'Diabelska Kaźń', grade: 1, price: 2, castTime: 'Standardowa',
    cooldown: 0, description: m10Description('Diabelska Kaźń', 1), tags: ['diabelskie', 'ofensywa'],
  };
  const attack = {
    id: 'm11-attack', name: 'Dwie pule',
    leadingWeapon: { amount: 1, grade: 4, bonus: 0, isPhantom: false, critical: { power: 0, range: 0 } },
    damageBonus: { amount: 1, grade: 3, bonus: 9, isPhantom: false },
    additionalDamageBonus: { amount: 1, grade: 4, bonus: 0, isPhantom: true },
  };
  await page.route('**/api/search/' + characterId + '*', route => route.fulfill({ json: {
    ...base, maneuvers: [maneuver], maneuversIds: [maneuver.id], offenses: [attack], defaultOffenseId: attack.id,
    attributes: { ...base.attributes, initiative: { grade: 1, value: 30, bonus: 0, testBonus: 0 } },
  } }));
  await page.route('**/api/search/' + opponentId + '*', route => route.fulfill({ json: {
    ...base, id: opponentId, name: foe, shortName: 'Borowit', maneuvers: [], maneuversIds: [],
  } }));

  await page.goto('/combat-lab');
  await page.getByRole('button', { name: characterName, exact: true }).first().click();
  await page.getByRole('button', { name: foe, exact: true }).last().click();
  await page.getByRole('combobox', { name: 'Kość dla Diabelskiej Kaźni' }).click();
  await page.getByRole('option', { name: 'Dodatkowa · k8 widmowa' }).click();
  await expectPageFits(page);
  await runScriptedDuel(page, maneuver.name);
  await expect(page.getByText('Wyniki (1 walk)', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('listitem').filter({ hasText: /Diabelska Kaźń · dodatkowe kości obrażeń · k8w → [+][1-8] obr/ })).toHaveCount(1);
  await expectPageFits(page);
});
