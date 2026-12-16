'use client';
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { translate, type MessageKey, type UiLang } from './messages';

interface I18nValue {
  lang: UiLang;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nValue>({ lang: 'zh-Hant', t: (k) => k });

export function I18nProvider({ lang, children }: { lang: UiLang; children: ReactNode }) {
  const t = useCallback((key: MessageKey, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
  const value = useMemo(() => ({ lang, t }), [lang, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);
