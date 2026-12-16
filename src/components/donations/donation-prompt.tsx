'use client';
import { useEffect, useState } from 'react';
import { ExternalLink, Heart } from 'lucide-react';
import { useI18n } from '@/lib/i18n/client';
import { readJson, writeJson } from '@/lib/client/storage';
import { track } from '@/lib/client/analytics';
import { pickLabel, type DonationLink } from '@/lib/content/types';
import { EMPTY_PROMPT_STATE, recordDismissed, recordShown, shouldShowPrompt, type PromptConfig, type PromptState } from '@/lib/donations/prompt';

const KEY = 'cedar.donationPrompt';

/** Plain external link(s) to CEDAR's own donation pages. A click is NOT a donation; it is only counted as a click. */
export function DonateButtons({ links, placement, className = '' }: { links: DonationLink[]; placement: string; className?: string }) {
  const { t, lang } = useI18n();
  if (!links.length) return null;
  return (
    <div className={`flex flex-wrap gap-3 ${className}`}>
      {links.map((l, i) => (
        <a
          key={l.id}
          href={l.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track('donation_click', { properties: { link: l.key, placement } })}
          className={`inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-medium ${i === 0 ? 'bg-primary text-primary-foreground' : 'border bg-card hover:bg-muted'}`}
        >
          <Heart className="size-4" aria-hidden />
          {pickLabel(l.label, lang) || t('donate.cta')}
          <ExternalLink className="size-3.5 opacity-70" aria-hidden />
          <span className="visually-hidden">({t('donate.note')})</span>
        </a>
      ))}
    </div>
  );
}

/** Shown only AFTER a completed passage, capped by frequency, dismissible. Never uses feelings/mood. */
export function DonationPrompt({ links, config, completedNow }: { links: DonationLink[]; config: PromptConfig; completedNow: boolean }) {
  const { t } = useI18n();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!completedNow || !links.length) return;
    const st = readJson<PromptState>(KEY, EMPTY_PROMPT_STATE);
    const next = { ...st, completions: st.completions + 1 };
    if (shouldShowPrompt(config, next)) {
      const shown = recordShown(next);
      writeJson(KEY, shown);
      setShow(true);
      track('donation_prompt_shown', { properties: { placement: 'after_completion' } });
    } else {
      writeJson(KEY, next);
    }
  }, [completedNow, links.length, config]);

  if (!show) return null;
  const dismiss = () => {
    writeJson(KEY, recordDismissed(readJson<PromptState>(KEY, EMPTY_PROMPT_STATE)));
    track('donation_prompt_dismissed');
    setShow(false);
  };
  return (
    <aside aria-labelledby="donate-prompt-h" className="mt-10 rounded-3xl border bg-accent/50 p-6">
      <h2 id="donate-prompt-h" className="text-lg font-semibold">{t('donate.promptTitle')}</h2>
      <p className="mt-2 text-sm leading-7 text-muted-foreground">{t('donate.promptText')}</p>
      <DonateButtons links={links} placement="after_completion" className="mt-4" />
      <button type="button" onClick={dismiss} className="mt-4 text-sm text-muted-foreground underline underline-offset-4">{t('donate.dismiss')}</button>
    </aside>
  );
}
