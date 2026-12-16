import Link from 'next/link';
import { ArrowRight, Leaf } from 'lucide-react';
import { getContent, pickLabel } from '@/lib/content';
import { getT } from '@/lib/i18n/server';
import { publicEnv } from '@/lib/config/env';
import { MeditationCardView } from '@/components/meditation/meditation-card';
import { FeelingPicker } from '@/components/meditation/feeling-picker';
import { ContinueRail } from '@/components/meditation/continue-rail';
import { InstallBanner } from '@/components/shell/pwa';

export default async function HomePage() {
  const { t, lang } = await getT();
  const repo = getContent();
  const [daily, categories, feelings, recent, popular, settings] = await Promise.all([
    repo.dailyMeditation(),
    repo.listCategories(),
    repo.listFeelings(),
    repo.listMeditations({ sort: 'recent', limit: 4 }),
    repo.listMeditations({ sort: 'popular', limit: 3 }),
    repo.getSettings(),
  ]);
  const card = (c: (typeof recent)[number]) => <MeditationCardView key={c.id} card={c} lang={lang} minLabel={t('common.min')} audioLabel={t('common.audio')} />;

  return (
    <div className="mx-auto max-w-5xl px-4 pt-8">
      <InstallBanner />
      <section aria-labelledby="hero-h" className="rounded-[2rem] bg-gradient-to-br from-sage/60 via-teal-soft/50 to-ivory px-6 py-10 sm:px-10 sm:py-14">
        <p className="flex items-center gap-2 text-sm text-primary"><Leaf className="size-4" aria-hidden />{publicEnv.appName}</p>
        <h1 id="hero-h" className="mt-3 max-w-xl text-3xl font-semibold leading-snug tracking-wide sm:text-4xl">{t('home.greeting')}</h1>
        <p className="mt-3 max-w-xl leading-8 text-muted-foreground">{t('home.sub')}</p>
      </section>

      {daily && (
        <section aria-labelledby="daily-h" className="mt-8">
          <h2 id="daily-h" className="mb-3 text-sm font-medium tracking-widest text-primary">{t('home.daily')}</h2>
          <MeditationCardView card={daily} lang={lang} minLabel={t('common.min')} audioLabel={t('common.audio')} featured />
        </section>
      )}

      <ContinueRail />

      <section aria-labelledby="browse-h" className="mt-10">
        <h2 id="browse-h" className="mb-4 text-xl font-semibold">{t('home.browse')}</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {categories.map((c) => (
            <Link key={c.slug} href={`/explore?category=${c.slug}`} className="flex min-h-24 flex-col justify-between rounded-2xl border bg-card p-4 transition-colors hover:bg-accent/50">
              <span className="font-heading text-lg font-semibold leading-snug">{pickLabel(c.name, lang)}</span>
              <span className="mt-2 text-xs text-muted-foreground">{c.count ?? 0} {lang === 'en' ? 'passages' : '篇'}</span>
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="feel-h" className="mt-10 rounded-3xl border bg-card p-6 sm:p-8">
        <h2 id="feel-h" className="text-xl font-semibold">{t('home.feeling')}</h2>
        <p className="mb-5 mt-1 text-sm text-muted-foreground">{t('home.feelingSub')}</p>
        <FeelingPicker feelings={feelings} />
      </section>

      {popular.length > 0 && (
        <section aria-labelledby="rec-h" className="mt-10">
          <h2 id="rec-h" className="mb-4 text-xl font-semibold">{t('home.recommended')}</h2>
          <div className="grid gap-4 sm:grid-cols-3">{popular.map(card)}</div>
        </section>
      )}

      <section aria-labelledby="recent-h" className="mt-10">
        <div className="mb-4 flex items-end justify-between">
          <h2 id="recent-h" className="text-xl font-semibold">{t('home.recent')}</h2>
          <Link href="/explore" className="inline-flex min-h-11 items-center gap-1 text-sm text-primary">{t('common.seeAll')}<ArrowRight className="size-4" aria-hidden /></Link>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">{recent.map(card)}</div>
      </section>

      <section aria-labelledby="mission-h" className="mt-12 rounded-3xl bg-secondary/60 p-6 sm:p-8">
        <h2 id="mission-h" className="text-lg font-semibold">{t('home.mission')}</h2>
        <p className="mt-2 max-w-2xl leading-8">{pickLabel(settings.orgMission, lang)}</p>
        <Link href="/about" className="mt-4 inline-flex min-h-11 items-center gap-1 text-primary underline underline-offset-4">{t('home.missionLink')}<ArrowRight className="size-4" aria-hidden /></Link>
      </section>
    </div>
  );
}
