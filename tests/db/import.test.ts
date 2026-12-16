import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { freshDb, rpcFor, type TestDb } from './harness';
import { validateArticles, type ImportArticle } from '../../src/lib/import/schema';
import { runImport } from '../../src/lib/import/run';
import { parseArticlesCsv } from '../../src/lib/import/csv';

const real = JSON.parse(readFileSync(join(process.cwd(), 'content/import/cedar-devotions.json'), 'utf8')).articles as unknown[];
const count = async (db: TestDb, t: string) => Number((await db.query<{ n: string }>(`select count(*)::text as n from cedar.${t}`)).rows[0].n);

describe('importing the real CEDAR articles', () => {
  let db: TestDb;
  beforeEach(async () => {
    db = await freshDb();
  });

  it('creates every article with translations, categories and tags', async () => {
    const s = await runImport(validateArticles(real), rpcFor(db));
    expect(s).toMatchObject({ created: 8, failed: 0, updated: 0, unchanged: 0 });
    expect(await count(db, 'meditations')).toBe(8);
    expect(await count(db, 'meditation_translations')).toBe(8);
    const cats = await db.query<{ slug: string; n: string }>(
      `select c.slug, count(*)::text as n from cedar.meditation_category_links l join cedar.categories c on c.id = l.category_id group by c.slug order by c.slug`);
    expect(cats.rows.map((r) => r.slug)).toEqual(['anti-trafficking', 'creation-care', 'integral-mission', 'peace-reconciliation']);
    expect((await db.query('select 1 from cedar.meditations where status <> \'published\'')).rows).toHaveLength(0);
  });

  it('is idempotent: a second run creates no duplicates', async () => {
    await runImport(validateArticles(real), rpcFor(db));
    const again = await runImport(validateArticles(real), rpcFor(db));
    expect(again).toMatchObject({ created: 0, updated: 0, unchanged: 8, failed: 0 });
    expect(await count(db, 'meditations')).toBe(8);
    expect(await count(db, 'meditation_translations')).toBe(8);
  });

  it('keeps stable ids and slugs across re-imports', async () => {
    await runImport(validateArticles(real), rpcFor(db));
    const before = (await db.query<{ id: string; slug: string }>('select id, slug from cedar.meditations order by slug')).rows;
    await runImport(validateArticles(real), rpcFor(db));
    const after = (await db.query<{ id: string; slug: string }>('select id, slug from cedar.meditations order by slug')).rows;
    expect(after).toEqual(before);
    expect(before.map((b) => b.slug)).toContain('devotion-peace-justice-2');
  });

  it('preserves the original Traditional Chinese text, credits, scripture and questions exactly', async () => {
    await runImport(validateArticles(real), rpcFor(db));
    for (const a of real as ImportArticle[]) {
      const r = await db.query<Record<string, unknown>>(
        `select t.*, m.source_url, m.attribution, m.original_published_at::text as opub
           from cedar.meditation_translations t join cedar.meditations m on m.id = t.meditation_id
          where m.source_id = $1`, [a.source_id]);
      const row = r.rows[0];
      expect(row.title).toBe(a.title);
      expect(row.body).toBe(a.body);
      expect(row.author).toBe(a.author);
      expect(row.scripture_references).toEqual(a.scripture_references);
      expect(row.reflection_questions).toEqual(a.reflection_questions);
      expect(row.source_url).toBe(a.source_url);
      expect(String(row.attribution)).toContain('靈修文章版權屬施達基金會');
      expect(row.opub).toBe(a.original_published_at);
      expect(row.language).toBe('zh-Hant');
      expect(row.is_original).toBe(true);
    }
  });

  it('dry-run reports without writing', async () => {
    const s = await runImport(validateArticles(real), rpcFor(db), { dryRun: true });
    expect(s.created).toBe(8);
    expect(await count(db, 'meditations')).toBe(0);
  });

  it('does not overwrite editorial edits unless forced', async () => {
    await runImport(validateArticles(real), rpcFor(db));
    await db.exec(`update cedar.meditation_translations set title = '人手修訂標題' where title = '轉化衝突'`);
    // source changes the same article
    const changed = structuredClone(real) as ImportArticle[];
    changed.find((a) => a.title === '轉化衝突')!.body += '\n\n新增段落';
    const s = await runImport(validateArticles(changed), rpcFor(db));
    expect(s.skipped).toBe(1);
    expect((await db.query('select 1 from cedar.meditation_translations where title = \'人手修訂標題\'')).rows).toHaveLength(1);
    const forced = await runImport(validateArticles(changed), rpcFor(db), { force: true });
    expect(forced.updated).toBe(1);
    expect((await db.query('select 1 from cedar.meditation_translations where title = \'轉化衝突\'')).rows).toHaveLength(1);
  });

  it('updates changed source content and records a revision', async () => {
    await runImport(validateArticles(real), rpcFor(db));
    const changed = structuredClone(real) as ImportArticle[];
    changed[0].body += '\n\n修訂';
    const s = await runImport(validateArticles(changed), rpcFor(db));
    expect(s).toMatchObject({ updated: 1, unchanged: 7 });
    expect(await count(db, 'content_revisions')).toBe(1);
    expect(await count(db, 'meditations')).toBe(8);
  });

  it('refuses to publish without confirmed permission', async () => {
    const bad = { ...(real[0] as ImportArticle), source_id: 'x-1', permission_status: 'unconfirmed' as const, status: 'published' as const };
    const s = await runImport(validateArticles([bad]), rpcFor(db));
    expect(s.failed).toBe(1);
    expect(s.items[0].errors.join()).toMatch(/permission/);
    expect(await count(db, 'meditations')).toBe(0);
  });

  it('reports invalid rows but still imports the valid ones', async () => {
    const s = await runImport(validateArticles([{ title: '', body: '' }, real[0]]), rpcFor(db));
    expect(s).toMatchObject({ failed: 1, created: 1 });
    expect(s.items[0].action).toBe('invalid');
  });

  it('creates unknown categories/tags and warns about it', async () => {
    const a = { ...(real[0] as ImportArticle), source_id: 'new-1', categories: ['全新分類'], tags: ['new-tag'] };
    const dry = await runImport(validateArticles([a]), rpcFor(db), { dryRun: true });
    expect(dry.items[0].warnings.join()).toContain('全新分類');
    await runImport(validateArticles([a]), rpcFor(db));
    expect((await db.query(`select 1 from cedar.categories where name->>'zh-Hant' = '全新分類'`)).rows).toHaveLength(1);
  });

  it('adds a second language as a translation of the same meditation', async () => {
    await runImport(validateArticles(real), rpcFor(db));
    const first = real[0] as ImportArticle;
    const en = { ...first, language: 'en', title: 'Test translation title (editor supplied)', body: 'Editor-supplied translation body.', status: 'draft' as const };
    const s = await runImport(validateArticles([en]), rpcFor(db));
    expect(s.created).toBe(1); // translation_added
    expect(await count(db, 'meditations')).toBe(8);
    expect(await count(db, 'meditation_translations')).toBe(9);
    const t = await db.query<{ is_original: boolean }>(`select is_original from cedar.meditation_translations where language = 'en'`);
    expect(t.rows[0].is_original).toBe(false);
  });
});

describe('CSV import', () => {
  it('parses quoted cells, list columns and Chinese text', async () => {
    const csv = '﻿source_system,source_id,language,title,body,author,categories,tags,scripture_references,reflection_questions,status,permission_status\n' +
      'csv,t-1,zh-Hant,"測試，標題","第一段\n\n第二段",作者甲,關愛創造|整全使命,tag-a|tag-b,詩篇一1|詩篇二2,"問題一？|問題二？",published,text_only\n';
    const { records } = parseArticlesCsv(csv);
    const rows = validateArticles(records);
    expect(rows[0].validationErrors).toEqual([]);
    expect(rows[0].article).toMatchObject({ title: '測試，標題', categories: ['關愛創造', '整全使命'], reflection_questions: ['問題一？', '問題二？'] });
    const db = await freshDb();
    const s = await runImport(rows, rpcFor(db));
    expect(s.created).toBe(1);
    const again = await runImport(rows, rpcFor(db));
    expect(again.unchanged).toBe(1);
  });

  it('warns about unknown columns', () => {
    expect(parseArticlesCsv('title,body,mystery\na,b,c\n').warnings[0]).toMatch(/mystery/);
  });
});
