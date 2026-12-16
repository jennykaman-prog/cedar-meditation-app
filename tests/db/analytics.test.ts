import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { freshDb, as, seedUsers, U3, type TestDb, rpcFor } from './harness';
import { validateArticles } from '../../src/lib/import/schema';
import { runImport } from '../../src/lib/import/run';

const real = JSON.parse(readFileSync(join(process.cwd(), 'content/import/cedar-devotions.json'), 'utf8')).articles;
const admin = { role: 'authenticated', sub: U3 } as const;

const V1 = 'a0000000-0000-4000-8000-000000000001';
const V2 = 'a0000000-0000-4000-8000-000000000002';
const V3 = 'a0000000-0000-4000-8000-000000000003';
const S = (n: number) => `b0000000-0000-4000-8000-00000000000${n}`;

let db: TestDb;
let peace: string; // devotion-peace-justice-2 (peace-reconciliation)
let cc: string; // devotion-cc-justice-1 (creation-care)

const ev = (type: string, mid: string | null, v: string, s: string, at: string, extra: { mode?: string; dur?: number; lang?: string; props?: object } = {}) =>
  db.query(
    `insert into cedar.content_events (event_type, meditation_id, visitor_id, session_id, occurred_at, mode, duration_seconds, language, properties)
     values ($1, $2, $3, $4, $5::timestamptz, $6, $7, $8, $9::jsonb)`,
    [type, mid, v, s, at, extra.mode ?? null, extra.dur ?? null, extra.lang ?? 'zh-Hant', JSON.stringify(extra.props ?? {})],
  );

const overview = (from: string, to: string, cat: string | null = null, lang: string | null = null, mode: string | null = null) =>
  as(db, admin, async () => (await db.query<{ o: Record<string, any> }>('select cedar.analytics_overview($1::timestamptz, $2::timestamptz, $3, $4, $5) as o', [from, to, cat, lang, mode])).rows[0].o);

beforeAll(async () => {
  db = await freshDb();
  await runImport(validateArticles(real), rpcFor(db));
  await seedUsers(db);
  peace = (await db.query<{ id: string }>(`select id from cedar.meditations where slug = 'devotion-peace-justice-2'`)).rows[0].id;
  cc = (await db.query<{ id: string }>(`select id from cedar.meditations where slug = 'devotion-cc-justice-1'`)).rows[0].id;

  // ---- 2026-11-10 (HK) : V1 reads peace for 100s+50s, completes; V2 views, listens 200s, completes audio
  await ev('view', peace, V1, S(1), '2026-11-10T02:00:00Z', { mode: 'read' });
  await ev('engaged_read', peace, V1, S(1), '2026-11-10T02:01:00Z', { mode: 'read', dur: 100 });
  await ev('engaged_read', peace, V1, S(1), '2026-11-10T02:02:00Z', { mode: 'read', dur: 50 });
  await ev('read_complete', peace, V1, S(1), '2026-11-10T02:03:00Z', { mode: 'read' });
  await ev('favorite_add', peace, V1, S(1), '2026-11-10T02:03:30Z');
  await ev('view', peace, V2, S(2), '2026-11-10T03:00:00Z', { mode: 'listen' });
  await ev('audio_play', peace, V2, S(2), '2026-11-10T03:00:05Z', { mode: 'listen' });
  await ev('audio_listen', peace, V2, S(2), '2026-11-10T03:05:00Z', { mode: 'listen', dur: 200 });
  await ev('audio_complete', peace, V2, S(2), '2026-11-10T03:09:00Z', { mode: 'listen' });
  await ev('share', peace, V2, S(2), '2026-11-10T03:10:00Z', { props: { channel: 'whatsapp' } });
  // ---- 2026-11-12 : V1 returns and views cc; V3 first-ever visit, clicks donation
  await ev('app_open', null, V1, S(3), '2026-11-12T01:00:00Z');
  await ev('view', cc, V1, S(3), '2026-11-12T01:01:00Z', { mode: 'read' });
  await ev('engaged_read', cc, V1, S(3), '2026-11-12T01:02:00Z', { mode: 'read', dur: 30 });
  await ev('view', cc, V3, S(4), '2026-11-12T05:00:00Z', { mode: 'read' });
  await ev('donation_click', null, V3, S(4), '2026-11-12T05:05:00Z', { props: { link: 'donate_page', placement: 'about' } });
  // ---- far outside the test range
  await ev('view', peace, V3, S(5), '2026-09-01T02:00:00Z', { mode: 'read' });
});

describe('analytics definitions', () => {
  it('counts views, unique viewers and sessions in the selected range only', async () => {
    const o = await overview('2026-11-01T00:00:00Z', '2026-11-30T00:00:00Z');
    expect(o).toMatchObject({ views: 4, unique_viewers: 3, meditation_sessions: 4, active_visitors: 3 });
  });

  it('measures engaged reading time per reading session (not open-tab time)', async () => {
    const o = await overview('2026-11-01T00:00:00Z', '2026-11-30T00:00:00Z');
    // sessions with engaged_read: S1 (150s) and S3 (30s) -> avg 90
    expect(o.avg_engaged_reading_seconds).toBe(90);
    expect(o.total_reading_seconds).toBe(180);
  });

  it('measures listening time from played seconds only', async () => {
    const o = await overview('2026-11-01T00:00:00Z', '2026-11-30T00:00:00Z');
    expect(o.avg_listening_seconds).toBe(200);
    expect(o.audio_completions).toBe(1);
    expect(o.reading_completions).toBe(1);
  });

  it('counts favourites, shares and donation-link CLICKS (not donations)', async () => {
    const o = await overview('2026-11-01T00:00:00Z', '2026-11-30T00:00:00Z');
    expect(o).toMatchObject({ favorite_actions: 1, share_actions: 1, donation_link_clicks: 1 });
    expect(Object.keys(o)).not.toContain('donations');
  });

  it('identifies new vs. return visitors', async () => {
    const o = await overview('2026-11-01T00:00:00Z', '2026-11-30T00:00:00Z');
    expect(o.return_visitors).toBe(1); // V1 on two different HK days
    // V3 first appeared 2026-09-01, so is NOT new in November
    expect(o.new_visitors).toBe(2);
    const sep = await overview('2026-09-01T00:00:00Z', '2026-09-30T00:00:00Z');
    expect(sep.new_visitors).toBe(1);
  });

  it('date filter excludes events outside the range', async () => {
    expect((await overview('2026-09-01T00:00:00Z', '2026-09-30T00:00:00Z')).views).toBe(1);
    expect((await overview('2026-11-11T00:00:00Z', '2026-11-30T00:00:00Z')).views).toBe(2);
    expect((await overview('2026-12-01T00:00:00Z', '2026-12-31T00:00:00Z')).views).toBe(0);
  });

  it('filters by category', async () => {
    const catId = (await db.query<{ id: string }>(`select id from cedar.categories where slug = 'creation-care'`)).rows[0].id;
    const o = await overview('2026-11-01T00:00:00Z', '2026-11-30T00:00:00Z', catId);
    expect(o.views).toBe(2);
    expect(o.audio_completions).toBe(0);
  });

  it('filters by reading versus listening', async () => {
    const r = await overview('2026-11-01T00:00:00Z', '2026-11-30T00:00:00Z', null, null, 'read');
    const l = await overview('2026-11-01T00:00:00Z', '2026-11-30T00:00:00Z', null, null, 'listen');
    expect(r.total_listening_seconds).toBe(0);
    expect(r.views).toBe(3);
    expect(l.total_reading_seconds).toBe(0);
    expect(l.views).toBe(1);
  });

  it('filters by language', async () => {
    await ev('view', peace, V2, S(6), '2026-11-15T00:00:00Z', { mode: 'read', lang: 'en' });
    expect((await overview('2026-11-01T00:00:00Z', '2026-11-30T00:00:00Z', null, 'en')).views).toBe(1);
    expect((await overview('2026-11-01T00:00:00Z', '2026-11-30T00:00:00Z', null, 'zh-Hant')).views).toBe(4);
  });

  it('produces a continuous per-day series in Hong Kong time', async () => {
    const rows = await as(db, admin, async () => (await db.query<{ day: string; views: string }>(
      `select day::text, views::text from cedar.analytics_timeseries('2026-11-09T16:00:00Z', '2026-11-13T16:00:00Z') order by day`)).rows);
    expect(rows.map((r) => r.day)).toEqual(['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13']);
    expect(rows.map((r) => Number(r.views))).toEqual([2, 0, 2, 0]);
  });

  it('reports per-article metrics including completion rate', async () => {
    const rows = await as(db, admin, async () => (await db.query<Record<string, any>>(
      `select * from cedar.analytics_by_meditation('2026-11-01T00:00:00Z', '2026-11-14T00:00:00Z') where slug = 'devotion-peace-justice-2'`)).rows);
    expect(rows[0].title).toBe('公義和平安彼此相親');
    expect([rows[0].views, rows[0].unique_viewers, rows[0].favorite_actions, rows[0].share_actions].map(Number)).toEqual([2, 2, 1, 1]);
    expect(Number(rows[0].avg_reading_seconds)).toBe(150);
    expect(Number(rows[0].avg_listening_seconds)).toBe(200);
    expect(Number(rows[0].completion_rate)).toBe(1); // both sessions completed
  });

  it('ranks categories by views', async () => {
    const rows = await as(db, admin, async () => (await db.query<{ slug: string; views: string }>(
      `select slug, views::text from cedar.analytics_by_category('2026-11-01T00:00:00Z', '2026-11-14T00:00:00Z')`)).rows);
    const by = Object.fromEntries(rows.map((r) => [r.slug, Number(r.views)]));
    expect(by['peace-reconciliation']).toBe(2);
    expect(by['creation-care']).toBe(2);
    expect(by['anti-trafficking']).toBe(0);
  });

  it('view and share events maintain public aggregate counters', async () => {
    const r = await db.query<{ view_count: string; share_count: string }>(`select view_count::text, share_count::text from cedar.meditation_stats where meditation_id = '${peace}'`);
    expect(Number(r.rows[0].view_count)).toBeGreaterThanOrEqual(3);
    expect(r.rows[0].share_count).toBe('1');
  });

  it('prune refuses to delete recent data and removes only old events', async () => {
    await expect(as(db, admin, () => db.query(`select cedar.prune_events(interval '7 days')`))).rejects.toThrow(/refusing/);
    await ev('view', peace, V1, S(7), new Date(Date.now() - 400 * 86400_000).toISOString(), { mode: 'read' });
    const before = Number((await db.query<{ n: string }>('select count(*)::text n from cedar.content_events')).rows[0].n);
    const n = await db.query<{ n: string }>(`select cedar.prune_events(interval '365 days')::text as n`);
    expect(Number(n.rows[0].n)).toBe(1);
    expect(Number((await db.query<{ n: string }>('select count(*)::text n from cedar.content_events')).rows[0].n)).toBe(before - 1);
  });

  it('rejects out-of-range or unknown events at the database level', async () => {
    await expect(ev('mood_selected', null, V1, S(1), '2026-11-10T00:00:00Z')).rejects.toThrow(); // no mood tracking, ever
    await expect(ev('engaged_read', peace, V1, S(1), '2026-11-10T00:00:00Z', { dur: 100000 })).rejects.toThrow();
  });
});
