import { expect, test } from '@playwright/test';
import { mockApplication } from './fixtures';
import { expectPageFits } from './layout';
import { defaultManeuver, type Maneuver } from '../src/domain/characters/combat/Maneuver';

const maneuver: Maneuver = {
  ...defaultManeuver,
  id: '01KB3M4KHXR2814FNBESM43DMP',
  name: 'Kontruderzenie'.repeat(6),
  description: 'PrzejścieZaGardę'.repeat(14) + ' Opis manewru po rozwinięciu.',
  castTime: 'Nadnatychmiastowa',
  cooldown: 12,
  tags: ['obrona', 'bardzo-długi-tag-bez-skracania-informacji'],
  structuredRequirements: [{ kind: 'rankless', text: 'WymaganieBezOdstępu'.repeat(6) }],
  replaces: ['NazwaZastępowanegoManewru'.repeat(4)],
  simulatable: false,
  unsupportedReason: 'PowódWyłączeniaZSymulacji'.repeat(6),
};

test('maneuver cards contain their text and controls in flat and grouped views', async ({ page }) => {
  await mockApplication(page, { admin: true });
  await page.route('**/api/search', route => route.request().postDataJSON()?.entity === 'maneuver'
    ? route.fulfill({ json: [maneuver] }) : route.fallback());
  await page.goto('/compendium/maneuvers');

  const viewport = page.viewportSize()!;
  const widths = viewport.width < 640 ? [320, 390] : [640, 768, 1024, 1440, 1920];
  const card = page.locator('[data-slot="compendium-card"]').filter({ hasText: maneuver.name });
  const editActions = card.locator('[data-slot="compendium-card-actions"] form button[aria-haspopup="dialog"]');
  const dialogTriggers = card.locator('button[aria-haspopup="dialog"]');

  for (const grouped of [false, true]) {
    if (grouped) {
      await page.getByTitle('Switch to grouped view').click();
      await page.getByRole('button', { name: `${maneuver.name} ${maneuver.grade}`, exact: true }).click();
    }
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: 'Pokaż więcej', exact: true }).click();
    await expect(card.getByText(maneuver.description, { exact: true })).toBeVisible();
    await expect(dialogTriggers).toHaveCount(2);

    for (const width of widths) {
      await page.setViewportSize({ width, height: viewport.height });
      await expect.poll(() => card.evaluate(element => element.scrollWidth - element.clientWidth),
        { message: `Card content fits at ${width}px in the ${grouped ? 'grouped' : 'flat'} view` }).toBeLessThanOrEqual(1);
      for (const action of await dialogTriggers.all()) {
        await expect(action).toBeVisible();
        await expect.poll(() => action.evaluate(element => {
          const button = element.getBoundingClientRect();
          const frame = element.closest('[data-slot="compendium-card"]')!.getBoundingClientRect();
          return button.left >= frame.left && button.right <= frame.right && button.top >= frame.top && button.bottom <= frame.bottom;
        })).toBe(true);
      }
      if (grouped) {
        const group = page.locator('[data-slot="accordion-item"]').filter({ has: card });
        await expect.poll(() => group.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
      }
      await expectPageFits(page);
    }

    await page.setViewportSize({ width: widths[0], height: viewport.height });
    await editActions.click();
    const editor = page.getByRole('dialog');
    await expect(editor.locator('input[name="name"]')).toHaveValue(maneuver.name);
    await editor.getByRole('button', { name: /^zamknij$/i }).click();
    await expect(editor).toHaveCount(0);
  }
});
