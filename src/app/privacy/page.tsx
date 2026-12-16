import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Metadata } from 'next';
import { getT } from '@/lib/i18n/server';
import { publicEnv } from '@/lib/config/env';

export const metadata: Metadata = { title: 'Privacy' };

/** Renders content/legal/privacy.<lang>.md. Editable by CEDAR; clearly marked as a draft for legal review. */
export default async function PrivacyPage() {
  const { t, lang } = await getT();
  const file = join(process.cwd(), 'content', 'legal', `privacy.${lang}.md`);
  const md = readFileSync(file, 'utf8');
  const nodes = md.split(/\n{2,}/).map((block, i) => {
    if (block.startsWith('## ')) return <h2 key={i} className="mt-8 text-xl font-semibold">{block.slice(3)}</h2>;
    if (block.startsWith('> ')) return <p key={i} className="mt-4 rounded-2xl border-l-4 border-primary/50 bg-accent/50 p-4 text-sm leading-7" dangerouslySetInnerHTML={{ __html: inline(block.replace(/^> /gm, '')) }} />;
    if (block.startsWith('- ')) return <ul key={i} className="mt-3 list-disc space-y-2 ps-6 leading-8">{block.split('\n').map((l, j) => <li key={j} dangerouslySetInnerHTML={{ __html: inline(l.replace(/^- /, '')) }} />)}</ul>;
    return <p key={i} className="mt-3 leading-8" dangerouslySetInnerHTML={{ __html: inline(block) }} />;
  });
  return (
    <div className="mx-auto max-w-2xl px-5 pt-8">
      <h1 className="text-3xl font-semibold tracking-wide">{t('about.privacy')}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{publicEnv.orgName} · {publicEnv.appName}</p>
      {nodes}
    </div>
  );
}

/** Minimal, escaped inline formatting: **bold** only. Content comes from a repository file CEDAR controls. */
function inline(s: string): string {
  const esc = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return esc.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}
