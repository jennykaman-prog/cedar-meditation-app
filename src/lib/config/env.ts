/**
 * All environment-specific configuration lives here. Nothing else in the codebase may read
 * process.env directly, and no value may be hardcoded to a personal account or project.
 *
 * NEXT_PUBLIC_* values are inlined by Next.js at build time, so each must be referenced
 * statically below.
 */
export interface PublicEnv {
  appUrl: string;
  supabaseUrl: string | null;
  supabaseKey: string | null;
  dbSchema: string;
  mediaBaseUrl: string | null;
  contentSource: 'supabase' | 'static';
  appName: string;
  orgName: string;
  orgNameZh: string;
  orgWebsite: string;
  donateUrl: string | null;
  themeColor: string;
}

const clean = (v: string | undefined | null) => {
  const t = (v ?? '').trim();
  return t === '' ? null : t;
};
const stripSlash = (v: string) => v.replace(/\/+$/, '');

export function readPublicEnv(src: Record<string, string | undefined> = {
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  NEXT_PUBLIC_SUPABASE_DB_SCHEMA: process.env.NEXT_PUBLIC_SUPABASE_DB_SCHEMA,
  NEXT_PUBLIC_MEDIA_BASE_URL: process.env.NEXT_PUBLIC_MEDIA_BASE_URL,
  NEXT_PUBLIC_CONTENT_SOURCE: process.env.NEXT_PUBLIC_CONTENT_SOURCE,
  NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
  NEXT_PUBLIC_ORG_NAME: process.env.NEXT_PUBLIC_ORG_NAME,
  NEXT_PUBLIC_ORG_NAME_ZH: process.env.NEXT_PUBLIC_ORG_NAME_ZH,
  NEXT_PUBLIC_ORG_WEBSITE: process.env.NEXT_PUBLIC_ORG_WEBSITE,
  NEXT_PUBLIC_DONATE_URL: process.env.NEXT_PUBLIC_DONATE_URL,
  NEXT_PUBLIC_THEME_COLOR: process.env.NEXT_PUBLIC_THEME_COLOR,
}): PublicEnv {
  const supabaseUrl = clean(src.NEXT_PUBLIC_SUPABASE_URL);
  const supabaseKey = clean(src.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ?? clean(src.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const requested = clean(src.NEXT_PUBLIC_CONTENT_SOURCE);
  // Without a configured Supabase project the app serves the bundled snapshot of the imported articles.
  const contentSource: PublicEnv['contentSource'] = requested === 'static' ? 'static' : supabaseUrl && supabaseKey ? 'supabase' : 'static';
  const media = clean(src.NEXT_PUBLIC_MEDIA_BASE_URL);
  return {
    appUrl: stripSlash(clean(src.NEXT_PUBLIC_APP_URL) ?? 'http://localhost:3000'),
    supabaseUrl: supabaseUrl ? stripSlash(supabaseUrl) : null,
    supabaseKey,
    dbSchema: clean(src.NEXT_PUBLIC_SUPABASE_DB_SCHEMA) ?? 'cedar',
    mediaBaseUrl: media ? stripSlash(media) : null,
    contentSource,
    appName: clean(src.NEXT_PUBLIC_APP_NAME) ?? 'CEDAR Moments',
    orgName: clean(src.NEXT_PUBLIC_ORG_NAME) ?? 'CEDAR Fund',
    orgNameZh: clean(src.NEXT_PUBLIC_ORG_NAME_ZH) ?? '施達基金會',
    orgWebsite: clean(src.NEXT_PUBLIC_ORG_WEBSITE) ?? 'https://www.cedarfund.org/',
    donateUrl: clean(src.NEXT_PUBLIC_DONATE_URL),
    themeColor: clean(src.NEXT_PUBLIC_THEME_COLOR) ?? '#5f7f73',
  };
}

export const publicEnv = readPublicEnv();

export interface ServerEnv {
  serviceRoleKey: string | null;
}

/** Server-only secrets. Importing this from a client component is a bug (and the key is never NEXT_PUBLIC_). */
export function readServerEnv(src: Record<string, string | undefined> = process.env): ServerEnv {
  return { serviceRoleKey: clean(src.SUPABASE_SERVICE_ROLE_KEY) };
}
