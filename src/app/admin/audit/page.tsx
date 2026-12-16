import { requireAdmin } from '@/lib/auth/guards';
import { Badge, PageHeader, Table, Td } from '@/components/admin/ui';

/* eslint-disable @typescript-eslint/no-explicit-any */
export default async function AuditPage() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from('audit_log').select('*').order('occurred_at', { ascending: false }).limit(200);
  return (
    <>
      <PageHeader title="Audit log" />
      <p className="mb-4 text-sm text-muted-foreground">Administrative changes to meditations, audio, roles, settings, donation links, recommendation rules and impact stories (latest 200).</p>
      <Table head={['When (HK)', 'Actor', 'Action', 'Entity', 'Change']}>
        {(data ?? []).map((a: any) => (
          <tr key={a.id}>
            <Td className="whitespace-nowrap text-xs">{new Date(a.occurred_at).toLocaleString('en-HK', { timeZone: 'Asia/Hong_Kong' })}</Td>
            <Td className="font-mono text-xs">{a.actor_profile_id ? a.actor_profile_id.slice(0, 8) : <Badge>system / import</Badge>}</Td>
            <Td><Badge tone={a.action === 'delete' ? 'bad' : 'muted'}>{a.action}</Badge></Td>
            <Td className="text-xs">{a.entity_type}<div className="text-muted-foreground">{a.entity_key?.slice(0, 36)}</div></Td>
            <Td className="max-w-md break-words text-xs text-muted-foreground">{JSON.stringify(a.details).slice(0, 300)}</Td>
          </tr>
        ))}
      </Table>
    </>
  );
}
