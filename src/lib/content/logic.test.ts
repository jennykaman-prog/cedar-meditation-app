import { describe, it, expect } from 'vitest';
import { applyListQuery, dailyIndex, estimateMinutes, relatedBySharedTaxonomy, scoreByRules, searchScore } from './logic';
import { parseBody, meditationUrl, passageLines } from './body';
import { shouldShowPrompt, recordCompletion, recordDismissed, recordShown, EMPTY_PROMPT_STATE, type PromptConfig } from '../donations/prompt';
import { staticRepository } from './static';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REFERENCE_CATEGORIES, REFERENCE_FEELINGS, REFERENCE_RULES, REFERENCE_TAGS } from './reference';
import type { MeditationCard } from './types';

const card = (o: Partial<MeditationCard>): MeditationCard => ({
  id: o.slug ?? 'x', slug: 'x', language: 'zh-Hant', originalLanguage: 'zh-Hant', title: 't', author: null, excerpt: '', scriptureReferences: [],
  minutes: 3, categories: [], tags: [], hasAudio: false, availableLanguages: ['zh-Hant'], publishedAt: null, viewCount: 0, favoriteCount: 0, ...o,
});

describe('static repository (bundled real CEDAR articles)', () => {
  it('serves the 8 imported articles in Traditional Chinese with credits and sources', async () => {
    const list = await staticRepository.listMeditations();
    expect(list).toHaveLength(8);
    const m = await staticRepository.getMeditation('devotion-peace-justice-4');
    expect(m?.title).toBe('轉化衝突');
    expect(m?.author).toBe('陳念聰醫生');
    expect(m?.sourceUrl).toBe('https://www.cedarfund.org/devotion-peace-justice-4');
    expect(m?.scriptureReferences).toEqual(['羅馬書十二14-21']);
    expect(m?.reflectionQuestions.length).toBe(2);
    expect(m?.attribution).toContain('靈修文章版權屬施達基金會');
    expect(m?.audio).toEqual([]); // honest: no audio approved
  });
  it('categories reflect the real CEDAR structure and counts', async () => {
    const cats = await staticRepository.listCategories();
    expect(Object.fromEntries(cats.map((c) => [c.slug, c.count]))).toEqual({ 'integral-mission': 1, 'peace-reconciliation': 3, 'creation-care': 2, 'anti-trafficking': 2 });
  });
  it('search, filters and sorting behave', async () => {
    expect((await staticRepository.listMeditations({ search: '詩篇八十五' }))[0].slug).toBe('devotion-peace-justice-2');
    expect(await staticRepository.listMeditations({ search: 'zzzz' })).toEqual([]);
    expect((await staticRepository.listMeditations({ category: 'creation-care' })).length).toBe(2);
    expect(await staticRepository.listMeditations({ audioOnly: true })).toEqual([]);
    expect(await staticRepository.listMeditations({ language: 'en' })).toEqual([]);
    const recent = await staticRepository.listMeditations({ sort: 'recent' });
    expect(recent[0].publishedAt! >= recent[recent.length - 1].publishedAt!).toBe(true);
  });
  it('recommends from rules and returns nothing when there is no honest match', async () => {
    expect((await staticRepository.recommend(['looking_for_peace'])).length).toBe(3);
    expect(await staticRepository.recommend(['anxious'])).toEqual([]);
  });
  it('related passages share taxonomy and never include itself', async () => {
    const rel = await staticRepository.getRelated('devotion-peace-justice-2');
    expect(rel.length).toBeGreaterThan(0);
    expect(rel.map((r) => r.slug)).not.toContain('devotion-peace-justice-2');
  });
  it('daily meditation is stable within a day and rotates', async () => {
    const a = await staticRepository.dailyMeditation(new Date('2026-11-20T00:00:00Z'));
    const b = await staticRepository.dailyMeditation(new Date('2026-11-20T10:00:00Z'));
    expect(a?.slug).toBe(b?.slug);
    const set = new Set<string>();
    for (let d = 0; d < 8; d++) set.add((await staticRepository.dailyMeditation(new Date(Date.UTC(2026, 10, 1 + d))))!.slug);
    expect(set.size).toBe(8);
  });
  it('reference data matches the database seed (keys, slugs, rules)', () => {
    const seed = readFileSync(join(process.cwd(), 'db/cedar/seed/0001_reference.sql'), 'utf8').replace(/\s+/g, ' ').replace(/ ,/g, ',');
    for (const c of REFERENCE_CATEGORIES) expect(seed).toContain(`'${c.slug}'`);
    for (const f of REFERENCE_FEELINGS) expect(seed).toContain(`'${f.key}'`);
    for (const slug of Object.keys(REFERENCE_TAGS)) expect(seed).toContain(`'${slug}'`);
    for (const r of REFERENCE_RULES) expect(seed).toContain(`('${r.feelingKey}', '${r.targetType}', '${r.target}', ${r.weight})`);
  });
});

describe('pure logic', () => {
  it('searchScore matches SQL weights', () => {
    const d = { title: '轉化衝突', scriptureReferences: ['羅馬書十二14-21'], author: '陳念聰醫生', body: '衝突不一定是壞事' };
    expect(searchScore(d, '轉化')).toBe(5);
    expect(searchScore(d, '羅馬書 十二')).toBe(3);
    expect(searchScore(d, '衝突')).toBe(6);
    expect(searchScore(d, '')).toBe(0);
  });
  it('dailyIndex is stable per Hong Kong day', () => {
    expect(dailyIndex(new Date('2026-11-20T15:59:00Z'), 8)).toBe(dailyIndex(new Date('2026-11-20T00:00:00Z'), 8));
    expect(dailyIndex(new Date('2026-11-20T16:01:00Z'), 8)).toBe((dailyIndex(new Date('2026-11-20T00:00:00Z'), 8) + 1) % 8);
    expect(dailyIndex(new Date(), 0)).toBe(-1);
  });
  it('scoreByRules sums weights and caps the limit', () => {
    const cards = [
      card({ slug: 'a', categories: [{ slug: 'c1', name: {} }], tags: [{ slug: 't1', name: {} }] }),
      card({ slug: 'b', categories: [{ slug: 'c1', name: {} }] }),
      card({ slug: 'c' }),
    ];
    const rules = [
      { feelingKey: 'f', targetType: 'category' as const, target: 'c1', weight: 3 },
      { feelingKey: 'f', targetType: 'tag' as const, target: 't1', weight: 2 },
    ];
    expect(scoreByRules(cards, rules, ['f'], 3)).toEqual(['a', 'b']);
    expect(scoreByRules(cards, rules, ['other'], 3)).toEqual([]);
    expect(scoreByRules(cards, rules, ['f'], 1)).toEqual(['a']);
  });
  it('relatedBySharedTaxonomy prefers shared categories', () => {
    const a = card({ slug: 'a', categories: [{ slug: 'x', name: {} }] });
    const b = card({ slug: 'b', categories: [{ slug: 'x', name: {} }] });
    const c = card({ slug: 'c', tags: [{ slug: 'y', name: {} }] });
    expect(relatedBySharedTaxonomy(a, [a, b, c]).map((x) => x.slug)).toEqual(['b']);
  });
  it('applyListQuery filters by length, audio and sorts by popularity', () => {
    const cs = [card({ slug: 'a', minutes: 2, viewCount: 1 }), card({ slug: 'b', minutes: 9, hasAudio: true, viewCount: 50 })];
    expect(applyListQuery(cs, { maxMinutes: 5 }).map((c) => c.slug)).toEqual(['a']);
    expect(applyListQuery(cs, { audioOnly: true }).map((c) => c.slug)).toEqual(['b']);
    expect(applyListQuery(cs, { sort: 'popular' }).map((c) => c.slug)).toEqual(['b', 'a']);
  });
  it('estimateMinutes mirrors the SQL function', () => {
    expect(estimateMinutes('字'.repeat(900), 'zh-Hant')).toBe(3);
    expect(estimateMinutes('word '.repeat(360), 'en')).toBe(2);
    expect(estimateMinutes('短', 'zh-Hant')).toBe(1);
  });
});

describe('body parsing and URLs', () => {
  it('splits paragraphs and headings and preserves Chinese punctuation', () => {
    expect(parseBody('## 小標題\n\n第一段，「引文」。\n\n第二段\n連續')).toEqual([
      { type: 'heading', text: '小標題' }, { type: 'paragraph', text: '第一段，「引文」。' }, { type: 'paragraph', text: '第二段 連續' },
    ]);
    expect(passageLines('a\n\n b \n')).toEqual(['a', 'b']);
  });
  it('builds share URLs from the configured domain only', () => {
    expect(meditationUrl('https://moments.example.org/', 'devotion-peace-justice-2')).toBe('https://moments.example.org/m/devotion-peace-justice-2');
    expect(meditationUrl('https://x.test', 'a b')).toBe('https://x.test/m/a%20b');
  });
});

describe('donation prompt policy', () => {
  const cfg: PromptConfig = { enabled: true, minCompletionsBeforeFirst: 3, minDaysBetween: 14, maxPerMonth: 2, dismissCooldownDays: 60 };
  const now = new Date('2026-11-20T00:00:00Z');
  const days = (n: number) => new Date(now.getTime() - n * 86400_000);
  it('waits for enough completed sessions', () => {
    expect(shouldShowPrompt(cfg, { ...EMPTY_PROMPT_STATE, completions: 2 }, now)).toBe(false);
    expect(shouldShowPrompt(cfg, { ...EMPTY_PROMPT_STATE, completions: 3 }, now)).toBe(true);
  });
  it('respects the minimum gap and monthly cap', () => {
    let s = recordShown({ ...EMPTY_PROMPT_STATE, completions: 5 }, days(3));
    expect(shouldShowPrompt(cfg, s, now)).toBe(false);
    s = recordShown(recordShown({ ...EMPTY_PROMPT_STATE, completions: 5 }, days(25)), days(15));
    expect(shouldShowPrompt(cfg, s, now)).toBe(false); // two shown within 30 days
    expect(shouldShowPrompt(cfg, recordShown({ ...EMPTY_PROMPT_STATE, completions: 5 }, days(20)), now)).toBe(true);
  });
  it('honours dismissal cooldown and the disabled switch', () => {
    const base = { ...EMPTY_PROMPT_STATE, completions: 9 };
    expect(shouldShowPrompt(cfg, recordDismissed(base, days(10)), now)).toBe(false);
    expect(shouldShowPrompt(cfg, recordDismissed(base, days(61)), now)).toBe(true);
    expect(shouldShowPrompt({ ...cfg, enabled: false }, base, now)).toBe(false);
  });
  it('counts completions', () => {
    expect(recordCompletion(EMPTY_PROMPT_STATE).completions).toBe(1);
  });
});
