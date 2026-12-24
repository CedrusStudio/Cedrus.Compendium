import { expect, test } from '@playwright/test';
import { mockApplication } from './fixtures';
import { restoredRanks } from '../src/domain/combat-lab/engine/restoredManeuvers';

for (const stage of ['legacy', 'candidate', 'manual']) {
  test(`M2 vampire barrier shows timing once and respects the ${stage} projection`, async ({ page }) => {
    await mockApplication(page, { admin: true });
    const rank = restoredRanks.find(item => item.rule === 'vampireBarrier')!;
    const maneuver = {
      id: 'm2-barrier', name: rank.name, grade: 1, price: 6, tags: rank.tags,
      castTime: rank.castTime, cooldown: rank.cooldown, replaces: [], characters: [], characterIds: [],
      description: stage === 'candidate' ? rank.proposal : rank.original,
      effects: stage === 'candidate' ? [] : [rank.legacyEffect],
      simulatable: stage === 'candidate' ? null : stage === 'legacy',
      unsupportedReason: stage === 'manual' ? 'Decyzja ręczna' : null,
    };
    await page.route('**/api/search', route => route.request().postDataJSON()?.entity === 'maneuver'
      ? route.fulfill({ json: [maneuver] }) : route.fallback());
    await page.goto('/compendium/maneuvers');
    const badge = page.getByRole('img', { name: 'Natychmiastowa · odnowienie 4', exact: true });
    await expect(badge).toBeVisible();
    await expect(badge).toHaveText('Natychmiastowa4');
    await expect(badge.getByText('Natychmiastowa', { exact: true })).toBeVisible();
    await expect(page.getByText(rank.name, { exact: false })).toHaveCount(1);
    await expect(page.getByText(maneuver.description, { exact: true })).toBeVisible();
    await expect(page.locator('body')).not.toContainText('odnowienie 4');
    await expect(page.locator('body')).not.toContainText('bariera +10');
    if (stage === 'manual') {
      await expect(page.getByText('Poza symulacją')).toBeVisible();
      await expect(page.getByText('Decyzja ręczna')).toBeVisible();
    } else {
      await expect(page.getByText('Reguła Combat Lab')).toBeVisible();
    }
    const details = page.getByText('Działanie w Lab', { exact: true });
    if (stage === 'legacy') {
      await details.click();
      await expect(page.getByText(rank.proposal, { exact: true })).toBeVisible();
    } else await expect(details).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  });
}
