import 'server-only';
import { cookies } from 'next/headers';
import { normalizeLang, translate, type MessageKey, type UiLang } from './messages';

export const LANG_COOKIE = 'cedar_lang';

export async function getLang(): Promise<UiLang> {
  const store = await cookies();
  return normalizeLang(store.get(LANG_COOKIE)?.value);
}

export async function getT() {
  const lang = await getLang();
  return { lang, t: (key: MessageKey, vars?: Record<string, string | number>) => translate(lang, key, vars) };
}
