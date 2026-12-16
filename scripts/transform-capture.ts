/**
 * Converts a raw browser capture of CEDAR devotion pages (content/source/cedar-devotions-raw.json)
 * into the importer's article format (content/import/cedar-devotions.json).
 *
 * The raw capture was taken from https://www.cedarfund.org/devotion on the date recorded in
 * `extracted_at`. Text is copied verbatim; only structure is mapped:
 *   經文選讀 -> scripture_references + scripture_passage
 *   信息分享 -> body
 *   思想問題 -> reflection_questions
 *   本週實踐 -> practice
 *   作者     -> author + author_bio
 *
 * Usage: npx tsx scripts/transform-capture.ts
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

interface RawArticle {
  source_url: string;
  title: string;
  published?: string;
  scripture_refs: string[];
  scripture_blocks: string[];
  body_blocks: string[];
  question_blocks: string[];
  author_blocks: string[];
}

const root = process.cwd();
const raw = JSON.parse(readFileSync(join(root, 'content/source/cedar-devotions-raw.json'), 'utf8')) as {
  extracted_at: string;
  articles: Record<string, RawArticle>;
};

/** Series -> CEDAR category slug (categories on https://www.cedarfund.org/devotion). */
const CATEGORY_BY_SERIES_PREFIX: Record<string, string> = {
  'devotion-peace-justice': 'peace-reconciliation',
  'devotion-peace-community': 'peace-reconciliation',
  'devotion-cc-justice': 'creation-care',
  'devotion-cc-stewards1': 'creation-care',
  'devotion-cc-stewards2': 'creation-care',
  'devotion-aht-dignity': 'anti-trafficking',
  'devotion-aht-structuralsin': 'anti-trafficking',
  'devotion-im-church': 'integral-mission',
};

const SERIES_TAG: Record<string, string> = {
  'devotion-peace-justice': '「公義與和平」系列',
  'devotion-peace-community': '「羣體合一」系列',
  'devotion-cc-justice': '「氣候公義」系列',
  'devotion-cc-stewards1': '「管家職份」系列（一）',
  'devotion-cc-stewards2': '「管家職份」系列（二）',
  'devotion-aht-dignity': '「尊嚴的維護」系列',
  'devotion-aht-structuralsin': '「結構性罪惡」系列',
  'devotion-im-church': '「整全教會」系列',
};

/** Editorial theme tags (reviewable in /admin). Assigned by the integration engineer from each article's own subject. */
const THEME_TAGS: Record<string, string[]> = {
  'devotion-peace-justice-2': ['justice', 'peace'],
  'devotion-peace-justice-4': ['reconciliation', 'peace'],
  'devotion-peace-community-1': ['community'],
  'devotion-cc-justice-1': ['climate'],
  'devotion-cc-stewards1-1': ['choices', 'stewardship'],
  'devotion-aht-structuralsin-1': ['justice', 'trafficking'],
  'devotion-aht-dignity-1': ['poverty', 'trafficking'],
  'devotion-im-church-1': ['church', 'community'],
};

const PERMISSION_NOTE =
  '依據施達基金會靈修平台頁面的轉載聲明（歡迎轉載並註明「靈修文章版權屬施達基金會」），文字內容獲准轉載。' +
  '音頻改編（朗讀錄音）尚未確認，須由施達管理員確認後方可批准音頻。 ' +
  `Basis: republication notice on the CEDAR devotion pages, captured ${raw.extracted_at.slice(0, 10)}. ` +
  'Audio adaptation NOT confirmed; an administrator must confirm before audio can be approved.';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function slugOf(path: string) {
  return path.replace(/^\//, '');
}
function seriesOf(slug: string) {
  return slug.replace(/-\d+$/, '');
}

const out = Object.entries(raw.articles).map(([path, a]) => {
  const slug = slugOf(path);
  const series = seriesOf(slug);

  // ---- body vs. inline questions (two articles embed 思想問題 inside the body blocks) ----
  let bodyBlocks = a.body_blocks.map(clean);
  const inlineQ = bodyBlocks.indexOf('思想問題');
  let questions: string[] = [];
  if (inlineQ >= 0) {
    questions = bodyBlocks.slice(inlineQ + 1);
    bodyBlocks = bodyBlocks.slice(0, inlineQ);
  }

  // ---- questions / practice from the dedicated blocks ----
  const practice: string[] = [];
  let inPractice = false;
  for (const qb of a.question_blocks) {
    const text = clean(qb.replace(/^(OL|UL|):/, ''));
    if (text === '本週實踐') {
      inPractice = true;
      continue;
    }
    (inPractice ? practice : questions).push(text);
  }

  // ---- scripture: references + passage text (the capture contains each block twice for some pages) ----
  const refs = a.scripture_refs.map(clean);
  const pairs: { ref: string; text: string[] }[] = [];
  for (const blk of a.scripture_blocks.map(clean)) {
    if (refs.includes(blk)) {
      if (!pairs.find((p) => p.ref === blk)) pairs.push({ ref: blk, text: [] });
      continue;
    }
    const last = pairs[pairs.length - 1];
    if (last && !last.text.includes(blk) && !pairs.slice(0, -1).some((p) => p.text.includes(blk))) last.text.push(blk);
  }
  const passage =
    pairs.length <= 1
      ? pairs.flatMap((p) => p.text).join('\n')
      : pairs.map((p) => `${p.ref}\n${p.text.join('\n')}`).join('\n\n');

  const [author, ...bio] = a.author_blocks.map(clean);

  return {
    source_system: 'cedarfund.org',
    source_id: slug,
    source_url: a.source_url,
    language: 'zh-Hant',
    title: clean(a.title),
    body: bodyBlocks.join('\n\n'),
    author,
    author_bio: bio.join(' ') || undefined,
    scripture_references: refs,
    scripture_passage: passage || undefined,
    reflection_questions: questions,
    practice: practice.length ? practice.join('\n\n') : undefined,
    original_published_at: a.published,
    categories: [CATEGORY_BY_SERIES_PREFIX[series]],
    tags: [SERIES_TAG[series], ...(THEME_TAGS[slug] ?? [])],
    attribution: `靈修文章版權屬施達基金會 · 原文：${a.source_url}`,
    permission_status: 'text_only',
    permission_note: PERMISSION_NOTE,
    status: 'published',
  };
});

const missing = out.filter((a) => !a.categories[0] || !a.title || !a.body || !a.author);
if (missing.length) throw new Error(`incomplete articles: ${missing.map((m) => m.source_id).join(', ')}`);

mkdirSync(join(root, 'content/import'), { recursive: true });
writeFileSync(join(root, 'content/import/cedar-devotions.json'), JSON.stringify({ articles: out }, null, 2) + '\n', 'utf8');
console.log(`wrote ${out.length} articles to content/import/cedar-devotions.json`);
