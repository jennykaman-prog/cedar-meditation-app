import type { Db } from './db';

/**
 * A deterministic fingerprint of everything CEDAR defines in the cedar schema (columns, constraints, indexes,
 * functions, RLS policies). Two environments with the same fingerprint have the same application schema, which
 * is how a migration to a new Supabase project is verified without comparing the databases row by row.
 */
const SQL = `select
 (select md5(string_agg(c.relname || ':' || a.attname || ':' || format_type(a.atttypid, a.atttypmod) || ':' || a.attnotnull::text || ':' || coalesce(pg_get_expr(d.adbin, d.adrelid),''), ',' order by c.relname, a.attnum))
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
   where n.nspname = 'cedar' and c.relkind = 'r' and c.relname <> 'schema_migrations') as columns,
 (select md5(string_agg(p.proname || ':' || pg_get_function_identity_arguments(p.oid) || ':' || md5(p.prosrc), ',' order by p.proname, pg_get_function_identity_arguments(p.oid)))
    from pg_proc p where p.pronamespace = 'cedar'::regnamespace) as functions,
 (select md5(string_agg(tablename || ':' || policyname || ':' || cmd || ':' || coalesce(qual,'') || ':' || coalesce(with_check,''), ',' order by tablename, policyname))
    from pg_policies where schemaname = 'cedar') as policies,
 (select md5(string_agg(conrelid::regclass::text || ':' || conname || ':' || pg_get_constraintdef(oid), ',' order by conrelid::regclass::text, conname))
    from pg_constraint where connamespace = 'cedar'::regnamespace) as constraints,
 (select md5(string_agg(indexname || ':' || indexdef, ',' order by indexname))
    from pg_indexes where schemaname = 'cedar' and tablename <> 'schema_migrations') as indexes,
 (select count(*)::int from pg_class c where c.relnamespace = 'cedar'::regnamespace and c.relkind = 'r' and c.relrowsecurity) as rls_tables,
 (select count(*)::int from pg_proc p where p.pronamespace = 'cedar'::regnamespace) as functions_count,
 (select count(*)::int from pg_policies where schemaname = 'cedar') as policies_count`;

export type Fingerprint = Record<string, string | number | null>;

export async function schemaFingerprint(db: Db): Promise<Fingerprint> {
  return (await db.query<Fingerprint>(SQL)).rows[0];
}

export function diffFingerprints(a: Fingerprint, b: Fingerprint): string[] {
  return Object.keys(a).filter((k) => a[k] !== b[k]);
}
