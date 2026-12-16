import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { publicEnv, readServerEnv } from '@/lib/config/env';

/**
 * Service-role client. SERVER ONLY: bypasses Row Level Security. Used for analytics ingest,
 * storage uploads and account deletion, always after an explicit server-side authorization check.
 */
export function createServiceClient() {
  const { serviceRoleKey } = readServerEnv();
  if (!publicEnv.supabaseUrl || !serviceRoleKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not configured.');
  return createClient(publicEnv.supabaseUrl, serviceRoleKey, {
    db: { schema: publicEnv.dbSchema },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
