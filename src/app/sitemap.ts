import type { MetadataRoute } from 'next';
import { publicEnv } from '@/lib/config/env';
import { getContent } from '@/lib/content';
import { meditationUrl } from '@/lib/content/body';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const slugs = await getContent().listSlugs().catch(() => []);
  const base = publicEnv.appUrl;
  return [
    ...['', '/explore', '/for-me', '/about', '/privacy'].map((p) => ({ url: `${base}${p}` })),
    ...slugs.map((s) => ({ url: meditationUrl(base, s) })),
  ];
}
