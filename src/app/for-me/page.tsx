import type { Metadata } from 'next';
import { getContent } from '@/lib/content';
import { getT } from '@/lib/i18n/server';
import { FeelingPicker } from '@/components/meditation/feeling-picker';

export const metadata: Metadata = { title: 'For Me' };

export default async function ForMePage() {
  const { t } = await getT();
  const feelings = await getContent().listFeelings();
  return (
    <div className="mx-auto max-w-3xl px-4 pt-8">
      <h1 className="text-3xl font-semibold tracking-wide">{t('forme.question')}</h1>
      <p className="mb-6 mt-2 text-muted-foreground">{t('forme.hint')}</p>
      <FeelingPicker feelings={feelings} />
    </div>
  );
}
