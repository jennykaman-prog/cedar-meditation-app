'use client';
import { useEffect } from 'react';
import { track } from '@/lib/client/analytics';

/** One `app_open` event per browser session (used for active/return-visit metrics). */
export function AppOpenTracker() {
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem('cedar.opened')) return;
      window.sessionStorage.setItem('cedar.opened', '1');
    } catch {
      /* private mode: count it once per page load */
    }
    track('app_open');
  }, []);
  return null;
}
