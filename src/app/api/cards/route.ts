import { NextResponse } from 'next/server';
import { getContent } from '@/lib/content';

export async function GET(req: Request) {
  const ids = (new URL(req.url).searchParams.get('ids') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[A-Za-z0-9_-]{1,80}$/.test(s))
    .slice(0, 50);
  if (!ids.length) return NextResponse.json({ cards: [] });
  const cards = await getContent().listMeditations({ ids });
  return NextResponse.json({ cards }, { headers: { 'cache-control': 'private, max-age=30' } });
}
