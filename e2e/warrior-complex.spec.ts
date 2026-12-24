import { test, expect } from '@playwright/test';
import { characterId, characterName, fixtureCharacter, mockApplication, opponentId } from './fixtures';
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
  await expect(page.getByText(/Cios za ciosem.*także między broniami/)).toBeVisible();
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

test('Grasping Claws follow the confirmed melee profile from selection to replay', async ({ page }) => {
  await mockApplication(page);
  const c = fixtureCharacter();
  const clawManeuver = {
    ...c.maneuvers[0],
    id: 'grasping-claws',
    name: 'Chwytne Szpony',
    grade: 1,
    castTime: 'Standardowa',
    cooldown: 3,
    description: 'Zadaje 1 obrażeń za każdą kość broni i obrażeń twoją i atakowanego przeciwnika.',
    effects: [{ type: 'damage', damage: { amount: 0, grade: 0, bonus: 1 }, damageType: 'zwyczajne' }],
    simulatable: true,
  };
  const clawProfile = {
    id: 'claw-profile',
    name: 'Profil ze szponami',
    leadingWeapon: { amount: 2, grade: 4, bonus: 3, isPhantom: false, critical: { power: 0, range: 0 } },
    damageBonus: { amount: 1, grade: 2, bonus: 0, isPhantom: true },
  };
  const swordProfile = { ...clawProfile, id: 'sword-profile', name: 'Profil z mieczem' };
  const opponentName = 'Borowit z Południowej Strażnicy';
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: {
    ...c, offenses: [swordProfile, clawProfile], defaultOffenseId: swordProfile.id, defenses: [],
    maneuvers: [clawManeuver], maneuversIds: [clawManeuver.id],
  } }));
  await page.route(`**/api/search/${opponentId}*`, route => route.fulfill({ json: {
    ...c, id: opponentId, name: opponentName, shortName: 'Borowit',
    offenses: [swordProfile], defaultOffenseId: swordProfile.id, defenses: [],
    maneuvers: [], maneuversIds: [],
  } }));

  await page.goto('/combat-lab');
  await page.getByRole('button', { name: characterName, exact: true }).first().click();
  await page.getByRole('button', { name: opponentName, exact: true }).last().click();
  const claws = page.getByRole('checkbox', { name: 'Używam szponów', exact: true });
  const offense = page.getByRole('combobox', { name: 'Ofensywa', exact: true });
  await expect(claws).toBeVisible();
  await expect(claws).not.toBeChecked();
  await expect(claws).toHaveAccessibleDescription(/Do ciosu dolicz po 1/);
  await claws.check();
  await offense.click();
  await page.getByRole('option', { name: clawProfile.name, exact: true }).click();
  await expect(claws).not.toBeChecked();
  await claws.check();
  await expect(claws).toBeChecked();
  await expectPageFits(page);

  await page.getByRole('combobox', { name: 'Strategia A', exact: true }).click();
  await page.getByRole('option', { name: 'Skryptowana (sekwencja manewrów)', exact: true }).click();
  await page.getByPlaceholder('Manewry po przecinku…').fill(clawManeuver.name);
  await page.getByRole('spinbutton', { name: 'Liczba walk', exact: true }).fill('1');
  await page.getByRole('button', { name: 'Uruchom symulację', exact: true }).click();
  await expect(page.getByText('Wyniki (1 walk)', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Chwytne Szpony · kości własne 3, przeciwnika 3 → \+6 obr\. do ciosu/).first()).toBeVisible();
  const savedRun = page.waitForRequest(request =>
    request.method() === 'POST' && new URL(request.url()).pathname === '/api/combat-lab/simulations');
  await page.getByRole('button', { name: 'Zapisz bieg', exact: true }).click();
  const configuration = (await savedRun).postDataJSON().configuration;
  expect(configuration.a).toMatchObject({ defaultOffenseId: clawProfile.id, clawsOffenseId: clawProfile.id });
  expect(configuration.b).not.toHaveProperty('clawsOffenseId');
});

test('one cross-weapon pair rolls one bonus die in a new duel and can be replayed after saving', async ({ page }) => {
  await mockApplication(page);
  const c = fixtureCharacter();
  const perk = {
    ...c.stances[0], id: 'follow-up-strike', name: 'Cios za ciosem', grade: 1,
    description: 'Jeśli w ciosie wręcz co najmniej dwie zachowane kości broni mają ten sam naturalny wynik, dodaj 1k4 obrażeń. Liczy się też para z różnych broni. Premia przysługuje raz na cios.',
  };
  const weapon = { amount: 1, grade: 1, bonus: 0, isPhantom: false, critical: { power: 0, range: 0 } };
  const profile = {
    ...c.offenses[0], id: 'two-weapons', leadingWeapon: weapon, secondaryWeapon: weapon,
    damageBonus: { amount: 0, grade: 0, bonus: 0, isPhantom: false },
  };
  const opponentName = 'Borowit z Południowej Strażnicy';
  const cards = {
    ...c, defenses: [], maneuvers: [], maneuversIds: [], offenses: [profile], defaultOffenseId: profile.id,
  };
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: {
    ...cards, perks: [perk], perksIds: [perk.id], attributes: {
      ...cards.attributes, initiative: { grade: 1, value: 20, bonus: 0, testBonus: 0 },
    },
  } }));
  await page.route(`**/api/search/${opponentId}*`, route => route.fulfill({ json: {
    ...cards, id: opponentId, name: opponentName, shortName: 'Borowit',
  } }));

  await page.goto('/combat-lab');
  await page.getByRole('button', { name: characterName, exact: true }).first().click();
  await page.getByRole('button', { name: opponentName, exact: true }).last().click();
  await page.getByRole('spinbutton', { name: 'Liczba walk', exact: true }).fill('1');
  await page.getByRole('button', { name: 'Uruchom symulację', exact: true }).click();
  await expect(page.getByText('Wyniki (1 walk)', { exact: true })).toBeVisible({ timeout: 30_000 });
  const damage = page.getByText(/Cios za ciosem k4 → \+\d obr\./).first();
  await expect(damage).toBeVisible();
  const firstHit = await damage.innerText();
  expect(firstHit.match(/Cios za ciosem k4/g)).toHaveLength(1);
  await expect(page.getByText(/układ kości wymaga ręcznego rozliczenia/)).toHaveCount(0);

  const saved = page.waitForRequest(request =>
    request.method() === 'POST' && new URL(request.url()).pathname === '/api/combat-lab/simulations');
  await page.getByRole('button', { name: 'Zapisz bieg', exact: true }).click();
  expect((await saved).postDataJSON().configuration).toMatchObject({
    rulesVersion: 'duel-23', a: { followUpStrike: 1 },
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
  await page.getByRole('button', { name: new RegExp(`${characterName} vs ${opponentName}`) }).click();
  await expect(damage).toHaveText(firstHit);
});
