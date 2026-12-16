import { createHash } from 'node:crypto';
import type { Db } from './db';

/**
 * Every table in the cedar schema, in foreign-key dependency order (parents first).
 * A test asserts this list matches the live schema exactly, so a new table cannot be
 * forgotten by backup/restore.
 */
export const CEDAR_TABLES = [
  'user_profiles',
  'user_roles',
  'audit_log',
  'categories',
  'tags',
  'meditations',
  'meditation_translations',
  'meditation_category_links',
  'meditation_tag_links',
  'audio_assets',
  'featured_content',
  'feelings',
  'recommendation_rules',
  'content_revisions',
  'import_runs',
  'meditation_stats',
  'favorites',
  'meditation_progress',
  'content_events',
  'app_settings',
  'donation_links',
  'impact_stories',
] as const;

/** Tables containing personal / user-owned data (excluded unless explicitly requested). */
export const USER_DATA_TABLES = ['user_profiles', 'user_roles', 'favorites', 'meditation_progress'] as const;
/** Tables that are analytics (large; separately exportable). */
export const ANALYTICS_TABLES = ['content_events'] as const;

export type TableName = (typeof CEDAR_TABLES)[number];

export interface BackupOptions {
  includeUserData?: boolean;
  includeAnalytics?: boolean;
}

export interface BackupManifest {
  format: 'cedar-backup/1';
  created_at: string;
  schema: 'cedar';
  includes_user_data: boolean;
  includes_analytics: boolean;
  tables: Record<string, { rows: number; sha256: string }>;
}

export interface BackupData {
  manifest: BackupManifest;
  tables: Record<string, Record<string, unknown>[]>;
}

export function selectedTables(opts: BackupOptions): TableName[] {
  return CEDAR_TABLES.filter((t) => {
    if ((USER_DATA_TABLES as readonly string[]).includes(t) && !opts.includeUserData) return false;
    if ((ANALYTICS_TABLES as readonly string[]).includes(t) && !opts.includeAnalytics) return false;
    return true;
  });
}

const hash = (rows: unknown) => createHash('sha256').update(JSON.stringify(rows)).digest('hex');

/** Reads ONLY cedar.* tables. Never touches any other schema. */
export async function exportCedar(db: Db, opts: BackupOptions = {}): Promise<BackupData> {
  const tables: BackupData['tables'] = {};
  const manifestTables: BackupManifest['tables'] = {};
  for (const t of selectedTables(opts)) {
    // row_to_json keeps every column type (uuid, jsonb, arrays, timestamps) lossless
    const res = await db.query<{ j: Record<string, unknown> }>(`select to_jsonb(x) as j from cedar.${t} x order by 1`);
    const rows = res.rows.map((r) => r.j);
    tables[t] = rows;
    manifestTables[t] = { rows: rows.length, sha256: hash(rows) };
  }
  return {
    manifest: {
      format: 'cedar-backup/1',
      created_at: new Date().toISOString(),
      schema: 'cedar',
      includes_user_data: !!opts.includeUserData,
      includes_analytics: !!opts.includeAnalytics,
      tables: manifestTables,
    },
    tables,
  };
}

export interface RestoreOptions {
  dryRun?: boolean;
  /** Allow restoring into tables that already contain rows (rows with same ids are skipped). */
  allowNonEmpty?: boolean;
  /** Remap cedar.user_profiles.auth_user_id using a map old -> new (Auth migration). */
  authIdMap?: Record<string, string>;
  log?: (m: string) => void;
}

export interface RestoreResult {
  inserted: Record<string, number>;
}

/**
 * Restores a backup into a database whose cedar schema was created by the migrations.
 * - Preserves every primary key and foreign key (rows are inserted verbatim).
 * - Disables CEDAR-table triggers during load so audit/stat/updated_at triggers do not rewrite history.
 * - Refuses to load into non-empty tables unless allowNonEmpty.
 */
export async function restoreCedar(db: Db, data: BackupData, opts: RestoreOptions = {}): Promise<RestoreResult> {
  const log = opts.log ?? (() => {});
  if (data.manifest.format !== 'cedar-backup/1' || data.manifest.schema !== 'cedar') {
    throw new Error('Not a cedar-backup/1 file');
  }
  // integrity check
  for (const [t, rows] of Object.entries(data.tables)) {
    if (!(CEDAR_TABLES as readonly string[]).includes(t)) throw new Error(`Backup contains unknown table "${t}" - refusing to restore`);
    const m = data.manifest.tables[t];
    if (!m || m.rows !== rows.length || m.sha256 !== hash(rows)) throw new Error(`Backup integrity check failed for ${t}`);
  }
  const order = CEDAR_TABLES.filter((t) => data.tables[t]);
  if (!opts.allowNonEmpty) {
    for (const t of order) {
      const c = await db.query<{ n: string }>(`select count(*)::text as n from cedar.${t}`);
      if (Number(c.rows[0].n) > 0 && !(t === 'app_settings' || t === 'categories' || t === 'tags' || t === 'feelings' || t === 'donation_links' || t === 'recommendation_rules')) {
        throw new Error(`cedar.${t} is not empty; restore into a fresh schema or pass allowNonEmpty`);
      }
    }
  }
  const inserted: Record<string, number> = {};
  if (opts.dryRun) {
    for (const t of order) inserted[t] = data.tables[t].length;
    return { inserted };
  }

  await db.exec('begin');
  try {
    for (const t of order) await db.exec(`alter table cedar.${t} disable trigger user`);
    for (const t of order) {
      let rows = data.tables[t];
      if (t === 'user_profiles' && opts.authIdMap) {
        rows = rows.map((r) => ({ ...r, auth_user_id: opts.authIdMap![String(r.auth_user_id)] ?? r.auth_user_id }));
      }
      if (!rows.length) {
        inserted[t] = 0;
        continue;
      }
      // generated columns (e.g. excerpt) are recomputed by the database and must not be inserted
      const colRes = await db.query<{ column_name: string }>(
        `select column_name from information_schema.columns
          where table_schema = 'cedar' and table_name = $1 and is_generated = 'NEVER' order by ordinal_position`, [t]);
      const cols = colRes.rows.map((c) => `"${c.column_name}"`).join(', ');
      // jsonb_populate_recordset maps JSON -> the table's own column types; ON CONFLICT keeps re-runs safe.
      const res = await db.query<{ n: string }>(
        `with ins as (
           insert into cedar.${t} (${cols})
           select ${cols} from jsonb_populate_recordset(null::cedar.${t}, $1::jsonb)
           on conflict do nothing
           returning 1)
         select count(*)::text as n from ins`,
        [JSON.stringify(rows)],
      );
      inserted[t] = Number(res.rows[0].n);
      log(`restored ${t}: ${inserted[t]}/${rows.length}`);
    }
    for (const t of order) await db.exec(`alter table cedar.${t} enable trigger user`);
    await db.exec('commit');
  } catch (e) {
    await db.exec('rollback').catch(() => {});
    throw e;
  }
  return { inserted };
}

export interface VerifyReport {
  ok: boolean;
  checks: { name: string; ok: boolean; detail?: string }[];
}

/** Structural + data verification of a cedar schema (works on any environment). */
export async function verifyCedar(db: Db, manifest?: BackupManifest): Promise<VerifyReport> {
  const checks: VerifyReport['checks'] = [];
  const add = (name: string, ok: boolean, detail?: string) => checks.push({ name, ok, detail });

  const tbl = await db.query<{ table_name: string; rls: boolean }>(
    `select c.relname as table_name, c.relrowsecurity as rls
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'cedar' and c.relkind = 'r' and c.relname <> 'schema_migrations'`,
  );
  const live = tbl.rows.map((r) => r.table_name).sort();
  const expected = [...CEDAR_TABLES].sort();
  add('table list matches CEDAR_TABLES', JSON.stringify(live) === JSON.stringify(expected), `missing: ${expected.filter((t) => !live.includes(t))}; extra: ${live.filter((t) => !expected.includes(t as TableName))}`);
  const noRls = tbl.rows.filter((r) => !r.rls).map((r) => r.table_name);
  add('row level security enabled on every table', noRls.length === 0, noRls.join(', '));

  const fk = await db.query<{ conname: string; src: string; dst: string; col: string; dcol: string }>(
    `select con.conname, con.conrelid::regclass::text as src, con.confrelid::regclass::text as dst,
            a.attname as col, af.attname as dcol
       from pg_constraint con
       join pg_namespace n on n.oid = con.connamespace and n.nspname = 'cedar'
       join pg_attribute a  on a.attrelid = con.conrelid and a.attnum = con.conkey[1]
       join pg_attribute af on af.attrelid = con.confrelid and af.attnum = con.confkey[1]
      where con.contype = 'f' and array_length(con.conkey, 1) = 1`,
  );
  const orphans: string[] = [];
  for (const f of fk.rows) {
    const r = await db.query<{ n: string }>(
      `select count(*)::text as n from ${f.src} s where s.${f.col} is not null and not exists (select 1 from ${f.dst} d where d.${f.dcol} = s.${f.col})`,
    );
    if (Number(r.rows[0].n) > 0) orphans.push(`${f.src}.${f.col}->${f.dst} (${r.rows[0].n})`);
  }
  add('no orphaned foreign keys', orphans.length === 0, orphans.join('; '));

  const needFns = ['import_meditation', 'search_meditations', 'recommend_meditations', 'analytics_overview', 'ensure_profile', 'grant_role'];
  const fns = await db.query<{ proname: string }>(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'cedar'`);
  const have = new Set(fns.rows.map((r) => r.proname));
  add('required functions present', needFns.every((f) => have.has(f)), needFns.filter((f) => !have.has(f)).join(', '));

  if (manifest) {
    for (const [t, m] of Object.entries(manifest.tables)) {
      const c = await db.query<{ n: string }>(`select count(*)::text as n from cedar.${t}`);
      add(`row count ${t}`, Number(c.rows[0].n) === m.rows, `db=${c.rows[0].n} backup=${m.rows}`);
    }
  }
  return { ok: checks.every((c) => c.ok), checks };
}
