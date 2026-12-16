'use client';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { readJson, subscribe, writeJson } from './storage';

export const FONT_SIZES = ['1rem', '1.125rem', '1.25rem', '1.4rem', '1.6rem'] as const;
export const PREFS_KEY = 'cedar.prefs';

export interface Prefs {
  fontScale: number; // index into FONT_SIZES
  theme: 'system' | 'light' | 'dark';
  analytics: boolean;
  speed: number;
  music: boolean;
}

export const DEFAULT_PREFS: Prefs = { fontScale: 1, theme: 'system', analytics: true, speed: 1, music: false };

let cache: { raw: string; value: Prefs } | null = null;
function snapshot(): Prefs {
  let raw = '';
  try {
    raw = window.localStorage.getItem(PREFS_KEY) ?? '';
  } catch {
    /* ignore */
  }
  if (cache && cache.raw === raw) return cache.value;
  cache = { raw, value: { ...DEFAULT_PREFS, ...readJson<Partial<Prefs>>(PREFS_KEY, {}) } };
  return cache.value;
}

export function usePrefs(): [Prefs, (patch: Partial<Prefs>) => void] {
  const prefs = useSyncExternalStore(subscribe, snapshot, () => DEFAULT_PREFS);
  const update = useCallback((patch: Partial<Prefs>) => writeJson(PREFS_KEY, { ...snapshot(), ...patch }), []);
  return [prefs, update];
}

/** Applies theme + reading size to <html>. Mounted once in the root layout. */
export function PrefsEffects() {
  const [prefs] = usePrefs();
  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => root.classList.toggle('dark', prefs.theme === 'dark' || (prefs.theme === 'system' && mq.matches));
    apply();
    mq.addEventListener('change', apply);
    root.style.setProperty('--reader-size', FONT_SIZES[Math.min(Math.max(prefs.fontScale, 0), FONT_SIZES.length - 1)]);
    return () => mq.removeEventListener('change', apply);
  }, [prefs.theme, prefs.fontScale]);
  return null;
}

/** Inline script (runs before paint) so the saved theme/size apply without a flash. */
export const PREFS_BOOT_SCRIPT = `(function(){try{var p=JSON.parse(localStorage.getItem('${PREFS_KEY}')||'{}');var d=p.theme==='dark'||((!p.theme||p.theme==='system')&&matchMedia('(prefers-color-scheme: dark)').matches);if(d)document.documentElement.classList.add('dark');var s=${JSON.stringify(FONT_SIZES)}[p.fontScale==null?1:p.fontScale];if(s)document.documentElement.style.setProperty('--reader-size',s)}catch(e){}})();`;
