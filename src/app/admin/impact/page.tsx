import { requireEditor } from '@/lib/auth/guards';
import { deleteImpactStory, saveImpactStory } from '@/app/admin/actions';
import { Badge, btnCls, dangerCls, Field, inputCls, Notice, PageHeader, Panel } from '@/components/admin/ui';

/* eslint-disable @typescript-eslint/no-explicit-any */
function StoryForm({ s, links, isAdmin }: { s?: any; links: any[]; isAdmin: boolean }) {
  return (
    <form action={saveImpactStory} className="grid gap-3 border-b py-4 sm:grid-cols-2">
      {s && <input type="hidden" name="id" value={s.id} />}
      <Field label="Title"><input name="title" defaultValue={s?.title ?? ''} required className={inputCls} /></Field>
      <Field label="Slug"><input name="slug" defaultValue={s?.slug ?? ''} className={inputCls} /></Field>
      <Field label="Language"><input name="language" defaultValue={s?.language ?? 'zh-Hant'} className={inputCls} /></Field>
      <Field label="Status"><select name="status" defaultValue={s?.status ?? 'draft'} className={inputCls}><option>draft</option><option>published</option><option>archived</option></select></Field>
      <div className="sm:col-span-2"><Field label="Summary"><input name="summary" defaultValue={s?.summary ?? ''} className={inputCls} /></Field></div>
      <div className="sm:col-span-2"><Field label="Story" hint="Only CEDAR-verified facts. Do not state that a specific donation funded a specific project unless CEDAR confirmed it."><textarea name="body" defaultValue={s?.body ?? ''} rows={6} required className={inputCls} /></Field></div>
      <Field label="Source URL (CEDAR page)"><input name="source_url" type="url" defaultValue={s?.source_url ?? ''} className={inputCls} /></Field>
      <Field label="Donation link"><select name="donation_link_id" defaultValue={s?.donation_link_id ?? ''} className={inputCls}><option value="">(none)</option>{links.map((l) => <option key={l.id} value={l.id}>{l.key}</option>)}</select></Field>
      <Field label="Verification note" hint="Who at CEDAR confirmed this, and how."><input name="verification_note" defaultValue={s?.verification_note ?? ''} className={inputCls} /></Field>
      {isAdmin ? <label className="flex h-10 items-center gap-2 self-end text-sm"><input type="checkbox" name="verified" defaultChecked={s?.verified ?? false} /> Verified by CEDAR (required to publish)</label> : <p className="self-end text-xs text-muted-foreground">Only an administrator can mark a story verified.</p>}
      <div className="flex gap-2 sm:col-span-2"><button className={btnCls}>{s ? 'Save' : 'Create story'}</button></div>
    </form>
  );
}

export default async function ImpactAdmin({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { supabase, access } = await requireEditor();
  const [{ data: stories }, { data: links }] = await Promise.all([supabase.from('impact_stories').select('*').order('created_at', { ascending: false }), supabase.from('donation_links').select('id, key')]);
  return (
    <>
      <PageHeader title="Impact stories (“Your Support in Action”)" />
      <Notice msg={sp.msg} error={sp.error} />
      <p className="mb-4 text-sm text-muted-foreground">Nothing appears to readers until it is both <b>verified</b> by an administrator and <b>published</b>.</p>
      {(stories ?? []).map((s: any) => (
        <Panel key={s.id} title={s.title} className="mb-4">
          <div className="mb-2 flex gap-2"><Badge tone={s.status === 'published' ? 'ok' : 'warn'}>{s.status}</Badge><Badge tone={s.verified ? 'ok' : 'bad'}>{s.verified ? 'verified' : 'unverified'}</Badge></div>
          <StoryForm s={s} links={links ?? []} isAdmin={access.isAdmin} />
          {access.isAdmin && <form action={deleteImpactStory} className="pt-3"><input type="hidden" name="id" value={s.id} /><button className={dangerCls}>Delete</button></form>}
        </Panel>
      ))}
      <Panel title="New story"><StoryForm links={links ?? []} isAdmin={access.isAdmin} /></Panel>
    </>
  );
}
