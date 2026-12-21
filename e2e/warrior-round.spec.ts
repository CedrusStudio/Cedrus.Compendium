import { test, expect } from '@playwright/test';
import { characterId, fixtureCharacter, mockApplication } from './fixtures';
import { expectPageFits } from './layout';

test('W4 round budget, defense, stun and determination stay local to the fight', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await mockApplication(page);
  const c = fixtureCharacter();
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: {
    ...c,
    health: { ...c.health, lethalHealth: 5, lethalRounds: 2 },
    defenses: [{ ...c.defenses[0], protection: 12, resistance: 0, parry: 0, dodge: 0, block: 0, bonus: 0 }],
    maneuvers: c.maneuvers.map((m, i) => ({ ...m, castTime: i === 0 ? 'Pełnorundowa' : 'Natychmiastowa' })),
  } }));
  await page.goto(`/characters/${characterId}`);
  await page.getByRole('tab', { name: /^walka$/i }).click();
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const attack = button('Zapisz atak');
  const full = page.getByRole('button', { name: /^(Use|Użyj) Manewr 1$/ });
  const react = page.getByRole('button', { name: /^(Use|Użyj) Manewr 2$/ });
  await full.click();
  await expect(attack).toBeDisabled();
  await expect(react).toBeDisabled();
  await button('Cofnij').click();
  await attack.click();
  await expect(full).toBeDisabled();
  await button('Zakończ turę').click();
  await react.click();
  await expect(react).toBeDisabled();
  await expectPageFits(page);
  await button('Następna runda').click();
  await expect(attack).toBeEnabled();
  await expect(react).toBeDisabled();
  const stagger = page.getByRole('checkbox', { name: 'Oszołomienie', exact: true });
  const stun = page.getByRole('checkbox', { name: 'Ogłuszenie', exact: true });
  await stagger.check();
  await expect(full).toBeDisabled();
  await expect(attack).toBeEnabled();
  await stun.check();
  await expect(attack).toBeDisabled();
  await button('Zakończ turę').click();
  await expect(stun).not.toBeChecked();
  await expect(stagger).not.toBeChecked();
  await button('Następna runda').click();
  await expect(react).toBeEnabled();
  const hit = async (value: number, dealt: number) => {
    await page.getByRole('spinbutton', { name: 'Obrażenia przed redukcją' }).fill(String(value));
    await button('Rozlicz trafienie').click();
    await expect(page.getByText('Obrażenia po redukcji: ' + dealt, { exact: true })).toBeVisible();
  };
  await hit(10, 0);
  await attack.click();
  await page.getByRole('tab', { name: /^ekwipunek$/i }).click();
  await expect(attack).toBeHidden();
  await page.getByRole('tab', { name: /^walka$/i }).click();
  await expect(attack).toBeDisabled();
  await expect(page.getByText('Runda 3', { exact: true })).toBeVisible();
  await hit(21, 19);
  await page.getByLabel('Rodzaj obrażeń').selectOption('śmiertelne');
  await hit(36, 36);
  await expect(page.getByText('Pozostałe tury walki: 2')).toBeVisible();
  await expect(attack).toBeDisabled();
  await button('Następna runda').click();
  await expect(page.getByText('Pozostałe tury walki: 1')).toBeVisible();
  await expectPageFits(page);
  await page.screenshot({path: testInfo.outputPath('w4-round.png'), fullPage:true});
  await button('Zakończ turę').click();
  await expect(page.getByText('Postać nie może walczyć')).toBeVisible();
  await button('Następna runda').click();
  await expect(attack).toBeDisabled();
  await button('Reset walki').click();
  await expect(attack).toBeEnabled();
  await expect(page.getByText('Runda 1', {exact:true})).toBeVisible();
  await expect(page.getByText('Postać nie może walczyć')).toHaveCount(0);
  expect(errors).toEqual([]);
});
