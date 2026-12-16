'use client';
import Link from 'next/link';
import { Heart } from 'lucide-react';
import { useI18n } from '@/lib/i18n/client';
import { useLibrary } from '@/lib/client/library';
import { MeditationCardView } from './meditation-card';
import { useCards } from './continue-rail';

export function SavedView() {
  const { t, lang } = useI18n();
  const { favorites, progress, signedIn, accountsAvailable, ready } = useLibrary();
  const { cards: favCards, loading } = useCards(favorites);
  const recentIds = Object.values(progress).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6).map((p) => p.id);
  const { cards: recent } = useCards(recentIds);

  return (
    <>
      {!signedIn && accountsAvailable && ready && (
        <p className="mb-6 rounded-2xl bg-accent/60 p-4 text-sm leading-7">
          {t('saved.guest')} <Link href="/login" className="font-medium text-primary underline underline-offset-4">{t('nav.signIn')}</Link>
        </p>
      )}
      {favCards.length === 0 && !loading ? (
        <div className="rounded-3xl border border-dashed bg-card p-10 text-center">
          <Heart className="mx-auto size-8 text-muted-foreground" aria-hidden />
          <p className="mt-3 text-muted-foreground">{t('saved.empty')}</p>
          <Link href="/explore" className="mt-5 inline-flex h-11 items-center rounded-full bg-primary px-6 text-primary-foreground">{t('nav.explore')}</Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {favCards.map((c) => <MeditationCardView key={c.id} card={c} lang={lang} minLabel={t('common.min')} audioLabel={t('common.audio')} />)}
        </div>
      )}
      {recent.length > 0 && (
        <section className="mt-12" aria-labelledby="hist-h">
          <h2 id="hist-h" className="mb-4 text-xl font-semibold">{t('saved.history')}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {recentIds.map((id) => recent.find((c) => c.id === id)).filter(Boolean).map((c) => (
              <MeditationCardView key={c!.id} card={c!} lang={lang} minLabel={t('common.min')} audioLabel={t('common.audio')} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
