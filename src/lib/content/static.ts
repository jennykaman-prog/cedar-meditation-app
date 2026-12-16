import snapshot from '../../../content/import/cedar-devotions.json';
import type { ContentRepository, DonationLink, ImpactStory, ListQuery, MeditationCard, MeditationDetail } from './types';
import { DEFAULT_SETTINGS, REFERENCE_CATEGORIES, REFERENCE_FEELINGS, REFERENCE_RULES, REFERENCE_TAGS } from './reference';
import { applyListQuery, dailyIndex, estimateMinutes, relatedBySharedTaxonomy, scoreByRules, searchScore } from './logic';
import { publicEnv } from '@/lib/config/env';

/**
 * Static repository: serves the bundled snapshot of the imported CEDAR articles
 * (content/import/cedar-devotions.json). Used when no Supabase project is configured,
 * for demos, and for end-to-end tests. Read-only; no audio; no accounts.
 */
interface Article {
  source_id: string;
  source_url: string;
  language: string;
  title: string;
  body: string;
  author?: string;
  author_bio?: string;
  scripture_references: string[];
  scripture_passage?: string;
  reflection_questions: string[];
  practice?: string;
  original_published_at?: string;
  categories: string[];
  tags: string[];
  attribution?: string;
}

const articles = (snapshot as { articles: Article[] }).articles;
const catBySlug = new Map(REFERENCE_CATEGORIES.map((c) => [c.slug, c]));

const tagObj = (nameOrSlug: string) => {
  const hit = REFERENCE_TAGS[nameOrSlug];
  if (hit) return { slug: nameOrSlug, name: hit };
  // series tags are stored by their zh-Hant title in the snapshot
  const slug = 'series-' + Buffer.from(nameOrSlug).toString('hex').slice(0, 10);
  return { slug, name: { 'zh-Hant': nameOrSlug } };
};

function toCard(a: Article): MeditationCard {
  return {
    id: a.source_id,
    slug: a.source_id,
    language: a.language,
    originalLanguage: a.language,
    title: a.title,
    author: a.author ?? null,
    excerpt: a.body.replace(/\s+/g, ' ').slice(0, 140),
    scriptureReferences: a.scripture_references,
    minutes: estimateMinutes(a.body, a.language),
    categories: a.categories.map((s) => catBySlug.get(s)).filter(Boolean).map((c) => ({ slug: c!.slug, name: c!.name })),
    tags: a.tags.map(tagObj),
    hasAudio: false,
    availableLanguages: [a.language],
    publishedAt: a.original_published_at ? `${a.original_published_at}T00:00:00Z` : null,
    viewCount: 0,
    favoriteCount: 0,
  };
}

function toDetail(a: Article): MeditationDetail {
  return {
    ...toCard(a),
    body: a.body,
    scripturePassage: a.scripture_passage ?? null,
    reflectionQuestions: a.reflection_questions,
    practice: a.practice ?? null,
    closingReflection: null,
    authorBio: a.author_bio ?? null,
    translator: null,
    sourceUrl: a.source_url,
    attribution: a.attribution ?? null,
    originalPublishedAt: a.original_published_at ?? null,
    audio: [],
    isOriginalLanguage: true,
    isDevFixture: false,
  };
}

const cards = () => articles.map(toCard);

export const staticRepository: ContentRepository = {
  async listCategories() {
    const all = cards();
    return REFERENCE_CATEGORIES.map((c) => ({ ...c, count: all.filter((m) => m.categories.some((x) => x.slug === c.slug)).length }));
  },
  async listFeelings() {
    return REFERENCE_FEELINGS;
  },
  async listMeditations(q: ListQuery = {}) {
    let searchOrder: string[] | undefined;
    if (q.search?.trim()) {
      searchOrder = articles
        .map((a) => ({ id: a.source_id, score: searchScore({ title: a.title, scriptureReferences: a.scripture_references, author: a.author ?? null, body: a.body }, q.search!) }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((x) => x.id);
    }
    return applyListQuery(cards(), q, searchOrder);
  },
  async getMeditation(slug) {
    const a = articles.find((x) => x.source_id === slug);
    return a ? toDetail(a) : null;
  },
  async getRelated(slug, limit = 3) {
    const all = cards();
    const cur = all.find((c) => c.slug === slug);
    return cur ? relatedBySharedTaxonomy(cur, all, limit) : [];
  },
  async recommend(feelingKeys, _language, limit = 3) {
    const all = cards();
    const slugs = scoreByRules(all, REFERENCE_RULES, feelingKeys, limit);
    return slugs.map((s) => all.find((c) => c.slug === s)!);
  },
  async dailyMeditation(date = new Date()) {
    const sorted = cards().sort((a, b) => a.slug.localeCompare(b.slug));
    const i = dailyIndex(date, sorted.length);
    return i >= 0 ? sorted[i] : null;
  },
  async getSettings() {
    return DEFAULT_SETTINGS;
  },
  async listDonationLinks(): Promise<DonationLink[]> {
    const url = publicEnv.donateUrl ?? 'https://www.cedarfund.org/en/homepage/donate/';
    return [
      {
        id: 'donate_page',
        key: 'donate_page',
        kind: 'general',
        label: { 'zh-Hant': '支持施達的工作', en: "Support CEDAR's work" },
        description: { en: "Opens CEDAR Fund's donation page in a new tab." },
        url,
      },
    ];
  },
  async listImpactStories(): Promise<ImpactStory[]> {
    return []; // impact stories must be verified by a CEDAR administrator; none are bundled
  },
  async listSlugs() {
    return articles.map((a) => a.source_id);
  },
};
