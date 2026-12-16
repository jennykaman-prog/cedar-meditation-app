'use client';
import { Loader2, Pause, Play, RotateCcw, RotateCw } from 'lucide-react';
import { useI18n } from '@/lib/i18n/client';
import { formatTime, usePlayer } from './audio-provider';

export const RATES = [0.75, 1, 1.25, 1.5, 2];

/** Full-size, accessible player controls (used inside the reader). */
export function PlayerControls({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  const p = usePlayer();
  const max = p.duration || 0;
  return (
    <div className="w-full" role="group" aria-label={t('common.audio')}>
      <div className="flex items-center gap-3">
        <span className="w-10 text-xs tabular-nums text-muted-foreground" aria-hidden>{formatTime(p.position)}</span>
        <input
          type="range"
          min={0}
          max={max || 1}
          step={1}
          value={Math.min(p.position, max || 1)}
          onChange={(e) => p.seek(Number(e.target.value))}
          aria-label={t('player.seek')}
          aria-valuetext={`${formatTime(p.position)} / ${formatTime(max)}`}
          disabled={!max}
          className="h-2 flex-1 cursor-pointer accent-[var(--primary)] disabled:opacity-50"
        />
        <span className="w-10 text-right text-xs tabular-nums text-muted-foreground" aria-hidden>{formatTime(max)}</span>
      </div>
      <div className={`mt-3 flex items-center justify-center ${compact ? 'gap-2' : 'gap-5'}`}>
        <button type="button" onClick={() => p.skip(-15)} aria-label={t('player.back15')} className="relative grid size-12 place-items-center rounded-full text-foreground hover:bg-muted">
          <RotateCcw className="size-6" aria-hidden />
          <span className="absolute text-[9px] font-semibold" aria-hidden>15</span>
        </button>
        <button type="button" onClick={p.toggle} aria-label={p.playing ? t('player.pause') : t('player.play')} className="grid size-16 place-items-center rounded-full bg-primary text-primary-foreground shadow-md transition active:scale-95">
          {p.buffering && p.playing ? <Loader2 className="size-7 animate-spin" aria-hidden /> : p.playing ? <Pause className="size-7" aria-hidden /> : <Play className="size-7 translate-x-0.5" aria-hidden />}
        </button>
        <button type="button" onClick={() => p.skip(15)} aria-label={t('player.fwd15')} className="relative grid size-12 place-items-center rounded-full text-foreground hover:bg-muted">
          <RotateCw className="size-6" aria-hidden />
          <span className="absolute text-[9px] font-semibold" aria-hidden>15</span>
        </button>
        <label className="ml-1 flex items-center">
          <span className="visually-hidden">{t('player.speed')}</span>
          <select
            value={p.rate}
            onChange={(e) => p.setRate(Number(e.target.value))}
            className="h-10 rounded-lg border bg-card px-2 text-sm"
          >
            {RATES.map((r) => (
              <option key={r} value={r}>{r}×</option>
            ))}
          </select>
        </label>
      </div>
      {p.error && <p role="alert" className="mt-3 text-center text-sm text-destructive">{t('error.generic')}</p>}
    </div>
  );
}
