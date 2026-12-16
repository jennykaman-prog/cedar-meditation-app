/*
 * Browser capture for CEDAR devotion articles (the method used for the MVP library).
 *
 * WHY A BROWSER: cedarfund.org answered automated fetches (curl / server-side HTTP clients) with HTTP 403.
 * We do not work around bot protection. A person opening the pages in their normal browser is ordinary use.
 * This snippet only reads pages YOU have open / can open, one at a time, with a delay, and saves the text.
 *
 * HOW:
 *  1. Open https://www.cedarfund.org/devotion in Chrome (any page on cedarfund.org works).
 *  2. Open DevTools > Console, paste this whole file, press Enter.
 *  3. Run, e.g.:   await captureCedar(['/devotion-peace-justice-1', '/devotion-cc-justice-2'])
 *     A file "cedar-devotions-raw.json" is downloaded.
 *  4. Move it to content/source/cedar-devotions-raw.json and run:  npm run content:transform
 *     then:  npm run content:import -- --file content/import/cedar-devotions.json --dry-run
 *
 * Only capture articles CEDAR has authorised for this use. Keep the delay (be a polite visitor).
 * Page structure assumed (verified 2026-11-20): .entry-content with H3 sections 經文選讀 / 信息分享 / 思想問題 / 本週實踐 and H2 作者.
 */
async function extractCedarArticle(path) {
  const res = await fetch(path);
  if (!res.ok) return { path, error: res.status };
  const d = new DOMParser().parseFromString(await res.text(), 'text/html');
  const root = d.querySelector('.entry-content');
  const walker = d.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const blocks = [];
  let last = null, n;
  while ((n = walker.nextNode())) {
    const t = n.textContent.replace(/\s+/g, ' ').trim();
    if (!t) continue;
    const p = n.parentElement;
    if (p.closest('script,style,noscript,.menu,nav,ul.menu')) continue;
    const b = p.closest('p,li,h2,h3,h4,h5,h6') || p.closest('div');
    const tag = b.tagName, listParent = tag === 'LI' ? b.parentElement.tagName : '';
    if (b === last && blocks.length) blocks[blocks.length - 1].text += (p.tagName === 'SUP' ? ' ' : '') + t;
    else blocks.push({ tag, listParent, text: t });
    last = b;
  }
  const idx = (s) => blocks.findIndex((b) => /^H[23]$/.test(b.tag) && b.text.startsWith(s));
  const iS = idx('經文選讀'), iM = idx('信息分享'), iQ = idx('思想問題'), iA = idx('作者'), iEnd = idx('本系列靈修文章');
  const between = (a, b) => (a < 0 ? [] : blocks.slice(a + 1, b < 0 ? undefined : b));
  const scrRaw = between(iS, iM >= 0 ? iM : iQ);
  const half = Math.floor(scrRaw.length / 2);
  const dupe = scrRaw.length % 2 === 0 && half > 0 && JSON.stringify(scrRaw.slice(0, half).map((x) => x.text)) === JSON.stringify(scrRaw.slice(half).map((x) => x.text));
  const scr = dupe ? scrRaw.slice(0, half) : scrRaw;
  const refs = [...root.querySelectorAll('a')].filter((a) => scr.some((s) => s.text === a.textContent.replace(/\s+/g, ' ').trim())).map((a) => a.textContent.replace(/\s+/g, ' ').trim());
  return {
    source_url: d.querySelector('link[rel=canonical]')?.href || location.origin + path,
    title: d.querySelector('h1')?.textContent.trim(),
    published: d.querySelector('meta[property="article:published_time"]')?.content?.slice(0, 10),
    scripture_refs: [...new Set(refs)],
    scripture_blocks: scr.map((x) => x.text),
    body_blocks: between(iM, iQ >= 0 ? iQ : iA).map((x) => x.text),
    question_blocks: between(iQ, iA).map((x) => x.listParent + ':' + x.text),
    author_blocks: between(iA, iEnd).map((x) => x.text),
    sections_found: blocks.filter((b) => /^H[2-6]$/.test(b.tag)).map((b) => b.text),
  };
}

async function captureCedar(paths, delayMs = 1500) {
  const articles = {};
  for (const p of paths) {
    articles[p] = await extractCedarArticle(p);
    await new Promise((r) => setTimeout(r, delayMs));
  }
  const blob = new Blob([JSON.stringify({ extracted_at: new Date().toISOString(), articles }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'cedar-devotions-raw.json';
  document.body.appendChild(a);
  a.click();
  return Object.entries(articles).map(([k, v]) => `${k}: ${v.error ? 'ERROR ' + v.error : v.title}`);
}
