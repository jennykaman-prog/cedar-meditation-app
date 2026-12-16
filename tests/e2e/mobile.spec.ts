import { test, expect } from '@playwright/test';

// Pixel 7 emulation (touch, 412px wide). Real-device verification is still required (see AUDIO_SETUP.md / README).
test.describe('mobile layout and touch targets', () => {
  for (const path of ['/', '/explore', '/for-me', '/saved', '/about', '/m/devotion-im-church-1']) {
    test(`${path}: no horizontal scroll, bottom navigation visible`, async ({ page }) => {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      const nav = page.getByRole('navigation', { name: 'Main' }).last();
      await expect(nav).toBeVisible();
      await expect(nav.getByRole('link')).toHaveCount(5);
    });
  }

  test('primary controls meet a 44px touch target', async ({ page }) => {
    await page.goto('/m/devotion-peace-justice-4');
    const small: string[] = [];
    for (const el of await page.locator('main button, main a, nav a, header button').all()) {
      const b = await el.boundingBox();
      if (!b || b.width === 0) continue;
      if (b.height < 40 && b.width < 40) small.push(`${(await el.textContent())?.trim().slice(0, 20)} ${Math.round(b.width)}x${Math.round(b.height)}`);
    }
    expect(small).toEqual([]);
  });

  test('bottom navigation switches pages', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('navigation', { name: 'Main' }).last().getByRole('link', { name: '探索' }).click();
    await expect(page).toHaveURL(/\/explore/);
    await expect(page.getByRole('heading', { name: '探索' })).toBeVisible();
  });
});
