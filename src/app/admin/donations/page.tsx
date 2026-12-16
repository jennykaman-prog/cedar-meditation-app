import { requireAdmin } from '@/lib/auth/guards';
import { deleteDonationLink, saveDonationLink } from '@/app/admin/actions';
import { btnCls, dangerCls, Field, inputCls, Notice, PageHeader, Panel } from '@/components/admin/ui';

/* eslint-disable @typescript-eslint/no-explicit-any */
function LinkForm({ l }: { l?: any }) {
  return (
    <form action={saveDonationLink} className="grid items-end gap-3 border-b py-4 sm:grid-cols-2">
      <Field label="Key" hint="Stable id, e.g. one_time, recurring"><input name="key" defaultValue={l?.key ?? ''} readOnly={!!l} required className={inputCls} /></Field>
      <Field label="Type"><select name="kind" defaultValue={l?.kind ?? 'general'} className={inputCls}><option value="one_time">one_time</option><option value="recurring">recurring</option><option value="general">general</option></select></Field>
      <Field label="Label (繁體)"><input name="label_zh-Hant" defaultValue={l?.label?.['zh-Hant'] ?? ''} className={inputCls} /></Field>
      <Field label="Label (English)"><input name="label_en" defaultValue={l?.label?.en ?? ''} className={inputCls} /></Field>
      <div className="sm:col-span-2"><Field label="URL (must be https)" hint="CEDAR's own payment page. Changing it here takes effect immediately; no code change or deploy."><input name="url" type="url" defaultValue={l?.url ?? ''} required pattern="https://.*" className={inputCls} /></Field></div>
      <Field label="Sort order"><input name="sort_order" type="number" defaultValue={l?.sort_order ?? 0} className={inputCls} /></Field>
      <label className="flex h-10 items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={l?.is_active ?? true} /> Active (visible to readers)</label>
      <div className="flex gap-2"><button className={btnCls}>{l ? 'Save' : 'Add link'}</button></div>
    </form>
  );
}

export default async function DonationsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from('donation_links').select('*').order('sort_order');
  return (
    <>
      <PageHeader title="Donation links" />
      <Notice msg={sp.msg} error={sp.error} />
      <p className="mb-4 text-sm leading-7 text-muted-foreground">Donation links open CEDAR&apos;s own payment pages in a new tab. The app counts <b>link clicks</b> only; it cannot know whether a donation was completed. Prompt frequency caps are in Settings → <code>donation.prompt</code>.</p>
      <Panel title="Existing links">
        {(data ?? []).map((l: any) => (
          <div key={l.id}><LinkForm l={l} /><form action={deleteDonationLink} className="py-2"><input type="hidden" name="id" value={l.id} /><button className={dangerCls}>Delete “{l.key}”</button></form></div>
        ))}
      </Panel>
      <Panel title="Add a link" className="mt-6"><LinkForm /></Panel>
    </>
  );
}
