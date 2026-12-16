'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookHeart, Compass, Heart, Home, Sparkles } from 'lucide-react';
import { useI18n } from '@/lib/i18n/client';
import { NAV_ITEMS } from './site-header';

const ICONS = [Home, Compass, Sparkles, Heart, BookHeart];

export function BottomNav() {
  const { t } = useI18n();
  const path = usePathname();
  if (path.startsWith('/admin') || path.startsWith('/login') || path.startsWith('/register')) return null;
  return (
    <nav aria-label="Main" className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur md:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {NAV_ITEMS.map((n, i) => {
          const Icon = ICONS[i];
          const active = n.match(path);
          return (
            <li key={n.href}>
              <Link href={n.href} aria-current={active ? 'page' : undefined} className={`flex min-h-[3.5rem] flex-col items-center justify-center gap-0.5 px-1 py-2 text-[11px] ${active ? 'font-semibold text-primary' : 'text-muted-foreground'}`}>
                <span className={`grid h-7 w-12 place-items-center rounded-full transition-colors ${active ? 'bg-accent' : ''}`}>
                  <Icon className="size-5" aria-hidden />
                </span>
                <span>{t(n.key)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
