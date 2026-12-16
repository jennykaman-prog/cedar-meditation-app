import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getContent } from '@/lib/content';
import { getLang } from '@/lib/i18n/server';
import { Reader } from '@/components/meditation/reader';
import { publicEnv } from '@/lib/config/env';
import { meditationUrl } from '@/lib/content/body';

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const m = await getContent().getMeditation(decodeURIComponent(slug));
  if (!m) return { title: 'Not found' };
  const url = meditationUrl(publicEnv.appUrl, m.slug);
  const description = [m.author, m.scriptureReferences.join('、'), m.excerpt].filter(Boolean).join(' · ').slice(0, 200);
  return {
    title: m.title,
    description,
    alternates: { canonical: url },
    openGraph: { type: 'article', title: m.title, description, url, siteName: publicEnv.appName, images: [{ url: '/icons/og', width: 1200, height: 630 }], publishedTime: m.originalPublishedAt ?? undefined },
    twitter: { card: 'summary_large_image', title: m.title, description, images: ['/icons/og'] },
  };
}

export default async function MeditationPage({ params }: Params) {
  const { slug } = await params;
  const repo = getContent();
  const lang = await getLang();
  const m = await repo.getMeditation(decodeURIComponent(slug), lang === 'en' ? 'en' : undefined);
  if (!m) notFound();
  const [related, links, settings] = await Promise.all([repo.getRelated(m.slug, 3), repo.listDonationLinks(), repo.getSettings()]);
  return <Reader m={m} related={related} donationLinks={links} settings={settings} />;
}
