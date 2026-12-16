import type { ImportArticle, ImportResult, ImportRow } from './schema';

/** Transport-agnostic: Supabase RPC, direct SQL, or a test double. */
export type ImportRpc = (article: ImportArticle, opts: { dryRun: boolean; force: boolean }) => Promise<ImportResult>;

export interface ImportSummary {
  dryRun: boolean;
  created: number;
  updated: number;
  unchanged: number;
  skipped: number;
  failed: number;
  items: Array<{ index: number; title?: string; action: ImportResult['action'] | 'invalid'; slug?: string | null; warnings: string[]; errors: string[] }>;
}

/**
 * Runs an import. Always safe to repeat: the database function keys on (source_system, source_id).
 * Invalid rows are reported and skipped; one bad row never blocks the others.
 */
export async function runImport(rows: ImportRow[], rpc: ImportRpc, opts: { dryRun?: boolean; force?: boolean } = {}): Promise<ImportSummary> {
  const dryRun = !!opts.dryRun;
  const summary: ImportSummary = { dryRun, created: 0, updated: 0, unchanged: 0, skipped: 0, failed: 0, items: [] };
  for (const row of rows) {
    if (!row.article) {
      summary.failed++;
      summary.items.push({ index: row.index, title: row.title, action: 'invalid', warnings: [], errors: row.validationErrors });
      continue;
    }
    try {
      const r = await rpc(row.article, { dryRun, force: !!opts.force });
      switch (r.action) {
        case 'created':
        case 'translation_added':
          summary.created++;
          break;
        case 'updated':
          summary.updated++;
          break;
        case 'unchanged':
          summary.unchanged++;
          break;
        case 'skipped_edited':
          summary.skipped++;
          break;
        default:
          summary.failed++;
      }
      summary.items.push({ index: row.index, title: row.article.title, action: r.action, slug: r.slug, warnings: r.warnings ?? [], errors: r.errors ?? [] });
    } catch (e) {
      summary.failed++;
      summary.items.push({ index: row.index, title: row.article.title, action: 'error', warnings: [], errors: [(e as Error).message] });
    }
  }
  return summary;
}

export function formatSummary(s: ImportSummary): string {
  const head = `${s.dryRun ? '[DRY RUN] ' : ''}created ${s.created}, updated ${s.updated}, unchanged ${s.unchanged}, skipped(edited) ${s.skipped}, failed ${s.failed}`;
  const lines = s.items.map((i) => `  ${String(i.index + 1).padStart(2)}. ${i.action.padEnd(17)} ${i.slug ?? ''} ${i.title ?? ''}${i.warnings.length ? '\n        warn: ' + i.warnings.join('; ') : ''}${i.errors.length ? '\n        ERROR: ' + i.errors.join('; ') : ''}`);
  return [head, ...lines].join('\n');
}
