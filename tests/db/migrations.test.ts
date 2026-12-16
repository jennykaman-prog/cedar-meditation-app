import { describe, it, expect, beforeAll } from 'vitest';
import { freshDb, SUPABASE_STUB, wrap, type TestDb } from './harness';
import { PGlite } from '@electric-sql/pglite';
import { applyMigrations, migrationStatus, readSqlDir, SEED_DIR, MIGRATIONS_DIR } from '../../scripts/lib/migrate';
import { lintSql } from '../../scripts/lib/lint';
import { verifyCedar } from '../../scripts/lib/backup';

describe('migration safety lint', () => {
  it('all CEDAR migrations and seeds pass the shared-project safety lint', () => {
    for (const f of [...readSqlDir(MIGRATIONS_DIR), ...readSqlDir(SEED_DIR)]) {
      expect(lintSql(f.sql), f.name).toEqual([]);
    }
  });

  it.each([
    ['drop schema public cascade;', 'no-drop-foreign-schema'],
    ['alter role authenticator set pgrst.db_schemas = \'x\';', 'no-alter-role'],
    ['create table public.foo (id int);', 'no-foreign-ddl'],
    ['create table foo (id int);', 'no-unqualified-table-ddl'],
    ['delete from auth.users;', 'no-writes-to-auth'],
    ['create trigger t after insert on auth.users for each row execute function x();', 'no-auth-triggers'],
    ['create policy p on storage.objects for select using (true);', 'no-storage-object-policies'],
    ['truncate public.things;', 'no-truncate-unscoped'],
    ["insert into storage.buckets (id, name, public) values ('other-app', 'other-app', true);", 'storage-buckets-cedar-only'],
  ])('rejects %s', (sql, rule) => {
    expect(lintSql(sql).map((f) => f.rule)).toContain(rule);
  });

  it('ignores forbidden words inside comments', () => {
    expect(lintSql('-- drop schema public\nselect 1;')).toEqual([]);
  });
});

describe('migrations on a fresh database', () => {
  let db: TestDb;
  beforeAll(async () => {
    db = await freshDb({ migrate: true, seed: false });
  });

  it('creates the cedar schema with its own migration ledger', async () => {
    const s = await migrationStatus(db);
    expect(s.pending).toEqual([]);
    expect(s.applied.length).toBe(readSqlDir(MIGRATIONS_DIR).length);
  });

  it('is idempotent: re-applying changes nothing', async () => {
    const before = (await db.query('select count(*)::int as n from cedar.schema_migrations')).rows[0] as { n: number };
    await applyMigrations(db);
    const after = (await db.query('select count(*)::int as n from cedar.schema_migrations')).rows[0] as { n: number };
    expect(after.n).toBe(before.n);
  });

  it('does not touch the shared project (public/auth/storage untouched)', async () => {
    const pub = await db.query<{ table_name: string }>(`select table_name from information_schema.tables where table_schema = 'public'`);
    expect(pub.rows.map((r) => r.table_name)).toEqual(['other_app_things']);
    const other = await db.query<{ secret: string }>('select secret from public.other_app_things');
    expect(other.rows).toEqual([{ secret: 'not-cedar-data' }]);
    const pol = await db.query<{ n: number }>(`select count(*)::int as n from pg_policies where schemaname <> 'cedar'`);
    expect(pol.rows[0].n).toBe(0);
    const buckets = await db.query<{ id: string }>('select id from storage.buckets order by id');
    expect(buckets.rows.map((r) => r.id)).toEqual(['cedar-audio', 'cedar-media']);
  });

  it('every cedar table has RLS enabled, and structure verifies', async () => {
    const report = await verifyCedar(db);
    expect(report.checks.filter((c) => !c.ok)).toEqual([]);
  });

  it('detects tampering with an applied migration', async () => {
    const pg = new PGlite();
    const d = wrap(pg);
    await d.exec(SUPABASE_STUB);
    await applyMigrations(d);
    await d.query(`update cedar.schema_migrations set checksum = 'x' where version = '0001'`);
    await expect(applyMigrations(d)).rejects.toThrow(/modified/);
  });

  it('dry-run lists pending migrations without creating anything', async () => {
    const pg = new PGlite();
    const d = wrap(pg);
    await d.exec(SUPABASE_STUB);
    const s = await applyMigrations(d, { dryRun: true });
    expect(s.pending.length).toBeGreaterThan(0);
    const r = await d.query<{ ok: boolean }>(`select to_regnamespace('cedar') is not null as ok`);
    expect(r.rows[0].ok).toBe(false);
  });
});
