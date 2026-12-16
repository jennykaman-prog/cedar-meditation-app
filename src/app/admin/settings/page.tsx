import { requireAdmin } from '@/lib/auth/guards';
import { saveSetting } from '@/app/admin/actions';
import { Badge, btnCls, Notice, PageHeader, Panel } from '@/components/admin/ui';

/* eslint-disable @typescript-eslint/no-explicit-any */
export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from('app_settings').select('*').order('key');
  return (
    <>
      <PageHeader title="Settings" />
      <Notice msg={sp.msg} error={sp.error} />
      <p className="mb-4 text-sm text-muted-foreground">Organisation and behaviour settings (JSON values). Environment-specific values such as URLs and keys live in environment variables, not here.</p>
      <div className="space-y-4">
        {(data ?? []).map((s: any) => (
          <Panel key={s.key}>
            <form action={saveSetting}>
              <input type="hidden" name="key" value={s.key} />
              <div className="mb-2 flex items-center gap-2"><code className="text-sm font-semibold">{s.key}</code><Badge tone={s.is_public ? 'ok' : 'muted'}>{s.is_public ? 'public' : 'private'}</Badge></div>
              {s.description && <p className="mb-2 text-xs text-muted-foreground">{s.description}</p>}
              <textarea name="value" defaultValue={JSON.stringify(s.value, null, 2)} rows={Math.min(8, JSON.stringify(s.value, null, 2).split('\n').length + 1)} className="w-full rounded-lg border bg-background p-3 font-mono text-xs" />
              <button className={`${btnCls} mt-2`}>Save</button>
            </form>
          </Panel>
        ))}
      </div>
    </>
  );
}
