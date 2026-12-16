import { createPublicClient } from '@/lib/supabase/clients';
import { resolveMediaUrl } from '@/lib/media/url';
import type { AudioTrack, ContentRepository, DonationLink, ImpactStory, ListQuery, LocalizedText, MeditationCard, MeditationDetail, PublicSettings } from './types';
import { DEFAULT_SETTINGS } from './reference';
import { applyListQuery, relatedBySharedTaxonomy } from './logic';

/* eslint-disable @typescript-eslint/no-explicit-any */
const CARD_SELECT = `
  id, slug, original_language, estimated_reading_minutes, published_at,
  meditation_translations(language, title, author, excerpt, scripture_references, status, is_original),
  meditation_category_links(categories(slug, name, sort_order, is_active)),
  meditation_tag_links(tags(slug, name, is_active)),
  audio_assets(language, status),
  meditation_stats(view_count, favorite_count)`;

export const DETAIL_SELECT = `
  id, slug, original_language, estimated_reading_minutes, published_at,
  status, source_url, attribution, original_published_at, is_dev_fixture,
  meditation_translations(*),
  meditation_category_links(categories(slug, name, sort_order, is_active)),
  meditation_tag_links(tags(slug, name, is_active)),
  audio_assets(*),
  meditation_stats(view_count, favorite_count)`;

const one = <T,>(v: T | T[] | null | undefined): T | undefined => (Array.isArray(v) ? v[0] : (v ?? undefined));

function pickTranslation(rows: any[], language?: string, anyStatus = false) {
  const pub = anyStatus ? rows : rows.filter((t) => t.status === 'published');
  return (language && pub.find((t) => t.language === language)) || pub.find((t) => t.is_original) || pub[0] || null;
}

function toCard(m: any, language?: string, anyStatus = false): MeditationCard | null {
  const t = pickTranslation(m.meditation_translations ?? [], language, anyStatus);
  if (!t) return null;
  const stats = one<any>(m.meditation_stats);
  return {
    id: m.id,
    slug: m.slug,
    language: t.language,
    originalLanguage: m.original_language,
    title: t.title,
    author: t.author ?? null,
    excerpt: t.excerpt ?? '',
    scriptureReferences: t.scripture_references ?? [],
    minutes: m.estimated_reading_minutes,
    categories: (m.meditation_category_links ?? [])
      .map((l: any) => one<any>(l.categories))
      .filter((c: any) => c && c.is_active !== false)
      .sort((a: any, b: any) => a.sort_order - b.sort_order)
      .map((c: any) => ({ slug: c.slug, name: c.name })),
    tags: (m.meditation_tag_links ?? []).map((l: any) => one<any>(l.tags)).filter((x: any) => x && x.is_active !== false).map((x: any) => ({ slug: x.slug, name: x.name })),
    hasAudio: (m.audio_assets ?? []).some((a: any) => a.status === 'approved'),
    availableLanguages: [...new Set<string>((m.meditation_translations ?? []).filter((x: any) => x.status === 'published').map((x: any) => x.language))],
    publishedAt: m.published_at,
    viewCount: Number(stats?.view_count ?? 0),
    favoriteCount: Number(stats?.favorite_count ?? 0),
  };
}

const compact = <T,>(xs: (T | null)[]): T[] => xs.filter((x): x is T => x !== null);

async function fetchAllCards(language?: string): Promise<MeditationCard[]> {
  const db = createPublicClient();
  const { data, error } = await db.from('meditations').select(CARD_SELECT).eq('status', 'published').limit(1000);
  if (error) throw new Error(`content query failed: ${error.message}`);
  return compact((data ?? []).map((m: any) => toCard(m, language)));
}

/** Maps a meditations row (selected with DETAIL_SELECT) to the reader's model. Shared with the admin preview. */
export function mapDetail(m: any, language?: string, opts: { allowUnpublishedTranslation?: boolean } = {}): MeditationDetail | null {
  const card = toCard(m, language, opts.allowUnpublishedTranslation);
  const t = pickTranslation(m.meditation_translations ?? [], language, opts.allowUnpublishedTranslation);
  if (!card || !t) return null;
  const audio: AudioTrack[] = compact(
    (m.audio_assets ?? [])
      .filter((a: any) => a.status === 'approved')
      .map((a: any): AudioTrack | null => {
        const url = resolveMediaUrl(a.storage_bucket, a.object_key);
        return url
          ? { id: a.id, language: a.language, url, durationSeconds: a.duration_seconds, voiceKind: a.voice_kind, narratorCredit: a.narrator_credit, hasBackgroundMusic: a.has_background_music, mimeType: a.mime_type }
          : null;
      }),
  );
  return {
    ...card,
    body: t.body,
    scripturePassage: t.scripture_passage ?? null,
    reflectionQuestions: t.reflection_questions ?? [],
    practice: t.practice ?? null,
    closingReflection: t.closing_reflection ?? null,
    authorBio: t.author_bio ?? null,
    translator: t.translator ?? null,
    sourceUrl: m.source_url ?? null,
    attribution: m.attribution ?? null,
    originalPublishedAt: m.original_published_at ?? null,
    audio,
    isOriginalLanguage: !!t.is_original,
    isDevFixture: !!m.is_dev_fixture,
  } satisfies MeditationDetail;
}

export const supabaseRepository: ContentRepository = {
  async listCategories() {
    const db = createPublicClient();
    const { data, error } = await db.from('categories').select('id, slug, name, sort_order').eq('is_active', true).order('sort_order');
    if (error) throw new Error(error.message);
    const all = await fetchAllCards();
    return (data ?? []).map((c: any) => ({ id: c.id, slug: c.slug, name: c.name, sortOrder: c.sort_order, count: all.filter((m) => m.categories.some((x) => x.slug === c.slug)).length }));
  },

  async listFeelings() {
    const db = createPublicClient();
    const { data, error } = await db.from('feelings').select('id, key, label').eq('is_active', true).order('sort_order');
    if (error) throw new Error(error.message);
    return (data ?? []).map((f: any) => ({ id: f.id, key: f.key, label: f.label }));
  },

  async listMeditations(q: ListQuery = {}) {
    let searchIds: string[] | undefined;
    if (q.search?.trim()) {
      const db = createPublicClient();
      const { data, error } = await db.rpc('search_meditations', { p_query: q.search, p_language: q.language ?? null });
      if (error) throw new Error(error.message);
      searchIds = (data ?? []).map((r: any) => r.meditation_id);
    }
    const cards = await fetchAllCards(q.language);
    return applyListQuery(cards, q, searchIds);
  },

  async getMeditation(slug, language) {
    const db = createPublicClient();
    const { data: m, error } = await db
      .from('meditations')
      .select(DETAIL_SELECT)
      .eq('slug', slug)
      .eq('status', 'published')
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!m) return null;
    return mapDetail(m, language);
  },

  async getRelated(slug, limit = 3) {
    const all = await fetchAllCards();
    const cur = all.find((c) => c.slug === slug);
    return cur ? relatedBySharedTaxonomy(cur, all, limit) : [];
  },

  async recommend(feelingKeys, language, limit = 3) {
    const db = createPublicClient();
    const { data, error } = await db.rpc('recommend_meditations', { p_feeling_keys: feelingKeys, p_language: language ?? null, p_limit: limit });
    if (error) throw new Error(error.message);
    const ids = (data ?? []).map((r: any) => r.meditation_id);
    if (!ids.length) return [];
    const cards = await fetchAllCards(language);
    return applyListQuery(cards, { ids });
  },

  async dailyMeditation(date = new Date()) {
    const db = createPublicClient();
    const day = new Date(date.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
    const { data, error } = await db.rpc('daily_meditation', { p_date: day });
    if (error) throw new Error(error.message);
    if (!data) return null;
    const cards = await fetchAllCards();
    return cards.find((c) => c.id === data) ?? null;
  },

  async getSettings(): Promise<PublicSettings> {
    const db = createPublicClient();
    const { data, error } = await db.from('app_settings').select('key, value').eq('is_public', true);
    if (error) throw new Error(error.message);
    const s = Object.fromEntries((data ?? []).map((r: any) => [r.key, r.value]));
    const prompt = s['donation.prompt'] ?? {};
    return {
      orgName: (s['org.name'] as LocalizedText) ?? DEFAULT_SETTINGS.orgName,
      orgWebsite: (s['org.website'] as string) ?? DEFAULT_SETTINGS.orgWebsite,
      orgMission: (s['org.mission'] as LocalizedText) ?? DEFAULT_SETTINGS.orgMission,
      attributionNotice: (s['content.attribution_notice'] as LocalizedText) ?? DEFAULT_SETTINGS.attributionNotice,
      backgroundMusic: s['features.background_music'] === true,
      donationPrompt: {
        enabled: prompt.enabled ?? DEFAULT_SETTINGS.donationPrompt.enabled,
        minCompletionsBeforeFirst: prompt.min_completions_before_first ?? DEFAULT_SETTINGS.donationPrompt.minCompletionsBeforeFirst,
        minDaysBetween: prompt.min_days_between ?? DEFAULT_SETTINGS.donationPrompt.minDaysBetween,
        maxPerMonth: prompt.max_per_month ?? DEFAULT_SETTINGS.donationPrompt.maxPerMonth,
        dismissCooldownDays: prompt.dismiss_cooldown_days ?? DEFAULT_SETTINGS.donationPrompt.dismissCooldownDays,
      },
    };
  },

  async listDonationLinks(): Promise<DonationLink[]> {
    const db = createPublicClient();
    const { data, error } = await db.from('donation_links').select('id, key, kind, label, description, url').eq('is_active', true).order('sort_order');
    if (error) throw new Error(error.message);
    return (data ?? []) as DonationLink[];
  },

  async listImpactStories(): Promise<ImpactStory[]> {
    const db = createPublicClient();
    const { data, error } = await db
      .from('impact_stories')
      .select('id, slug, language, title, summary, body, image_bucket, image_key, source_url, published_at, donation_links(id, key, kind, label, description, url, is_active)')
      .eq('status', 'published')
      .eq('verified', true)
      .order('published_at', { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []).map((s: any) => {
      const dl = one<any>(s.donation_links);
      return {
        id: s.id,
        slug: s.slug,
        language: s.language,
        title: s.title,
        summary: s.summary,
        body: s.body,
        imageUrl: s.image_bucket && s.image_key ? resolveMediaUrl(s.image_bucket, s.image_key) : null,
        sourceUrl: s.source_url,
        donationLink: dl && dl.is_active ? { id: dl.id, key: dl.key, kind: dl.kind, label: dl.label, description: dl.description, url: dl.url } : null,
        publishedAt: s.published_at,
      };
    });
  },

  async listSlugs() {
    const db = createPublicClient();
    const { data, error } = await db.from('meditations').select('slug').eq('status', 'published');
    if (error) throw new Error(error.message);
    return (data ?? []).map((r: any) => r.slug);
  },
};
