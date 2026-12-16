'use client';
import { useState } from 'react';
import { Check, Copy, Mail, MessageCircle, Share2 } from 'lucide-react';
import { useI18n } from '@/lib/i18n/client';
import { track } from '@/lib/client/analytics';
import { publicEnv } from '@/lib/config/env';
import { meditationUrl } from '@/lib/content/body';

/** Share via the Web Share API when available; otherwise copy link / WhatsApp / email. URLs use the configured app domain. */
export function ShareMenu({ id, slug, title, language }: { id: string; slug: string; title: string; language?: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const url = meditationUrl(publicEnv.appUrl, slug);
  const text = `${title} · ${publicEnv.appName}`;
  const log = (channel: string) => track('share', { meditationId: id, language, properties: { channel } });

  const share = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title, text, url });
        log('native');
        return;
      } catch (e) {
        if ((e as DOMException).name === 'AbortError') return;
      }
    }
    setOpen((o) => !o);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      /* clipboard unavailable */
    }
    setCopied(true);
    log('copy');
    setTimeout(() => setCopied(false), 2000);
  };
  const item = 'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm hover:bg-muted';
  return (
    <div className="relative">
      <button type="button" onClick={share} aria-expanded={open} className="flex h-11 items-center gap-2 rounded-full border px-4 text-sm hover:bg-muted">
        <Share2 className="size-4" aria-hidden />
        {t('common.share')}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-20 mt-2 w-56 rounded-2xl border bg-popover p-2 shadow-lg">
          <button role="menuitem" type="button" onClick={copy} className={item}>
            {copied ? <Check className="size-4 text-primary" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            <span aria-live="polite">{copied ? t('common.copied') : t('common.copy')}</span>
          </button>
          <a role="menuitem" className={item} href={`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`} target="_blank" rel="noopener noreferrer" onClick={() => log('whatsapp')}>
            <MessageCircle className="size-4" aria-hidden /> WhatsApp
          </a>
          <a role="menuitem" className={item} href={`mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${text}\n${url}`)}`} onClick={() => log('email')}>
            <Mail className="size-4" aria-hidden /> Email
          </a>
        </div>
      )}
    </div>
  );
}
