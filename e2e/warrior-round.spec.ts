import { test, expect } from '@playwright/test';
import { characterId, fixtureCharacter, mockApplication } from './fixtures';
import { CreateDefaultSpell, defaultPower } from '../src/domain/characters/combat/Power';
import { createDefaultBuffProfile, createDefaultStanceModifierProfile, createDefaultStateModifierProfile } from '../src/domain/characters/buffs/BuffProfile';
import { CreateDefaultStance, CreateDefaultState } from '../src/domain/characters/combat/Mode';
import type { BuffsDto } from '../src/persistence/schemas/characters/buffs/buffsSchema';
import { expectPageFits } from './layout';

test('W4 round budget, defense, stun and determination stay local to the fight', async ({ page, browserName }, testInfo) => {
  test.slow(browserName === 'webkit', 'WebKit runs the full multi-step journey in one browser context');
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
  await button('Zacznij walkę').click();
  const controls = async () => {
    const boxes = await Promise.all(['Cofnij', 'Reset walki', 'Historia rund', 'Zakończ turę', 'Następna runda']
      .map(name => button(name).boundingBox()));
    if (boxes.some(box => !box)) throw new Error('All round controls should be visible');
    const [undo, reset, history, endTurn, next] = boxes.map(box => box!);
    expect(undo.x).toBeLessThan(reset.x);
    expect(reset.x).toBeLessThan(history.x);
    expect(history.x < endTurn.x || history.y < endTurn.y).toBe(true);
    expect(next.x - endTurn.x - endTurn.width).toBeCloseTo(14, 0);
    return [endTurn.x, next.x];
  };
  const initialPosition = await controls();
  const attack = button('Zapisz w rundzie');
  const offense = page.locator('[data-slot="card"]').filter({ has: attack });
  const roll = offense.getByRole('button', { name: /^(Rzut|Rzuć|Roll)$/i });
  const full = page.getByRole('button', { name: /^(Use|Użyj) Manewr 1$/ });
  const react = page.getByRole('button', { name: /^(Use|Użyj) Manewr 2$/ });
  await full.click();
  await expect(attack).toBeDisabled();
  await expect(react).toBeDisabled();
  await button('Cofnij').click();
  await roll.click();
  await expect(attack).toBeEnabled();
  await expect(full).toBeEnabled();
  await attack.click();
  await expect(attack).toBeDisabled();
  await roll.click();
  await expect(full).toBeDisabled();
  await button('Zakończ turę').click();
  await react.click();
  await expect(react).toBeDisabled();
  await expectPageFits(page);
  await button('Następna runda').click();
  expect(await controls()).toEqual(initialPosition);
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
  const defenseInfo = button('Rozbicie obrony');
  if ((page.viewportSize()?.width ?? 0) >= 1024) {
    const cards = page.locator('[data-slot="card"]');
    const [health, barrier, defense] = await Promise.all([
      cards.filter({ has: page.getByText(/^zdrowie$/i) }).boundingBox(),
      cards.filter({ has: page.getByText(/^bariera$/i) }).boundingBox(),
      cards.filter({ has: defenseInfo }).boundingBox(),
    ]);
    if (!health || !barrier || !defense) throw new Error('Expected three visible vital cards');
    expect(Math.abs(health.y - defense.y)).toBeLessThan(1);
    expect(Math.abs(barrier.y + barrier.height - defense.y - defense.height)).toBeLessThan(1);
    expect(Math.abs(health.height - barrier.height)).toBeLessThan(1);
  }
  await defenseInfo.click();
  await expect(page.getByRole('dialog', { name: 'Rozbicie obrony' })).toBeVisible();
  await expectPageFits(page);
  await page.keyboard.press('Escape');
  await expect(defenseInfo).toBeFocused();
  const openHit = button('Otwórz rozliczenie trafienia');
  const hitSheet = page.getByRole('dialog', { name: 'Rozliczenie trafienia' });
  const hit = async (value: number, dealt: number, damageType?: string) => {
    await openHit.click();
    await expect(hitSheet).toBeVisible();
    if (damageType) await hitSheet.getByLabel('Rodzaj obrażeń').selectOption(damageType);
    await hitSheet.getByRole('spinbutton', { name: 'Obrażenia przed redukcją' }).fill(String(value));
    await hitSheet.getByRole('button', { name: 'Rozlicz trafienie' }).click();
    await expect(hitSheet.getByText('Obrażenia po redukcji: ' + dealt, { exact: true })).toBeVisible();
    await expectPageFits(page);
    await page.keyboard.press('Escape');
    await expect(hitSheet).toBeHidden();
    await expect(openHit).toBeFocused();
  };
  await hit(10, 0);
  await attack.click();
  await page.getByRole('tab', { name: /^ekwipunek$/i }).click();
  await expect(attack).toBeHidden();
  await page.getByRole('tab', { name: /^walka$/i }).click();
  await expect(attack).toBeDisabled();
  await expect(page.getByText('Runda 3', { exact: true })).toBeVisible();
  await button('Historia rund').click();
  const previous = page.getByRole('dialog', { name: 'Historia rund' });
  await expect(previous.getByRole('heading', { name: 'Runda 1' })).toBeVisible();
  await expect(previous.getByRole('heading', { name: 'Runda 2' })).toBeVisible();
  await expectPageFits(page);
  await page.keyboard.press('Escape');
  await expect(previous).toBeHidden();
  await hit(21, 19);
  await hit(36, 36, 'śmiertelne');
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
  await page.getByRole('alertdialog').getByRole('button', { name: 'Resetuj' }).click();
  await expect(attack).toBeEnabled();
  await expect(page.getByText('Runda 1', {exact:true})).toBeVisible();
  await expect(page.getByText('Postać nie może walczyć')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('round history preserves attack details after leaving and returning to combat', async ({ page }) => {
  await mockApplication(page);
  const c = fixtureCharacter();
  const firstProfile = {
    id: 'attack-sword', name: 'Miecz wartownika',
    leadingWeapon: { amount: 1, grade: 3, bonus: 2, isPhantom: false, critical: { power: 0, range: 0 } },
    damageBonus: { amount: 0, grade: 0, bonus: 0, isPhantom: false },
  };
  const secondProfile = { ...firstProfile, id: 'attack-dagger', name: 'Sztylet zwiadowcy' };
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: {
    ...c,
    maneuvers: Array.from({ length: 10 }, (_, index) => ({
      ...c.maneuvers[0], id: `test-maneuver-${index}`, name: `Manewr próby ${index + 1}`,
    })),
    offenses: [firstProfile, secondProfile], defaultOffenseId: firstProfile.id,
  } }));
  await page.goto(`/characters/${characterId}?tab=combat`);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const history = button('Historia rund');
  const archive = page.getByRole('dialog', { name: 'Historia rund' });
  const attack = button('Zapisz w rundzie');
  const start = button('Zacznij walkę');

  await expect(start).toBeVisible();
  await expect(attack).toBeHidden();
  await start.click();
  await history.click();
  await expect(archive.getByRole('heading', { name: 'Runda 1' })).toBeVisible();
  await expect(archive.getByText('Bez rzutu', { exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(archive).toBeHidden();

  const offense = page.locator('[data-slot="card"]').filter({ has: attack });
  const roll = offense.getByRole('button', { name: /^(Rzut|Rzuć|Roll)$/i });
  await roll.click();
  await expect(roll).toHaveText(/^\s*[3-8]\s*$/);
  await attack.click();
  await button('Następna runda').click();
  await offense.getByRole('combobox').click();
  await page.getByRole('option', { name: secondProfile.name }).click();
  await attack.click();

  await page.getByRole('button', { name: /^(Use|Użyj) Manewr próby 10$/ })
    .evaluate(element => element.scrollIntoView({ block: 'center' }));
  await expect(history).toBeInViewport();
  await expect(button('Następna runda')).toBeInViewport();
  await expectPageFits(page);
  await page.getByRole('tab', { name: /^ekwipunek$/i }).click();
  await expect(history).toBeHidden();
  const combatTab = page.getByRole('tab', { name: /^walka$/i });
  await combatTab.click();
  await expect(combatTab).toHaveAttribute('aria-selected', 'true');
  await expect(history).toBeVisible();
  await expect(history).toBeEnabled();
  await expect(attack).toBeDisabled();
  await history.click();
  for (const round of ['Runda 1', 'Runda 2']) {
    await expect(archive.getByRole('heading', { name: round })).toBeVisible();
  }
  await archive.getByRole('heading', { name: 'Runda 1' }).click();
  await expect(archive.getByText(new RegExp(firstProfile.name))).toBeVisible();
  await expect(archive.getByText(new RegExp(secondProfile.name))).toBeVisible();
  await expect(archive.getByText('Bez rzutu', { exact: true })).toBeVisible();
  await archive.getByText('Kości i premie', { exact: true }).click();
  await expect(archive.getByText(/broń główna/i)).toBeVisible();
  await expectPageFits(page);
});

test('local health and barrier changes can be undone and archived', async ({ page }) => {
  await mockApplication(page);
  const character = fixtureCharacter();
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: {
    ...character,
    health: { ...character.health, barrier: 0 },
    defenses: [{ ...character.defenses[0], protection: 6, resistance: 0, parry: 0, dodge: 0, block: 0, bonus: 0 }],
  } }));
  await page.goto(`/characters/${characterId}?tab=combat`);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const start = button('Zacznij walkę');
  const healthAmount = page.getByRole('textbox', { name: 'O ile zmienić zdrowie', exact: true });
  const barrierAmount = page.getByRole('textbox', { name: 'O ile zmienić barierę', exact: true });
  const healthCard = page.getByRole('group', { name: /^zdrowie$/i });
  const currentHp = (hp: number) => healthCard.getByText(String(hp), { exact: true }).first();

  await expect(start).toBeVisible();
  await expect(healthAmount).toHaveCount(1);
  await expect(barrierAmount).toHaveCount(1);
  const baseHp = Number(await healthCard.getByText(/^\d+$/).first().textContent());
  await healthAmount.fill('3');
  await button('Odejmij zdrowie').click();
  await expect(currentHp(baseHp - 3)).toBeVisible();
  await start.click();
  await barrierAmount.fill('5');
  await button('Dodaj barierę').click();
  const barrierCard = page.getByRole('group', { name: /^bariera$/i });
  await expect(barrierCard.getByText('5', { exact: true }).first()).toBeVisible();
  await barrierAmount.fill('5');
  await button('Odejmij barierę').click();
  await expect(barrierCard.getByText('0', { exact: true }).first()).toBeVisible();
  await expect(barrierCard.getByText('5', { exact: true }).filter({ visible: true })).toHaveCount(0);

  await healthAmount.fill('2');
  await button('Dodaj zdrowie').click();
  await expect(currentHp(baseHp - 1)).toBeVisible();
  await button('Cofnij').click();
  await expect(currentHp(baseHp - 3)).toBeVisible();

  const hit = page.getByRole('dialog', { name: 'Rozliczenie trafienia' });
  await button('Otwórz rozliczenie trafienia').click();
  await hit.getByRole('spinbutton', { name: 'Obrażenia przed redukcją' }).fill('13');
  await hit.getByRole('button', { name: 'Rozlicz trafienie' }).click();
  await expect(hit.getByText('Obrażenia po redukcji: 7')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(hit).toBeHidden();
  await expect(currentHp(baseHp - 10)).toBeVisible();
  await button('Cofnij').click();
  await expect(currentHp(baseHp - 3)).toBeVisible();

  await button('Zakończ walkę').click();
  await expect(start).toBeVisible();
  await expect(currentHp(baseHp - 3)).toBeVisible();
  const archive = page.getByRole('dialog', { name: 'Historia rund' });
  const lastFight = button('Ostatnia walka');
  await lastFight.click();
  await expect(archive.getByRole('heading', { name: 'Runda 1' })).toBeVisible();
  const archivedFight = await archive.innerText();
  await page.keyboard.press('Escape');
  await expect(archive).toBeHidden();
  await healthAmount.fill('2');
  await button('Dodaj zdrowie').click();
  await expect(currentHp(baseHp - 1)).toBeVisible();
  await lastFight.click();
  await expect.poll(() => archive.innerText()).toBe(archivedFight);
});

test('reset confirmation clears the new fight and restores its starting health', async ({ page }) => {
  await mockApplication(page);
  await page.goto(`/characters/${characterId}?tab=combat`);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const start = button('Zacznij walkę');
  const attack = button('Zapisz w rundzie');
  const healthAmount = page.getByRole('textbox', { name: 'O ile zmienić zdrowie', exact: true });
  const healthCard = page.getByRole('group', { name: /^zdrowie$/i });
  const currentHp = (hp: number) => healthCard.getByText(String(hp), { exact: true }).first();
  await expect(start).toBeVisible();
  const baseHp = Number(await healthCard.getByText(/^\d+$/).first().textContent());
  await start.click();
  await healthAmount.fill('2');
  await button('Odejmij zdrowie').click();
  await button('Zakończ walkę').click();
  await start.click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Zacznij', exact: true }).click();
  await healthAmount.fill('2');
  await button('Odejmij zdrowie').click();
  await expect(currentHp(baseHp - 4)).toBeVisible();
  await attack.click();
  await expect(attack).toBeDisabled();
  await button('Reset walki').click();
  const confirmReset = page.getByRole('alertdialog').getByRole('button', { name: 'Resetuj' });
  await expect(confirmReset).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(confirmReset).toBeHidden();
  await expect(currentHp(baseHp - 4)).toBeVisible();
  await button('Reset walki').click();
  await confirmReset.click();
  await expect(confirmReset).toBeHidden();
  await expect(attack).toBeEnabled();
  await expect(currentHp(baseHp - 2)).toBeVisible();
  await button('Historia rund').click();
  await expect(page.getByRole('dialog', { name: 'Historia rund' }).getByText('Brak wpisów w tej rundzie.')).toBeVisible();
});

test('resource controls fit, restore a single balance and preserve the last fight', async ({ page }, testInfo) => {
  await mockApplication(page);
  const c = fixtureCharacter();
  const power = { ...defaultPower, id: 'ice', name: 'Lód', essence: 480, spellsIds: [] };
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: {
    ...c, powers: [power], health: { ...c.health, barrier: 7 },
  } }));
  await page.goto(`/characters/${characterId}?tab=combat`);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const start = button('Zacznij walkę');
  await expect(start).toBeVisible();
  const hp = page.getByRole('group', { name: /^zdrowie$/i });
  const base = Number(await hp.getByText(/^\d+$/).first().textContent());
  const healthField = page.getByRole('textbox', { name: 'O ile zmienić zdrowie' });
  const barrierField = page.getByRole('textbox', { name: 'O ile zmienić barierę' });
  expect((await healthField.boundingBox())!.x).toBeCloseTo((await barrierField.boundingBox())!.x, 0);
  if ((page.viewportSize()?.width ?? 0) >= 1200) {
    const value = (await hp.boundingBox())!;
    const field = (await healthField.boundingBox())!;
    expect(value.y + value.height / 2).toBeCloseTo(field.y + field.height / 2, 0);
  }
  await start.click();
  for (const [resource, value] of [['zdrowie', base], ['barierę', 7], ['esencję', 480]] as const) {
    const field = page.getByRole('textbox', { name: `O ile zmienić ${resource}` });
    const reset = button(`Przywróć ${resource} do ${value}`);
    await field.fill('15');
    await button(`Dodaj ${resource}`).click();
    await expect(field).toHaveValue('1');
    await expect(reset).toBeEnabled();
    await expectPageFits(page);
    await reset.click();
    await expect(reset).toBeDisabled();
  }
  await expect(page.getByText(/^[−+] →/)).toHaveCount(0);
  await button('Cofnij').click();
  await expect(page.getByRole('group', { name: 'Esencja · Lód' }).getByText('495')).toBeVisible();
  await button('Następna runda').click();
  await button('Zakończ walkę').click();
  const essence = page.getByRole('group', { name: 'Esencja · Lód' });
  const powerCard = page.locator('[data-slot="card"]').filter({ has: essence });
  const spells = powerCard.getByRole('button', { name: /^zaklęcia$/i });
  const pool = (await essence.boundingBox())!;
  const gap = (await spells.boundingBox())!.y - pool.y - pool.height;
  expect(gap).toBeGreaterThanOrEqual(8);
  expect(gap).toBeLessThanOrEqual(16);
  await powerCard.screenshot({ path: testInfo.outputPath('power-card.png') });
  await button('Ostatnia walka').click();
  const log = page.getByRole('dialog', { name: 'Historia rund' });
  await log.getByRole('heading', { name: 'Runda 1' }).click();
  await expect(log.getByText('Koniec tury')).toHaveCount(0);
  await expect(log.getByText('Po turze')).toHaveCount(0);
  await expect(log.getByText('480 → 495')).toBeVisible();
  await expectPageFits(page);
});

test('stance and state options distinguish effective, waiting and inactive profiles', async ({ page }, testInfo) => {
  await mockApplication(page);
  const stances = ['Postawa Szermierska', 'Postawa Ochronna', 'Postawa Defensywna'].map(name => ({
    ...CreateDefaultStance(), name, grade: 1,
  }));
  const stanceProfiles = stances.map(stance => ({
    ...createDefaultStanceModifierProfile(), linkedEntityId: stance.id, name: stance.name,
  }));
  const state = { ...CreateDefaultState(), name: 'Szarża', grade: 1 };
  const stateProfile = { ...createDefaultStateModifierProfile(), linkedEntityId: state.id, name: 'Szarża' };
  const character = {
    ...fixtureCharacter(), stances, stancesIds: stances.map(s => s.id), states: [state], statesIds: [state.id],
    stanceModifierProfiles: stanceProfiles, activeStanceModifierProfileIds: stanceProfiles.slice(0, 2).map(p => p.id),
    stateModifierProfiles: [stateProfile], activeStateModifierProfileIds: [stateProfile.id],
  };
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: character }));
  await page.goto(`/characters/${characterId}?tab=combat`);
  const stancePicker = page.getByRole('combobox', { name: 'Postawy' });
  const option = (name: string) => page.getByRole('option', { name, exact: true });
  await stancePicker.click();
  await expect(option('Postawa Szermierska 1')).toContainText('Profil działa');
  await expect(option('Postawa Ochronna 1')).toContainText('Profil oczekuje');
  await expect(option('Postawa Defensywna 1')).toContainText('· profil');
  const menu = page.getByRole('listbox');
  for (const label of ['Profil działa', 'Profil oczekuje']) {
    const status = menu.getByText(label);
    await expect(status).toBeVisible();
    await expect.poll(() => status.evaluate(element => new Promise<number>(resolve => {
      const observer = new IntersectionObserver(([entry]) => {
        observer.disconnect();
        const bounds = entry.boundingClientRect;
        const visible = entry.intersectionRect;
        resolve(Math.max(
          visible.top - bounds.top, bounds.bottom - visible.bottom,
          visible.left - bounds.left, bounds.right - visible.right,
        ));
      });
      observer.observe(element);
    })), { message: `${label} fits inside the list and viewport` }).toBeLessThanOrEqual(0.25);
  }
  await menu.screenshot({ path: testInfo.outputPath('stance-options.png') });
  await option('Postawa Ochronna 1').click();
  await stancePicker.click();
  await expect(option('Postawa Ochronna 1')).toContainText('Profil działa');
  await expect(option('Postawa Szermierska 1')).toContainText('Profil oczekuje');
  await page.keyboard.press('Escape');
  await page.getByRole('combobox', { name: 'Stany' }).click();
  await expect(option('Szarża 1')).toContainText('Profil działa');
  await expectPageFits(page);
});

test('a linked stance write blocks overlapping profile changes across tabs', async ({ page }, testInfo) => {
  await mockApplication(page);
  const stance = { ...CreateDefaultStance(), id: 'guard', name: 'Postawa szermierska', grade: 1, description: 'Fechtunek +1.' };
  const profile = { ...createDefaultStanceModifierProfile(), id: 'sword', name: 'Szermierska', linkedEntityId: stance.id };
  const buff = { ...createDefaultBuffProfile(), id: 'power', name: 'Pełna moc' };
  buff.health.bonus = 4;
  const c = { ...fixtureCharacter(), stances: [stance], stancesIds: [stance.id], stanceModifierProfiles: [profile],
    activeStanceModifierProfileIds: [profile.id], buffProfiles: [buff], activeBuffProfileIds: [] as string[] };
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: c }));
  const writes: BuffsDto[] = [];
  let release!: () => void;
  const waitForSave = new Promise<void>(resolve => { release = resolve; });
  await page.route(`**/api/characters/${characterId}/buffs*`, async route => {
    const data: BuffsDto = route.request().postDataJSON();
    writes.push(data);
    await waitForSave;
    Object.assign(c, data);
    await route.fulfill({ json: {} });
  });
  await page.goto(`/characters/${characterId}?tab=combat`);
  const withdraw = page.getByRole('button', { name: 'Wycofaj Szermierska' });
  await expect(withdraw).toBeVisible();
  await expectPageFits(page);
  const stanceRegion = page.getByRole('region', { name: 'Postawy', exact: true });
  const stateRegion = page.getByRole('region', { name: 'Stany', exact: true });
  expect((await stanceRegion.boundingBox())!.width).toBeCloseTo((await stateRegion.boundingBox())!.width, 0);
  if ((page.viewportSize()?.width ?? 0) >= 1024) {
    expect((await stanceRegion.boundingBox())!.height).toBeCloseTo((await stateRegion.boundingBox())!.height, 0);
  }
  await stanceRegion.screenshot({ path: testInfo.outputPath('linked-stance.png') });
  const apply = page.getByRole('button', { name: 'Zastosuj Pełna moc' });
  try {
    await withdraw.click();
    await expect.poll(() => writes.length).toBe(1);
    await page.getByRole('tab', { name: /^wzmocnienia$/i }).click();
    await expect(apply).toBeDisabled();
  } finally {
    release();
  }
  await expect(apply).toBeEnabled();
  await apply.click();
  await expect.poll(() => writes.length).toBe(2);
  expect(writes[1].activeStanceModifierProfileIds).toEqual([]);
  expect(writes[1].activeBuffProfileIds).toEqual([buff.id]);
  await expect(page.getByRole('button', { name: 'Wycofaj Pełna moc' })).toBeVisible();
  await expectPageFits(page);
  const profiles = page.getByRole('tabpanel', { name: /wzmocnienia/i });
  const activeProfile = profiles.getByRole('listitem').filter({ hasText: 'Pełna moc' });
  await expect(activeProfile.getByText('Działa')).toBeVisible();
  expect((await activeProfile.boundingBox())!.width).toBeCloseTo((await profiles.boundingBox())!.width, 0);
  await profiles.screenshot({ path: testInfo.outputPath('profiles.png') });
});

test('long maneuver and spell names leave room for their action controls', async ({ page }) => {
  await mockApplication(page);
  const c = fixtureCharacter();
  const spells = [1, 2, 3, 4].map(grade => ({
    ...CreateDefaultSpell(), grade, name: 'WielowymiaroweRozproszenieEnergii ' + grade,
  }));
  const spellsIds = spells.map(spell => spell.id);
  const maneuvers = c.maneuvers.map(m => ({ ...m, name: 'Błyskawiczny Chwyt Za Nadgarstki ' + m.name }));
  await page.route(`**/api/search/${characterId}*`, route => route.fulfill({ json: {
    ...c, maneuvers, spells, spellsIds, powers: [{ ...defaultPower, id: 'magic', spellsIds }],
  } }));
  await page.goto(`/characters/${characterId}?tab=combat`);
  await page.getByRole('button', { name: 'Zacznij walkę', exact: true }).click();
  for (const width of [320, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    for (const item of [maneuvers[0], spells[0]]) {
      const action = page.getByRole('button', { name: 'Use ' + item.name, exact: true });
      await expect(action).toBeVisible();
      const bounds = await action.boundingBox();
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    }
    await expectPageFits(page);
  }
});
