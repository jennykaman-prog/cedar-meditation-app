'use client';
import { useEffect } from 'react';
import { setAnalyticsSuppressed } from '@/lib/client/analytics';

export function PreviewGuard() {
  useEffect(() => {
    setAnalyticsSuppressed(true);
    return () => setAnalyticsSuppressed(false);
  }, []);
  return null;
}
