import { NextResponse } from 'next/server';
import { getAccess } from '@/lib/auth/guards';
import { createUserClient } from '@/lib/supabase/server';
import { parseRange, toCsv } from '@/lib/analytics/range';

/** Aggregate (non-personal) analytics export, portable to CEDAR's own database. Admin only. */
export async function GET(req: Request) {
  const access = await getAccess();
  if (!access.isAdmin) return new NextResponse('Not found', { status: 404 });
  const u = new URL(req.url).searchParams;
  const r = parseRange({ range: u.get('range') ?? undefined, from: u.get('from') ?? undefined, to: u.get('to') ?? undefined });
  const args = { p_from: r.from, p_to: r.to, p_category: u.get('category') || null, p_language: u.get('language') || null, p_mode: ['read', 'listen'].includes(u.get('mode') ?? '') ? u.get('mode') : null };
  const supabase = await createUserClient();
  const type = u.get('type') === 'articles' ? 'articles' : 'daily';
  const { data, error } = type === 'articles' ? await supabase.rpc('analytics_by_meditation', args) : await supabase.rpc('analytics_timeseries', args);
  if (error) return new NextResponse(error.message, { status: 500 });
  return new NextResponse(toCsv((data ?? []) as Record<string, unknown>[]), {
    headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="cedar-analytics-${type}-${r.fromDate}_${r.toDate}.csv"`, 'cache-control': 'no-store' },
  });
}
