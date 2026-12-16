import { NextResponse } from 'next/server';
import { createUserClient } from '@/lib/supabase/server';
import { publicEnv } from '@/lib/config/env';

/** Email-confirmation / password-reset landing. Redirects only to same-site relative paths (no open redirect). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const rawNext = url.searchParams.get('next') ?? '/';
  const next = rawNext.startsWith('/') && !rawNext.startsWith('//') ? rawNext : '/';
  if (code && publicEnv.supabaseUrl) {
    const supabase = await createUserClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(`${publicEnv.appUrl}/login?error=callback`);
  }
  return NextResponse.redirect(`${publicEnv.appUrl}${next}`);
}
