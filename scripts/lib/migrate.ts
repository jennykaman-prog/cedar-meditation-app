import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Db } from './db';
import { lintSql } from './lint';

export const MIGRATIONS_DIR = join(process.cwd(), 'db', 'cedar', 'migrations');
export const SEED_DIR = join(process.cwd(), 'db', 'cedar', 'seed');

export interface MigrationFile {
  version: string; // e.g. 0001
  name: string; // e.g. 0001_foundation.sql
  sql: string;
  checksum: string;
}

export function readSqlDir(dir: string): MigrationFile[] {
  return readdirSync(dir)
    .filter((f) => /^\d{4}_.+\.sql$/.test(f))
    .sort()
    .map((name) => {
      // normalise line endings so the checksum is identical on Windows (CRLF) and Unix (LF) checkouts
      const sql = readFileSync(join(dir, name), 'utf8').split(String.fromCharCode(13, 10)).join(String.fromCharCode(10));
      return { version: name.slice(0, 4), name, sql, checksum: createHash('sha256').update(sql).digest('hex') };
    });
}

/**
 * CEDAR keeps its OWN migration ledger in cedar.schema_migrations so that applying CEDAR migrations
 * never touches the shared project's supabase_migrations history.
 */
const LEDGER_SQL = `
  create schema if not exists cedar;
  create table if not exists cedar.schema_migrations (
    version    text primary key,
    name       text not null,
    checksum   text not null,
    applied_at timestamptz not null default now()
  );
`;

export interface MigrationStatus {
  applied: string[];
  pending: string[];
  checksumMismatch: string[];
}

export async function migrationStatus(db: Db, files = readSqlDir(MIGRATIONS_DIR)): Promise<MigrationStatus> {
  const exists = await db.query<{ ok: boolean }>(`select to_regclass('cedar.schema_migrations') is not null as ok`);
  const rows = exists.rows[0]?.ok
    ? (await db.query<{ version: string; checksum: string }>('select version, checksum from cedar.schema_migrations order by version')).rows
    : [];
  const done = new Map(rows.map((r) => [r.version, r.checksum]));
  return {
    applied: files.filter((f) => done.has(f.version)).map((f) => f.name),
    pending: files.filter((f) => !done.has(f.version)).map((f) => f.name),
    checksumMismatch: files.filter((f) => done.has(f.version) && done.get(f.version) !== f.checksum).map((f) => f.name),
  };
}

export interface ApplyOptions {
  dryRun?: boolean;
  log?: (msg: string) => void;
  dir?: string;
}

/** Applies pending migrations, each inside its own transaction. Refuses unsafe SQL. */
export async function applyMigrations(db: Db, opts: ApplyOptions = {}): Promise<MigrationStatus> {
  const log = opts.log ?? (() => {});
  const files = readSqlDir(opts.dir ?? MIGRATIONS_DIR);

  for (const f of files) {
    const findings = lintSql(f.sql);
    if (findings.length) {
      throw new Error(`Unsafe migration ${f.name}:\n` + findings.map((x) => `  line ${x.line}: [${x.rule}] ${x.message}\n    ${x.excerpt}`).join('\n'));
    }
  }

  if (!opts.dryRun) await db.exec(LEDGER_SQL);
  const status = await migrationStatus(db, files);
  if (status.checksumMismatch.length) {
    throw new Error(`Already-applied migrations were modified: ${status.checksumMismatch.join(', ')}. Never edit applied migrations; add a new one.`);
  }
  if (opts.dryRun) {
    status.pending.forEach((n) => log(`[dry-run] would apply ${n}`));
    return status;
  }
  for (const f of files.filter((x) => status.pending.includes(x.name))) {
    log(`applying ${f.name}`);
    await db.exec('begin');
    try {
      await db.exec(f.sql);
      await db.query('insert into cedar.schema_migrations (version, name, checksum) values ($1, $2, $3)', [f.version, f.name, f.checksum]);
      await db.exec('commit');
    } catch (e) {
      await db.exec('rollback').catch(() => {});
      throw new Error(`Migration ${f.name} failed and was rolled back: ${(e as Error).message}`);
    }
  }
  return migrationStatus(db, files);
}

/** Seeds are idempotent and re-run every time. */
export async function applySeeds(db: Db, log: (m: string) => void = () => {}): Promise<string[]> {
  const files = readSqlDir(SEED_DIR);
  for (const f of files) {
    const findings = lintSql(f.sql);
    if (findings.length) throw new Error(`Unsafe seed ${f.name}: ${findings.map((x) => x.message).join('; ')}`);
  }
  for (const f of files) {
    log(`seeding ${f.name}`);
    await db.exec('begin');
    try {
      await db.exec(f.sql);
      await db.exec('commit');
    } catch (e) {
      await db.exec('rollback').catch(() => {});
      throw new Error(`Seed ${f.name} failed: ${(e as Error).message}`);
    }
  }
  return files.map((f) => f.name);
}

/**
 * One self-contained SQL script (migrations + CEDAR ledger rows + seeds) that can be pasted into the Supabase
 * SQL editor when an operator prefers not to use the CLI. Each migration is idempotent-by-ledger: a migration
 * already recorded in cedar.schema_migrations is skipped, so the script is safe to run twice.
 */
export function buildSetupBundle(): string {
  const parts: string[] = [
    '-- CEDAR Moments setup bundle (generated by `npm run db:bundle`). Touches ONLY the cedar schema and the cedar-* storage buckets.',
    '-- Review before running. Safe to re-run: applied migrations are skipped via cedar.schema_migrations.',
    LEDGER_SQL.trim(),
  ];
  for (const f of readSqlDir(MIGRATIONS_DIR)) {
    const findings = lintSql(f.sql);
    if (findings.length) throw new Error(`Unsafe migration ${f.name}`);
    parts.push(
      `do $cedar_migration$ begin
  if exists (select 1 from cedar.schema_migrations where version = '${f.version}') then
    raise notice 'skipping ${f.name} (already applied)';
    return;
  end if;
  execute $cedar_sql$
${f.sql}
$cedar_sql$;
  insert into cedar.schema_migrations (version, name, checksum) values ('${f.version}', '${f.name}', '${f.checksum}');
end $cedar_migration$;`,
    );
  }
  for (const f of readSqlDir(SEED_DIR)) parts.push(`-- seed ${f.name}
${f.sql}`);
  parts.push("select version, name, applied_at from cedar.schema_migrations order by version;");
  return parts.join('\n\n') + '\n';
}
