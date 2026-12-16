import { requireEditor } from '@/lib/auth/guards';
import { MeditationForm } from '@/components/admin/meditation-form';
import { Notice, PageHeader } from '@/components/admin/ui';

export default async function NewMeditation({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { supabase } = await requireEditor();
  const [cats, tags] = await Promise.all([supabase.from('categories').select('*').order('sort_order'), supabase.from('tags').select('*').order('slug')]);
  return (
    <>
      <PageHeader title="New meditation" />
      <Notice error={sp.error} />
      <MeditationForm language={sp.lang ?? 'zh-Hant'} categories={cats.data ?? []} tags={tags.data ?? []} selectedCats={[]} selectedTags={[]} />
    </>
  );
}
