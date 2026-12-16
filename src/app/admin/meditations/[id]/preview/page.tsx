import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireEditor } from '@/lib/auth/guards';
import { DETAIL_SELECT, mapDetail } from '@/lib/content/supabase';
import { DEFAULT_SETTINGS } from '@/lib/content/reference';
import { Reader } from '@/components/meditation/reader';
import { PreviewGuard } from '@/components/admin/preview-guard';

/** Draft preview: renders exactly what readers will see, including unpublished content (editors only). */
export default async function PreviewPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase } = await requireEditor();
  const { data: m } = await supabase.from('meditations').select(DETAIL_SELECT).eq('id', id).maybeSingle();
  if (!m) notFound();
  const detail = mapDetail({ ...m, audio_assets: m.audio_assets }, sp.lang, { allowUnpublishedTranslation: true });
  if (!detail) notFound();
  return (
    <>
      <div className="sticky top-0 z-30 border-b bg-[oklch(0.93_0.07_85)] px-4 py-2 text-center text-sm text-[oklch(0.35_0.07_70)] dark:bg-[oklch(0.33_0.05_85)] dark:text-[oklch(0.92_0.06_85)]">
        Preview ({m.status}) · <Link href={`/admin/meditations/${id}`} className="underline">Back to editor</Link>
      </div>
      <PreviewGuard />
      <Reader m={detail} related={[]} donationLinks={[]} settings={DEFAULT_SETTINGS} />
    </>
  );
}
