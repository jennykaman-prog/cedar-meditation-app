'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n/client';
import { useLibrary } from '@/lib/client/library';
import { usePrefs } from '@/lib/client/prefs';
import { getBrowserClient } from '@/lib/supabase/browser';
import { RATES } from '@/components/audio/player-controls';
import { removeKey } from '@/lib/client/storage';

/* eslint-disable @typescript-eslint/no-explicit-any */
export function AccountView({ isEditor }: { isEditor: boolean }) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const lib = useLibrary();
  const [prefs, updatePrefs] = usePrefs();
  const supabase = getBrowserClient();
  const [displayName, setDisplayName] = useState('');
  const [prefLang, setPrefLang] = useState<string>(lang);
  const [saved, setSaved] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase || !lib.profileId) return;
    supabase.from('user_profiles').select('display_name, preferred_language').eq('id', lib.profileId).maybeSingle().then(({ data }: any) => {
      if (data) {
        setDisplayName(data.display_name ?? '');
        setPrefLang(data.preferred_language ?? lang);
      }
    });
  }, [supabase, lib.profileId, lang]);

  if (!lib.accountsAvailable) return <p className="rounded-2xl border border-dashed p-6 text-muted-foreground">{t('auth.unavailable')}</p>;
  if (lib.ready && !lib.signedIn) return <Link href="/login?next=/account" className="inline-flex h-12 items-center rounded-full bg-primary px-6 text-primary-foreground">{t('auth.signIn')}</Link>;

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !lib.profileId) return;
    await supabase.from('user_profiles').update({ display_name: displayName || null, preferred_language: prefLang, audio_settings: { speed: prefs.speed, music: prefs.music } }).eq('id', lib.profileId);
    document.cookie = `cedar_lang=${prefLang === 'en' ? 'en' : 'zh-Hant'}; path=/; max-age=31536000; samesite=lax`;
    setSaved(true);
    router.refresh();
    setTimeout(() => setSaved(false), 2000);
  };

  const exportData = async () => {
    const { data, error } = await supabase!.rpc('export_my_data');
    if (error) return setMsg(error.message);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'my-cedar-moments-data.json';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const deleteAccount = async () => {
    const res = await fetch('/api/account/delete', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ confirm }) });
    const json = await res.json();
    if (!res.ok) return setMsg(json.error ?? t('error.generic'));
    removeKey('cedar.favorites');
    removeKey('cedar.progress');
    setMsg(t('account.deleted'));
    setTimeout(() => (window.location.href = '/'), 1500);
  };

  const card = 'rounded-3xl border bg-card p-6';
  const input = 'mt-1 h-12 w-full rounded-xl border bg-background px-4';
  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">{lib.email}</p>
      {isEditor && <Link href="/admin" className="inline-flex h-11 items-center rounded-full border px-5 text-sm hover:bg-muted">{t('nav.admin')}</Link>}

      <form onSubmit={saveProfile} className={card}>
        <h2 className="text-lg font-semibold">{t('account.profile')}</h2>
        <label className="mt-4 block text-sm">{t('account.displayName')}<input value={displayName} maxLength={80} onChange={(e) => setDisplayName(e.target.value)} className={input} /></label>
        <label className="mt-4 block text-sm">{t('account.language')}
          <select value={prefLang} onChange={(e) => setPrefLang(e.target.value)} className={input}>
            <option value="zh-Hant">{t('lang.zh-Hant')}</option><option value="en">{t('lang.en')}</option>
          </select>
        </label>
        <label className="mt-4 block text-sm">{t('account.speed')}
          <select value={prefs.speed} onChange={(e) => updatePrefs({ speed: Number(e.target.value) })} className={input}>{RATES.map((r) => <option key={r} value={r}>{r}×</option>)}</select>
        </label>
        <button type="submit" className="mt-5 h-11 rounded-full bg-primary px-6 text-primary-foreground">{saved ? t('account.saved') : t('common.save')}</button>
      </form>

      <section className={card}>
        <h2 className="text-lg font-semibold">{t('account.privacy')}</h2>
        <label className="mt-3 flex items-start gap-3 text-sm">
          <input type="checkbox" checked={prefs.analytics} onChange={(e) => updatePrefs({ analytics: e.target.checked })} className="mt-1 size-4 accent-[var(--primary)]" />
          <span>{t('account.analytics')}<span className="block text-muted-foreground">{t('account.analyticsHelp')}</span></span>
        </label>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/reset-password" className="inline-flex h-11 items-center rounded-full border px-5 text-sm hover:bg-muted">{t('account.password')}</Link>
          <button type="button" onClick={exportData} className="h-11 rounded-full border px-5 text-sm hover:bg-muted">{t('account.export')}</button>
          <button type="button" onClick={lib.signOut} className="h-11 rounded-full border px-5 text-sm hover:bg-muted">{t('auth.signOut')}</button>
        </div>
      </section>

      <section className={`${card} border-destructive/30`}>
        <h2 className="text-lg font-semibold text-destructive">{t('account.deleteTitle')}</h2>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">{t('account.deleteText')}</p>
        <label className="mt-3 block text-sm">{t('account.deleteConfirm')}<input value={confirm} onChange={(e) => setConfirm(e.target.value)} className={input} /></label>
        <button type="button" disabled={confirm !== 'DELETE'} onClick={deleteAccount} className="mt-4 h-11 rounded-full bg-destructive px-6 text-white disabled:opacity-40">{t('common.delete')}</button>
      </section>
      {msg && <p role="status" className="text-sm text-primary">{msg}</p>}
    </div>
  );
}
