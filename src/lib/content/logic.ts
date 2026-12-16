import type { ListQuery, MeditationCard } from './types';

/** Mirrors cedar.search_meditations(): title 5, scripture 3, author 2, body 1. */
export function searchScore(
  doc: { title: string; scriptureReferences: string[]; author: string | null; body: string },
  query: string,
): number {
  const s = query.trim().toLowerCase();
  if (!s) return 0;
  const c = s.replace(/\s+/g, '');
  const scripture = doc.scriptureReferences.join(' ').toLowerCase().replace(/\s+/g, '');
  return (
    (doc.title.toLowerCase().includes(s) ? 5 : 0) +
    (scripture.includes(c) ? 3 : 0) +
    ((doc.author ?? '').toLowerCase().includes(s) ? 2 : 0) +
    (doc.body.toLowerCase().includes(s) ? 1 : 0)
  );
}

/** Mirrors cedar.daily_meditation(): rotate through slug-sorted passages by calendar day (Hong Kong time). */
export function dailyIndex(date: Date, count: number): number {
  if (count <= 0) return -1;
  const hk = new Date(date.getTime() + 8 * 3600_000);
  const day = Math.floor(Date.UTC(hk.getUTCFullYear(), hk.getUTCMonth(), hk.getUTCDate()) / 86400_000);
  const base = Math.floor(Date.UTC(2000, 0, 1) / 86400_000);
  return (day - base) % count;
}

export interface RuleLike {
  feelingKey: string;
  targetType: 'category' | 'tag' | 'meditation';
  target: string; // category slug | tag slug | meditation slug
  weight: number;
}

/** Mirrors cedar.recommend_meditations(): sum matching rule weights; no match => nothing. */
export function scoreByRules(
  cards: Pick<MeditationCard, 'slug' | 'categories' | 'tags' | 'publishedAt'>[],
  rules: RuleLike[],
  feelingKeys: string[],
  limit = 3,
): string[] {
  const active = rules.filter((r) => feelingKeys.includes(r.feelingKey));
  const scored = cards
    .map((c) => {
      let score = 0;
      for (const r of active) {
        if (r.targetType === 'category' && c.categories.some((x) => x.slug === r.target)) score += r.weight;
        if (r.targetType === 'tag' && c.tags.some((x) => x.slug === r.target)) score += r.weight;
        if (r.targetType === 'meditation' && c.slug === r.target) score += r.weight;
      }
      return { slug: c.slug, score, at: c.publishedAt ?? '' };
    })
    .filter((x) => x.score > 0);
  scored.sort((a, b) => b.score - a.score || b.at.localeCompare(a.at) || a.slug.localeCompare(b.slug));
  return scored.slice(0, Math.max(1, Math.min(limit, 10))).map((x) => x.slug);
}

/** Related = most shared categories/tags, never the passage itself. */
export function relatedBySharedTaxonomy<T extends Pick<MeditationCard, 'slug' | 'categories' | 'tags' | 'publishedAt'>>(
  current: T,
  all: T[],
  limit = 3,
): T[] {
  const cats = new Set(current.categories.map((c) => c.slug));
  const tags = new Set(current.tags.map((t) => t.slug));
  return all
    .filter((c) => c.slug !== current.slug)
    .map((c) => ({
      c,
      score: c.categories.filter((x) => cats.has(x.slug)).length * 3 + c.tags.filter((x) => tags.has(x.slug)).length,
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || (b.c.publishedAt ?? '').localeCompare(a.c.publishedAt ?? '') || a.c.slug.localeCompare(b.c.slug))
    .slice(0, limit)
    .map((x) => x.c);
}

/** Applies the Explore filters/sort to a list of cards (shared by every repository). */
export function applyListQuery(cards: MeditationCard[], q: ListQuery = {}, searchOrder?: string[]): MeditationCard[] {
  let out = cards;
  if (q.ids) {
    const order = new Map(q.ids.map((id, i) => [id, i]));
    out = out.filter((c) => order.has(c.id)).sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  }
  if (searchOrder) {
    const order = new Map(searchOrder.map((id, i) => [id, i]));
    out = out.filter((c) => order.has(c.id));
  }
  if (q.category) out = out.filter((c) => c.categories.some((x) => x.slug === q.category));
  if (q.tag) out = out.filter((c) => c.tags.some((x) => x.slug === q.tag));
  if (q.language) out = out.filter((c) => c.availableLanguages.includes(q.language!));
  if (q.maxMinutes) out = out.filter((c) => c.minutes <= q.maxMinutes!);
  if (q.audioOnly) out = out.filter((c) => c.hasAudio);
  if (searchOrder && !q.sort) {
    const order = new Map(searchOrder.map((id, i) => [id, i]));
    out = [...out].sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  } else if (q.sort === 'popular') {
    out = [...out].sort((a, b) => b.viewCount + b.favoriteCount * 3 - (a.viewCount + a.favoriteCount * 3) || (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
  } else if (!q.ids) {
    out = [...out].sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '') || a.slug.localeCompare(b.slug));
  }
  return q.limit ? out.slice(0, q.limit) : out;
}

export function estimateMinutes(text: string, lang: string): number {
  const chars = text.replace(/\s+/g, '');
  const n = lang.startsWith('zh') ? chars.length / 300 : text.trim().split(/\s+/).filter(Boolean).length / 180;
  return Math.min(120, Math.max(1, Math.ceil(n)));
}
