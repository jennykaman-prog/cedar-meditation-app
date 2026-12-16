'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpen, ExternalLink, Headphones, Minus, Plus, Play } from 'lucide-react';
import { useI18n } from '@/lib/i18n/client';
import { useLibrary } from '@/lib/client/library';
import { FONT_SIZES, usePrefs } from '@/lib/client/prefs';
import { track } from '@/lib/client/analytics';
import { pickLabel, type DonationLink, type MeditationCard, type MeditationDetail, type PublicSettings } from '@/lib/content/types';
import { parseBody, passageLines } from '@/lib/content/body';
import { usePlayer, formatTime } from '@/components/audio/audio-provider';
import { PlayerControls } from '@/components/audio/player-controls';
import { DonationPrompt } from '@/components/donations/donation-prompt';
import { FavoriteButton } from './favorite-button';
import { ShareMenu } from './share-menu';
import { MeditationCardView } from './meditation-card';

interface Props {
  m: MeditationDetail;
  related: MeditationCard[];
  donationLinks: DonationLink[];
  settings: PublicSettings;
}

export function Reader({ m, related, donationLinks, settings }: Props) {
  const { t, lang } = useI18n();
  const player = usePlayer();
  const { recordProgress, progress, ready } = useLibrary();
  const [prefs, updatePrefs] = usePrefs();
  const [mode, setMode] = useState<'read' | 'listen'>('read');
  const [frac, setFrac] = useState(0);
  const [done, setDone] = useState(false);
  const [resumeFrac, setResumeFrac] = useState<number | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const maxFrac = useRef(0);
  const engaged = useRef(0);
  const engagedTotal = useRef(0);
  const lastInteract = useRef(Date.now());
  const lastSave = useRef(0);
  const completed = useRef(false);
  const estSeconds = m.minutes * 60;
  const blocks = useMemo(() => parseBody(m.body), [m.body]);

  // ---- audio selection: tracks for this language; optional pre-mixed "with music" variant ----
  const tracks = m.audio.filter((a) => a.language.split('-')[0] === m.language.split('-')[0] || a.language === m.language);
  const hasMusicVariant = tracks.some((a) => a.hasBackgroundMusic) && tracks.some((a) => !a.hasBackgroundMusic);
  const chosen = tracks.find((a) => a.hasBackgroundMusic === (hasMusicVariant ? prefs.music : false)) ?? tracks[0];
  const isThisPlaying = player.track?.meditationId === m.id;
  const saved = progress[m.id];

  const flushEngaged = useCallback(() => {
    if (engaged.current >= 1) track('engaged_read', { meditationId: m.id, language: m.language, mode: 'read', durationSeconds: engaged.current });
    engaged.current = 0;
  }, [m.id, m.language]);

  // ---- view + history ----
  useEffect(() => {
    track('view', { meditationId: m.id, language: m.language, mode: 'read' });
    recordProgress({ id: m.id, slug: m.slug, language: m.language });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.id]);

  // ---- offer resume once the library has loaded ----
  useEffect(() => {
    if (ready && saved && saved.read > 0.05 && saved.read < 0.95) setResumeFrac(saved.read);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const maybeComplete = useCallback(() => {
    if (completed.current) return;
    if (maxFrac.current >= 0.92 && engagedTotal.current >= Math.max(15, estSeconds * 0.25)) {
      completed.current = true;
      flushEngaged();
      track('read_complete', { meditationId: m.id, language: m.language, mode: 'read' });
      recordProgress({ id: m.id, slug: m.slug, language: m.language, mode: 'read', readDone: true, read: 1 });
      setDone(true);
    }
  }, [estSeconds, flushEngaged, m.id, m.language, m.slug, recordProgress]);

  // ---- scroll progress + engagement (active, visible time only; not an open tab) ----
  useEffect(() => {
    const el = bodyRef.current;
    const touch = () => (lastInteract.current = Date.now());
    const onScroll = () => {
      touch();
      if (!el) return;
      const r = el.getBoundingClientRect();
      const f = Math.min(1, Math.max(0, (window.innerHeight - r.top) / Math.max(r.height, 1)));
      setFrac(f);
      if (f > maxFrac.current) {
        maxFrac.current = f;
        const now = Date.now();
        if (now - lastSave.current > 3000) {
          lastSave.current = now;
          recordProgress({ id: m.id, slug: m.slug, language: m.language, mode: 'read', read: f });
        }
      }
      maybeComplete();
    };
    const tick = setInterval(() => {
      const active = document.visibilityState === 'visible' && Date.now() - lastInteract.current < 30_000;
      const listeningHere = player.playing && player.track?.meditationId === m.id;
      if (active && !listeningHere) {
        engaged.current += 5;
        engagedTotal.current += 5;
      }
      if (engaged.current >= 30) flushEngaged();
      maybeComplete();
    }, 5000);
    const hide = () => document.visibilityState === 'hidden' && flushEngaged();
    window.addEventListener('scroll', onScroll, { passive: true });
    for (const ev of ['pointerdown', 'keydown', 'touchstart', 'wheel']) window.addEventListener(ev, touch, { passive: true });
    document.addEventListener('visibilitychange', hide);
    return () => {
      clearInterval(tick);
      window.removeEventListener('scroll', onScroll);
      for (const ev of ['pointerdown', 'keydown', 'touchstart', 'wheel']) window.removeEventListener(ev, touch);
      document.removeEventListener('visibilitychange', hide);
      flushEngaged();
    };
  }, [flushEngaged, maybeComplete, m.id, m.language, m.slug, player.playing, player.track?.meditationId, recordProgress]);

  const resume = () => {
    const el = bodyRef.current;
    if (!el || resumeFrac == null) return;
    const top = el.getBoundingClientRect().top + window.scrollY + el.offsetHeight * resumeFrac - window.innerHeight * 0.4;
    window.scrollTo({ top, behavior: 'smooth' });
    setResumeFrac(null);
  };

  const startAudio = () => {
    if (!chosen) return;
    const startAt = saved && saved.pos > 5 && !saved.listenDone ? saved.pos : 0;
    player.load({ meditationId: m.id, slug: m.slug, title: m.title, author: m.author, url: chosen.url, language: m.language, mimeType: chosen.mimeType }, { autoplay: true, startAt });
  };
  const resumePos = saved && saved.pos > 5 && !saved.listenDone ? saved.pos : 0;

  const fontIdx = Math.min(Math.max(prefs.fontScale, 0), FONT_SIZES.length - 1);
  const pill = 'flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm transition-colors';

  return (
    <>
      <div className="fixed inset-x-0 top-14 z-10 h-0.5 bg-transparent" aria-hidden>
        <div className="h-full bg-primary/70" style={{ width: `${Math.round(frac * 100)}%` }} />
      </div>

      <article className="mx-auto max-w-2xl px-5 pb-16 pt-6" lang={m.language} data-testid="reader">
        <Link href="/explore" className="-ml-2 inline-flex h-11 items-center gap-1 rounded-full px-2 text-sm text-muted-foreground hover:bg-muted">
          <ArrowLeft className="size-4" aria-hidden /> {t('common.back')}
        </Link>

        <header className="mt-2">
          <div className="flex flex-wrap gap-1.5">
            {m.categories.map((c) => (
              <Link key={c.slug} href={`/explore?category=${c.slug}`} className="rounded-full bg-secondary px-3 py-1 text-xs text-secondary-foreground hover:bg-accent">{pickLabel(c.name, lang)}</Link>
            ))}
          </div>
          <h1 className="mt-4 text-3xl font-semibold leading-snug tracking-wide sm:text-4xl" data-testid="reader-title">{m.title}</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            {m.author && <span>{t('common.by')}{m.author} · </span>}
            {m.minutes} {t('common.min')}
            {m.originalPublishedAt && <span> · {m.originalPublishedAt}</span>}
          </p>
          {m.scriptureReferences.length > 0 && <p className="mt-2 text-sm font-medium text-primary">{m.scriptureReferences.join('、')}</p>}
          {!m.isOriginalLanguage && <p className="mt-2 text-xs text-muted-foreground">{t('reader.translationNote', { lang: t(`lang.${m.language}` as 'lang.en') })}</p>}
        </header>

        {/* ---- controls ---- */}
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label={`${t('common.read')} / ${t('common.listen')}`} className="flex rounded-full bg-muted p-1">
            <button role="tab" aria-selected={mode === 'read'} onClick={() => setMode('read')} className={`${pill} ${mode === 'read' ? 'bg-card shadow-sm' : 'text-muted-foreground'}`}><BookOpen className="size-4" aria-hidden />{t('common.read')}</button>
            <button role="tab" aria-selected={mode === 'listen'} onClick={() => setMode('listen')} className={`${pill} ${mode === 'listen' ? 'bg-card shadow-sm' : 'text-muted-foreground'}`}><Headphones className="size-4" aria-hidden />{t('common.listen')}</button>
          </div>
          <div className="ml-auto flex items-center gap-1" role="group" aria-label={t('reader.theme')}>
            <button type="button" onClick={() => updatePrefs({ fontScale: Math.max(0, fontIdx - 1) })} disabled={fontIdx === 0} aria-label={t('reader.fontSmaller')} className="grid size-11 place-items-center rounded-full hover:bg-muted disabled:opacity-40"><Minus className="size-4" aria-hidden /></button>
            <span aria-hidden className="w-6 text-center font-heading text-lg">文</span>
            <button type="button" onClick={() => updatePrefs({ fontScale: Math.min(FONT_SIZES.length - 1, fontIdx + 1) })} disabled={fontIdx === FONT_SIZES.length - 1} aria-label={t('reader.fontLarger')} className="grid size-11 place-items-center rounded-full hover:bg-muted disabled:opacity-40"><Plus className="size-4" aria-hidden /></button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <FavoriteButton id={m.id} language={m.language} variant="pill" />
          <ShareMenu id={m.id} slug={m.slug} title={m.title} language={m.language} />
        </div>

        {resumeFrac != null && mode === 'read' && (
          <button type="button" onClick={resume} className="mt-4 rounded-full bg-accent px-4 py-2 text-sm text-accent-foreground">
            {t('reader.resume', { t: `${Math.round(resumeFrac * 100)}%` })}
          </button>
        )}

        {/* ---- listen panel ---- */}
        {mode === 'listen' && (
          <section aria-label={t('common.listen')} className="mt-6 rounded-3xl border bg-card p-6" data-testid="listen-panel">
            {chosen ? (
              <>
                {hasMusicVariant && (
                  <label className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
                    <input type="checkbox" checked={prefs.music} onChange={(e) => updatePrefs({ music: e.target.checked })} className="size-4 accent-[var(--primary)]" />
                    {t('reader.withMusic')}
                  </label>
                )}
                {isThisPlaying && player.track?.url === chosen.url ? (
                  <PlayerControls />
                ) : (
                  <div className="text-center">
                    <button type="button" onClick={startAudio} className="mx-auto grid size-16 place-items-center rounded-full bg-primary text-primary-foreground shadow-md" aria-label={t('player.play')}>
                      <Play className="size-7 translate-x-0.5" aria-hidden />
                    </button>
                    <p className="mt-3 text-sm text-muted-foreground">
                      {resumePos > 0 ? t('reader.resume', { t: formatTime(resumePos) }) : chosen.durationSeconds ? formatTime(chosen.durationSeconds) : ''}
                    </p>
                  </div>
                )}
                {chosen.narratorCredit && <p className="mt-4 text-center text-xs text-muted-foreground">{chosen.narratorCredit}</p>}
              </>
            ) : (
              <div className="text-center" data-testid="audio-soon">
                <Headphones className="mx-auto size-8 text-muted-foreground" aria-hidden />
                <p className="mt-3 font-medium">{t('reader.audioSoon')}</p>
                <p className="mt-1 text-sm leading-7 text-muted-foreground">{t('reader.audioSoonText')}</p>
                <button type="button" onClick={() => setMode('read')} className="mt-4 h-11 rounded-full border px-5 text-sm hover:bg-muted">{t('common.read')}</button>
              </div>
            )}
          </section>
        )}

        {/* ---- the text itself ---- */}
        <div className="mt-8" ref={bodyRef}>
          {m.scriptureReferences.length > 0 && (
            <section aria-labelledby="scr-h" className="mb-8 rounded-2xl bg-secondary/50 p-5">
              <h2 id="scr-h" className="reader !mt-0 !mb-2 !text-sm">{t('reader.passage')}</h2>
              <p className="mb-2 text-sm font-medium">{m.scriptureReferences.join('、')}</p>
              {m.scripturePassage && (
                <div className="reader scripture-block" data-testid="scripture">
                  {passageLines(m.scripturePassage).map((l, i) => <p key={i}>{l}</p>)}
                </div>
              )}
            </section>
          )}

          <div className="reader" data-testid="reader-body">
            {blocks.map((b, i) => (b.type === 'heading' ? <h2 key={i}>{b.text}</h2> : <p key={i}>{b.text}</p>))}
          </div>

          {m.reflectionQuestions.length > 0 && (
            <section aria-labelledby="q-h" className="mt-10 rounded-2xl border-l-4 border-primary/40 bg-card p-5">
              <h2 id="q-h" className="reader !mt-0 !mb-3">{t('reader.questions')}</h2>
              <ol className="reader list-decimal space-y-3 ps-6">
                {m.reflectionQuestions.map((q, i) => <li key={i}>{q}</li>)}
              </ol>
            </section>
          )}

          {m.practice && (
            <section aria-labelledby="p-h" className="mt-6 rounded-2xl bg-accent/50 p-5">
              <h2 id="p-h" className="reader !mt-0 !mb-3">{t('reader.practice')}</h2>
              <div className="reader">{m.practice.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>
            </section>
          )}

          {m.closingReflection && <p className="reader mt-8 text-center italic text-muted-foreground">{m.closingReflection}</p>}
        </div>

        {done && <p role="status" className="mt-8 text-center text-sm text-muted-foreground" data-testid="finished">{t('reader.finished')} · {t('reader.closing')}</p>}

        <DonationPrompt links={donationLinks} config={settings.donationPrompt} completedNow={done} />

        {/* ---- credits ---- */}
        <footer className="mt-12 space-y-4 border-t pt-6 text-sm text-muted-foreground">
          {m.author && (
            <div>
              <p className="font-medium text-foreground">{m.author}</p>
              {m.authorBio && <p className="mt-1 leading-7">{m.authorBio}</p>}
            </div>
          )}
          <div>
            <p className="font-medium text-foreground">{t('reader.attribution')}</p>
            <p className="mt-1 leading-7">{pickLabel(settings.attributionNotice, lang)}{m.attribution && !m.attribution.includes(m.sourceUrl ?? '§') ? ` · ${m.attribution}` : ''}</p>
            {m.sourceUrl && (
              <a href={m.sourceUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-1 text-primary underline underline-offset-4">
                {t('reader.source')} <ExternalLink className="size-3.5" aria-hidden />
              </a>
            )}
          </div>
        </footer>

        {related.length > 0 && (
          <section className="mt-12" aria-labelledby="rel-h">
            <h2 id="rel-h" className="mb-4 text-xl font-semibold">{t('reader.related')}</h2>
            <div className="grid gap-4">
              {related.map((c) => <MeditationCardView key={c.id} card={c} lang={lang} minLabel={t('common.min')} audioLabel={t('common.audio')} />)}
            </div>
          </section>
        )}
      </article>
    </>
  );
}
