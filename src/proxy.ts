import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { publicEnv } from '@/lib/config/env';

/**
 * Runs ONLY for /admin and /account (see matcher): refreshes the Supabase session cookie and
 * sends signed-out visitors to /login. Fine-grained authorization (admin/editor) is enforced again
 * in every server component/action AND by Row Level Security in the database.
 */
export async function proxy(request: NextRequest) {
  if (!publicEnv.supabaseUrl || !publicEnv.supabaseKey) return NextResponse.next(); // static mode: pages show a notice
  let response = NextResponse.next({ request });
  const supabase = createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = `?next=${encodeURIComponent(request.nextUrl.pathname)}`;
    return NextResponse.redirect(url);
  }
  response.headers.set('cache-control', 'private, no-store');
  return response;
}

export const config = { matcher: ['/admin/:path*', '/account/:path*'] };
