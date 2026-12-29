import { expect, test } from '@playwright/test';
import { characterId, characterName, fixtureCharacter, mockApplication, opponentId } from './fixtures';
import { expectPageFits } from './layout';
import { runScriptedDuel } from './scriptedDuel';

test('M11.5 freezes the extra Perfekcja stance and replays both bonuses on one attack', async ({ page }) => {
  await mockApplication(page);
  const base = fixtureCharacter();
  const foe = 'Borowit z Południowej Strażnicy';
  const maneuver = {
    id: 'm115-perfection', name: 'Perfekcja', grade: 1, price: 6, castTime: 'Standardowa',
    cooldown: 6, description: 'Możesz używać dwóch postaw naraz przez 2 tury.',
    tags: ['postawy'], structuredRequirements: [{ kind: 'count', groups: ['stances'], value: 4 }],
  };
  const stances = ['Natarcie z północy', 'Krok wojownika', 'Osłona wschodu', 'Czujna obrona'].map((name, index) => ({
    id: `m115-stance-${index}`, name, grade: 1, price: 1, tags: [index === 0 ? 'ofensywa' : 'defensywa'],
    effects: [{ type: 'stat', mode: 'self', duration: 1, physicalDamage: index + 2 }],
  }));
  const attack = {
    id: 'm115-attack', name: 'Miecz',
    leadingWeapon: { amount: 1, grade: 1, bonus: 9, isPhantom: false, critical: { power: 0, range: 0 } },
    damageBonus: { amount: 0, grade: 0, bonus: 0, isPhantom: false },
  };
  const common = {
    ...base, offenses: [attack], defaultOffenseId: attack.id,
    defenses: [{ ...base.defenses[0], immunity: 0, protection: 0, resistance: 0, block: 0, parry: 0, dodge: 0, bonus: 0 }],
    states: [], statesIds: [],
  };
  await page.route('**/api/search', route => {
    const { entity } = route.request().postDataJSON();
    return entity === 'stance' ? route.fulfill({ json: stances }) : route.fallback();
  });
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: {
    ...common, maneuvers: [maneuver], maneuversIds: [maneuver.id],
    stances, stancesIds: stances.map(stance => stance.id),
    attributes: { ...base.attributes, initiative: { grade: 1, value: 30, bonus: 0, testBonus: 0 } },
  } }));
  await page.route(`**/api/search/${opponentId}*`, route => route.fulfill({ json: {
    ...common, id: opponentId, name: foe, shortName: 'Borowit', maneuvers: [], maneuversIds: [],
    stances: [], stancesIds: [],
  } }));

  await page.goto('/combat-lab');
  await page.getByRole('button', { name: characterName, exact: true }).first().click();
  await page.getByRole('button', { name: foe, exact: true }).last().click();
  await page.getByRole('button', { name: /^Natarcie z północy/ }).click();
  const secondary = page.getByRole('combobox', { name: 'Dodatkowa postawa przy Perfekcji', exact: true });
  await expect(secondary).toHaveValue('');
  await expect(secondary.getByRole('option', { name: /^Natarcie z północy/ })).toHaveCount(0);
  await secondary.selectOption({ label: 'Krok wojownika · ranga 1' });
  await expect(page.getByText('Postawa przy Perfekcji', { exact: true })).toBeVisible();
  await expectPageFits(page);

  await runScriptedDuel(page, maneuver.name);
  await expect(page.getByText('Wyniki (1 walk)', { exact: true })).toBeVisible({ timeout: 30_000 });
  const events = page.getByRole('region', { name: 'Dziennik walki' }).getByRole('listitem');
  await expect(events.filter({ hasText: /używa: Perfekcja.*dodatkowa postawa „Krok wojownika”/ }).first()).toBeVisible();
  const combinedAttack = events
    .filter({ hasText: `${characterName} atakuje ${foe}` })
    .filter({ hasText: /Natarcie z północy.*premia do obrażeń \+2/ })
    .filter({ hasText: /Krok wojownika.*premia do obrażeń \+3/ }).first();
  await expect(combinedAttack).toBeVisible();
  const attackText = await combinedAttack.textContent();
  const runName = 'M11.5 Dwie postawy';
  await page.getByPlaceholder(`${characterName} vs ${foe}`).fill(runName);
  const saved = page.waitForRequest(request =>
    request.method() === 'POST' && new URL(request.url()).pathname === '/api/combat-lab/simulations');
  await page.getByRole('button', { name: 'Zapisz bieg', exact: true }).click();
  expect((await saved).postDataJSON().configuration.a).toMatchObject({
    stance: { name: 'Natarcie z północy', baseGrade: 1 },
    perfectionStance: { name: 'Krok wojownika', baseGrade: 1 },
  });
  await expect(page.getByText('Zapisano bieg symulacji.', { exact: true }).first()).toBeVisible();

  await page.reload();
  const mobileTabs = page.getByRole('combobox', { name: 'Widok laboratorium', exact: true });
  const desktopTab = page.getByRole('tab', { name: 'Zapisane biegi', exact: true });
  await expect(mobileTabs.or(desktopTab).first()).toBeVisible();
  if (await mobileTabs.isVisible()) {
    await mobileTabs.click();
    await page.getByRole('option', { name: 'Zapisane biegi', exact: true }).click();
  } else {
    await desktopTab.click();
  }
  await page.getByRole('button', { name: new RegExp(runName) }).click();
  await expect(page.getByRole('heading', { name: runName, exact: true })).toBeVisible();
  await expect(combinedAttack).toHaveText(attackText ?? '');
  await expectPageFits(page);
});
