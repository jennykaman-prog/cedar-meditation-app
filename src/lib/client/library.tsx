'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getBrowserClient } from '@/lib/supabase/browser';
import { readJson, writeJson, removeKey } from './storage';
import { setAuthenticated } from './analytics';

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface ProgressEntry {
  id: string;
  slug?: string;
  language?: string;
  mode: 'read' | 'listen';
  read: number; // 0..1 scroll fraction
  pos: number; // audio position (s)
  readDone: boolean;
  listenDone: boolean;
  at: string; // ISO time last viewed
}

interface LibraryValue {
  ready: boolean;
  accountsAvailable: boolean;
  signedIn: boolean;
  email: string | null;
  profileId: string | null;
  favorites: string[];
  isFavorite: (id: string) => boolean;
  toggleFavorite: (id: string) => Promise<boolean>;
  progress: Record<string, ProgressEntry>;
  recordProgress: (patch: Partial<ProgressEntry> & { id: string }) => void;
  signOut: () => Promise<void>;
}

const FAV_KEY = 'cedar.favorites';
const PROG_KEY = 'cedar.progress';
const Ctx = createContext<LibraryValue | null>(null);

export function LibraryProvider({ children }: { children: ReactNode }) {
  const supabase = useMemo(() => getBrowserClient(), []);
  const [ready, setReady] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [progress, setProgress] = useState<Record<string, ProgressEntry>>({});
  const lastRemote = useRef<Record<string, number>>({});
  const profileRef = useRef<string | null>(null);
  profileRef.current = profileId;

  // ---- load local cache ----
  useEffect(() => {
    setFavorites(readJson<string[]>(FAV_KEY, []));
    setProgress(readJson<Record<string, ProgressEntry>>(PROG_KEY, {}));
    if (!supabase) setReady(true);
  }, [supabase]);

  // ---- session + sync ----
  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;

    async function syncFromAccount() {
      const { data: prof, error } = await supabase!.rpc('ensure_profile');
      if (error || !prof) return;
      const profile = Array.isArray(prof) ? prof[0] : prof;
      if (cancelled) return;
      setProfileId(profile.id);

      const [fav, prog] = await Promise.all([
        supabase!.from('favorites').select('meditation_id'),
        supabase!.from('meditation_progress').select('meditation_id, language, last_mode, read_fraction, audio_position_seconds, read_completed, listen_completed, last_viewed_at'),
      ]);
      const remoteFav = (fav.data ?? []).map((r: any) => r.meditation_id as string);
      const localFav = readJson<string[]>(FAV_KEY, []);
      // push local-only favourites up, then keep the union
      const toPush = localFav.filter((id) => !remoteFav.includes(id));
      if (toPush.length) await supabase!.from('favorites').upsert(toPush.map((meditation_id) => ({ profile_id: profile.id, meditation_id })), { onConflict: 'profile_id,meditation_id', ignoreDuplicates: true });
      const merged = [...new Set([...remoteFav, ...localFav])];
      writeJson(FAV_KEY, merged);
      setFavorites(merged);

      const local = readJson<Record<string, ProgressEntry>>(PROG_KEY, {});
      const mergedProg: Record<string, ProgressEntry> = { ...local };
      for (const r of (prog.data ?? []) as any[]) {
        const remote: ProgressEntry = { id: r.meditation_id, language: r.language, mode: r.last_mode, read: Number(r.read_fraction), pos: r.audio_position_seconds, readDone: r.read_completed, listenDone: r.listen_completed, at: r.last_viewed_at };
        const l = mergedProg[r.meditation_id];
        if (!l || l.at < remote.at) mergedProg[r.meditation_id] = { ...l, ...remote, slug: l?.slug };
      }
      writeJson(PROG_KEY, mergedProg);
      setProgress(mergedProg);
    }

    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      const user = data.session?.user ?? null;
      setEmail(user?.email ?? null);
      setAuthenticated(!!user);
      (user ? syncFromAccount() : Promise.resolve()).finally(() => !cancelled && setReady(true));
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const user = session?.user ?? null;
      setEmail(user?.email ?? null);
      setAuthenticated(!!user);
      if (event === 'SIGNED_IN' && user) void syncFromAccount();
      if (event === 'SIGNED_OUT') setProfileId(null);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [supabase]);

  const toggleFavorite = useCallback(
    async (id: string) => {
      const has = readJson<string[]>(FAV_KEY, []).includes(id);
      const next = has ? readJson<string[]>(FAV_KEY, []).filter((x) => x !== id) : [...readJson<string[]>(FAV_KEY, []), id];
      writeJson(FAV_KEY, next);
      setFavorites(next);
      if (supabase && profileRef.current) {
        if (has) await supabase.from('favorites').delete().eq('meditation_id', id).eq('profile_id', profileRef.current);
        else await supabase.from('favorites').upsert({ profile_id: profileRef.current, meditation_id: id }, { onConflict: 'profile_id,meditation_id', ignoreDuplicates: true });
      }
      return !has;
    },
    [supabase],
  );

  const recordProgress = useCallback(
    (patch: Partial<ProgressEntry> & { id: string }) => {
      const all = readJson<Record<string, ProgressEntry>>(PROG_KEY, {});
      const prev = all[patch.id] ?? { id: patch.id, mode: 'read' as const, read: 0, pos: 0, readDone: false, listenDone: false, at: '' };
      const entry: ProgressEntry = {
        ...prev,
        ...patch,
        read: Math.max(patch.read ?? prev.read, patch.readDone ? 1 : 0),
        readDone: prev.readDone || !!patch.readDone,
        listenDone: prev.listenDone || !!patch.listenDone,
        at: new Date().toISOString(),
      };
      all[patch.id] = entry;
      writeJson(PROG_KEY, all);
      setProgress({ ...all });
      const pid = profileRef.current;
      const now = Date.now();
      if (supabase && pid && now - (lastRemote.current[patch.id] ?? 0) > 15_000) {
        lastRemote.current[patch.id] = now;
        void supabase.from('meditation_progress').upsert(
          { profile_id: pid, meditation_id: entry.id, language: entry.language ?? 'zh-Hant', last_mode: entry.mode, read_fraction: Math.min(1, Math.max(0, Number(entry.read.toFixed(3)))), audio_position_seconds: Math.max(0, Math.round(entry.pos)), read_completed: entry.readDone, listen_completed: entry.listenDone, last_viewed_at: entry.at },
          { onConflict: 'profile_id,meditation_id' },
        );
      }
    },
    [supabase],
  );

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut();
    removeKey(FAV_KEY);
    removeKey(PROG_KEY); // do not leave one person's history on a shared device
    setFavorites([]);
    setProgress({});
    setProfileId(null);
  }, [supabase]);

  const value: LibraryValue = {
    ready,
    accountsAvailable: !!supabase,
    signedIn: !!email,
    email,
    profileId,
    favorites,
    isFavorite: (id) => favorites.includes(id),
    toggleFavorite,
    progress,
    recordProgress,
    signOut,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLibrary(): LibraryValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useLibrary must be used inside <LibraryProvider>');
  return v;
}
