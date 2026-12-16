import Link from 'next/link';
import { requireEditor } from '@/lib/auth/guards';
import { Badge, btnCls, Notice, PageHeader, Table, Td } from '@/components/admin/ui';

/* eslint-disable @typescript-eslint/no-explicit-any */
export default async function MeditationsAdmin({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { supabase } = await requireEditor();
  const { data } = await supabase
    .from('meditations')
    .select('id, slug, status, permission_status, updated_at, source_system, meditation_translations(language, title, status), audio_assets(status)')
    .order('updated_at', { ascending: false })
    .limit(500);
  return (
    <>
      <PageHeader title="Meditations">
        <Link href="/admin/import" className="inline-flex h-10 items-center rounded-lg border px-4 text-sm hover:bg-muted">Bulk import</Link>
        <Link href="/admin/meditations/new" className={btnCls}>New meditation</Link>
      </PageHeader>
      <Notice msg={sp.msg} error={sp.error} />
      <Table head={['Title', 'Status', 'Permission', 'Languages', 'Audio', 'Source', 'Updated']}>
        {(data ?? []).map((m: any) => {
          const orig = m.meditation_translations?.[0];
          const audioOk = (m.audio_assets ?? []).filter((a: any) => a.status === 'approved').length;
          const audioPending = (m.audio_assets ?? []).filter((a: any) => a.status === 'pending').length;
          return (
            <tr key={m.id}>
              <Td><Link href={`/admin/meditations/${m.id}`} className="font-medium text-primary hover:underline">{orig?.title ?? m.slug}</Link><div className="text-xs text-muted-foreground">/m/{m.slug}</div></Td>
              <Td><Badge tone={m.status === 'published' ? 'ok' : m.status === 'archived' ? 'bad' : 'warn'}>{m.status}</Badge></Td>
              <Td><Badge tone={m.permission_status.startsWith('text') ? 'ok' : 'warn'}>{m.permission_status}</Badge></Td>
              <Td>{(m.meditation_translations ?? []).map((t: any) => t.language).join(', ')}</Td>
              <Td>{audioOk ? <Badge tone="ok">{audioOk} approved</Badge> : audioPending ? <Badge tone="warn">{audioPending} pending</Badge> : <span className="text-muted-foreground">—</span>}</Td>
              <Td className="text-xs text-muted-foreground">{m.source_system}</Td>
              <Td className="text-xs text-muted-foreground">{new Date(m.updated_at).toLocaleDateString('en-HK')}</Td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
