import { PGlite } from '@electric-sql/pglite';
import type { Db } from '../../scripts/lib/db';
import { applyMigrations, applySeeds } from '../../scripts/lib/migrate';
import type { ImportArticle, ImportResult } from '../../src/lib/import/schema';
import type { ImportRpc } from '../../src/lib/import/run';

/**
 * Disposable in-process Postgres (PGlite) standing in for a Supabase project.
 * It provides only what Supabase provides to CEDAR: the three API roles plus minimal
 * auth/storage schemas. Nothing here ever connects to a real project.
 */
export const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique);
  create schema storage;
  create table storage.buckets (id text primary key, name text not null, public boolean default false,
                                file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  -- a stand-in for another application's data living in the same (shared) project
  create table public.other_app_things (id serial primary key, secret text);
  insert into public.other_app_things (secret) values ('not-cedar-data');
`;

export type TestDb = Db & { raw: PGlite };

export function wrap(pg: PGlite): TestDb {
  return {
    raw: pg,
    async query<T>(sql: string, params?: unknown[]) {
      const r = await pg.query<T>(sql, params as unknown[]);
      return { rows: r.rows as T[] };
    },
    async exec(sql: string) {
      await pg.exec(sql);
    },
  };
}

export async function freshDb(opts: { migrate?: boolean; seed?: boolean } = { migrate: true, seed: true }): Promise<TestDb> {
  const pg = new PGlite();
  const db = wrap(pg);
  await db.exec(SUPABASE_STUB);
  if (opts.migrate !== false) await applyMigrations(db);
  if (opts.seed !== false && opts.migrate !== false) await applySeeds(db);
  return db;
}

export type Actor =
  | { role: 'anon' }
  | { role: 'authenticated'; sub: string }
  | { role: 'service_role' };

/** Run a block with the connection acting as a Supabase API role (like PostgREST does). */
export async function as<T>(db: TestDb, actor: Actor, fn: () => Promise<T>): Promise<T> {
  const claims = JSON.stringify({ role: actor.role, ...('sub' in actor ? { sub: actor.sub } : {}) });
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [claims]);
  await db.exec(`set role ${actor.role}`);
  try {
    return await fn();
  } finally {
    await db.exec('reset role');
    await db.query(`select set_config('request.jwt.claims', '', false)`);
  }
}

export const U1 = '11111111-1111-4111-8111-111111111111';
export const U2 = '22222222-2222-4222-8222-222222222222';
export const U3 = '33333333-3333-4333-8333-333333333333';

/** Creates profiles for three synthetic auth users and makes U3 an admin. */
export async function seedUsers(db: TestDb) {
  await db.exec(`insert into auth.users (id, email) values
    ('${U1}', 'u1@example.test'), ('${U2}', 'u2@example.test'), ('${U3}', 'admin@example.test')`);
  await db.exec(`select cedar.grant_role('${U3}', 'admin')`); // operator bootstrap (no JWT, superuser connection)
  for (const u of [U1, U2]) {
    await as(db, { role: 'authenticated', sub: u }, () => db.query('select cedar.ensure_profile()'));
  }
}

export async function rejects(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as Error).message;
  }
  throw new Error('expected the operation to be rejected, but it succeeded');
}

/** Import transport used by tests: calls cedar.import_meditation directly. */
export const rpcFor = (db: TestDb): ImportRpc => async (article: ImportArticle, o) => {
  const r = await db.query<{ r: ImportResult }>('select cedar.import_meditation($1::jsonb, $2, $3) as r', [JSON.stringify(article), o.dryRun, o.force]);
  return r.rows[0].r;
};
