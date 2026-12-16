import type { Metadata } from 'next';
import { getT } from '@/lib/i18n/server';
import { SavedView } from '@/components/meditation/saved-view';

export const metadata: Metadata = { title: 'Saved' };

export default async function SavedPage() {
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-4xl px-4 pt-8">
      <h1 className="mb-6 text-3xl font-semibold tracking-wide">{t('saved.title')}</h1>
      <SavedView />
    </div>
  );
}
