import type { Category, Feeling, PublicSettings } from './types';
import type { RuleLike } from './logic';

/**
 * Reference data for STATIC mode (no database configured). Mirrors db/cedar/seed/0001_reference.sql;
 * a unit test keeps the two in sync. In database mode the same data is read from the cedar schema
 * and editors can change it in /admin.
 */
export const REFERENCE_CATEGORIES: Category[] = [
  { id: 'cat-integral-mission', slug: 'integral-mission', name: { 'zh-Hant': '整全使命', en: 'Integral Mission' }, sortOrder: 10 },
  { id: 'cat-peace-reconciliation', slug: 'peace-reconciliation', name: { 'zh-Hant': '和平與復和', en: 'Peace and Reconciliation' }, sortOrder: 20 },
  { id: 'cat-creation-care', slug: 'creation-care', name: { 'zh-Hant': '關愛創造', en: 'Creation Care' }, sortOrder: 30 },
  { id: 'cat-anti-trafficking', slug: 'anti-trafficking', name: { 'zh-Hant': '反人口販賣', en: 'Anti-Human Trafficking' }, sortOrder: 40 },
];

export const REFERENCE_TAGS: Record<string, Record<string, string>> = {
  justice: { 'zh-Hant': '公義', en: 'Justice' },
  peace: { 'zh-Hant': '平安', en: 'Peace' },
  reconciliation: { 'zh-Hant': '復和', en: 'Reconciliation' },
  community: { 'zh-Hant': '羣體', en: 'Community' },
  climate: { 'zh-Hant': '氣候', en: 'Climate' },
  stewardship: { 'zh-Hant': '管家職份', en: 'Stewardship' },
  choices: { 'zh-Hant': '選擇', en: 'Choices' },
  poverty: { 'zh-Hant': '貧窮', en: 'Poverty' },
  trafficking: { 'zh-Hant': '人口販賣', en: 'Trafficking' },
  church: { 'zh-Hant': '教會', en: 'Church' },
};

export const REFERENCE_FEELINGS: Feeling[] = [
  { id: 'f-anxious', key: 'anxious', label: { 'zh-Hant': '焦慮', en: 'Anxious' } },
  { id: 'f-overwhelmed', key: 'overwhelmed', label: { 'zh-Hant': '不堪重負', en: 'Overwhelmed' } },
  { id: 'f-grateful', key: 'grateful', label: { 'zh-Hant': '感恩', en: 'Grateful' } },
  { id: 'f-lonely', key: 'lonely', label: { 'zh-Hant': '孤單', en: 'Lonely' } },
  { id: 'f-hopeful', key: 'hopeful', label: { 'zh-Hant': '懷着盼望', en: 'Hopeful' } },
  { id: 'f-seeking_guidance', key: 'seeking_guidance', label: { 'zh-Hant': '尋求指引', en: 'Seeking guidance' } },
  { id: 'f-looking_for_peace', key: 'looking_for_peace', label: { 'zh-Hant': '渴望平安', en: 'Looking for peace' } },
  { id: 'f-wanting_encouragement', key: 'wanting_encouragement', label: { 'zh-Hant': '需要鼓勵', en: 'Wanting encouragement' } },
  { id: 'f-wanting_to_serve', key: 'wanting_to_serve', label: { 'zh-Hant': '想服事他人', en: 'Wanting to serve others' } },
];

export const REFERENCE_RULES: RuleLike[] = [
  { feelingKey: 'looking_for_peace', targetType: 'category', target: 'peace-reconciliation', weight: 3 },
  { feelingKey: 'looking_for_peace', targetType: 'tag', target: 'peace', weight: 2 },
  { feelingKey: 'wanting_to_serve', targetType: 'category', target: 'integral-mission', weight: 2 },
  { feelingKey: 'wanting_to_serve', targetType: 'category', target: 'anti-trafficking', weight: 2 },
  { feelingKey: 'grateful', targetType: 'category', target: 'creation-care', weight: 2 },
  { feelingKey: 'seeking_guidance', targetType: 'tag', target: 'choices', weight: 3 },
  { feelingKey: 'lonely', targetType: 'tag', target: 'community', weight: 2 },
];

export const DEFAULT_SETTINGS: PublicSettings = {
  orgName: { 'zh-Hant': '施達基金會', en: 'CEDAR Fund' },
  orgWebsite: 'https://www.cedarfund.org/',
  orgMission: {
    'zh-Hant': '施達基金會是一間基督教救援及發展機構，實踐整全使命。',
    en: 'CEDAR Fund is a Christian relief and development organisation practising integral mission.',
  },
  attributionNotice: {
    'zh-Hant': '靈修文章版權屬施達基金會',
    en: 'Devotional articles are copyright CEDAR Fund (施達基金會)',
  },
  backgroundMusic: false,
  donationPrompt: { enabled: true, minCompletionsBeforeFirst: 3, minDaysBetween: 14, maxPerMonth: 2, dismissCooldownDays: 60 },
};
