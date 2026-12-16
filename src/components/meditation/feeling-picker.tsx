'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { useI18n } from '@/lib/i18n/client';
import { useLibrary } from '@/lib/client/library';
import { getBrowserClient } from '@/lib/supabase/browser';
import { pickLabel, type Feeling, type MeditationCard } from '@/lib/content/types';
import { MeditationCardView } from './meditation-card';

/**
 * "How are you feeling today?" Selections are sent in a POST body (never in the URL), are not stored,
 * and are not logged to analytics. Only if a signed-in user ticks the box are they saved to their own profile.
 */
export function FeelingPicker({ feelings, language }: { feelings: Feeling[]; language?: string }) {
  const { t, lang } = useI18n();
  const { signedIn, profileId } = useLibrary();
  const [picked, setPicked] = useState<string[]>([]);
  const [results, setResults] = useState<MeditationCard[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [remember, setRemember] = useState(false);

  const toggle = (k: string) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));
  const submit = async () => {
    if (!picked.length) return;
    setBusy(true);
    try {
      const res = await fetch('/api/recommend', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ feelings: picked, language }) });
      const json = (await res.json()) as { cards: MeditationCard[] };
      setResults(json.cards ?? []);
      if (remember && signedIn && profileId) await getBrowserClient()?.from('user_profiles').update({ saved_feeling_keys: picked }).eq('id', profileId);
    } catch {
      setResults([]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <fieldset>
        <legend className="visually-hidden">{t('forme.question')}</legend>
        <div className="flex flex-wrap gap-2">
          {feelings.map((f) => {
            const on = picked.includes(f.key);
            return (
              <button key={f.key} type="button" aria-pressed={on} onClick={() => toggle(f.key)} className={`min-h-11 rounded-full border px-4 text-sm transition-colors ${on ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted'}`}>
                {pickLabel(f.label, lang)}
              </button>
            );
          })}
        </div>
      </fieldset>
      {signedIn && (
        <label className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-4 accent-[var(--primary)]" />
          {t('forme.saveChoice')}
        </label>
      )}
      <button type="button" onClick={submit} disabled={!picked.length || busy} className="mt-5 inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-primary-foreground disabled:opacity-50">
        {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {t('forme.show')}
      </button>

      <div aria-live="polite" className="mt-6">
        {results && results.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-3">
            {results.map((c) => (
              <MeditationCardView key={c.id} card={c} lang={lang} minLabel={t('common.min')} audioLabel={t('common.audio')} />
            ))}
          </div>
        )}
        {results && results.length === 0 && (
          <div className="rounded-3xl border border-dashed bg-card p-6 text-center">
            <p className="leading-8 text-muted-foreground">{t('forme.none')}</p>
            <Link href="/explore" className="mt-4 inline-flex h-11 items-center rounded-full border px-5 text-sm hover:bg-muted">{t('forme.browse')}</Link>
          </div>
        )}
        {results && <p className="mt-3 text-xs text-muted-foreground">{t('forme.rules')}</p>}
      </div>
    </div>
  );
}
