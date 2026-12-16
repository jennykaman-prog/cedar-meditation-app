import { NextResponse } from 'next/server';
import { bodySchema, normalizeEvents } from '@/lib/analytics/ingest';
import { rateLimit, clientIp } from '@/lib/server/rate-limit';
import { isSupabaseConfigured } from '@/lib/supabase/clients';
import { createServiceClient } from '@/lib/supabase/service';
import { publicEnv, readServerEnv } from '@/lib/config/env';

export const runtime = 'nodejs';

/** Analytics ingest. Validates, rate-limits, then writes with the service role (clients have no insert policy). */
export async function POST(req: Request) {
  if (req.headers.get('dnt') === '1' || req.headers.get('sec-gpc') === '1') return new NextResponse(null, { status: 204 });
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > 32_000) return NextResponse.json({ error: 'payload too large' }, { status: 413 });

  const ip = clientIp(req);
  if (!rateLimit(`ev:${ip}`, 120, 60_000).ok) return NextResponse.json({ error: 'rate limited' }, { status: 429 });

  let json: unknown;
  try {
    json = JSON.parse(await req.text());
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  const body = bodySchema.safeParse(json);
  if (!body.success) return NextResponse.json({ error: 'invalid body' }, { status: 400 });

  const { rows } = normalizeEvents(body.data.events);
  // Static/bundled mode (no project) or no service key: nothing to store.
  if (!rows.length || publicEnv.contentSource !== 'supabase' || !isSupabaseConfigured() || !readServerEnv().serviceRoleKey) {
    return new NextResponse(null, { status: 204 });
  }
  const { error } = await createServiceClient().from('content_events').insert(rows);
  if (error) return NextResponse.json({ error: 'storage unavailable' }, { status: 503 });
  return new NextResponse(null, { status: 204 });
}
