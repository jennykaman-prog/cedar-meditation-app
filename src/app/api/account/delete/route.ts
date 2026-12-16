import { NextResponse } from 'next/server';
import { createUserClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { isSupabaseConfigured } from '@/lib/supabase/clients';
import { readServerEnv } from '@/lib/config/env';
import { rateLimit, clientIp } from '@/lib/server/rate-limit';

/**
 * Deletes the caller's CEDAR data (profile, favourites, progress, roles) via a database function that
 * only ever touches the caller's own rows. Whether the underlying Supabase Auth identity is ALSO deleted
 * is controlled by CEDAR_DELETE_AUTH_USER: it defaults to false because, in a SHARED Supabase project,
 * auth.users also belongs to other applications.
 */
export async function POST(req: Request) {
  if (!isSupabaseConfigured()) return NextResponse.json({ error: 'not configured' }, { status: 503 });
  if (!rateLimit(`del:${clientIp(req)}`, 5, 60_000).ok) return NextResponse.json({ error: 'rate limited' }, { status: 429 });
  const body = (await req.json().catch(() => null)) as { confirm?: string } | null;
  if (body?.confirm !== 'DELETE') return NextResponse.json({ error: 'confirmation required' }, { status: 400 });

  const supabase = await createUserClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return NextResponse.json({ error: 'not signed in' }, { status: 401 });

  const { error } = await supabase.rpc('delete_my_data');
  if (error) return NextResponse.json({ error: error.message }, { status: 409 });

  let authDeleted = false;
  if (process.env.CEDAR_DELETE_AUTH_USER === 'true' && readServerEnv().serviceRoleKey) {
    const del = await createServiceClient().auth.admin.deleteUser(data.user.id);
    authDeleted = !del.error;
  }
  await supabase.auth.signOut();
  return NextResponse.json({ ok: true, authDeleted });
}
