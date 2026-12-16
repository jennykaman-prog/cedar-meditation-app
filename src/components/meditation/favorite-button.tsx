'use client';
import { Heart } from 'lucide-react';
import { useLibrary } from '@/lib/client/library';
import { useI18n } from '@/lib/i18n/client';
import { track } from '@/lib/client/analytics';

export function FavoriteButton({ id, language, variant = 'icon' }: { id: string; language?: string; variant?: 'icon' | 'pill' }) {
  const { t } = useI18n();
  const { isFavorite, toggleFavorite } = useLibrary();
  const on = isFavorite(id);
  const click = async () => {
    const nowOn = await toggleFavorite(id);
    if (nowOn) track('favorite_add', { meditationId: id, language });
  };
  const label = on ? t('common.saved') : t('common.save');
  if (variant === 'pill') {
    return (
      <button type="button" onClick={click} aria-pressed={on} className={`flex h-11 items-center gap-2 rounded-full border px-4 text-sm transition-colors ${on ? 'border-primary/40 bg-accent text-accent-foreground' : 'hover:bg-muted'}`}>
        <Heart className={`size-4 ${on ? 'fill-current' : ''}`} aria-hidden />
        {label}
      </button>
    );
  }
  return (
    <button type="button" onClick={click} aria-pressed={on} aria-label={label} className="grid size-11 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted aria-pressed:text-primary">
      <Heart className={`size-5 ${on ? 'fill-current' : ''}`} aria-hidden />
    </button>
  );
}
