import { expect, test } from '@playwright/test';
import { COMBAT_RULES_VERSION } from '../src/domain/combat-lab/persistence/SavedSimulation';
import { characterId, characterName, fixtureCharacter, mockApplication, opponentId } from './fixtures';
import { expectPageFits } from './layout';
import { warriorManeuverReviews } from '../src/domain/combat-lab/engine/warriorManeuvers';

test('W14 saves tactical choices and replays their reasons at the same seed', async ({ page, browserName }) => {
  test.slow(browserName === 'webkit', 'WebKit runs the full multi-step journey in one browser context');
  await mockApplication(page);
  const base = fixtureCharacter();
  const opponentName = 'Borowit z Południowej Strażnicy';
  const probe = {
    ...base.maneuvers[0],
    id: 'weak-probe',
    name: 'Słabe otwarcie',
    castTime: 'Standardowa',
    effects: [{ type: 'damage', damage: { amount: 0, grade: 0, bonus: 1 }, damageType: 'zwyczajne' }],
  };
  const { name, grade, castTime, cooldown, original } = warriorManeuverReviews.find(rank => rank.rule === 'guard')!;
  const guard = { id: 'reaction-guard', name, grade, castTime, cooldown, description: original, tags: [], price: 1 };
  const offense = {
    id: 'w14-offense', name: 'Broń',
    leadingWeapon: { amount: 1, grade: 1, bonus: 14, isPhantom: false, critical: { power: 0, range: 0 } },
    damageBonus: { amount: 0, grade: 0, bonus: 0, isPhantom: false },
  };
  const defense = {
    ...base.defenses[0],
    immunity: 0, resistance: 0, protection: 0, block: 0, parry: 0, dodge: 0, bonus: 0,
  };
  const stat = (value: number) => ({ grade: 1, value, bonus: 0, testBonus: 0 });
  const common = {
    ...base,
    offenses: [offense], defaultOffenseId: offense.id,
    defenses: [defense], defaultDefenseId: defense.id,
    stances: [], states: [], stancesIds: [], statesIds: [],
  };
  await page.route('**/api/search/' + characterId + '*', route => route.fulfill({ json: {
    ...common,
    attributes: { ...base.attributes, initiative: stat(30) },
    maneuvers: [probe], maneuversIds: [probe.id, probe.id, 'retired'],
  } }));
  await page.route('**/api/search/' + opponentId + '*', route => route.fulfill({ json: {
    ...common,
    id: opponentId, name: opponentName, shortName: 'Borowit',
    attributes: { ...base.attributes, initiative: stat(0), fencing: stat(8) },
    maneuvers: [guard], maneuversIds: [guard.id],
  } }));

  await page.goto('/combat-lab');
  await page.getByRole('button', { name: characterName, exact: true }).first().click();
  await page.getByRole('button', { name: opponentName, exact: true }).last().click();

  const preflight = page.getByRole('region', { name: 'Przed walką · ' + characterName });
  await expect(preflight).toContainText('nierozpoznane 1');
  await expect(preflight).toContainText('powtórzone odwołania 1');
  await expectPageFits(page);

  await page.getByRole('combobox', { name: 'Strategia A', exact: true }).click();
  await page.getByRole('option', { name: 'Skryptowana (sekwencja manewrów)', exact: true }).click();
  await page.getByRole('combobox', { name: 'Strategia A · Dodaj manewr', exact: true }).click();
  await page.getByRole('option', { name: probe.name, exact: true }).click();
  const sequence = page.getByPlaceholder('Manewry po przecinku…');
  await expect(sequence).toHaveValue(probe.name);
  await page.getByRole('button', { name: 'Wstrzymaj reakcję', exact: true }).click();
  await expect(sequence).toHaveValue(probe.name + ', Wstrzymaj reakcję');
  await sequence.fill(probe.name);

  await page.getByRole('combobox', { name: 'Strategia B', exact: true }).click();
  for (const profile of ['Agresywna', 'Defensywna', 'Zrównoważona', 'Kontrola przeciwnika', 'Oszczędzanie reakcji']) {
    await expect(page.getByRole('option', { name: profile, exact: true })).toBeVisible();
  }
  await page.getByRole('option', { name: 'Oszczędzanie reakcji', exact: true }).click();
  await page.getByRole('spinbutton', { name: 'Liczba walk', exact: true }).fill('1');

  const worker = page.waitForEvent('worker');
  await page.getByRole('button', { name: 'Uruchom symulację', exact: true }).click();
  await worker;
  await expect(page.getByText('Wyniki (1 walk)', { exact: true })).toBeVisible({ timeout: 30_000 });

  const journal = page.getByRole('region', { name: 'Dziennik walki' });
  const decisionFilter = journal.getByRole('button', { name: /^Tylko decyzje/ });
  await decisionFilter.click();
  const decisions = journal.getByRole('listitem');
  const reserve = decisions.filter({ hasText: 'Zachowuje reakcję, ponieważ jej korzyść teraz jest zbyt mała' }).first();
  await expect(reserve).toContainText('Rezygnacja');
  await expect(reserve).toContainText(opponentName);
  await expect(reserve).toContainText(guard.name);
  await expect(reserve).toContainText('Runda 1');
  await expect(reserve).toContainText('Możliwy kolejny atak: 15,5 obr.');
  const guardChoice = decisions.filter({ hasText: 'Spodziewana korzyść uzasadnia wydanie reakcji w tym oknie.' }).first();
  await expect(guardChoice).toContainText('Runda 1');
  await expect(guardChoice).toContainText(opponentName + ' · reakcja · ' + guard.name);
  const chosen = decisions.filter({ hasText: probe.name }).first();
  await expect(chosen).toBeVisible();
  await chosen.getByRole('button').press('Enter');
  await expect(chosen.getByRole('button')).toHaveAttribute('aria-current', 'step');
  const trace = await decisions.allTextContents();
  expect(trace.every(line => line.includes('Decyzja ·'))).toBe(true);
  await expectPageFits(page);

  async function checkAbilityJump() {
    await page.getByText('Zdolności w tej walce', { exact: true }).click();
    await page.locator('summary').filter({ hasText: probe.name }).click();
    const jump = page.getByRole('button', { name: /^Deklaracja · zdarzenie/ }).first();
    const event = Number((await jump.innerText()).split(' ').at(-1));
    await jump.click();
    await expect(journal.locator('[aria-current="step"]')).toBeFocused();
    await expect(journal.locator('[aria-current="step"]')).toContainText(probe.name);
    await expect(page.getByRole('slider', { name: 'Przewijanie' })).toHaveValue(String(event - 1));
    await expectPageFits(page);
  }
  await checkAbilityJump();

  const runName = 'W14 oszczędzanie reakcji';
  await page.getByPlaceholder(characterName + ' vs ' + opponentName).fill(runName);
  const saved = page.waitForRequest(request =>
    request.method() === 'POST' && new URL(request.url()).pathname === '/api/combat-lab/simulations');
  await page.getByRole('button', { name: 'Zapisz bieg', exact: true }).click();
  const { configuration, result } = (await saved).postDataJSON();
  expect(configuration).toMatchObject({
    rulesVersion: COMBAT_RULES_VERSION, seedStart: 0,
    policyA: { name: 'scripted', sequence: [probe.name] },
    policyB: { name: 'conserve' },
  });
  expect(configuration.a.maneuvers).toHaveLength(1);
  expect(configuration.a).not.toHaveProperty('duelMembership');
  expect(result.winsByMethod).toBeDefined();
  expect(result.maneuverUses).toEqual(expect.arrayContaining([
    expect.objectContaining({ name: probe.name, side: 'A', kind: 'maneuver' }),
    expect.objectContaining({ name: guard.name, side: 'B', kind: 'reaction' }),
  ]));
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
  await expect(page.getByText('Oszczędzanie reakcji', { exact: true })).toBeVisible();
  await decisionFilter.click();
  await expect.poll(() => decisions.allTextContents()).toEqual(trace);
  await checkAbilityJump();
  await expectPageFits(page);

  await expect(page.getByRole('link', { name: 'Raport / PDF' })).toHaveAttribute('href', '/combat-lab/report/mobile-run');
  await page.goto('/combat-lab/report/mobile-run');
  await expect(page.getByLabel("Wygrane według strony")).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Przykładowe decyzje · ziarno 0', exact: true })).toBeVisible();
  await expect(page.getByText('Skryptowana (sekwencja manewrów) · ' + probe.name, { exact: true })).toBeVisible();
  await expect(page.getByText('Oszczędzanie reakcji', { exact: true })).toBeVisible();
  await expectPageFits(page);
});
