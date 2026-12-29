import { expect, test, type Page } from '@playwright/test';
import { COMBAT_RULES_VERSION } from '../src/domain/combat-lab/persistence/SavedSimulation';
import type { Maneuver } from '../src/domain/characters/combat/Maneuver';
import { w10WarriorManeuverReviews } from '../src/domain/combat-lab/engine/warriorManeuvers';
import { characterId, characterName, fixtureCharacter, mockApplication, opponentId } from './fixtures';
import { expectPageFits } from './layout';

test('W10 rulebook shows the guard restriction, the shield test and the extra die rule', async ({ page }) => {
  await mockApplication(page);
  await page.goto('/rulebook/system-walki/manewry');
  await expect(page.getByText(/Przy zerze lub wartości ujemnej nie możesz użyć tej Gardy/).first()).toBeVisible();
  await expect(page.getByText(/Obrońca przed rzutem wybiera Siłę albo Zręczność/).first()).toBeVisible();
  await expectPageFits(page);
  await page.goto('/rulebook/system-walki/walka-z-nieuzbrojonym');
  await expect(page.getByText(/Bez puli kości obrażeń może wybrać tylko kość broni/).first()).toBeVisible();
  await expectPageFits(page);
});

test('W11 rulebook explains interrupted maneuvers and the initiative die', async ({ page }) => {
  await mockApplication(page);
  await page.goto('/rulebook/system-walki/manewry');
  await expect(page.getByText(/tracisz nierozliczoną część manewru/).first()).toBeVisible();
  await expect(page.getByText(/Pusta lista talentów oznacza brak danych/).first()).toBeVisible();
  await expect(page.getByText(/Skupienie na Broni nie obejmuje ciosu bez broni/).first()).toBeVisible();
  await expectPageFits(page);
  await page.goto('/rulebook/cechy-i-umiejetnosci/atrybuty');
  await expect(page.getByText(/rzuć kością Inicjatywy z karty/).first()).toBeVisible();
  await expect(page.getByText(/Dogrywka ustala tylko kolejność/).first()).toBeVisible();
  await expectPageFits(page);
});

const opponentName = 'Borowit z Południowej Strażnicy';
const knightManeuvers = (['knightlyMove', 'steelClad', 'boxerGuard'] as const).map(rule => {
  const { name, grade, castTime, cooldown, original, structuredRequirements } =
    w10WarriorManeuverReviews.find(rank => rank.rule === rule)!;
  return {
    id: rule, name, grade, castTime, cooldown, description: original, tags: [], price: 1,
    structuredRequirements: [...structuredRequirements],
  } satisfies Maneuver;
});

async function expectWarriorReplay(page: Page) {
  const events = page.getByRole('listitem');
  const knightAttack = events.filter({ hasText: `${characterName} atakuje ${opponentName}` })
    .filter({ hasText: 'Rycerski Ruch · +1 kość (broń dodatkowa)' });
  await expect(knightAttack).toHaveCount(1);
  await expect(knightAttack).toContainText('Przeciw nieuzbrojonemu · +1 kość (obrażenia)');
  const steel = events.filter({ hasText: 'Zakuty W Stal' })
    .filter({ hasText: 'pancerz −10, Niewrażliwość +1 do końca rundy' });
  await expect(steel).toHaveCount(1);
  const boxer = events.filter({ hasText: 'Garda Pięściarza' }).filter({ hasText: 'parowanie +6' });
  await expect(boxer.first()).toBeVisible();
}

test('W10 carries an explicit weapon, heavy armor and unarmed offense into the worker and saved replay', async ({ page }) => {
  await mockApplication(page);
  const character = fixtureCharacter();
  const blankDamage = { amount: 0, grade: 0, bonus: 0, isPhantom: false };
  const weapon = (amount: number, grade: number, bonus: number) => ({
    amount, grade, bonus, isPhantom: false, critical: { power: 0, range: 0 },
  });
  const knightOffense = {
    id: 'mounted-knight-offense', name: 'Miecz i puginał',
    leadingWeapon: weapon(1, 3, 3), secondaryWeapon: weapon(1, 1, 2), damageBonus: { ...blankDamage, amount: 1, grade: 1 },
  };
  const opponentOffense = {
    id: 'opponent-offense', name: 'Ofensywa Borowita', leadingWeapon: weapon(2, 1, 4), damageBonus: { ...blankDamage, amount: 1, grade: 3 },
  };
  const armor = { ...character.defenses[0], immunity: 0, resistance: 0, protection: 10, block: 0, parry: 0, dodge: 0, bonus: 0 };
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: {
    ...character,
    attributes: {
      ...character.attributes,
      initiative: { grade: 1, value: 30, bonus: 0, testBonus: 0 },
      martialArt: { grade: 1, value: 4, bonus: 2, testBonus: 9 },
    },
    offenses: [knightOffense],
    defaultOffenseId: knightOffense.id,
    defenses: [armor],
    defaultDefenseId: armor.id,
    health: { ...character.health, vitality: 60, barrier: 0 },
    maneuvers: knightManeuvers,
    maneuversIds: knightManeuvers.map(m => m.id),
  } }));
  await page.route(`**/api/search/${opponentId}*`, route => route.fulfill({ json: {
    ...character,
    id: opponentId, name: opponentName, shortName: 'Borowit', talents: [],
    attributes: {
      ...character.attributes,
      initiative: { grade: 1, value: 0, bonus: 0, testBonus: 0 },
      martialArt: { grade: 1, value: 0, bonus: 0, testBonus: 0 },
    },
    health: { ...character.health, vitality: 60, barrier: 0 },
    offenses: [opponentOffense],
    defaultOffenseId: opponentOffense.id,
    defenses: [],
    maneuvers: [],
    maneuversIds: [],
  } }));

  await page.goto('/combat-lab');
  await page.getByRole('button', { name: characterName, exact: true }).first().click();
  await page.getByRole('button', { name: opponentName, exact: true }).last().click();
  await page.getByRole('combobox', { name: 'Broń dla Rycerskiego Ruchu', exact: true }).click();
  await page.getByRole('option', { name: 'Broń dodatkowa', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Używa ciężkiej zbroi', exact: true }).check();
  const unarmed = page.getByRole('checkbox', { name: 'Atakuje bez broni', exact: true });
  await expect(unarmed).toHaveCount(2);
  await expect(unarmed.last()).not.toBeChecked();
  await unarmed.last().check();
  await expect(page.getByText(/Bez broni Lab pomija bazowe kości obrażeń/)).toBeVisible();
  await page.getByText(/Zachowanie Równowagi · brak danych, przyjęto k6/).last().click();
  await page.getByRole('combobox', { name: 'Rzut na równowagę', exact: true }).click();
  await page.getByRole('option', { name: 'Wariant k6 + 3', exact: true }).click();
  await page.getByText('Premia przeciw nieuzbrojonemu', { exact: true }).click();
  await page.getByRole('combobox', { name: 'Dodatkowa kość przeciw nieuzbrojonemu', exact: true }).click();
  await page.getByRole('option', { name: 'Kość obrażeń', exact: true }).click();
  await expectPageFits(page);

  await page.getByRole('combobox', { name: 'Strategia A', exact: true }).click();
  await page.getByRole('option', { name: 'Skryptowana (sekwencja manewrów)', exact: true }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
  const sequence = page.getByRole('textbox', { name: 'Strategia A · Sekwencja manewrów' });
  const script = knightManeuvers.map(m => m.name).join(', ');
  await sequence.click();
  await sequence.fill(script);
  await expect(sequence).toHaveValue(script);
  await page.getByRole('spinbutton', { name: 'Liczba walk', exact: true }).fill('1');
  await expect(sequence).toHaveValue(script);
  await page.getByRole('button', { name: 'Uruchom symulację', exact: true }).click();
  await expect(page.getByText('Wyniki (1 walk)', { exact: true })).toBeVisible({ timeout: 30_000 });
  await expectWarriorReplay(page);

  const runName = 'W10 Rycerski Ruch i obrona';
  await page.getByPlaceholder(`${characterName} vs ${opponentName}`).fill(runName);
  const savedRun = page.waitForRequest(request =>
    request.method() === 'POST' && new URL(request.url()).pathname === '/api/combat-lab/simulations');
  await page.getByRole('button', { name: 'Zapisz bieg', exact: true }).click();
  const { configuration, result } = (await savedRun).postDataJSON();
  expect(configuration).toMatchObject({
    rulesVersion: COMBAT_RULES_VERSION,
    a: { knightWeapon: 'secondaryWeapon', usesHeavyArmor: true, unarmedAdvantage: 'damage' },
    b: {
      unarmedOffenseId: opponentOffense.id, unarmedDamageDiceOmitted: 1,
      balanceVariant: true, balance: { grade: 3, bonus: 3 },
    },
  });
  expect(result.maneuverUses).toEqual(expect.arrayContaining([
    { name: 'Rycerski Ruch', side: 'A', kind: 'maneuver', count: 1 },
    { name: 'Zakuty W Stal', side: 'A', kind: 'reaction', count: 1 },
    expect.objectContaining({ name: 'Garda Pięściarza', side: 'A', kind: 'reaction' }),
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
  await expectWarriorReplay(page);
  await expectPageFits(page);

  await page.goto('/combat-lab/report/mobile-run');
  await expect(page.getByRole('heading', { name: runName, exact: true })).toBeVisible();
  await expect(page.getByText(/Zachowanie Równowagi · wariant k6 \+ 3/).first()).toBeVisible();
  await expect(page.getByText(/Pominięte bazowe kości obrażeń/).first()).toBeVisible();
  await expect(page.getByText('Wersja reguł: ' + COMBAT_RULES_VERSION, { exact: true })).toBeVisible();
  await expect(page.getByText('Rycerski Ruch · strona A · manewr: 1', { exact: true })).toBeVisible();
  await expectPageFits(page);
});
