import Link from 'next/link';
import { Clock, Headphones } from 'lucide-react';
import { pickLabel, type MeditationCard as Card } from '@/lib/content/types';
import { FavoriteButton } from './favorite-button';
import type { UiLang } from '@/lib/i18n/messages';

export function MeditationCardView({ card, lang, minLabel, audioLabel, featured = false }: { card: Card; lang: UiLang; minLabel: string; audioLabel: string; featured?: boolean }) {
  return (
    <article className={`group relative flex flex-col rounded-3xl border bg-card p-5 shadow-[0_1px_0_0_rgb(0_0_0/0.02)] transition-shadow hover:shadow-md ${featured ? 'sm:p-8' : ''}`}>
      <div className="flex flex-wrap gap-1.5">
        {card.categories.slice(0, 2).map((c) => (
          <span key={c.slug} className="rounded-full bg-secondary px-3 py-1 text-xs text-secondary-foreground">{pickLabel(c.name, lang)}</span>
        ))}
      </div>
      <h3 className={`mt-3 font-heading font-semibold leading-snug tracking-wide ${featured ? 'text-2xl sm:text-3xl' : 'text-lg'}`}>
        <Link href={`/m/${card.slug}`} className="after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring">
          {card.title}
        </Link>
      </h3>
      {card.scriptureReferences.length > 0 && <p className="mt-1 text-sm text-primary">{card.scriptureReferences.join('、')}</p>}
      <p className={`mt-2 text-muted-foreground ${featured ? 'line-clamp-3 text-base leading-8' : 'line-clamp-2 text-sm leading-7'}`}>{card.excerpt}</p>
      <div className="mt-4 flex items-center gap-3 text-xs text-muted-foreground">
        {card.author && <span className="truncate">{card.author}</span>}
        <span className="flex shrink-0 items-center gap-1"><Clock className="size-3.5" aria-hidden />{card.minutes} {minLabel}</span>
        {card.hasAudio && <span className="flex shrink-0 items-center gap-1 text-primary"><Headphones className="size-3.5" aria-hidden />{audioLabel}</span>}
        <span className="relative z-10 ml-auto -mr-2"><FavoriteButton id={card.id} language={card.language} /></span>
      </div>
    </article>
  );
}
