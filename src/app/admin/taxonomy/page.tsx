import { requireEditor } from '@/lib/auth/guards';
import { saveTaxonomy } from '@/app/admin/actions';
import { Badge, btnCls, Field, inputCls, Notice, PageHeader, Panel } from '@/components/admin/ui';

/* eslint-disable @typescript-eslint/no-explicit-any */
function Row({ kind, item }: { kind: 'category' | 'tag'; item?: any }) {
  return (
    <form action={saveTaxonomy} className="grid items-end gap-2 border-b py-3 sm:grid-cols-[1fr_1fr_1fr_5rem_auto_auto]">
      <input type="hidden" name="kind" value={kind} />
      <Field label="Slug"><input name="slug" defaultValue={item?.slug ?? ''} readOnly={!!item} required className={inputCls} /></Field>
      <Field label="名稱 (zh-Hant)"><input name="name_zh-Hant" defaultValue={item?.name?.['zh-Hant'] ?? ''} className={inputCls} /></Field>
      <Field label="Name (en)"><input name="name_en" defaultValue={item?.name?.en ?? ''} className={inputCls} /></Field>
      {kind === 'category' ? <Field label="Order"><input name="sort_order" type="number" defaultValue={item?.sort_order ?? 0} className={inputCls} /></Field> : <span />}
      <label className="flex h-10 items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={item?.is_active ?? true} /> Active</label>
      <button className={btnCls}>{item ? 'Save' : 'Add'}</button>
    </form>
  );
}

export default async function TaxonomyPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { supabase } = await requireEditor();
  const [{ data: cats }, { data: tags }] = await Promise.all([supabase.from('categories').select('*').order('sort_order'), supabase.from('tags').select('*').order('slug')]);
  return (
    <>
      <PageHeader title="Categories & tags" />
      <Notice msg={sp.msg} error={sp.error} />
      <Panel title="Categories" className="mb-6">
        <p className="mb-2 text-sm text-muted-foreground">CEDAR&apos;s own devotion categories. Inactive categories are hidden from readers but kept for history.</p>
        {(cats ?? []).map((c: any) => <Row key={c.id} kind="category" item={c} />)}
        <h3 className="mb-1 mt-4 text-sm font-medium">Add category</h3><Row kind="category" />
      </Panel>
      <Panel title={`Tags (${tags?.length ?? 0})`}>
        <p className="mb-2 text-sm text-muted-foreground">Tags drive related passages and mood recommendations. Series tags use CEDAR&apos;s series titles. <Badge>editorial</Badge></p>
        {(tags ?? []).map((t: any) => <Row key={t.id} kind="tag" item={t} />)}
        <h3 className="mb-1 mt-4 text-sm font-medium">Add tag</h3><Row kind="tag" />
      </Panel>
    </>
  );
}
