import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { freshDb, as, rejects, U1, U2, U3, type TestDb, rpcFor } from './harness';
import { validateArticles } from '../../src/lib/import/schema';
import { runImport } from '../../src/lib/import/run';
import { exportCedar, restoreCedar, verifyCedar, CEDAR_TABLES, type BackupData } from '../../scripts/lib/backup';
import { resolveMediaUrl } from '../../src/lib/media/url';
import { readPublicEnv } from '../../src/lib/config/env';

/**
 * MIGRATION REHEARSAL (synthetic data only)
 *   Project A = existing, populated cedar schema (shared Supabase project)
 *   Project B = brand-new empty database with the three Supabase roles; auth users have DIFFERENT ids
 */
const real = JSON.parse(readFileSync(join(process.cwd(), 'content/import/cedar-devotions.json'), 'utf8')).articles;
const count = async (db: TestDb, t: string) => Number((await db.query<{ n: string }>(`select count(*)::text as n from cedar.${t}`)).rows[0].n);

// B-side auth ids (what CEDAR's own project would assign when users are re-created / invited)
const NEW = {
  [U1]: 'b1111111-1111-4111-8111-111111111111',
  [U2]: 'b2222222-2222-4222-8222-222222222222',
  [U3]: 'b3333333-3333-4333-8333-333333333333',
};

let A: TestDb;
let B: TestDb;
let backup: BackupData;
let pubId: string;

beforeAll(async () => {
  A = await freshDb();
  await runImport(validateArticles(real), rpcFor(A));
  await A.exec(`insert into auth.users (id, email) values ('${U1}', 'u1@example.test'), ('${U2}', 'u2@example.test'), ('${U3}', 'admin@example.test')`);
  await A.exec(`select cedar.grant_role('${U3}', 'admin')`);
  for (const u of [U1, U2]) await as(A, { role: 'authenticated', sub: u }, () => A.query('select cedar.ensure_profile()'));
  pubId = (await A.query<{ id: string }>(`select id from cedar.meditations where slug = 'devotion-peace-justice-2'`)).rows[0].id;
  const p1 = (await A.query<{ id: string }>(`select id from cedar.user_profiles where auth_user_id = '${U1}'`)).rows[0].id;
  await as(A, { role: 'authenticated', sub: U1 }, async () => {
    await A.query(`insert into cedar.favorites (profile_id, meditation_id) values ('${p1}', '${pubId}')`);
    await A.query(`insert into cedar.meditation_progress (profile_id, meditation_id, read_fraction, audio_position_seconds) values ('${p1}', '${pubId}', 0.6, 95)`);
  });
  await A.exec(`update cedar.meditations set permission_status = 'text_and_audio' where id = '${pubId}'`);
  await A.exec(`insert into cedar.audio_assets (meditation_id, language, voice_kind, object_key, status, duration_seconds)
                values ('${pubId}', 'zh-HK', 'human', 'meditations/${pubId}/zh-HK/narration.mp3', 'approved', 240)`);
  await A.exec(`insert into cedar.content_events (event_type, meditation_id, visitor_id, session_id, duration_seconds, mode)
                values ('view', '${pubId}', gen_random_uuid(), gen_random_uuid(), null, 'read'), ('engaged_read', '${pubId}', gen_random_uuid(), gen_random_uuid(), 60, 'read')`);

  backup = await exportCedar(A, { includeUserData: true, includeAnalytics: true });
  B = await freshDb({ migrate: true, seed: false }); // Project B: schema from migrations only, no seed, no data
});

describe('step 1-2: export and schema recreation', () => {
  it('migrations reproduce an identical table + column structure in a fresh project', async () => {
    const cols = (db: TestDb) =>
      db.query(`select table_name, column_name, data_type, is_nullable from information_schema.columns where table_schema = 'cedar' order by 1, ordinal_position`).then((r) => r.rows);
    expect(await cols(B)).toEqual(await cols(A));
    const fns = (db: TestDb) => db.query(`select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'cedar' order by 1`).then((r) => r.rows);
    expect(await fns(B)).toEqual(await fns(A));
    const pol = (db: TestDb) => db.query(`select tablename, policyname, cmd from pg_policies where schemaname = 'cedar' order by 1, 2`).then((r) => r.rows);
    expect(await pol(B)).toEqual(await pol(A));
  });

  it('the backup covers every cedar table and carries a verifiable manifest', () => {
    expect(Object.keys(backup.tables).sort()).toEqual([...CEDAR_TABLES].sort());
    expect(backup.manifest.tables.meditations.rows).toBe(8);
  });

  it('exports contain no other application\'s data, and no credentials', () => {
    const json = JSON.stringify(backup);
    expect(json).not.toContain('not-cedar-data');
    expect(json).not.toContain('other_app_things');
    expect(json).not.toMatch(/@example\.test/); // emails live only in Supabase Auth, never in the cedar schema
    expect(json).not.toMatch(/password|encrypted_password|service_role|eyJ[A-Za-z0-9_-]{20,}/i);
  });

  it('a default backup excludes personal and analytics data', async () => {
    const lean = await exportCedar(A);
    expect(Object.keys(lean.tables)).not.toContain('user_profiles');
    expect(Object.keys(lean.tables)).not.toContain('favorites');
    expect(Object.keys(lean.tables)).not.toContain('content_events');
  });
});

describe('step 3-6: import, UUIDs, auth remapping', () => {
  beforeAll(async () => {
    await B.exec(`insert into auth.users (id, email) values ('${NEW[U1]}', 'u1@example.test'), ('${NEW[U2]}', 'u2@example.test'), ('${NEW[U3]}', 'admin@example.test')`);
    await restoreCedar(B, backup, { authIdMap: NEW });
  });

  it('restores every row (counts match for every table)', async () => {
    for (const t of CEDAR_TABLES) expect(await count(B, t), t).toBe(await count(A, t));
  });

  it('preserves primary keys and foreign-key relationships exactly', async () => {
    const ids = (db: TestDb, t: string) => db.query<{ id: string }>(`select id::text from cedar.${t} order by id`).then((r) => r.rows.map((x) => x.id));
    for (const t of ['meditations', 'meditation_translations', 'categories', 'tags', 'audio_assets', 'user_profiles']) {
      expect(await ids(B, t), t).toEqual(await ids(A, t));
    }
    const rel = (db: TestDb) => db.query(`select meditation_id::text, category_id::text from cedar.meditation_category_links order by 1, 2`).then((r) => r.rows);
    expect(await rel(B)).toEqual(await rel(A));
  });

  it('keeps cedar user ids stable and changes ONLY the auth link', async () => {
    const a = (await A.query<{ id: string; auth_user_id: string }>('select id::text, auth_user_id::text from cedar.user_profiles order by id')).rows;
    const b = (await B.query<{ id: string; auth_user_id: string }>('select id::text, auth_user_id::text from cedar.user_profiles order by id')).rows;
    expect(b.map((x) => x.id)).toEqual(a.map((x) => x.id));
    expect(b.map((x) => x.auth_user_id)).toEqual(a.map((x) => NEW[x.auth_user_id as keyof typeof NEW]));
  });

  it('did not rewrite history (triggers were off during load; and are back on afterwards)', async () => {
    expect(await count(B, 'audit_log')).toBe(await count(A, 'audit_log'));
    expect(await count(B, 'content_revisions')).toBe(await count(A, 'content_revisions'));
    const stats = async (db: TestDb) => (await db.query(`select meditation_id::text, view_count::text, favorite_count::text from cedar.meditation_stats order by 1`)).rows;
    expect(await stats(B)).toEqual(await stats(A));
    const trig = await B.query<{ tgenabled: string }>(`select distinct tgenabled from pg_trigger where tgrelid = 'cedar.meditations'::regclass and not tgisinternal`);
    expect(trig.rows).toEqual([{ tgenabled: 'O' }]);
  });

  it('keeps user-to-content history: a user, signed in with their NEW auth id, still sees their favourites and progress', async () => {
    await as(B, { role: 'authenticated', sub: NEW[U1] }, async () => {
      expect(await count(B, 'favorites')).toBe(1);
      const p = await B.query<{ read_fraction: string; audio_position_seconds: number }>('select read_fraction::text, audio_position_seconds from cedar.meditation_progress');
      expect(p.rows[0]).toMatchObject({ read_fraction: '0.600', audio_position_seconds: 95 });
    });
    // the OLD auth id (Project A) now identifies nobody in Project B -> no access to anyone's data
    await as(B, { role: 'authenticated', sub: U1 }, async () => expect(await count(B, 'favorites')).toBe(0));
    await as(B, { role: 'authenticated', sub: NEW[U2] }, async () => expect(await count(B, 'favorites')).toBe(0));
  });

  it('keeps administrator rights through the mapping (and nobody else gains them)', async () => {
    await as(B, { role: 'authenticated', sub: NEW[U3] }, async () => expect((await B.query<{ a: boolean }>('select cedar.is_admin() a')).rows[0].a).toBe(true));
    await as(B, { role: 'authenticated', sub: NEW[U1] }, async () => expect((await B.query<{ a: boolean }>('select cedar.is_admin() a')).rows[0].a).toBe(false));
  });
});

describe('step 7-8: verification, permissions, application behaviour', () => {
  it('verifyCedar passes on Project B against the backup manifest', async () => {
    const r = await verifyCedar(B, backup.manifest);
    expect(r.checks.filter((c) => !c.ok)).toEqual([]);
  });

  it('public/anonymous permissions behave identically in Project B', async () => {
    await as(B, { role: 'anon' }, async () => {
      expect(await count(B, 'meditations')).toBe(8);
      await rejects(B.query('select * from cedar.favorites'));
      await rejects(B.query('select * from cedar.content_events'));
    });
  });

  it('the app\'s database functions work against Project B (search, recommend, analytics)', async () => {
    const s = await as(B, { role: 'anon' }, () => B.query('select * from cedar.search_meditations($1)', ['轉化衝突']));
    expect(s.rows).toHaveLength(1);
    // (B has no seed rules, so recommendations are empty - but the restored rules table is what drives it)
    const rules = await count(B, 'recommendation_rules');
    expect(rules).toBe(await count(A, 'recommendation_rules'));
    const o = await as(B, { role: 'authenticated', sub: NEW[U3] }, () => B.query<{ o: any }>(`select cedar.analytics_overview(now() - interval '1 day', now() + interval '1 day') o`));
    expect(o.rows[0].o.views).toBe(1);
  });

  it('restore is safe to re-run and refuses tampered or non-empty targets', async () => {
    const again = await restoreCedar(B, backup, { authIdMap: NEW, allowNonEmpty: true });
    expect(Object.values(again.inserted).every((n) => n === 0)).toBe(true); // nothing duplicated
    await expect(restoreCedar(B, backup, { authIdMap: NEW })).rejects.toThrow(/not empty/);
    const tampered = structuredClone(backup);
    (tampered.tables.meditations[0] as any).slug = 'tampered';
    const C = await freshDb({ migrate: true, seed: false });
    await expect(restoreCedar(C, tampered)).rejects.toThrow(/integrity/);
    expect(await count(C, 'meditations')).toBe(0);
  });

  it('dry-run restore writes nothing', async () => {
    const C = await freshDb({ migrate: true, seed: false });
    const r = await restoreCedar(C, backup, { dryRun: true });
    expect(r.inserted.meditations).toBe(8);
    expect(await count(C, 'meditations')).toBe(0);
  });

  it('a failed restore rolls back completely', async () => {
    const C = await freshDb({ migrate: true, seed: false });
    const broken = structuredClone(backup);
    broken.tables.meditation_translations = [{ ...(broken.tables.meditation_translations[0] as object), meditation_id: '00000000-0000-4000-8000-00000000dead' }];
    // re-seal the manifest so only the FK problem is exercised
    const { createHash } = await import('node:crypto');
    broken.manifest.tables.meditation_translations = { rows: 1, sha256: createHash('sha256').update(JSON.stringify(broken.tables.meditation_translations)).digest('hex') };
    await expect(restoreCedar(C, broken, { authIdMap: NEW })).rejects.toThrow();
    expect(await count(C, 'meditations')).toBe(0);
  });
});

describe('storage references and configuration are environment-independent', () => {
  it('audio rows store logical bucket + key only (no project URL)', async () => {
    const r = await B.query<{ storage_bucket: string; object_key: string }>('select storage_bucket, object_key from cedar.audio_assets');
    expect(r.rows[0].storage_bucket).toBe('cedar-audio');
    expect(r.rows[0].object_key).not.toMatch(/supabase|https?:/);
  });

  it('the same row resolves to different URLs per environment with NO data change', () => {
    const key = `meditations/${pubId}/zh-HK/narration.mp3`;
    const a = resolveMediaUrl('cedar-audio', key, { supabaseUrl: 'https://project-a.supabase.co', mediaBaseUrl: null });
    const b = resolveMediaUrl('cedar-audio', key, { supabaseUrl: 'https://project-b.supabase.co', mediaBaseUrl: null });
    const cdn = resolveMediaUrl('cedar-audio', key, { supabaseUrl: 'https://project-b.supabase.co', mediaBaseUrl: 'https://media.example.org' });
    expect(a).toBe(`https://project-a.supabase.co/storage/v1/object/public/cedar-audio/${key}`);
    expect(b).toContain('project-b');
    expect(cdn).toBe(`https://media.example.org/cedar-audio/${key}`);
    expect(resolveMediaUrl('cedar-audio', 'https://evil.example/x.mp3', { supabaseUrl: 'https://p.supabase.co', mediaBaseUrl: null })).toBeNull();
  });

  it('settings, links and content carry no personal account or project identifiers', async () => {
    const dump = JSON.stringify([
      (await A.query('select * from cedar.app_settings')).rows,
      (await A.query('select * from cedar.donation_links')).rows,
      (await A.query('select slug, source_url, attribution from cedar.meditations')).rows,
    ]);
    for (const needle of ['gmail', 'jenny', 'sqthlsabshmojfvxejjg', 'supabase.co', 'JPR']) expect(dump.toLowerCase()).not.toContain(needle.toLowerCase());
  });

  it('the application reads every environment-specific value from configuration', () => {
    const envA = readPublicEnv({ NEXT_PUBLIC_SUPABASE_URL: 'https://a.supabase.co', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'a', NEXT_PUBLIC_APP_URL: 'https://moments.a.example/' });
    const envB = readPublicEnv({ NEXT_PUBLIC_SUPABASE_URL: 'https://b.supabase.co', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'b', NEXT_PUBLIC_APP_URL: 'https://moments.cedarfund.example', NEXT_PUBLIC_SUPABASE_DB_SCHEMA: 'public' });
    expect(envA).toMatchObject({ supabaseUrl: 'https://a.supabase.co', appUrl: 'https://moments.a.example', dbSchema: 'cedar', contentSource: 'supabase' });
    expect(envB).toMatchObject({ supabaseUrl: 'https://b.supabase.co', supabaseKey: 'b', dbSchema: 'public', contentSource: 'supabase' });
    expect(readPublicEnv({}).contentSource).toBe('static'); // no project configured -> bundled snapshot
  });
});

describe('schema fingerprints and the SQL-editor bundle', () => {
  it('Project A and Project B have an identical application schema fingerprint', async () => {
    const { schemaFingerprint, diffFingerprints } = await import('../../scripts/lib/fingerprint');
    expect(diffFingerprints(await schemaFingerprint(A), await schemaFingerprint(B))).toEqual([]);
  });

  it('the pasteable setup bundle produces the same schema as the migration runner, and is safe to run twice', async () => {
    const { buildSetupBundle } = await import('../../scripts/lib/migrate');
    const { schemaFingerprint, diffFingerprints } = await import('../../scripts/lib/fingerprint');
    const { lintSql } = await import('../../scripts/lib/lint');
    const { PGlite } = await import('@electric-sql/pglite');
    const { SUPABASE_STUB, wrap } = await import('./harness');
    const bundle = buildSetupBundle();
    expect(lintSql(bundle)).toEqual([]);
    const pg = new PGlite();
    const C = wrap(pg);
    await C.exec(SUPABASE_STUB);
    await C.exec(bundle);
    await C.exec(bundle); // second run: everything skipped
    expect(diffFingerprints(await schemaFingerprint(A), await schemaFingerprint(C))).toEqual([]);
    expect(await count(C, 'categories')).toBe(4); // seed ran
    const ledger = await C.query<{ n: string }>('select count(*)::text n from cedar.schema_migrations');
    expect(Number(ledger.rows[0].n)).toBe(8);
  });
});
