'use client';
import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n/client';
import { useLibrary } from '@/lib/client/library';
import type { MeditationCard } from '@/lib/content/types';
import { MeditationCardView } from './meditation-card';

/** Cards for a list of ids (favourites / history) resolved through the public cards API. */
export function useCards(ids: string[]) {
  const [cards, setCards] = useState<MeditationCard[]>([]);
  const [loading, setLoading] = useState(false);
  const key = ids.join(',');
  useEffect(() => {
    if (!key) {
      setCards([]);
      return;
    }
    let off = false;
    setLoading(true);
    fetch(`/api/cards?ids=${encodeURIComponent(key)}`)
      .then((r) => r.json())
      .then((j: { cards: MeditationCard[] }) => !off && setCards(j.cards ?? []))
      .catch(() => {})
      .finally(() => !off && setLoading(false));
    return () => {
      off = true;
    };
  }, [key]);
  return { cards, loading };
}

/** "Continue reading/listening": unfinished passages from this device/account, most recent first. */
export function ContinueRail() {
  const { t, lang } = useI18n();
  const { progress, ready } = useLibrary();
  const entries = Object.values(progress)
    .filter((p) => !p.readDone && !p.listenDone && (p.read > 0.03 || p.pos > 5))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 3);
  const { cards } = useCards(entries.map((e) => e.id));
  if (!ready || !cards.length) return null;
  return (
    <section aria-labelledby="continue-h" className="mt-10">
      <h2 id="continue-h" className="mb-4 text-xl font-semibold">{t('home.continue')}</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        {entries.map((e) => cards.find((c) => c.id === e.id)).filter(Boolean).map((c) => (
          <div key={c!.id}>
            <MeditationCardView card={c!} lang={lang} minLabel={t('common.min')} audioLabel={t('common.audio')} />
            <div className="mx-3 -mt-1 h-1 overflow-hidden rounded-full bg-muted" aria-hidden>
              <div className="h-full bg-primary" style={{ width: `${Math.round((progress[c!.id]?.read ?? 0) * 100)}%` }} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
