import { requireEditor } from '@/lib/auth/guards';
import { removeFeatured, saveRule, setFeatured, toggleRule } from '@/app/admin/actions';
import { Badge, btn2Cls, btnCls, dangerCls, Field, inputCls, Notice, PageHeader, Panel, Table, Td } from '@/components/admin/ui';
import { pickLabel } from '@/lib/content/types';

/* eslint-disable @typescript-eslint/no-explicit-any */
export default async function RecommendationsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { supabase } = await requireEditor();
  const [feel, cats, tags, meds, rules, feat] = await Promise.all([
    supabase.from('feelings').select('*').order('sort_order'),
    supabase.from('categories').select('id, slug, name').order('sort_order'),
    supabase.from('tags').select('id, slug, name').order('slug'),
    supabase.from('meditations').select('id, slug, status, meditation_translations(title, is_original)').order('slug'),
    supabase.from('recommendation_rules').select('*').order('created_at'),
    supabase.from('featured_content').select('id, feature_date, meditation_id').eq('slot', 'daily').order('feature_date', { ascending: false }).limit(30),
  ]);
  const feelings = feel.data ?? [];
  const label = (id: string) => pickLabel(feelings.find((f: any) => f.id === id)?.label, 'en');
  const target = (r: any) => r.target_type === 'category' ? `category: ${pickLabel(cats.data?.find((c: any) => c.id === r.category_id)?.name, 'zh-Hant')}` : r.target_type === 'tag' ? `tag: ${pickLabel(tags.data?.find((t: any) => t.id === r.tag_id)?.name, 'zh-Hant')}` : `passage: ${meds.data?.find((m: any) => m.id === r.meditation_id)?.slug}`;
  const titleOf = (m: any) => m.meditation_translations?.find((t: any) => t.is_original)?.title ?? m.slug;
  return (
    <>
      <PageHeader title="Recommendations & featured" />
      <Notice msg={sp.msg} error={sp.error} />
      <Panel title="Mood recommendation rules" className="mb-6">
        <p className="mb-4 text-sm leading-7 text-muted-foreground">Rules map a feeling to a category, tag or specific passage with a weight. A passage&apos;s score is the sum of matching weights; the top 3 published passages are shown. A feeling with no rule shows an honest “no good match” message instead of a guess.</p>
        <Table head={['Feeling', 'Target', 'Weight', 'Active', '']}>
          {(rules.data ?? []).map((r: any) => (
            <tr key={r.id}><Td>{label(r.feeling_id)}</Td><Td>{target(r)}</Td><Td>{r.weight}</Td><Td>{r.is_active ? <Badge tone="ok">on</Badge> : <Badge>off</Badge>}</Td>
              <Td><form action={toggleRule} className="flex gap-2"><input type="hidden" name="id" value={r.id} /><button name="active" value={String(!r.is_active)} className={btn2Cls}>{r.is_active ? 'Disable' : 'Enable'}</button><button name="delete" value="1" className={dangerCls}>Delete</button></form></Td></tr>
          ))}
        </Table>
        <form action={saveRule} className="mt-4 grid items-end gap-3 sm:grid-cols-[1fr_8rem_1fr_5rem_auto]">
          <Field label="Feeling"><select name="feeling_id" className={inputCls}>{feelings.map((f: any) => <option key={f.id} value={f.id}>{pickLabel(f.label, 'en')}</option>)}</select></Field>
          <Field label="Target type"><select name="target_type" className={inputCls}><option value="category">category</option><option value="tag">tag</option><option value="meditation">passage</option></select></Field>
          <div className="grid gap-1">
            <select name="category_id" className={inputCls} defaultValue=""><option value="">(category)</option>{cats.data?.map((c: any) => <option key={c.id} value={c.id}>{pickLabel(c.name, 'zh-Hant')}</option>)}</select>
            <select name="tag_id" className={inputCls} defaultValue=""><option value="">(tag)</option>{tags.data?.map((t: any) => <option key={t.id} value={t.id}>{pickLabel(t.name, 'zh-Hant')}</option>)}</select>
            <select name="meditation_id" className={inputCls} defaultValue=""><option value="">(passage)</option>{meds.data?.map((m: any) => <option key={m.id} value={m.id}>{titleOf(m)}</option>)}</select>
          </div>
          <Field label="Weight 1–10"><input name="weight" type="number" min={1} max={10} defaultValue={2} className={inputCls} /></Field>
          <button className={btnCls}>Add rule</button>
        </form>
        <p className="mt-2 text-xs text-muted-foreground">Fill only the select that matches the target type.</p>
      </Panel>

      <Panel title="Featured “today’s meditation”">
        <p className="mb-3 text-sm text-muted-foreground">Dates without a schedule rotate automatically through published passages.</p>
        <form action={setFeatured} className="mb-4 flex flex-wrap items-end gap-3">
          <Field label="Date (Hong Kong)"><input type="date" name="feature_date" required className={inputCls} /></Field>
          <Field label="Meditation"><select name="meditation_id" className={inputCls}>{meds.data?.filter((m: any) => m.status === 'published').map((m: any) => <option key={m.id} value={m.id}>{titleOf(m)}</option>)}</select></Field>
          <button className={btnCls}>Schedule</button>
        </form>
        <ul className="space-y-1 text-sm">
          {(feat.data ?? []).map((f: any) => <li key={f.id} className="flex items-center gap-3">{f.feature_date} · {titleOf(meds.data?.find((m: any) => m.id === f.meditation_id) ?? { slug: f.meditation_id })}<form action={removeFeatured}><input type="hidden" name="id" value={f.id} /><button className="text-xs text-destructive underline">remove</button></form></li>)}
        </ul>
      </Panel>
    </>
  );
}
