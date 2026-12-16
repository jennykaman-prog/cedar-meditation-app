'use client';
import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useI18n } from '@/lib/i18n/client';
import { readJson, writeJson } from '@/lib/client/storage';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Registers the service worker (production only, so development hot-reload is never cached). */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!('serviceWorker' in navigator) || process.env.NODE_ENV !== 'production') return;
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
  }, []);
  return null;
}

const DISMISS_KEY = 'cedar.installDismissed';

export function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
export function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** Android/desktop: native install prompt. iOS: explains "Add to Home Screen". Dismissible, never nags. */
export function InstallBanner({ force = false }: { force?: boolean }) {
  const { t } = useI18n();
  const [evt, setEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    if (isStandalone()) return;
    const dismissed = readJson<number>(DISMISS_KEY, 0);
    const recentlyDismissed = Date.now() - dismissed < 14 * 86400_000;
    setIos(isIos());
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvt(e as BeforeInstallPromptEvent);
      if (!recentlyDismissed || force) setHidden(false);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    if (isIos() && (!recentlyDismissed || force)) setHidden(false);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, [force]);

  if (hidden || (!evt && !ios)) return null;
  const dismiss = () => {
    writeJson(DISMISS_KEY, Date.now());
    setHidden(true);
  };
  return (
    <div className="mx-auto mb-4 flex max-w-3xl items-start gap-3 rounded-2xl border bg-accent/60 p-4 text-sm" role="region" aria-label={t('pwa.installTitle')}>
      <Download className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
      <div className="flex-1">
        <p className="font-medium">{t('pwa.installTitle')}</p>
        {ios ? (
          <p className="mt-1 text-muted-foreground"><Share className="mr-1 inline size-4" aria-hidden />{t('pwa.ios')}</p>
        ) : (
          <button
            type="button"
            onClick={async () => {
              await evt?.prompt();
              setEvt(null);
              setHidden(true);
            }}
            className="mt-2 rounded-full bg-primary px-4 py-2 text-primary-foreground"
          >
            {t('pwa.install')}
          </button>
        )}
      </div>
      <button type="button" onClick={dismiss} aria-label={t('common.close')} className="grid size-9 place-items-center rounded-full hover:bg-muted"><X className="size-4" aria-hidden /></button>
    </div>
  );
}
