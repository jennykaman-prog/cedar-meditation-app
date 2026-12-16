'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { track as trackEvent } from '@/lib/client/analytics';
import { useLibrary } from '@/lib/client/library';
import { usePrefs } from '@/lib/client/prefs';

export interface PlayerTrack {
  meditationId: string;
  slug: string;
  title: string;
  author: string | null;
  url: string;
  language: string;
  mimeType?: string;
}

interface PlayerValue {
  track: PlayerTrack | null;
  playing: boolean;
  buffering: boolean;
  position: number;
  duration: number;
  rate: number;
  error: string | null;
  load: (t: PlayerTrack, opts?: { autoplay?: boolean; startAt?: number }) => void;
  toggle: () => void;
  seek: (seconds: number) => void;
  skip: (delta: number) => void;
  setRate: (r: number) => void;
  stop: () => void;
}

const Ctx = createContext<PlayerValue | null>(null);

/**
 * One global <audio> element so playback continues while navigating, with:
 * - Media Session API (lock-screen / notification controls where the browser supports them)
 * - listening-time accounting that counts only seconds actually played (not paused, buffering or seeked over)
 * - resumable position
 * NOTE: background/lock-screen behaviour varies by device and has NOT been verified on real iOS/Android
 * hardware in this repository; see AUDIO_SETUP.md for the device test checklist.
 */
export function AudioProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const { recordProgress } = useLibrary();
  const [prefs, updatePrefs] = usePrefs();
  const [track, setTrack] = useState<PlayerTrack | null>(null);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const trackRef = useRef<PlayerTrack | null>(null);
  const accrued = useRef(0);
  const lastTime = useRef(0);
  const startedLogged = useRef(false);
  const completedLogged = useRef(false);
  const lastSaved = useRef(0);
  trackRef.current = track;

  const flushListening = useCallback(() => {
    const t = trackRef.current;
    if (t && accrued.current >= 1) {
      trackEvent('audio_listen', { meditationId: t.meditationId, language: t.language, mode: 'listen', durationSeconds: accrued.current });
    }
    accrued.current = 0;
  }, []);

  const complete = useCallback(() => {
    const t = trackRef.current;
    if (!t || completedLogged.current) return;
    completedLogged.current = true;
    flushListening();
    trackEvent('audio_complete', { meditationId: t.meditationId, language: t.language, mode: 'listen' });
    recordProgress({ id: t.meditationId, slug: t.slug, language: t.language, mode: 'listen', listenDone: true, pos: 0 });
  }, [flushListening, recordProgress]);

  const load = useCallback<PlayerValue['load']>(
    (t, opts) => {
      const a = audioRef.current;
      if (!a) return;
      if (trackRef.current?.url === t.url) {
        if (opts?.autoplay) void a.play().catch(() => {});
        return;
      }
      flushListening();
      setError(null);
      startedLogged.current = false;
      completedLogged.current = false;
      accrued.current = 0;
      lastTime.current = opts?.startAt ?? 0;
      setTrack(t);
      setPosition(opts?.startAt ?? 0);
      a.src = t.url;
      a.playbackRate = prefs.speed;
      a.load();
      const start = opts?.startAt ?? 0;
      if (start > 0) a.addEventListener('loadedmetadata', () => { a.currentTime = start; }, { once: true });
      if (opts?.autoplay) void a.play().catch((e) => setError(String(e?.message ?? e)));
    },
    [flushListening, prefs.speed],
  );

  const toggle = useCallback(() => {
    const a = audioRef.current;
    if (!a || !trackRef.current) return;
    if (a.paused) void a.play().catch((e) => setError(String(e?.message ?? e)));
    else a.pause();
  }, []);
  const seek = useCallback((s: number) => {
    const a = audioRef.current;
    if (!a) return;
    a.currentTime = Math.max(0, Math.min(s, a.duration || s));
    lastTime.current = a.currentTime; // do not count the jump as listened time
    setPosition(a.currentTime);
  }, []);
  const skip = useCallback((d: number) => seek((audioRef.current?.currentTime ?? 0) + d), [seek]);
  const setRate = useCallback(
    (r: number) => {
      if (audioRef.current) audioRef.current.playbackRate = r;
      updatePrefs({ speed: r });
    },
    [updatePrefs],
  );
  const stop = useCallback(() => {
    const a = audioRef.current;
    flushListening();
    if (a) {
      a.pause();
      a.removeAttribute('src');
      a.load();
    }
    setTrack(null);
    setPlaying(false);
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) navigator.mediaSession.metadata = null;
  }, [flushListening]);

  // ---- <audio> events ----
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    const onTime = () => {
      const t = trackRef.current;
      const cur = a.currentTime;
      const delta = cur - lastTime.current;
      if (!a.paused && !a.seeking && delta > 0 && delta < 2.5) accrued.current += delta; // real playback only
      lastTime.current = cur;
      setPosition(cur);
      if (accrued.current >= 30) flushListening();
      if (t && a.duration && cur / a.duration >= 0.95) complete();
      const now = Date.now();
      if (t && now - lastSaved.current > 5000 && cur > 0) {
        lastSaved.current = now;
        recordProgress({ id: t.meditationId, slug: t.slug, language: t.language, mode: 'listen', pos: cur });
      }
      if ('mediaSession' in navigator && a.duration && isFinite(a.duration)) {
        try {
          navigator.mediaSession.setPositionState({ duration: a.duration, position: Math.min(cur, a.duration), playbackRate: a.playbackRate });
        } catch {
          /* unsupported values */
        }
      }
    };
    const onPlay = () => {
      setPlaying(true);
      const t = trackRef.current;
      if (t && !startedLogged.current) {
        startedLogged.current = true;
        trackEvent('audio_play', { meditationId: t.meditationId, language: t.language, mode: 'listen' });
      }
    };
    const onPause = () => {
      setPlaying(false);
      flushListening();
    };
    const onEnded = () => {
      setPlaying(false);
      complete();
    };
    const onSeeked = () => (lastTime.current = a.currentTime);
    const onDur = () => setDuration(isFinite(a.duration) ? a.duration : 0);
    const onWaiting = () => setBuffering(true);
    const onReady = () => setBuffering(false);
    const onError = () => setError('audio-load-failed');
    a.addEventListener('timeupdate', onTime);
    a.addEventListener('play', onPlay);
    a.addEventListener('pause', onPause);
    a.addEventListener('ended', onEnded);
    a.addEventListener('seeked', onSeeked);
    a.addEventListener('loadedmetadata', onDur);
    a.addEventListener('durationchange', onDur);
    a.addEventListener('waiting', onWaiting);
    a.addEventListener('playing', onReady);
    a.addEventListener('canplay', onReady);
    a.addEventListener('error', onError);
    const hide = () => document.visibilityState === 'hidden' && flushListening();
    document.addEventListener('visibilitychange', hide);
    return () => {
      a.removeEventListener('timeupdate', onTime);
      a.removeEventListener('play', onPlay);
      a.removeEventListener('pause', onPause);
      a.removeEventListener('ended', onEnded);
      a.removeEventListener('seeked', onSeeked);
      a.removeEventListener('loadedmetadata', onDur);
      a.removeEventListener('durationchange', onDur);
      a.removeEventListener('waiting', onWaiting);
      a.removeEventListener('playing', onReady);
      a.removeEventListener('canplay', onReady);
      a.removeEventListener('error', onError);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [complete, flushListening, recordProgress]);

  // ---- Media Session (lock screen / notification controls where supported) ----
  useEffect(() => {
    if (!track || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: track.author ?? 'CEDAR', album: 'CEDAR Moments' });
    const ms = navigator.mediaSession;
    const a = () => audioRef.current;
    const set = (action: MediaSessionAction, fn: MediaSessionActionHandler) => {
      try {
        ms.setActionHandler(action, fn);
      } catch {
        /* action not supported */
      }
    };
    set('play', () => void a()?.play());
    set('pause', () => a()?.pause());
    set('seekbackward', (d) => seek((a()?.currentTime ?? 0) - (d.seekOffset ?? 15)));
    set('seekforward', (d) => seek((a()?.currentTime ?? 0) + (d.seekOffset ?? 15)));
    set('seekto', (d) => d.seekTime != null && seek(d.seekTime));
    set('stop', () => stop());
    return () => {
      (['play', 'pause', 'seekbackward', 'seekforward', 'seekto', 'stop'] as MediaSessionAction[]).forEach((x) => {
        try {
          ms.setActionHandler(x, null);
        } catch {
          /* ignore */
        }
      });
    };
  }, [track, seek, stop]);
  useEffect(() => {
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : track ? 'paused' : 'none';
  }, [playing, track]);

  const value = useMemo<PlayerValue>(
    () => ({ track, playing, buffering, position, duration, rate: prefs.speed, error, load, toggle, seek, skip, setRate, stop }),
    [track, playing, buffering, position, duration, prefs.speed, error, load, toggle, seek, skip, setRate, stop],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      <audio ref={audioRef} preload="metadata" playsInline />
    </Ctx.Provider>
  );
}

export function usePlayer(): PlayerValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('usePlayer must be used inside <AudioProvider>');
  return v;
}

export function formatTime(s: number): string {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}
