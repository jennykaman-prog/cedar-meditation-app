import { parse } from 'csv-parse/sync';

/**
 * CSV columns (header row required; unknown columns are ignored with a warning):
 *
 *   source_system, source_id, source_url, language, title, subtitle, summary, body, author, author_bio,
 *   categories, tags, scripture_references, reflection_questions, practice, original_published_at,
 *   attribution, permission_status, permission_note, status
 *
 * List columns (categories, tags, scripture_references, reflection_questions) use "|" as separator.
 * Paragraph breaks inside `body` are blank lines. UTF-8 (with or without BOM). Quote cells containing commas/newlines.
 */
export const CSV_COLUMNS = [
  'source_system', 'source_id', 'source_url', 'language', 'title', 'subtitle', 'summary', 'body', 'author', 'author_bio',
  'categories', 'tags', 'scripture_references', 'reflection_questions', 'practice', 'original_published_at',
  'attribution', 'permission_status', 'permission_note', 'status',
] as const;

const LIST_COLUMNS = new Set(['categories', 'tags', 'scripture_references', 'reflection_questions']);

export interface CsvParseResult {
  records: Record<string, unknown>[];
  warnings: string[];
}

export function parseArticlesCsv(text: string): CsvParseResult {
  const rows = parse(text, { columns: true, skip_empty_lines: true, bom: true, trim: false, relax_column_count: true }) as Record<string, string>[];
  const warnings: string[] = [];
  const known = new Set<string>(CSV_COLUMNS);
  const header = rows.length ? Object.keys(rows[0]) : [];
  for (const h of header) if (!known.has(h)) warnings.push(`ignored unknown column "${h}"`);

  const records = rows.map((row) => {
    const rec: Record<string, unknown> = {};
    for (const col of CSV_COLUMNS) {
      const raw = row[col];
      if (raw === undefined || raw.trim() === '') continue;
      rec[col] = LIST_COLUMNS.has(col) ? raw.split('|').map((s) => s.trim()).filter(Boolean) : raw.replace(/\r\n/g, '\n').trim();
    }
    return rec;
  });
  return { records, warnings };
}

export function csvTemplate(): string {
  return CSV_COLUMNS.join(',') + '\n';
}
