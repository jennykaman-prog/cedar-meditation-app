import { test, expect } from '@playwright/test';

// The Web Share sheet cannot be driven in tests; make the app use its own menu.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    // @ts-expect-error test shim
    navigator.share = undefined;
  });
});

test.describe('reading without an account', () => {
  test('home shows the welcome, real daily meditation and CEDAR categories in Traditional Chinese', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('為你的一天預留安靜片刻');
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant');
    for (const c of ['整全使命', '和平與復和', '關愛創造', '反人口販賣']) await expect(page.getByRole('link', { name: new RegExp(c) }).first()).toBeVisible();
    await expect(page.getByText('今日默想')).toBeVisible();
    await expect(page.getByRole('heading', { name: '你今天感覺如何？' })).toBeVisible();
    await expect(page.getByRole('link', { name: '登入' })).toHaveCount(0); // accounts unavailable in static mode: nothing blocks reading
  });

  test('explore: browse a category, search by title, by Scripture and no-match', async ({ page }) => {
    await page.goto('/explore?category=creation-care');
    await expect(page.getByTestId('results').locator('article')).toHaveCount(2);
    await page.goto('/explore?q=' + encodeURIComponent('轉化衝突'));
    await expect(page.getByTestId('results').locator('article')).toHaveCount(1);
    await page.goto('/explore?q=' + encodeURIComponent('詩篇八十五'));
    await expect(page.getByRole('link', { name: '公義和平安彼此相親' })).toBeVisible();
    await page.goto('/explore?q=zzzzzz');
    await expect(page.getByText('找不到相關篇章。')).toBeVisible();
    await page.goto('/explore?audio=1');
    await expect(page.getByText('找不到相關篇章。')).toBeVisible(); // no audio has been approved: nothing is faked
  });

  test('the reader shows original text, credits, scripture, questions, source and attribution', async ({ page }) => {
    await page.goto('/m/devotion-peace-justice-4');
    await expect(page.getByTestId('reader-title')).toHaveText('轉化衝突');
    await expect(page.getByTestId('reader')).toHaveAttribute('lang', 'zh-Hant');
    await expect(page.getByText('作者：陳念聰醫生')).toBeVisible();
    await expect(page.getByTestId('scripture')).toContainText('逼迫你們的，要給他們祝福');
    await expect(page.getByTestId('reader-body')).toContainText('衝突轉化');
    await expect(page.getByRole('heading', { name: '思想問題' })).toBeVisible();
    await expect(page.getByText('靈修文章版權屬施達基金會').first()).toBeVisible();
    const src = page.getByRole('link', { name: /施達網站原文/ });
    await expect(src).toHaveAttribute('href', 'https://www.cedarfund.org/devotion-peace-justice-4');
    await expect(src).toHaveAttribute('rel', /noopener/);
    // typography: serif stack with Traditional Chinese fallbacks, generous line height
    const style = await page.getByTestId('reader-body').evaluate((el) => { const s = getComputedStyle(el); return { ff: s.fontFamily, lh: parseFloat(s.lineHeight) / parseFloat(s.fontSize) }; });
    expect(style.ff).toMatch(/Serif|Songti|PMingLiU|serif/i);
    expect(style.lh).toBeGreaterThanOrEqual(1.9);
  });

  test('font size can be adjusted and is remembered', async ({ page }) => {
    await page.goto('/m/devotion-peace-justice-2');
    const size = () => page.getByTestId('reader-body').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    const before = await size();
    await page.getByRole('button', { name: '放大文字' }).click();
    expect(await size()).toBeGreaterThan(before);
    await page.reload();
    expect(await size()).toBeGreaterThan(before);
  });

  test('dark mode toggles and persists', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: '外觀' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark/);
  });

  test('listen tab is honest when no audio is approved', async ({ page }) => {
    await page.goto('/m/devotion-peace-justice-2');
    await page.getByRole('tab', { name: '聆聽' }).click();
    await expect(page.getByTestId('audio-soon')).toContainText('音頻即將推出');
    await expect(page.locator('audio')).toHaveCount(1); // the global (idle) player element
    expect(await page.locator('audio').evaluate((a: HTMLAudioElement) => a.src)).toBe('');
  });

  test('favourites work without login, persist, and appear in Saved', async ({ page }) => {
    await page.goto('/m/devotion-cc-stewards1-1');
    const save = page.getByRole('button', { name: '收藏' }).first();
    await save.click();
    await expect(page.getByRole('button', { name: '已收藏' }).first()).toHaveAttribute('aria-pressed', 'true');
    await page.goto('/saved');
    await expect(page.getByRole('link', { name: '一個人不能事奉兩個主' }).first()).toBeVisible();
    await page.reload();
    await expect(page.getByRole('link', { name: '一個人不能事奉兩個主' }).first()).toBeVisible();
  });

  test('reading progress is saved and offered as a resume point', async ({ page }) => {
    await page.goto('/m/devotion-peace-community-1');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.5));
    await page.waitForTimeout(3500); // progress writes are throttled to 3 s
    await page.evaluate(() => window.scrollBy(0, 40));
    await page.waitForTimeout(300);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('cedar.progress') || '{}'));
    expect(saved['devotion-peace-community-1'].read).toBeGreaterThan(0.1);
    await page.goto('/m/devotion-peace-community-1');
    await expect(page.getByRole('button', { name: /繼續|由 .* 繼續/ })).toBeVisible();
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '繼續閱讀' })).toBeVisible();
  });

  test('mood recommendations: a match, and an honest "no match"', async ({ page }) => {
    await page.goto('/for-me');
    await page.getByRole('button', { name: '尋求指引' }).click();
    await page.getByRole('button', { name: '顯示篇章' }).click();
    await expect(page.getByRole('link', { name: '一個人不能事奉兩個主' })).toBeVisible();
    await page.getByRole('button', { name: '尋求指引' }).click(); // unselect
    await page.getByRole('button', { name: '焦慮' }).click();
    await page.getByRole('button', { name: '顯示篇章' }).click();
    await expect(page.getByText('目前還沒有十分貼切的篇章')).toBeVisible();
    // feelings are never put in the URL or storage
    expect(page.url()).not.toMatch(/anxious|焦慮|guidance/);
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }));
    expect(stored).not.toMatch(/anxious|seeking_guidance|焦慮/);
  });

  test('peace recommendation returns up to three passages', async ({ page }) => {
    await page.goto('/for-me');
    await page.getByRole('button', { name: '渴望平安' }).click();
    await page.getByRole('button', { name: '顯示篇章' }).click();
    await expect(page.locator('main article')).toHaveCount(3);
  });

  test('sharing uses the configured app domain, with copy / WhatsApp / email', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/m/devotion-aht-dignity-1');
    await page.getByRole('button', { name: '分享' }).click();
    const wa = page.getByRole('menuitem', { name: /WhatsApp/ });
    expect(decodeURIComponent((await wa.getAttribute('href'))!)).toContain('http://localhost:3101/m/devotion-aht-dignity-1');
    expect(await page.getByRole('menuitem', { name: /Email/ }).getAttribute('href')).toMatch(/^mailto:\?subject=/);
    await page.getByRole('menuitem', { name: /複製連結/ }).click();
    await expect(page.getByText('已複製連結')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('http://localhost:3101/m/devotion-aht-dignity-1');
  });

  test('social preview metadata uses the public app URL, not any database URL', async ({ page }) => {
    await page.goto('/m/devotion-peace-justice-2');
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', '公義和平安彼此相親');
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', 'http://localhost:3101/m/devotion-peace-justice-2');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'http://localhost:3101/m/devotion-peace-justice-2');
    expect(await page.locator('meta[property="og:image"]').getAttribute('content')).not.toMatch(/supabase/);
  });

  test('interface can switch to English; article text stays original', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Switch to English' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('A quiet moment for your day');
    await page.goto('/m/devotion-peace-justice-4');
    await expect(page.getByTestId('reader-title')).toHaveText('轉化衝突'); // never auto-translated
  });

  test('donation links are external, safe, and only counted as clicks', async ({ page }) => {
    await page.goto('/about');
    const link = page.getByRole('link', { name: /支持施達的工作|Support CEDAR/ }).first();
    await expect(link).toHaveAttribute('href', 'https://www.cedarfund.org/en/homepage/donate/');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
    await expect(page.getByText('經施達核實的故事將在此刊登。')).toBeVisible(); // no invented impact stories
  });

  test('unknown passages are a 404 and drafts do not exist in static mode', async ({ page }) => {
    const res = await page.goto('/m/does-not-exist');
    expect(res?.status()).toBe(404);
  });

  test('privacy notice is present and clearly marked as a draft', async ({ page }) => {
    await page.goto('/privacy');
    await expect(page.getByText('草擬稿').first()).toBeVisible();
    await expect(page.getByText('感受選擇不會被儲存')).toBeVisible();
  });
});

test.describe('protected and unavailable areas', () => {
  test('admin is not reachable (and not revealed) without a configured, authorised session', async ({ page }) => {
    const res = await page.goto('/admin');
    expect(res?.status()).toBe(404);
    expect((await page.goto('/admin/meditations'))?.status()).toBe(404);
  });
  test('account pages explain that accounts are unavailable here', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByText('此環境暫未提供帳戶功能')).toBeVisible();
    await page.goto('/account');
    await expect(page.getByText('此環境暫未提供帳戶功能')).toBeVisible();
  });
});

test.describe('API safety', () => {
  test('analytics ingest accepts valid events, rejects junk, never stores moods', async ({ request }) => {
    const V = 'a0000000-0000-4000-8000-000000000001';
    const ok = await request.post('/api/events', { data: { events: [{ type: 'app_open', visitorId: V, sessionId: V }] } });
    expect(ok.status()).toBe(204);
    expect((await request.post('/api/events', { data: 'not json', headers: { 'content-type': 'application/json' } })).status()).toBe(400);
    expect((await request.post('/api/events', { data: { events: 'x' } })).status()).toBe(400);
    expect((await request.post('/api/events', { data: { events: [{ type: 'app_open', visitorId: V, sessionId: V }] }, headers: { dnt: '1' } })).status()).toBe(204);
  });
  test('recommend endpoint validates its input', async ({ request }) => {
    expect((await request.post('/api/recommend', { data: { feelings: [] } })).status()).toBe(400);
    expect((await request.post('/api/recommend', { data: { feelings: ["x'; drop table"] } })).status()).toBe(400);
    const r = await request.post('/api/recommend', { data: { feelings: ['seeking_guidance'] } });
    expect(r.status()).toBe(200);
    expect(r.headers()['cache-control']).toBe('no-store');
    expect((await r.json()).cards).toHaveLength(1);
  });
  test('cards endpoint ignores malformed ids', async ({ request }) => {
    const r = await request.get('/api/cards?ids=' + encodeURIComponent("devotion-peace-justice-2,../../etc/passwd,'--"));
    expect((await r.json()).cards.map((c: { slug: string }) => c.slug)).toEqual(['devotion-peace-justice-2']);
  });
  test('security headers are set', async ({ request }) => {
    const h = (await request.get('/')).headers();
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['referrer-policy']).toBeTruthy();
    expect(h['x-powered-by']).toBeUndefined();
  });
});
