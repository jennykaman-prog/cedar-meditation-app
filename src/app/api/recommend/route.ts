import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getContent } from '@/lib/content';
import { rateLimit, clientIp } from '@/lib/server/rate-limit';

const schema = z.object({
  feelings: z.array(z.string().regex(/^[a-z0-9_]{1,40}$/)).min(1).max(9),
  language: z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/).optional(),
});

/**
 * Rules-based recommendations. The selected feelings are used for this one request only:
 * not stored, not logged, not sent to analytics, not placed in a URL.
 */
export async function POST(req: Request) {
  if (!rateLimit(`rec:${clientIp(req)}`, 60, 60_000).ok) return NextResponse.json({ error: 'rate limited' }, { status: 429 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'invalid request' }, { status: 400 });
  const cards = await getContent().recommend(parsed.data.feelings, parsed.data.language, 3);
  return NextResponse.json({ cards }, { headers: { 'cache-control': 'no-store' } });
}
