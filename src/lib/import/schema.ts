import { z } from 'zod';

const langCode = z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, 'invalid language code (use e.g. zh-Hant, en, zh-HK)');
const list = z.array(z.string().trim().min(1)).default([]);

/**
 * One importable article (one language version). This is also the JSON shape accepted by
 * cedar.import_meditation(). (source_system, source_id) is the idempotency key.
 */
export const importArticleSchema = z.object({
  source_system: z.string().trim().min(1).default('manual'),
  source_id: z.string().trim().min(1).optional(),
  source_url: z.string().trim().url().optional(),
  slug: z.string().trim().optional(),
  language: langCode.default('zh-Hant'),
  title: z.string().trim().min(1, 'title is required'),
  subtitle: z.string().trim().optional(),
  summary: z.string().trim().optional(),
  body: z.string().trim().min(1, 'body is required'),
  author: z.string().trim().optional(),
  author_bio: z.string().trim().optional(),
  scripture_references: list,
  scripture_passage: z.string().trim().optional(),
  reflection_questions: list,
  practice: z.string().trim().optional(),
  closing_reflection: z.string().trim().optional(),
  categories: list,
  tags: list,
  original_published_at: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}/, 'use YYYY-MM-DD')
    .optional(),
  attribution: z.string().trim().optional(),
  permission_status: z.enum(['unconfirmed', 'text_only', 'text_and_audio', 'denied']).default('unconfirmed'),
  permission_note: z.string().trim().optional(),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
  is_dev_fixture: z.boolean().optional(),
});

export type ImportArticle = z.infer<typeof importArticleSchema>;

export type ImportAction = 'created' | 'updated' | 'unchanged' | 'translation_added' | 'skipped_edited' | 'error';

export interface ImportResult {
  action: ImportAction;
  source_id?: string;
  slug?: string | null;
  meditation_id?: string | null;
  warnings: string[];
  errors: string[];
  dry_run?: boolean;
}

export interface ImportRow {
  index: number;
  title?: string;
  validationErrors: string[];
  article?: ImportArticle;
}

/** Validates raw records (from JSON or CSV) without touching the database. */
export function validateArticles(records: unknown[]): ImportRow[] {
  return records.map((rec, index) => {
    const parsed = importArticleSchema.safeParse(rec);
    const title = typeof (rec as { title?: unknown })?.title === 'string' ? (rec as { title: string }).title : undefined;
    if (parsed.success) return { index, title, validationErrors: [], article: parsed.data };
    return {
      index,
      title,
      validationErrors: parsed.error.issues.map((i) => `${i.path.join('.') || 'record'}: ${i.message}`),
    };
  });
}
