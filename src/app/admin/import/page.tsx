import { requireEditor } from '@/lib/auth/guards';
import { ImportTool } from '@/components/admin/import-tool';
import { PageHeader, Panel, Table, Td } from '@/components/admin/ui';
import { CSV_COLUMNS, csvTemplate } from '@/lib/import/csv';

/* eslint-disable @typescript-eslint/no-explicit-any */
export default async function ImportPage() {
  const { supabase } = await requireEditor();
  const { data: runs } = await supabase.from('import_runs').select('*').order('started_at', { ascending: false }).limit(10);
  return (
    <>
      <PageHeader title="Bulk import" />
      <Panel title="Import articles (CSV or JSON)">
        <p className="mb-4 text-sm leading-7 text-muted-foreground">
          Articles are matched by <code>source_system</code> + <code>source_id</code> (or the last part of <code>source_url</code>), so re-importing never creates duplicates:
          identical rows are skipped, changed source text updates the article, and anything an editor changed here is protected unless you tick “force”.
          Only publish with <code>permission_status</code> = <code>text_only</code> or <code>text_and_audio</code>. Columns: {CSV_COLUMNS.join(', ')}. List columns use “|” as separator.
        </p>
        <ImportTool csvTemplate={csvTemplate()} />
      </Panel>
      <h2 className="mb-3 mt-8 text-lg font-semibold">Recent imports</h2>
      <Table head={['When', 'Source', 'Created', 'Updated', 'Unchanged', 'Skipped', 'Failed']}>
        {(runs ?? []).map((r: any) => (
          <tr key={r.id}><Td>{new Date(r.started_at).toLocaleString('en-HK')}</Td><Td>{r.source}</Td><Td>{r.created}</Td><Td>{r.updated}</Td><Td>{r.unchanged}</Td><Td>{r.skipped}</Td><Td>{r.failed}</Td></tr>
        ))}
      </Table>
    </>
  );
}
