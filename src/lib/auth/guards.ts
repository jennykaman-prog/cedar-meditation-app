import 'server-only';
import { notFound, redirect } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { createUserClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/supabase/clients';

export interface Access {
  configured: boolean;
  user: User | null;
  isAdmin: boolean;
  isEditor: boolean;
}

/** Server-side authorization (never trust the client). Roles are checked in the database, where RLS also enforces them. */
export async function getAccess(): Promise<Access> {
  if (!isSupabaseConfigured()) return { configured: false, user: null, isAdmin: false, isEditor: false };
  const supabase = await createUserClient();
  const { data } = await supabase.auth.getUser(); // validates the JWT with Supabase Auth
  if (!data.user) return { configured: true, user: null, isAdmin: false, isEditor: false };
  const [a, e] = await Promise.all([supabase.rpc('is_admin'), supabase.rpc('is_editor')]);
  return { configured: true, user: data.user, isAdmin: a.data === true, isEditor: e.data === true };
}

export async function requireEditor() {
  const access = await getAccess();
  if (!access.configured) notFound();
  if (!access.user) redirect('/login?next=/admin');
  if (!access.isEditor) notFound(); // do not reveal that /admin exists
  return { access, supabase: await createUserClient() };
}

export async function requireAdmin() {
  const ctx = await requireEditor();
  if (!ctx.access.isAdmin) notFound();
  return ctx;
}
