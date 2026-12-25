import { test, expect } from '@playwright/test';
import { characterId, fixtureCharacter, mockApplication } from './fixtures';
import { CreateDefaultSpell, defaultPower } from '../src/domain/characters/combat/Power';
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
  await expect(attack).toBeEnabled();
  await expect(page.getByText('Runda 1', {exact:true})).toBeVisible();
  await expect(page.getByText('Postać nie może walczyć')).toHaveCount(0);
  expect(errors).toEqual([]);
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
