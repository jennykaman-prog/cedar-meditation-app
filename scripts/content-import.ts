/**
 * Reusable, idempotent article importer.
 *
 *   npm run content:import -- --file content/import/cedar-devotions.json --dry-run
 *   npm run content:import -- --file content/import/cedar-devotions.json
 *   npm run content:import -- --file my-articles.csv --format csv [--force]
 *
 * Matching key: (source_system, source_id). Running it again never creates duplicates:
 * identical content = unchanged, changed source = updated, editor-modified = skipped (unless --force).
 * Connects with DATABASE_URL (direct or pooled Postgres connection). Only calls cedar.import_meditation().
 */
import { readFileSync } from 'node:fs';
import { connect, fail, flag, has, parseArgs } from './lib/cli';
import { validateArticles, type ImportArticle, type ImportResult } from '../src/lib/import/schema';
import { runImport, formatSummary } from '../src/lib/import/run';
import { parseArticlesCsv } from '../src/lib/import/csv';

async function main() {
  const args = parseArgs();
  const file = flag(args, 'file') ?? fail('--file <articles.json|csv> is required');
  const format = flag(args, 'format') ?? (file.toLowerCase().endsWith('.csv') ? 'csv' : 'json');
  const text = readFileSync(file, 'utf8');
  let records: unknown[];
  if (format === 'csv') {
    const r = parseArticlesCsv(text);
    r.warnings.forEach((w) => console.warn(`⚠ ${w}`));
    records = r.records;
  } else {
    const j = JSON.parse(text);
    records = Array.isArray(j) ? j : j.articles;
  }
  const rows = validateArticles(records);
  const db = await connect(args);
  try {
    const summary = await runImport(
      rows,
      async (a: ImportArticle, o) => {
        const r = await db.query<{ r: ImportResult }>('select cedar.import_meditation($1::jsonb, $2, $3) as r', [JSON.stringify(a), o.dryRun, o.force]);
        return r.rows[0].r;
      },
      { dryRun: has(args, 'dry-run'), force: has(args, 'force') },
    );
    console.log(formatSummary(summary));
    await db.query('insert into cedar.import_runs (source, dry_run, finished_at, created, updated, unchanged, skipped, failed, report) values ($1,$2,now(),$3,$4,$5,$6,$7,$8::jsonb)', [
      `cli:${file}`, summary.dryRun, summary.created, summary.updated, summary.unchanged, summary.skipped, summary.failed, JSON.stringify(summary.items),
    ]);
    if (summary.failed) process.exit(1);
  } finally {
    await db.close();
  }
}

main().catch((e) => {
  console.error('✗', e instanceof Error ? e.message : e);
  process.exit(1);
});
