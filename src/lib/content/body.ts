export type BodyBlock = { type: 'heading'; text: string } | { type: 'paragraph'; text: string };

/** Article body format: paragraphs separated by blank lines; a line starting with "## " is a heading. */
export function parseBody(body: string): BodyBlock[] {
  return body
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((b): BodyBlock => (b.startsWith('## ') ? { type: 'heading', text: b.slice(3).trim() } : { type: 'paragraph', text: b.replace(/\n/g, ' ') }));
}

/** Lines of a scripture passage: keeps the source's verse numbers and line breaks. */
export function passageLines(text: string | null | undefined): string[] {
  return (text ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
}

/** Absolute public URL of a passage, built from the configured app domain (never a Supabase URL). */
export function meditationUrl(appUrl: string, slug: string): string {
  return `${appUrl.replace(/\/+$/, '')}/m/${encodeURIComponent(slug)}`;
}
