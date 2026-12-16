import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { publicEnv } from '@/lib/config/env';

/** Per-request client acting as the signed-in user (RLS applies). */
export async function createUserClient() {
  if (!publicEnv.supabaseUrl || !publicEnv.supabaseKey) throw new Error('Supabase is not configured.');
  const store = await cookies();
  return createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseKey, {
    db: { schema: publicEnv.dbSchema },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          /* called from a Server Component: the proxy refreshes the session instead */
        }
      },
    },
  });
}
