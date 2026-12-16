'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useI18n } from '@/lib/i18n/client';
import { getBrowserClient } from '@/lib/supabase/browser';
import { publicEnv } from '@/lib/config/env';

type Mode = 'login' | 'register' | 'forgot' | 'reset';

/** Email + password auth via Supabase Auth. Redirect URLs are built from the configured app domain. */
export function AuthForm({ mode }: { mode: Mode }) {
  const { t } = useI18n();
  const router = useRouter();
  const supabase = getBrowserClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!supabase) {
    return <p className="rounded-2xl border border-dashed p-6 text-center text-muted-foreground" role="status">{t('auth.unavailable')}</p>;
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.replace(new URLSearchParams(window.location.search).get('next')?.startsWith('/') ? new URLSearchParams(window.location.search).get('next')! : '/');
        router.refresh();
      } else if (mode === 'register') {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${publicEnv.appUrl}/auth/callback` } });
        if (error) throw error;
        if (data.session) {
          router.replace('/');
          router.refresh();
        } else setNotice(t('auth.checkEmail'));
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${publicEnv.appUrl}/auth/callback?next=/reset-password` });
        if (error) throw error;
        setNotice(t('auth.resetSent')); // same message whether or not the address exists
      } else {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setNotice(t('account.saved'));
        setTimeout(() => router.replace('/account'), 800);
      }
    } catch (err) {
      setError((err as Error).message || t('error.generic'));
    } finally {
      setBusy(false);
    }
  };

  const input = 'mt-1 h-12 w-full rounded-xl border bg-card px-4';
  return (
    <form onSubmit={submit} className="space-y-4" noValidate={false}>
      {mode !== 'reset' && (
        <label className="block text-sm">{t('common.email')}
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
        </label>
      )}
      {mode !== 'forgot' && (
        <label className="block text-sm">{mode === 'reset' ? t('auth.newPassword') : t('common.password')}
          <input type="password" required minLength={8} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} className={input} />
        </label>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="text-sm text-primary">{notice}</p>}
      <button type="submit" disabled={busy} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground disabled:opacity-60">
        {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {mode === 'login' ? t('auth.signIn') : mode === 'register' ? t('auth.signUp') : mode === 'forgot' ? t('auth.reset') : t('common.update')}
      </button>
      <div className="flex flex-wrap justify-between gap-2 text-sm text-muted-foreground">
        {mode === 'login' && (<><Link href="/forgot-password" className="inline-flex min-h-11 items-center underline underline-offset-4">{t('auth.forgot')}</Link><Link href="/register" className="inline-flex min-h-11 items-center underline underline-offset-4">{t('auth.noAccount')} {t('auth.signUp')}</Link></>)}
        {mode === 'register' && <Link href="/login" className="inline-flex min-h-11 items-center underline underline-offset-4">{t('auth.haveAccount')} {t('auth.signIn')}</Link>}
        {mode === 'forgot' && <Link href="/login" className="inline-flex min-h-11 items-center underline underline-offset-4">{t('auth.signIn')}</Link>}
      </div>
    </form>
  );
}
