import Link from 'next/link';
import { WifiOff } from 'lucide-react';
import { getT } from '@/lib/i18n/server';

export const metadata = { title: 'Offline' };

export default async function OfflinePage() {
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-md px-6 pt-24 text-center">
      <WifiOff className="mx-auto size-10 text-muted-foreground" aria-hidden />
      <h1 className="mt-4 text-2xl font-semibold">{t('offline.title')}</h1>
      <p className="mt-3 leading-8 text-muted-foreground">{t('offline.text')}</p>
      <Link href="/" className="mt-6 inline-flex h-11 items-center rounded-full bg-primary px-6 text-primary-foreground">{t('nav.home')}</Link>
    </div>
  );
}
