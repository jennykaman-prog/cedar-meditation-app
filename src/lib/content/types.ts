export type LocalizedText = Record<string, string>;

export interface Category {
  id: string;
  slug: string;
  name: LocalizedText;
  sortOrder: number;
  count?: number;
}

export interface Feeling {
  id: string;
  key: string;
  label: LocalizedText;
}

export interface AudioTrack {
  id: string;
  language: string;
  url: string;
  durationSeconds: number | null;
  voiceKind: 'human' | 'synthetic';
  narratorCredit: string | null;
  hasBackgroundMusic: boolean;
  mimeType: string;
}

export interface MeditationCard {
  id: string;
  slug: string;
  language: string; // language of the title/excerpt shown
  originalLanguage: string;
  title: string;
  author: string | null;
  excerpt: string;
  scriptureReferences: string[];
  minutes: number;
  categories: { slug: string; name: LocalizedText }[];
  tags: { slug: string; name: LocalizedText }[];
  hasAudio: boolean;
  availableLanguages: string[];
  publishedAt: string | null;
  viewCount: number;
  favoriteCount: number;
}

export interface MeditationDetail extends MeditationCard {
  body: string;
  scripturePassage: string | null;
  reflectionQuestions: string[];
  practice: string | null;
  closingReflection: string | null;
  authorBio: string | null;
  translator: string | null;
  sourceUrl: string | null;
  attribution: string | null;
  originalPublishedAt: string | null;
  audio: AudioTrack[];
  isOriginalLanguage: boolean;
  isDevFixture: boolean;
}

export interface DonationLink {
  id: string;
  key: string;
  kind: 'one_time' | 'recurring' | 'general';
  label: LocalizedText;
  description: LocalizedText;
  url: string;
}

export interface ImpactStory {
  id: string;
  slug: string;
  language: string;
  title: string;
  summary: string | null;
  body: string;
  imageUrl: string | null;
  sourceUrl: string | null;
  donationLink: DonationLink | null;
  publishedAt: string | null;
}

export interface PublicSettings {
  orgName: LocalizedText;
  orgWebsite: string;
  orgMission: LocalizedText;
  attributionNotice: LocalizedText;
  backgroundMusic: boolean;
  donationPrompt: {
    enabled: boolean;
    minCompletionsBeforeFirst: number;
    minDaysBetween: number;
    maxPerMonth: number;
    dismissCooldownDays: number;
  };
}

export interface ListQuery {
  search?: string;
  category?: string; // slug
  tag?: string; // slug
  language?: string;
  maxMinutes?: number;
  audioOnly?: boolean;
  sort?: 'recent' | 'popular';
  ids?: string[];
  limit?: number;
}

export interface ContentRepository {
  listCategories(): Promise<Category[]>;
  listFeelings(): Promise<Feeling[]>;
  listMeditations(q?: ListQuery): Promise<MeditationCard[]>;
  getMeditation(slug: string, language?: string): Promise<MeditationDetail | null>;
  getRelated(slug: string, limit?: number): Promise<MeditationCard[]>;
  recommend(feelingKeys: string[], language?: string, limit?: number): Promise<MeditationCard[]>;
  dailyMeditation(date?: Date): Promise<MeditationCard | null>;
  getSettings(): Promise<PublicSettings>;
  listDonationLinks(): Promise<DonationLink[]>;
  listImpactStories(): Promise<ImpactStory[]>;
  listSlugs(): Promise<string[]>;
}

/** Pick the best label for a language, falling back to Traditional Chinese, English, then anything. */
export function pickLabel(text: LocalizedText | undefined, lang: string): string {
  if (!text) return '';
  return text[lang] ?? text['zh-Hant'] ?? text['en'] ?? Object.values(text)[0] ?? '';
}
