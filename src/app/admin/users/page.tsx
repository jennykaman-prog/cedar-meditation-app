import { requireAdmin } from '@/lib/auth/guards';
import { grantRole, revokeRole } from '@/app/admin/actions';
import { Badge, btn2Cls, btnCls, dangerCls, Field, inputCls, Notice, PageHeader, Panel, Table, Td } from '@/components/admin/ui';
import { createServiceClient } from '@/lib/supabase/service';
import { readServerEnv } from '@/lib/config/env';

/* eslint-disable @typescript-eslint/no-explicit-any */
export default async function UsersPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const { data: profiles } = await supabase.from('user_profiles').select('id, auth_user_id, display_name, created_at, user_roles(role)').order('created_at', { ascending: false }).limit(200);
  const canLookup = !!readServerEnv().serviceRoleKey;
  const emails = new Map<string, string>();
  if (canLookup) {
    const svc = createServiceClient();
    await Promise.all((profiles ?? []).map(async (p: any) => {
      const { data } = await svc.auth.admin.getUserById(p.auth_user_id);
      if (data.user?.email) emails.set(p.auth_user_id, data.user.email);
    }));
  }
  return (
    <>
      <PageHeader title="Users & roles" />
      <Notice msg={sp.msg} error={sp.error} />
      <p className="mb-4 text-sm leading-7 text-muted-foreground">People appear here after they have signed in to CEDAR Moments once. Roles can only be changed by administrators; the last administrator cannot be removed. This page never shows favourites, reading history or feelings.</p>
      <Table head={['User', 'CEDAR profile id', 'Roles', 'Actions']}>
        {(profiles ?? []).map((p: any) => {
          const roles: string[] = (p.user_roles ?? []).map((r: any) => r.role);
          return (
            <tr key={p.id}>
              <Td>{emails.get(p.auth_user_id) ?? <span className="text-muted-foreground">{p.display_name ?? p.auth_user_id.slice(0, 8)}</span>}</Td>
              <Td className="font-mono text-xs text-muted-foreground">{p.id.slice(0, 8)}</Td>
              <Td>{roles.length ? roles.map((r) => <Badge key={r} tone="ok">{r}</Badge>) : <Badge>reader</Badge>}</Td>
              <Td>
                <div className="flex flex-wrap gap-2">
                  {(['editor', 'admin'] as const).filter((r) => !roles.includes(r)).map((r) => (
                    <form key={r} action={grantRole}><input type="hidden" name="auth_user_id" value={p.auth_user_id} /><input type="hidden" name="role" value={r} /><button className={btn2Cls}>Make {r}</button></form>
                  ))}
                  {roles.map((r) => <form key={r} action={revokeRole}><input type="hidden" name="profile_id" value={p.id} /><input type="hidden" name="role" value={r} /><button className={dangerCls}>Remove {r}</button></form>)}
                </div>
              </Td>
            </tr>
          );
        })}
      </Table>
      <Panel title="Grant a role by auth user id" className="mt-6">
        <form action={grantRole} className="flex flex-wrap items-end gap-3">
          <Field label="Supabase Auth user id (UUID)"><input name="auth_user_id" required pattern="[0-9a-fA-F-]{36}" className={`${inputCls} w-80`} /></Field>
          <Field label="Role"><select name="role" className={inputCls}><option>editor</option><option>admin</option></select></Field>
          <button className={btnCls}>Grant</button>
        </form>
      </Panel>
    </>
  );
}
