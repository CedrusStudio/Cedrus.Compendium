import { test, expect } from '@playwright/test';
import { characterId, characterName, fixtureCharacter, mockApplication } from './fixtures';
import { expectPageFits } from './layout';

test('W5 complex rules stay visible from preview through the saved duel report', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await mockApplication(page);
  const c = fixtureCharacter();
  const perks = [
    { ...c.stances[0], id: 'perk-1', name: 'Cios za ciosem', grade: 1,
      description: 'Wyrzucając dublet na kościach broni walki wręcz dodatkowo otrzymujesz kość obrażeń k4.' },
    { ...c.stances[0], id: 'perk-2', name: 'Riposta', grade: 1,
      description: 'Po przegranym teście fechtunku wymuszonym przez przeciwnika dodaje 1dmg na następną turę przeciw temu przeciwnikowi.' },
  ];
  const wall = { ...c.stances[0], id: 'wall', name: 'Ściana z tarcz', grade: 3 };
  const warlord = { ...c.stances[0], id: 'warlord', name: 'Postawa Wojmistrza', grade: 5,
    description: 'Dodaje 6 obrażeń i 5 redukcji lub 6 redukcji i 5 obrażeń. Ustalane przed wejściem w postawę.' };
  const stances = [warlord, wall];
  const maneuvers = [{ ...c.maneuvers[0], name: 'Stadne Wycie', grade: 3, simulatable: true,
    effects: [{ type: 'stat', mode: 'self', duration: 1, resistance: 1 }] }];
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: {
    ...c, perks, stances, maneuvers, perksIds: perks.map(p => p.id), stancesIds: stances.map(s => s.id),
    maneuversIds: maneuvers.map(m => m.id),
  } }));
  await page.route('**/api/search', route => {
    const req = route.request();
    if (req.method() === 'POST' && req.postDataJSON()?.entity === 'stance') return route.fulfill({ json: stances });
    return route.fallback();
  });
  await page.goto(`/characters/${characterId}`);
  await page.getByRole('tab', { name: /^walka$/i }).click();
  const melee = page.getByRole('checkbox', { name: 'Broń do walki wręcz' });
  await expect(melee).not.toBeChecked();
  await melee.check();
  await expectPageFits(page);
  await page.goto('/combat-lab');
  await page.getByRole('button', { name: characterName, exact: true }).first().click();
  await page.getByRole('button', { name: 'Borowit z Południowej Strażnicy', exact: true }).last().click();
  await page.getByRole('button', { name: /Ściana z tarcz/ }).first().click();
  await expect(page.getByText(/Brak lewej i prawej osłony/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Usuń tryb', exact: true }).first().click();
  await page.getByRole('button', { name: /Postawa Wojmistrza/ }).first().click();
  await expect(page.getByText(/Nie wybrano wariantu/)).toBeVisible();
  await page.getByLabel('Wariant Postawy Wojmistrza').selectOption('defense');
  await expect(page.getByText(/Obrażenia fizyczne \+5, redukcja \+6/)).toBeVisible();
  await expectPageFits(page);
  await page.getByRole('spinbutton', { name: 'Liczba walk', exact: true }).fill('5');
  await page.getByRole('button', { name: 'Uruchom symulację', exact: true }).click();
  await expect(page.getByText('Wyniki (5 walk)', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Wybrany przeciwnik nie ma zapisanego efektu/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Zapisz bieg', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Zapisz bieg', exact: true })).toBeDisabled();
  await page.goto('/combat-lab/report/mobile-run');
  await expect(page.getByText(/Obrażenia fizyczne \+5, redukcja \+6/)).toBeVisible();
  await expect(page.getByText(/Pojedynek nie mierzy skuteczności stada/)).toBeVisible();
  await expect(page.getByText(/Wybrany przeciwnik nie ma zapisanego efektu/)).toBeVisible();
  await expectPageFits(page);
  await page.screenshot({ path: testInfo.outputPath('w5-report.png'), fullPage: true });
  expect(errors).toEqual([]);
});
