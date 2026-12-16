import { describe, it, expect } from 'vitest';
import { normalizeEvents } from './ingest';
import { formatSeconds, parseRange, toCsv } from './range';

const V = 'a0000000-0000-4000-8000-000000000001';
const S = 'b0000000-0000-4000-8000-000000000001';
const M = 'c0000000-0000-4000-8000-000000000001';
const now = new Date('2026-11-20T10:00:00Z');

describe('analytics ingest validation', () => {
  it('accepts well-formed events and fills the mode', () => {
    const { rows, rejected } = normalizeEvents([
      { type: 'view', meditationId: M, visitorId: V, sessionId: S },
      { type: 'audio_listen', meditationId: M, visitorId: V, sessionId: S, durationSeconds: 30 },
    ], now);
    expect(rejected).toBe(0);
    expect(rows.map((r) => r.mode)).toEqual(['read', 'listen']);
  });
  it('drops unknown event types (e.g. mood tracking) and malformed ids', () => {
    const { rows, rejected } = normalizeEvents([
      { type: 'mood_selected', visitorId: V, sessionId: S, properties: { feeling: 'anxious' } },
      { type: 'view', meditationId: 'not-a-uuid', visitorId: V, sessionId: S },
      { type: 'view', visitorId: V, sessionId: S }, // view needs a meditation
      { type: 'engaged_read', meditationId: M, visitorId: V, sessionId: S }, // needs a duration
      { type: 'engaged_read', meditationId: M, visitorId: V, sessionId: S, durationSeconds: 5000 },
    ], now);
    expect(rows).toHaveLength(0);
    expect(rejected).toBe(5);
  });
  it('keeps only allow-listed properties and never stores feelings', () => {
    const { rows } = normalizeEvents([{ type: 'share', meditationId: M, visitorId: V, sessionId: S, properties: { channel: 'whatsapp', feeling: 'lonely', email: 'x@y.z' } }], now);
    expect(rows[0].properties).toEqual({ channel: 'whatsapp' });
  });
  it('does not trust the client clock', () => {
    const { rows } = normalizeEvents([{ type: 'app_open', visitorId: V, sessionId: S, at: '2020-01-01T00:00:00Z' }], now);
    expect(rows[0].occurred_at).toBe(now.toISOString());
    const ok = normalizeEvents([{ type: 'app_open', visitorId: V, sessionId: S, at: '2026-11-20T09:59:00Z' }], now);
    expect(ok.rows[0].occurred_at).toBe('2026-11-20T09:59:00.000Z');
  });
});

describe('date ranges (Hong Kong days)', () => {
  it('presets end at the end of today HK time', () => {
    const r = parseRange({ range: '7' }, now);
    expect(r.toDate).toBe('2026-11-20');
    expect(new Date(r.to).getTime() - new Date(r.from).getTime()).toBe(7 * 86400_000);
    expect(r.from).toBe('2026-11-13T16:00:00.000Z');
  });
  it('custom ranges are inclusive of the end date and sane when reversed or huge', () => {
    const r = parseRange({ range: 'custom', from: '2026-11-01', to: '2026-11-03' }, now);
    expect(r.from).toBe('2026-10-31T16:00:00.000Z');
    expect(r.to).toBe('2026-11-03T16:00:00.000Z');
    const rev = parseRange({ range: 'custom', from: '2026-11-03', to: '2026-11-01' }, now);
    expect(rev.fromDate <= rev.toDate).toBe(true);
    const big = parseRange({ range: 'custom', from: '2020-01-01', to: '2026-01-01' }, now);
    expect((new Date(big.to).getTime() - new Date(big.from).getTime()) / 86400_000).toBe(366);
    expect(parseRange({ range: 'custom', from: 'junk', to: 'x' }, now).preset).toBe('30');
  });
  it('formats durations and neutralises CSV formula injection', () => {
    expect(formatSeconds(0)).toBe('0s');
    expect(formatSeconds(150)).toBe('2m 30s');
    const csv = toCsv([{ a: '=HYPERLINK("x")', b: 'a,b', c: '中文' }]);
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain('"a,b"');
    expect(csv).toContain('中文');
  });
});
