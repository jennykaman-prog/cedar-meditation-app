import { ImageResponse } from 'next/og';
import { publicEnv } from '@/lib/config/env';

/**
 * Generated brand images (no binary assets in the repo): /icons/180, /192, /512, /maskable, /og.
 * Colours come from NEXT_PUBLIC_THEME_COLOR so CEDAR can rebrand by configuration.
 * (The OG image prints the app name only when it is plain Latin text; CJK glyphs would need an embedded font.)
 */
const SIZES: Record<string, { w: number; h: number; maskable?: boolean; og?: boolean }> = {
  '180': { w: 180, h: 180 },
  '192': { w: 192, h: 192 },
  '512': { w: 512, h: 512 },
  maskable: { w: 512, h: 512, maskable: true },
  og: { w: 1200, h: 630, og: true },
};

function Tree({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <path d="M32 6 L46 24 H38 L50 40 H40 L54 56 H10 L24 40 H14 L26 24 H18 Z" fill={color} />
      <rect x="29" y="54" width="6" height="6" rx="1" fill={color} />
    </svg>
  );
}

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const spec = SIZES[name];
  if (!spec) return new Response('not found', { status: 404 });
  const bg = `linear-gradient(135deg, ${publicEnv.themeColor} 0%, #7aa596 100%)`;
  const ivory = '#f8f5ec';

  if (spec.og) {
    const label = /^[\x20-\x7e]+$/.test(publicEnv.appName) ? publicEnv.appName : '';
    return new ImageResponse(
      (
        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 48, background: bg, color: ivory }}>
          <Tree size={220} color={ivory} />
          {label && <div style={{ fontSize: 96, fontWeight: 600, letterSpacing: 2 }}>{label}</div>}
        </div>
      ),
      { width: spec.w, height: spec.h, headers: { 'cache-control': 'public, max-age=86400' } },
    );
  }
  const glyph = Math.round(spec.w * (spec.maskable ? 0.5 : 0.62)); // maskable keeps the glyph inside the safe zone
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: bg, borderRadius: spec.maskable ? 0 : Math.round(spec.w * 0.22) }}>
        <Tree size={glyph} color={ivory} />
      </div>
    ),
    { width: spec.w, height: spec.h, headers: { 'cache-control': 'public, max-age=86400' } },
  );
}
