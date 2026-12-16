'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Languages, Moon, Sun, UserRound, TreePine } from 'lucide-react';
import { useI18n } from '@/lib/i18n/client';
import { usePrefs } from '@/lib/client/prefs';
import { useLibrary } from '@/lib/client/library';
import type { MessageKey, UiLang } from '@/lib/i18n/messages';

export const NAV_ITEMS: { href: string; key: MessageKey; match: (p: string) => boolean }[] = [
  { href: '/', key: 'nav.home', match: (p) => p === '/' },
  { href: '/explore', key: 'nav.explore', match: (p) => p.startsWith('/explore') },
  { href: '/for-me', key: 'nav.forMe', match: (p) => p.startsWith('/for-me') },
  { href: '/saved', key: 'nav.saved', match: (p) => p.startsWith('/saved') },
  { href: '/about', key: 'nav.about', match: (p) => p.startsWith('/about') },
];

export function SiteHeader({ appName }: { appName: string }) {
  const { t, lang } = useI18n();
  const path = usePathname();
  const router = useRouter();
  const [prefs, update] = usePrefs();
  const { signedIn, accountsAvailable } = useLibrary();

  const dark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const setLang = (l: UiLang) => {
    document.cookie = `cedar_lang=${l}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };

  if (path.startsWith('/admin')) return null;
  return (
    <header className="safe-top sticky top-0 z-20 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4">
        <Link href="/" className="flex items-center gap-2 rounded-lg py-1 font-heading text-lg font-semibold tracking-wide text-primary" aria-label={appName}>
          <TreePine className="size-5" aria-hidden />
          <span>{appName}</span>
        </Link>
        <nav aria-label="Main" className="ml-6 hidden gap-1 md:flex">
          {NAV_ITEMS.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              aria-current={n.match(path) ? 'page' : undefined}
              className={`rounded-full px-4 py-2 text-sm transition-colors ${n.match(path) ? 'bg-accent font-medium text-accent-foreground' : 'text-muted-foreground hover:bg-muted'}`}
            >
              {t(n.key)}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => setLang(lang === 'en' ? 'zh-Hant' : 'en')}
            className="flex h-11 items-center gap-1 rounded-full px-3 text-sm text-muted-foreground hover:bg-muted"
            aria-label={lang === 'en' ? '切換至繁體中文' : 'Switch to English'}
          >
            <Languages className="size-4" aria-hidden />
            <span aria-hidden>{lang === 'en' ? '繁' : 'EN'}</span>
          </button>
          <button
            type="button"
            onClick={() => update({ theme: dark ? 'light' : 'dark' })}
            className="grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-muted"
            aria-label={t('reader.theme')}
            aria-pressed={prefs.theme === 'dark'}
          >
            <Moon className="size-5 dark:hidden" aria-hidden />
            <Sun className="hidden size-5 dark:block" aria-hidden />
          </button>
          {accountsAvailable && (
            <Link href={signedIn ? '/account' : '/login'} className="flex h-11 items-center gap-1.5 rounded-full px-3 text-sm text-muted-foreground hover:bg-muted" aria-label={signedIn ? t('nav.account') : t('nav.signIn')}>
              <UserRound className="size-5" aria-hidden />
              <span className="hidden sm:inline">{signedIn ? t('nav.account') : t('nav.signIn')}</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
