'use client';
import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { publicEnv } from '@/lib/config/env';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type CedarClient = SupabaseClient<any, any, any>;
let client: CedarClient | null = null;

/** Browser client (anon key only). Returns null when Supabase is not configured (static mode). */
export function getBrowserClient(): CedarClient | null {
  if (!publicEnv.supabaseUrl || !publicEnv.supabaseKey) return null;
  client ??= createBrowserClient(publicEnv.supabaseUrl, publicEnv.supabaseKey, { db: { schema: publicEnv.dbSchema } }) as unknown as CedarClient;
  return client;
}
