import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { freshDb, as, type TestDb, rpcFor } from './harness';
import { validateArticles } from '../../src/lib/import/schema';
import { runImport } from '../../src/lib/import/run';

const real = JSON.parse(readFileSync(join(process.cwd(), 'content/import/cedar-devotions.json'), 'utf8')).articles;
const anon = { role: 'anon' } as const;
let db: TestDb;

const slugsFor = async (rows: { meditation_id: string }[]) => {
  const out: string[] = [];
  for (const r of rows) out.push((await db.query<{ slug: string }>('select slug from cedar.meditations where id = $1', [r.meditation_id])).rows[0].slug);
  return out;
};
const search = (q: string, lang?: string) => as(db, anon, async () => slugsFor((await db.query<{ meditation_id: string }>('select * from cedar.search_meditations($1, $2)', [q, lang ?? null])).rows));
const recommend = (keys: string[], lang?: string, limit = 3) =>
  as(db, anon, async () => slugsFor((await db.query<{ meditation_id: string }>('select * from cedar.recommend_meditations($1::text[], $2, $3)', [keys, lang ?? null, limit])).rows));

beforeAll(async () => {
  db = await freshDb();
  await runImport(validateArticles(real), rpcFor(db));
});

describe('search (Traditional Chinese, titles, authors, scripture, body)', () => {
  it('finds by title', async () => {
    expect(await search('轉化衝突')).toEqual(['devotion-peace-justice-4']);
  });
  it('finds by author', async () => {
    const r = await search('陳念聰');
    expect(r.sort()).toEqual(['devotion-peace-justice-2', 'devotion-peace-justice-4']);
  });
  it('finds by scripture reference, ignoring spaces', async () => {
    expect(await search('詩篇八十五')).toContain('devotion-peace-justice-2');
    expect(await search('詩篇 八十五10')).toContain('devotion-peace-justice-2');
  });
  it('finds by body text and ranks title matches first', async () => {
    const r = await search('整全');
    expect(r[0]).toBe('devotion-im-church-1'); // title match outranks body mentions
  });
  it('returns nothing for gibberish and empty queries', async () => {
    expect(await search('zzzzqqqq')).toEqual([]);
    expect(await search('   ')).toEqual([]);
  });
  it('treats SQL wildcard characters literally', async () => {
    // '%' matches only the article that literally contains a percent sign ("38%"), not everything
    expect(await search('%')).toEqual(['devotion-aht-dignity-1']);
    expect(await search('_')).toEqual([]);
  });
  it('respects the language filter', async () => {
    expect(await search('轉化衝突', 'en')).toEqual([]);
  });
});

describe('rules-based recommendations', () => {
  it('maps "looking for peace" to the peace & reconciliation passages (max 3)', async () => {
    const r = await recommend(['looking_for_peace']);
    expect(r).toHaveLength(3);
    for (const s of r) expect(['devotion-peace-justice-2', 'devotion-peace-justice-4', 'devotion-peace-community-1']).toContain(s);
  });
  it('maps "seeking guidance" to the passage tagged for choices', async () => {
    expect(await recommend(['seeking_guidance'])).toEqual(['devotion-cc-stewards1-1']);
  });
  it('combines feelings by summing rule weights', async () => {
    const r = await recommend(['looking_for_peace', 'grateful'], undefined, 10);
    expect(r.length).toBeGreaterThan(3);
    expect(r.slice(0, 3).every((s) => s.includes('peace'))).toBe(true);
  });
  it('returns NOTHING (never fabricates) when no rule matches', async () => {
    expect(await recommend(['anxious'])).toEqual([]);
    expect(await recommend(['overwhelmed', 'hopeful', 'wanting_encouragement'])).toEqual([]);
    expect(await recommend(['not_a_feeling'])).toEqual([]);
  });
  it('never recommends unpublished passages', async () => {
    await db.exec(`update cedar.meditations set status = 'archived' where slug = 'devotion-cc-stewards1-1'`);
    expect(await recommend(['seeking_guidance'])).toEqual([]);
    await db.exec(`update cedar.meditations set status = 'published' where slug = 'devotion-cc-stewards1-1'`);
  });
  it('honours the language filter (no English translations exist yet)', async () => {
    expect(await recommend(['looking_for_peace'], 'en')).toEqual([]);
  });
  it('editors can change rules and recommendations follow', async () => {
    await db.exec(`insert into cedar.recommendation_rules (feeling_id, target_type, tag_id, weight)
      select f.id, 'tag', t.id, 5 from cedar.feelings f, cedar.tags t where f.key = 'anxious' and t.slug = 'climate'`);
    expect(await recommend(['anxious'])).toEqual(['devotion-cc-justice-1']);
    await db.exec(`update cedar.recommendation_rules set is_active = false where weight = 5`);
    expect(await recommend(['anxious'])).toEqual([]);
  });
  it('rule rows must name exactly one consistent target', async () => {
    await expect(db.exec(`insert into cedar.recommendation_rules (feeling_id, target_type) select id, 'category' from cedar.feelings limit 1`)).rejects.toThrow();
  });
});

describe('daily meditation', () => {
  it('is deterministic per date and always published', async () => {
    const a = (await db.query<{ d: string }>(`select cedar.daily_meditation('2026-11-20') d`)).rows[0].d;
    const b = (await db.query<{ d: string }>(`select cedar.daily_meditation('2026-11-20') d`)).rows[0].d;
    expect(a).toBe(b);
    const pub = await db.query('select 1 from cedar.meditations where id = $1 and status = \'published\'', [a]);
    expect(pub.rows).toHaveLength(1);
  });
  it('rotates through different passages on different days', async () => {
    const seen = new Set<string>();
    for (let d = 1; d <= 8; d++) seen.add((await db.query<{ d: string }>(`select cedar.daily_meditation('2026-12-0${d}') d`)).rows[0].d);
    expect(seen.size).toBe(8);
  });
  it('an editor-set featured row wins', async () => {
    const id = (await db.query<{ id: string }>(`select id from cedar.meditations where slug = 'devotion-im-church-1'`)).rows[0].id;
    await db.exec(`insert into cedar.featured_content (meditation_id, slot, feature_date) values ('${id}', 'daily', '2027-01-01')`);
    expect((await db.query<{ d: string }>(`select cedar.daily_meditation('2027-01-01') d`)).rows[0].d).toBe(id);
  });
});

describe('reading time estimates', () => {
  it('uses characters for Chinese and words for English, minimum one minute', async () => {
    const r = await db.query<{ zh: number; en: number; tiny: number }>(
      `select cedar.estimate_reading_minutes(repeat('字', 900), 'zh-Hant') zh,
              cedar.estimate_reading_minutes(repeat('word ', 360), 'en') en,
              cedar.estimate_reading_minutes('短', 'zh-Hant') tiny`);
    expect(r.rows[0]).toEqual({ zh: 3, en: 2, tiny: 1 });
  });
});
