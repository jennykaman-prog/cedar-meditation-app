import type { Metadata, Viewport } from 'next';
import { Noto_Sans_TC, Noto_Serif_TC } from 'next/font/google';
import './globals.css';
import { publicEnv } from '@/lib/config/env';
import { getLang } from '@/lib/i18n/server';
import { I18nProvider } from '@/lib/i18n/client';
import { LibraryProvider } from '@/lib/client/library';
import { PrefsEffects, PREFS_BOOT_SCRIPT } from '@/lib/client/prefs';
import { AudioProvider } from '@/components/audio/audio-provider';
import { MiniPlayer } from '@/components/audio/mini-player';
import { SiteHeader } from '@/components/shell/site-header';
import { BottomNav } from '@/components/shell/bottom-nav';
import { ServiceWorkerRegister } from '@/components/shell/pwa';
import { AppOpenTracker } from '@/components/shell/app-open';

const sans = Noto_Sans_TC({ variable: '--font-sans-tc', weight: ['400', '500', '700'], display: 'swap', preload: false });
const serif = Noto_Serif_TC({ variable: '--font-serif-tc', weight: ['400', '600'], display: 'swap', preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.appUrl),
  title: { default: publicEnv.appName, template: `%s · ${publicEnv.appName}` },
  description: '施達基金會（CEDAR Fund）的靈修默想 · Devotional meditations from CEDAR Fund',
  applicationName: publicEnv.appName,
  appleWebApp: { capable: true, title: publicEnv.appName, statusBarStyle: 'default' },
  formatDetection: { telephone: false },
  openGraph: { siteName: publicEnv.appName, type: 'website', locale: 'zh_HK' },
  icons: { icon: '/icons/192', apple: '/icons/180' },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: publicEnv.themeColor },
    { media: '(prefers-color-scheme: dark)', color: '#1c2a2c' },
  ],
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang === 'en' ? 'en' : 'zh-Hant'} className={`${sans.variable} ${serif.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFS_BOOT_SCRIPT }} />
      </head>
      <body className="font-sans antialiased">
        <I18nProvider lang={lang}>
          <LibraryProvider>
            <AudioProvider>
              <PrefsEffects />
              <ServiceWorkerRegister />
              <AppOpenTracker />
              <a href="#main" className="visually-hidden focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">
                {lang === 'en' ? 'Skip to content' : '跳到內容'}
              </a>
              <SiteHeader appName={publicEnv.appName} />
              <main id="main" className="pb-nav">{children}</main>
              <MiniPlayer />
              <BottomNav />
            </AudioProvider>
          </LibraryProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
