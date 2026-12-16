import type { MetadataRoute } from 'next';
import { publicEnv } from '@/lib/config/env';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/account', '/api/', '/login', '/register', '/auth/'] }],
    sitemap: `${publicEnv.appUrl}/sitemap.xml`,
  };
}
