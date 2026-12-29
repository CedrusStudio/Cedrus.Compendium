import { test, expect } from '@playwright/test';
import { characterId, characterName, fixtureCharacter, mockApplication } from './fixtures';
import { expectPageFits } from './layout';

test('W3 physical perk comparison stays local to the sheet or selected simulation', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await mockApplication(page);
  const character = fixtureCharacter();
  const perks = [
    { id: 'test-fencing', name: 'Większy Fechtunek', grade: 8, description: 'Bazowy Fechtunek +8.' },
    { id: 'test-focus', name: 'Skupienie na Broni', grade: 2, description: '+2 dmg/kość broni.' },
  ].map(p => ({ ...p, price: 1, tags: [] }));
  const blade = { amount: 2, grade: 4, bonus: 1, isPhantom: false, critical: { power: 2, range: 0 } };
  const attack = {
    id: 'test-attack', name: 'Dwa ostrza', leadingWeapon: blade,
    secondaryWeapon: { ...blade, amount: 1, grade: 3, bonus: 0 },
    damageBonus: { amount: 2, grade: 5, bonus: 4, isPhantom: false },
  };
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: {
    ...character, perks, perksIds: perks.map(p => p.id),
    attributes: { ...character.attributes, fencing: { grade: 4, value: 8, bonus: 1, testBonus: 0 } },
    offenses: [attack], defaultOffenseId: attack.id,
  } }));
  await page.goto(`/characters/${characterId}`);
  await expect(page.getByRole('heading', { level: 1, name: character.shortName, exact: true })).toBeVisible();
  await expect(page.getByText(/Większy Fechtunek daje/).filter({ visible: true })).toHaveCount(0);
  await page.getByRole('tab', { name: /^walka$/i }).click();
  const passives = page.getByRole('button', { name: 'Pasywy' });
  await passives.click();
  const panel = page.getByRole('dialog', { name: 'Pasywy' });
  await expect(panel.getByText('Większy Fechtunek 8', { exact: true })).toBeVisible();
  await expectPageFits(page);
  await page.keyboard.press('Escape');
  await expect(passives).toBeFocused();
  const breakdown = page.getByRole('dialog', { name: 'Rozbicie obrażeń', exact: true });
  const addToSheet = breakdown.getByRole('button', { name: /Dolicz Skupienie na Broni/ });
  await expect(breakdown).toBeHidden();
  await expect(page.getByRole('checkbox', { name: /Dolicz Skupienie na Broni/ })).toHaveCount(0);
  await expect(page.getByLabel('Rozpiska Skupienia na Broni')).toHaveCount(0);
  await page.getByRole('button', { name: 'Rozbicie obrażeń', exact: true }).click();
  await expect(breakdown.getByText('Profil do rzutu: 2(k8+1) + 1k6 + 2k10+4', { exact: true })).toBeVisible();
  await expect(addToSheet).toHaveAttribute('aria-pressed', 'false');
  await addToSheet.click();
  await expect(addToSheet).toHaveAttribute('aria-pressed', 'true');
  const expression = '2(k8+3) + 1k6+2 + 2k10+4';
  await expect(breakdown.getByText(`Profil do rzutu: ${expression}`, { exact: true })).toBeVisible();
  await expectPageFits(page);
  await page.screenshot({ path: testInfo.outputPath('w3-sheet.png'), fullPage: true });

  await page.goto('/combat-lab');
  await page.getByRole('button', { name: characterName, exact: true }).first().click();
  await page.getByRole('button', { name: 'Borowit z Południowej Strażnicy', exact: true }).last().click();
  const add = page.getByRole('checkbox', { name: /Dolicz Skupienie na Broni/ });
  await expect(add).not.toBeChecked();
  await add.click();
  await expect(add).toBeChecked();
  await page.getByRole('button', { name: /Statystyki A/ }).click();
  await expect(page.getByText(expression, { exact: true })).toBeVisible();
  await expectPageFits(page);
  await page.getByRole('spinbutton', { name: 'Liczba walk', exact: true }).fill('5');
  await page.getByRole('button', { name: 'Uruchom symulację', exact: true }).click();
  await expect(page.getByText('Wyniki (5 walk)', { exact: true })).toBeVisible({ timeout: 30_000 });
  const request = page.waitForRequest(r => r.method() === 'POST' && new URL(r.url()).pathname === '/api/combat-lab/simulations');
  await page.getByRole('button', { name: 'Zapisz bieg', exact: true }).click();
  const saved = (await request).postDataJSON().configuration.a;
  expect(saved.skills.attributes.fencing).toMatchObject({ value: 8, bonus: 1 });
  expect(saved.offenses[0]).toMatchObject({ leadingWeapon: { bonus: 3 }, secondaryWeapon: { bonus: 2 }, damageBonus: { bonus: 4 } });
  await expect(page.getByRole('button', { name: 'Zapisz bieg', exact: true })).toBeDisabled();
  await page.goto('/combat-lab/report/mobile-run');
  await expect(page.getByText(expression, { exact: false })).toBeVisible();
  await expect(page.getByText(/łącznie \+6/)).toBeVisible();
  await expectPageFits(page);
  await page.screenshot({ path: testInfo.outputPath('w3-report.png'), fullPage: true });
  expect(errors).toEqual([]);
});
