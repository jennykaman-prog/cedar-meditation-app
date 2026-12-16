'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Pause, Play, RotateCcw, RotateCw, X } from 'lucide-react';
import { useI18n } from '@/lib/i18n/client';
import { usePlayer } from './audio-provider';

/** Persistent mini-player shown above the bottom navigation while audio is loaded. */
export function MiniPlayer() {
  const { t } = useI18n();
  const p = usePlayer();
  const path = usePathname();
  if (!p.track || path === `/m/${p.track.slug}`) return null;
  const pct = p.duration ? Math.min(100, (p.position / p.duration) * 100) : 0;
  return (
    <div className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom,0px))] z-30 px-3 md:bottom-4 md:left-auto md:right-4 md:w-96" role="region" aria-label={t('common.audio')}>
      <div className="overflow-hidden rounded-2xl border bg-card/95 shadow-lg backdrop-blur">
        <div className="h-1 bg-muted" aria-hidden>
          <div className="h-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
        </div>
        <div className="flex items-center gap-1 p-2">
          <Link href={`/m/${p.track.slug}`} className="min-w-0 flex-1 rounded-lg px-2 py-1" aria-label={`${t('player.open')}: ${p.track.title}`}>
            <p className="truncate text-sm font-medium">{p.track.title}</p>
            {p.track.author && <p className="truncate text-xs text-muted-foreground">{p.track.author}</p>}
          </Link>
          <button type="button" onClick={() => p.skip(-15)} aria-label={t('player.back15')} className="grid size-11 place-items-center rounded-full hover:bg-muted"><RotateCcw className="size-5" aria-hidden /></button>
          <button type="button" onClick={p.toggle} aria-label={p.playing ? t('player.pause') : t('player.play')} className="grid size-11 place-items-center rounded-full bg-primary text-primary-foreground">
            {p.playing ? <Pause className="size-5" aria-hidden /> : <Play className="size-5 translate-x-px" aria-hidden />}
          </button>
          <button type="button" onClick={() => p.skip(15)} aria-label={t('player.fwd15')} className="grid size-11 place-items-center rounded-full hover:bg-muted"><RotateCw className="size-5" aria-hidden /></button>
          <button type="button" onClick={p.stop} aria-label={t('player.close')} className="grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-muted"><X className="size-5" aria-hidden /></button>
        </div>
      </div>
    </div>
  );
}
