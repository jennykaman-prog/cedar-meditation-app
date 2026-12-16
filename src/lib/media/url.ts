import { publicEnv, type PublicEnv } from '@/lib/config/env';

const encodeKey = (key: string) => key.split('/').map(encodeURIComponent).join('/');

/**
 * The database stores LOGICAL storage coordinates (bucket + object key). This resolves them to a
 * URL for the ACTIVE environment, so moving to a different Supabase project (or a CDN) is a
 * configuration change, never a data rewrite.
 *
 *   NEXT_PUBLIC_MEDIA_BASE_URL set  -> {base}/{bucket}/{key}          (CDN / custom domain)
 *   otherwise                       -> {SUPABASE_URL}/storage/v1/object/public/{bucket}/{key}
 */
export function resolveMediaUrl(bucket: string, key: string, env: Pick<PublicEnv, 'mediaBaseUrl' | 'supabaseUrl'> = publicEnv): string | null {
  if (!bucket || !key || /^[a-z]+:\/\//i.test(key) || key.startsWith('/')) return null; // never accept absolute URLs as keys
  if (env.mediaBaseUrl) return `${env.mediaBaseUrl}/${encodeURIComponent(bucket)}/${encodeKey(key)}`;
  if (env.supabaseUrl) return `${env.supabaseUrl}/storage/v1/object/public/${encodeURIComponent(bucket)}/${encodeKey(key)}`;
  return null;
}
