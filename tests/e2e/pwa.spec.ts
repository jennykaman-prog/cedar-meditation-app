import { test, expect } from '@playwright/test';

test.describe('PWA configuration', () => {
  test('manifest is installable: name, standalone, start_url, icons incl. maskable', async ({ request }) => {
    const res = await request.get('/manifest.webmanifest');
    expect(res.headers()['content-type']).toContain('manifest+json');
    const m = await res.json();
    expect(m).toMatchObject({ name: 'CEDAR Moments', display: 'standalone', scope: '/', lang: 'zh-Hant' });
    expect(m.start_url).toMatch(/^\//);
    const purposes = m.icons.map((i: { purpose: string; sizes: string }) => `${i.sizes}:${i.purpose}`);
    expect(purposes).toEqual(expect.arrayContaining(['192x192:any', '512x512:any', '512x512:maskable']));
    for (const i of m.icons) {
      const r = await request.get(i.src);
      expect(r.status()).toBe(200);
      expect(r.headers()['content-type']).toBe('image/png');
    }
    expect((await request.get('/icons/180')).status()).toBe(200); // apple-touch-icon
  });

  test('page links the manifest, theme colour and iOS standalone meta', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', /manifest/);
    await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute('content', /#/);
    await expect(page.locator('meta[name="apple-mobile-web-app-capable"], meta[name="mobile-web-app-capable"]').first()).toHaveAttribute('content', 'yes');
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/icons/180');
    expect(await page.locator('meta[name="viewport"]').getAttribute('content')).toContain('viewport-fit=cover');
  });

  test('service worker is served fresh and registers', async ({ page, request }) => {
    const sw = await request.get('/sw.js');
    expect(sw.headers()['cache-control']).toContain('no-cache');
    await page.goto('/');
    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
    expect(scope).toBe('http://localhost:3101/');
  });

  test('offline: visited passages stay readable, unvisited pages show the offline fallback, API/private routes are never cached', async ({ page, context }) => {
    await page.goto('/m/devotion-peace-justice-2');
    await page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state);
    await page.reload(); // now controlled by the SW; this load populates the page cache
    await page.waitForTimeout(800);
    await context.setOffline(true);
    await page.goto('/m/devotion-peace-justice-2');
    await expect(page.getByTestId('reader-title')).toHaveText('公義和平安彼此相親');
    await page.goto('/explore?q=never-visited');
    await expect(page.getByText('你目前離線')).toBeVisible();
    await context.setOffline(false);
    const cached = await page.evaluate(async () => {
      const keys = await caches.keys();
      const urls: string[] = [];
      for (const k of keys) for (const r of await (await caches.open(k)).keys()) urls.push(new URL(r.url).pathname);
      return urls;
    });
    expect(cached.some((u) => u.startsWith('/api/'))).toBe(false);
    expect(cached.some((u) => u.startsWith('/admin') || u.startsWith('/account') || u.startsWith('/login'))).toBe(false);
    expect(cached.some((u) => /\.(mp3|m4a|wav|ogg|aac)$/.test(u))).toBe(false); // audio is never claimed to be offline
  });
});
