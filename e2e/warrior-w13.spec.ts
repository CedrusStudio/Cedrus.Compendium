import { expect, test } from '@playwright/test';
import { characterId, characterName, fixtureCharacter, mockApplication, opponentId } from './fixtures';
import { expectPageFits } from './layout';
import { w12WarriorManeuverReviews } from '../src/domain/combat-lab/engine/warriorManeuvers';

test('W13 carries an explicit stance and state and a forced Riposta into the worker and saved duel', async ({ page }) => {
  await mockApplication(page);
  const base = fixtureCharacter();
  const stance = {
    id: 'stance-w', name: 'Postawa Wojmistrza', grade: 3, price: 4, tags: ['defensywa', 'ofensywa'],
    description: 'Dodaje 3 obrażeń i 2 redukcji lub 3 redukcji i 2 obrażeń. Ustalane przed wejściem w postawę.',
  };
  const state = {
    id: 'state-o', name: 'Ostrość Umysłu', grade: 1, price: 0, tags: ['ofensywa'],
    description: 'Dodaje +2 do obrażeń.',
  };
  const perk = {
    id: 'perk-r', name: 'Riposta', grade: 2, price: 1, tags: [],
    description: 'Po przegranym teście fechtunku wymuszonym przez przeciwnika dodaje 2dmg na następną turę przeciw temu przeciwnikowi.',
  };
  const { name, grade, castTime, cooldown, original, structuredRequirements } =
    w12WarriorManeuverReviews.find(rank => rank.rule === 'feint')!;
  const feint = { id: 'feint', name, grade, castTime, cooldown, description: original, structuredRequirements, tags: [], price: 1 };
  const offense = {
    id: 'main', name: 'Broń',
    leadingWeapon: { amount: 1, grade: 1, bonus: 9, isPhantom: false, critical: { power: 0, range: 0 } },
    damageBonus: { amount: 0, grade: 0, bonus: 0, isPhantom: false },
  };
  const common = {
    ...base, offenses: [offense], defaultOffenseId: offense.id,
    defenses: [{ ...base.defenses[0], immunity: 0, resistance: 0, protection: 0, block: 0, parry: 1, dodge: 0, bonus: 0 }],
  };
  const stat = (value: number) => ({ grade: 1, value, bonus: 0, testBonus: 0 });
  const opponentName = 'Borowit z Południowej Strażnicy';
  await page.route('**/api/search', route => {
    const { entity } = route.request().postDataJSON();
    if (entity === 'stance' || entity === 'state') return route.fulfill({ json: [entity === 'stance' ? stance : state] });
    return route.fallback();
  });
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: {
    ...common, attributes: { ...base.attributes, initiative: stat(30), artifice: stat(14) },
    maneuvers: [feint], maneuversIds: [feint.id], stances: [], states: [],
  } }));
  await page.route(`**/api/search/${opponentId}*`, route => route.fulfill({ json: {
    ...common, id: opponentId, name: opponentName, shortName: 'Borowit',
    attributes: { ...base.attributes, initiative: stat(0), fencing: stat(3), artifice: stat(0) },
    maneuvers: [], maneuversIds: [], perks: [perk], perksIds: [perk.id], stances: [stance], states: [state],
    stancesIds: [stance.id], statesIds: [state.id],
  } }));

  await page.goto('/combat-lab');
  await page.getByRole('button', { name: characterName, exact: true }).first().click();
  await page.getByRole('button', { name: opponentName, exact: true }).last().click();
  await page.getByRole('button', { name: /^Postawa Wojmistrza/ }).last().click();
  await page.getByLabel('Wariant Postawy Wojmistrza na wejście').selectOption('attack');
  await page.getByRole('button', { name: /^Ostrość Umysłu/ }).last().click();
  await page.getByRole('combobox', { name: 'Strategia A', exact: true }).click();
  await page.getByRole('option', { name: 'Skryptowana (sekwencja manewrów)', exact: true }).click();
  await page.getByPlaceholder('Manewry po przecinku…').fill('Finta');
  await page.getByRole('spinbutton', { name: 'Liczba walk', exact: true }).fill('1');
  await page.getByRole('button', { name: 'Uruchom symulację', exact: true }).click();
  await expect(page.getByText('Wyniki (1 walk)', { exact: true })).toBeVisible({ timeout: 30_000 });
  const events = page.getByRole('listitem');
  const strike = events.filter({ hasText: `${opponentName} atakuje ${characterName}` }).first();
  await expect(strike).toContainText('Riposta +2 obr.');
  await expect(strike).toContainText('wariant obrażeń');
  await expect(strike).toContainText('premia do obrażeń +3');
  await expect(strike).toContainText('Ostrość Umysłu');
  await expect(events.filter({ hasText: 'Riposta wygasa' }).first()).toBeVisible();
  await expectPageFits(page);
  await page.getByPlaceholder(`${characterName} vs ${opponentName}`).fill('W13 wariant');
  const save = page.waitForRequest(request =>
    request.method() === 'POST' && new URL(request.url()).pathname === '/api/combat-lab/simulations');
  await page.getByRole('button', { name: 'Zapisz bieg', exact: true }).click();
  expect((await save).postDataJSON().configuration).toMatchObject({
    rulesVersion: 'duel-21', b: { stance: { warlordChoice: 'attack' }, state: { name: state.name }, riposte: 2 },
  });
});

test('W13 makes the timing rulings accessible in the handbook', async ({ page }) => {
  await mockApplication(page);
  for (const [slug, phrase] of [
    ['postawy', 'Przy awansie z I na II'], ['stany', 'Nie wraca automatycznie'],
    ['manewry', 'Chybienie zużywa premię'],
    ['manewry', 'Przy Wytrwałości 5 dodaj 5 obrażeń'],
    ['manewry', 'kolejny strzał jest możliwy w turze 4'],
    ['manewry', 'Przy obu wyborach obrońca odejmuje 2'],
    ['manewry', 'Remis wystarcza do obrony. Po porażce od razu'],
    ['manewry', 'Koszt pozostaje także po chybieniu.'],
    ['manewry', 'Jeśli przy wstawaniu uzyskasz 9, twoja nowa Inicjatywa wynosi 9.'],
    ['manewry', 'Atak nadal pomija tę obronę, ale premia pozostaje na kolejne ataki'],
    ['manewry', 'Przy użyciu w rundzie 2 premia działa do końca rundy 4'],
    ['manewry', 'odejmij 2 od obrażeń każdego własnego trafionego ataku fizycznego'],
    ['postawy', 'Przy 6 dostępnych punktach możesz wejść w rangę I, ale nie II'],
  ]) {
    await page.goto('/rulebook/system-walki/' + slug);
    await expect(page.getByText(phrase!).first()).toBeVisible();
    await expectPageFits(page);
  }
});
