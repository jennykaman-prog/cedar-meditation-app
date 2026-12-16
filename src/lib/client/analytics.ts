'use client';
import { readJson, uuid, writeJson } from './storage';
import { PREFS_KEY } from './prefs';

/**
 * First-party, privacy-conscious analytics (see ANALYTICS.md).
 * - visitor id: random UUID in this browser only; not linked to any account, name or email
 * - never sends mood/feeling selections
 * - honours Do Not Track / Global Privacy Control and the in-app opt-out
 */
export type EventType =
  | 'app_open' | 'view' | 'engaged_read' | 'audio_play' | 'audio_listen' | 'read_complete' | 'audio_complete'
  | 'favorite_add' | 'share' | 'donation_prompt_shown' | 'donation_prompt_dismissed' | 'donation_click';

export interface TrackFields {
  meditationId?: string;
  language?: string;
  mode?: 'read' | 'listen';
  durationSeconds?: number;
  properties?: Record<string, string | number | boolean>;
}

const VISITOR_KEY = 'cedar.visitor';
const queue: Record<string, unknown>[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let authenticated = false;
let suppressed = false;

/** Editors previewing drafts must not pollute reader statistics. */
export function setAnalyticsSuppressed(v: boolean) {
  suppressed = v;
}

export function setAuthenticated(v: boolean) {
  authenticated = v;
}

export function analyticsAllowed(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (nav.doNotTrack === '1' || nav.globalPrivacyControl) return false;
  return readJson<{ analytics?: boolean }>(PREFS_KEY, {}).analytics !== false;
}

function visitorId(): string {
  let id = readJson<string | null>(VISITOR_KEY, null);
  if (!id) {
    id = uuid();
    writeJson(VISITOR_KEY, id);
  }
  return id;
}

function sessionId(): string {
  try {
    let s = window.sessionStorage.getItem('cedar.session');
    if (!s) {
      s = uuid();
      window.sessionStorage.setItem('cedar.session', s);
    }
    return s;
  } catch {
    return uuid();
  }
}

export function track(type: EventType, f: TrackFields = {}) {
  if (suppressed || !analyticsAllowed()) return;
  queue.push({
    type,
    meditationId: f.meditationId,
    visitorId: visitorId(),
    sessionId: sessionId(),
    authenticated,
    language: f.language,
    mode: f.mode,
    durationSeconds: f.durationSeconds === undefined ? undefined : Math.max(0, Math.min(Math.round(f.durationSeconds), 900)),
    properties: f.properties,
    at: new Date().toISOString(),
  });
  if (queue.length >= 20) flush();
  else timer ??= setTimeout(flush, 4000);
}

export function flush() {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (!queue.length) return;
  const events = queue.splice(0, 50);
  const body = JSON.stringify({ events });
  try {
    if (navigator.sendBeacon && navigator.sendBeacon('/api/events', new Blob([body], { type: 'application/json' }))) return;
  } catch {
    /* fall through */
  }
  fetch('/api/events', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
}

if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
  window.addEventListener('pagehide', flush);
}
