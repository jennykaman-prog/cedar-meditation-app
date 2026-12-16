/** Date-range parsing for the admin analytics (Hong Kong calendar days, UTC+8, no DST). */
export interface RangeParams {
  from: string; // ISO instant (inclusive)
  to: string; // ISO instant (exclusive)
  label: string;
  preset: '7' | '30' | '90' | 'custom';
  fromDate: string; // YYYY-MM-DD (HK)
  toDate: string; // YYYY-MM-DD (HK, inclusive)
}

const DAY = 86400_000;
const hkDate = (d: Date) => new Date(d.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
const hkStart = (date: string) => new Date(`${date}T00:00:00+08:00`);
const isDate = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(hkStart(s).getTime());

export function parseRange(sp: { range?: string; from?: string; to?: string }, now = new Date()): RangeParams {
  const today = hkDate(now);
  if (sp.range === 'custom' && isDate(sp.from) && isDate(sp.to)) {
    let a = hkStart(sp.from!);
    let b = new Date(hkStart(sp.to!).getTime() + DAY);
    if (b <= a) [a, b] = [hkStart(sp.to!), new Date(hkStart(sp.from!).getTime() + DAY)];
    const span = Math.min((b.getTime() - a.getTime()) / DAY, 366);
    b = new Date(a.getTime() + span * DAY);
    return { from: a.toISOString(), to: b.toISOString(), label: `${hkDate(a)} → ${hkDate(new Date(b.getTime() - 1))}`, preset: 'custom', fromDate: hkDate(a), toDate: hkDate(new Date(b.getTime() - 1)) };
  }
  const days = sp.range === '7' ? 7 : sp.range === '90' ? 90 : 30;
  const end = new Date(hkStart(today).getTime() + DAY);
  const start = new Date(end.getTime() - days * DAY);
  return { from: start.toISOString(), to: end.toISOString(), label: `Last ${days} days`, preset: String(days) as '7' | '30' | '90', fromDate: hkDate(start), toDate: today };
}

export function formatSeconds(s: number): string {
  if (!s) return '0s';
  if (s < 90) return `${Math.round(s)}s`;
  return `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`;
}

const FORMULA_START = /^[=+\-@\t\r]/;
const NEEDS_QUOTES = /[",\n\r]/;

/** CSV for spreadsheets: neutralises formula injection FIRST, then quotes. UTF-8 BOM keeps Chinese intact in Excel. */
export function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    let s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (typeof v !== 'number' && FORMULA_START.test(s)) s = `'${s}`;
    return NEEDS_QUOTES.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\r\n') + '\r\n';
}
