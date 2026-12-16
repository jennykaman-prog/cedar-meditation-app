import { createClient } from '@supabase/supabase-js';
import { publicEnv } from '@/lib/config/env';

/** Anonymous, cookie-less client for public (cacheable) reads of published content. */
export function createPublicClient() {
  if (!publicEnv.supabaseUrl || !publicEnv.supabaseKey) throw new Error('Supabase is not configured (NEXT_PUBLIC_SUPABASE_URL / key).');
  return createClient(publicEnv.supabaseUrl, publicEnv.supabaseKey, {
    db: { schema: publicEnv.dbSchema },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function isSupabaseConfigured(): boolean {
  return !!(publicEnv.supabaseUrl && publicEnv.supabaseKey);
}
