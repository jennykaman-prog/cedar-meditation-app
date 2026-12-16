import 'server-only';
import { publicEnv } from '@/lib/config/env';
import type { ContentRepository } from './types';
import { staticRepository } from './static';
import { supabaseRepository } from './supabase';

export * from './types';

/**
 * The only entry point pages use to read content. Which backend serves it is decided purely by
 * configuration, so switching Supabase projects (or running with the bundled snapshot) needs no code change.
 */
export function getContent(): ContentRepository {
  return publicEnv.contentSource === 'supabase' ? supabaseRepository : staticRepository;
}
