import { expect, test } from '@playwright/test';
import { characterId, characterName, fixtureCharacter, mockApplication, opponentId } from './fixtures';
import { expectPageFits } from './layout';
import { runScriptedDuel } from './scriptedDuel';
import { m10Description } from '../src/domain/combat-lab/effects/m10Description';

test('M11.4 runs Chwyt:Blokada with a declared glove and replays its chosen trait', async ({ page }) => {
  await mockApplication(page);
  const base = fixtureCharacter();
  const foe = 'Borowit z Południowej Strażnicy';
  const maneuver = {
    id: 'm114-glove', name: 'Chwyt:Blokada', grade: 1, price: 6, castTime: 'Natychmiastowa',
    cooldown: 0, description: m10Description('Chwyt:Blokada', 1),
    tags: ['samotny-oręż', 'defensywa', 'siła', 'zręczność'],
    structuredRequirements: [
      { kind: 'ranked', group: 'perks', targetKey: 'Wyszkolenie w parowaniu', value: 2 },
      { kind: 'rankless', text: 'rękawica na drugiej ręce' },
    ],
  };
  const attack = {
    id: 'm114-attack', name: 'Miecz',
    leadingWeapon: { amount: 1, grade: 4, bonus: 9, isPhantom: false, critical: { power: 0, range: 0 } },
    damageBonus: { amount: 0, grade: 0, bonus: 0, isPhantom: false },
  };
  await page.route('**/api/search/' + characterId + '*', route => route.fulfill({ json: {
    ...base, maneuvers: [maneuver], maneuversIds: [maneuver.id], offenses: [attack], defaultOffenseId: attack.id,
    characteristics: { ...base.characteristics, strength: { value: 2, grade: 1, bonus: 0, testBonus: 0 },
      dexterity: { value: 3, grade: 1, bonus: 2, testBonus: 7 } },
  } }));
  await page.route('**/api/search/' + opponentId + '*', route => route.fulfill({ json: {
    ...base, id: opponentId, name: foe, shortName: 'Borowit', maneuvers: [], maneuversIds: [],
    offenses: [attack], defaultOffenseId: attack.id,
    attributes: { ...base.attributes, initiative: { grade: 1, value: 30, bonus: 0, testBonus: 0 } },
  } }));

  await page.goto('/combat-lab');
  await page.getByRole('button', { name: characterName, exact: true }).first().click();
  await page.getByRole('button', { name: foe, exact: true }).last().click();
  const glove = page.getByRole('combobox', { name: 'Chwyt:Blokada · rękawica na drugiej ręce', exact: true });
  await expect(glove).toHaveText('Bez rękawicy');
  await glove.click();
  await page.getByRole('option', { name: 'Rękawica · Zręczność', exact: true }).click();
  await expect(glove).toHaveText('Rękawica · Zręczność');
  await expectPageFits(page);

  await runScriptedDuel(page, maneuver.name);
  await expect(page.getByText('Wyniki (1 walk)', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('listitem').filter({ hasText: /Chwyt:Blokada · Zręczność → \+5 redukcji/ }).first()).toBeVisible();
  await expectPageFits(page);
});
