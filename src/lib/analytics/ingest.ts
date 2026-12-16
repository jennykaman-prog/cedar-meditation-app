import { z } from 'zod';

/**
 * Server-side validation of analytics events (the only write path into cedar.content_events).
 * Anything not on this allow-list is dropped. See ANALYTICS.md for definitions.
 */
const EVENT_TYPES = [
  'app_open', 'view', 'engaged_read', 'audio_play', 'audio_listen', 'read_complete', 'audio_complete',
  'favorite_add', 'share', 'donation_prompt_shown', 'donation_prompt_dismissed', 'donation_click',
] as const;

const NEEDS_MEDITATION = new Set(['view', 'engaged_read', 'audio_play', 'audio_listen', 'read_complete', 'audio_complete', 'favorite_add']);
const DURATION_TYPES = new Set(['engaged_read', 'audio_listen']);
const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
const ALLOWED_PROPS = new Set(['channel', 'link', 'placement']);

const eventSchema = z.object({
  type: z.enum(EVENT_TYPES),
  meditationId: uuid.optional(),
  visitorId: uuid,
  sessionId: uuid,
  authenticated: z.boolean().optional(),
  language: z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/).max(16).optional(),
  mode: z.enum(['read', 'listen']).optional(),
  durationSeconds: z.number().int().min(0).max(900).optional(),
  properties: z.record(z.string(), z.union([z.string().max(60), z.number(), z.boolean()])).optional(),
  at: z.string().optional(),
});

export const bodySchema = z.object({ events: z.array(z.unknown()).max(50) });

export interface EventRow {
  event_type: string;
  meditation_id: string | null;
  visitor_id: string;
  session_id: string;
  is_authenticated: boolean;
  language: string | null;
  mode: string | null;
  duration_seconds: number | null;
  properties: Record<string, string | number | boolean>;
  occurred_at: string;
}

/** Returns the rows to insert and how many events were rejected. */
export function normalizeEvents(raw: unknown[], now = new Date()): { rows: EventRow[]; rejected: number } {
  const rows: EventRow[] = [];
  let rejected = 0;
  for (const r of raw) {
    const p = eventSchema.safeParse(r);
    if (!p.success) { rejected++; continue; }
    const e = p.data;
    if (NEEDS_MEDITATION.has(e.type) && !e.meditationId) { rejected++; continue; }
    if (DURATION_TYPES.has(e.type) && !(e.durationSeconds && e.durationSeconds > 0)) { rejected++; continue; }
    // the client clock is untrusted: accept it only within a sane window, otherwise use server time
    const at = e.at ? new Date(e.at) : null;
    const occurred = at && !isNaN(at.getTime()) && Math.abs(at.getTime() - now.getTime()) < 6 * 3600_000 ? at : now;
    const props: Record<string, string | number | boolean> = {};
    for (const [k, v] of Object.entries(e.properties ?? {})) if (ALLOWED_PROPS.has(k)) props[k] = v;
    rows.push({
      event_type: e.type,
      meditation_id: e.meditationId ?? null,
      visitor_id: e.visitorId,
      session_id: e.sessionId,
      is_authenticated: !!e.authenticated,
      language: e.language ?? null,
      mode: e.mode ?? (e.type === 'audio_play' || e.type === 'audio_listen' || e.type === 'audio_complete' ? 'listen' : e.type === 'view' || e.type === 'engaged_read' || e.type === 'read_complete' ? 'read' : null),
      duration_seconds: DURATION_TYPES.has(e.type) ? (e.durationSeconds ?? null) : null,
      properties: props,
      occurred_at: occurred.toISOString(),
    });
  }
  return { rows, rejected };
}
