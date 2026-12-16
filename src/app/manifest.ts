import type { MetadataRoute } from 'next';
import { publicEnv } from '@/lib/config/env';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: publicEnv.appName,
    short_name: publicEnv.appName.length > 12 ? publicEnv.appName.slice(0, 12) : publicEnv.appName,
    description: '施達基金會（CEDAR Fund）的靈修默想 · Devotional meditations from CEDAR Fund',
    lang: 'zh-Hant',
    dir: 'ltr',
    start_url: '/?source=pwa',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f8f5ec',
    theme_color: publicEnv.themeColor,
    categories: ['lifestyle', 'books', 'education'],
    icons: [
      { src: '/icons/192', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/512', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Explore · 探索', url: '/explore', icons: [{ src: '/icons/192', sizes: '192x192', type: 'image/png' }] },
      { name: 'For Me · 為我', url: '/for-me', icons: [{ src: '/icons/192', sizes: '192x192', type: 'image/png' }] },
      { name: 'Saved · 收藏', url: '/saved', icons: [{ src: '/icons/192', sizes: '192x192', type: 'image/png' }] },
    ],
  };
}
