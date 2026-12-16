import Link from 'next/link';
import type { Metadata } from 'next';
import { Search } from 'lucide-react';
import { getContent, pickLabel } from '@/lib/content';
import { getT } from '@/lib/i18n/server';
import { MeditationCardView } from '@/components/meditation/meditation-card';

export const metadata: Metadata = { title: 'Explore' };

type SP = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function ExplorePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { t, lang } = await getT();
  const repo = getContent();
  const q = first(sp.q).slice(0, 100);
  const category = first(sp.category);
  const language = first(sp.language);
  const minutes = Number(first(sp.minutes)) || undefined;
  const audio = first(sp.audio) === '1';
  const sort = first(sp.sort) === 'popular' ? 'popular' : first(sp.sort) === 'recent' ? 'recent' : undefined;

  const [categories, results, allForLanguages] = await Promise.all([
    repo.listCategories(),
    repo.listMeditations({ search: q || undefined, category: category || undefined, language: language || undefined, maxMinutes: minutes, audioOnly: audio, sort: sort ?? (q ? undefined : 'recent') }),
    repo.listMeditations({}),
  ]);
  const languages = [...new Set(allForLanguages.flatMap((c) => c.availableLanguages))];
  const filtered = !!(q || category || language || minutes || audio);
  const field = 'h-11 w-full rounded-xl border bg-card px-3 text-sm';

  return (
    <div className="mx-auto max-w-5xl px-4 pt-8">
      <h1 className="text-3xl font-semibold tracking-wide">{t('explore.title')}</h1>

      <form method="get" role="search" className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative sm:col-span-2 lg:col-span-4">
          <label htmlFor="q" className="visually-hidden">{t('common.search')}</label>
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input id="q" name="q" type="search" defaultValue={q} placeholder={t('explore.search')} className="h-12 w-full rounded-full border bg-card pl-11 pr-4" />
        </div>
        <label className="text-xs text-muted-foreground">{t('explore.all')}
          <select name="category" defaultValue={category} className={`${field} mt-1`}>
            <option value="">{t('explore.all')}</option>
            {categories.map((c) => <option key={c.slug} value={c.slug}>{pickLabel(c.name, lang)}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted-foreground">{t('explore.anyTime')}
          <select name="minutes" defaultValue={minutes ? String(minutes) : ''} className={`${field} mt-1`}>
            <option value="">{t('explore.anyTime')}</option>
            {[3, 5, 10].map((n) => <option key={n} value={n}>{t('explore.under', { n })}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted-foreground">{t('explore.anyLang')}
          <select name="language" defaultValue={language} className={`${field} mt-1`}>
            <option value="">{t('explore.anyLang')}</option>
            {languages.map((l) => <option key={l} value={l}>{t(`lang.${l}` as 'lang.en')}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted-foreground">{t('explore.sort')}
          <select name="sort" defaultValue={sort ?? ''} className={`${field} mt-1`}>
            <option value="">{q ? 'Best match' : t('explore.recent')}</option>
            <option value="recent">{t('explore.recent')}</option>
            <option value="popular">{t('explore.popular')}</option>
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" name="audio" value="1" defaultChecked={audio} className="size-4 accent-[var(--primary)]" /> {t('explore.withAudio')}
        </label>
        <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-3">
          <button type="submit" className="h-11 rounded-full bg-primary px-6 text-primary-foreground">{t('common.search')}</button>
          {filtered && <Link href="/explore" className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-4">{t('explore.clear')}</Link>}
        </div>
      </form>

      <p className="mt-8 text-sm text-muted-foreground" role="status">{t('explore.results', { n: results.length })}</p>
      {results.length === 0 ? (
        <p className="mt-6 rounded-3xl border border-dashed bg-card p-10 text-center text-muted-foreground">{t('common.noResults')}</p>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2" data-testid="results">
          {results.map((c) => <MeditationCardView key={c.id} card={c} lang={lang} minLabel={t('common.min')} audioLabel={t('common.audio')} />)}
        </div>
      )}
    </div>
  );
}
