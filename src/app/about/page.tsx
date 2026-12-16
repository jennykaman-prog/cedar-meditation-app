import type { Metadata } from 'next';
import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { getContent, pickLabel } from '@/lib/content';
import { getT } from '@/lib/i18n/server';
import { DonateButtons } from '@/components/donations/donation-prompt';
import { InstallBanner } from '@/components/shell/pwa';

export const metadata: Metadata = { title: 'About CEDAR' };

export default async function AboutPage() {
  const { t, lang } = await getT();
  const repo = getContent();
  const [settings, links, stories] = await Promise.all([repo.getSettings(), repo.listDonationLinks(), repo.listImpactStories()]);
  return (
    <div className="mx-auto max-w-3xl px-4 pt-8">
      <h1 className="text-3xl font-semibold tracking-wide">{t('about.title')}</h1>
      <p className="mt-4 text-lg leading-9">{pickLabel(settings.orgMission, lang)}</p>
      <a href={settings.orgWebsite} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex min-h-11 items-center gap-1 text-primary underline underline-offset-4">
        {t('about.visit')} <ExternalLink className="size-4" aria-hidden />
      </a>
      <p className="mt-4 text-sm leading-7 text-muted-foreground">{t('about.attribution')}</p>

      <section aria-labelledby="support-h" className="mt-10 rounded-3xl bg-accent/50 p-6 sm:p-8">
        <h2 id="support-h" className="text-xl font-semibold">{t('about.support')}</h2>
        <p className="mt-2 leading-8 text-muted-foreground">{t('about.supportText')}</p>
        <DonateButtons links={links} placement="about" className="mt-5" />
        <p className="mt-3 text-xs text-muted-foreground">{t('donate.note')}</p>
      </section>

      <section aria-labelledby="impact-h" className="mt-10">
        <h2 id="impact-h" className="text-xl font-semibold">{t('about.impact')}</h2>
        {stories.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed p-5 text-sm text-muted-foreground">{t('about.impactEmpty')}</p>
        ) : (
          <div className="mt-4 grid gap-5">
            {stories.map((s) => (
              <article key={s.id} className="rounded-3xl border bg-card p-6" lang={s.language}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {s.imageUrl && <img src={s.imageUrl} alt="" className="mb-4 max-h-64 w-full rounded-2xl object-cover" loading="lazy" />}
                <h3 className="font-heading text-xl font-semibold">{s.title}</h3>
                {s.summary && <p className="mt-2 text-muted-foreground">{s.summary}</p>}
                <div className="reader mt-3 text-base">{s.body.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>
                <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
                  {s.sourceUrl && <a href={s.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-primary underline underline-offset-4">CEDAR <ExternalLink className="size-3.5" aria-hidden /></a>}
                  {s.donationLink && <DonateButtons links={[s.donationLink]} placement="impact_story" />}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="install-h" className="mt-10">
        <h2 id="install-h" className="mb-3 text-xl font-semibold">{t('about.install')}</h2>
        <InstallBanner force />
        <ul className="space-y-1 text-sm text-muted-foreground"><li>{t('pwa.ios')}</li><li>{t('pwa.android')}</li></ul>
      </section>

      <p className="mt-10"><Link href="/privacy" className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-4">{t('about.privacy')}</Link></p>
    </div>
  );
}
