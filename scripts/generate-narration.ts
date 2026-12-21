/**
 * Generate draft narration with ElevenLabs, ONCE per passage, into ./audio-out/ for human review.
 *
 *   npm run narration -- --list                      # show passages, permission and character counts
 *   npm run narration -- --id <source_id> --dry-run  # print the exact text that would be spoken (no API call)
 *   npm run narration -- --id <source_id> --draft    # generate ONE passage (one article per run, by design)
 *
 * Env (.env.local, server-side only; values are never printed):
 *   TTS_API_KEY    ElevenLabs API key
 *   TTS_VOICE_ID   voice id (or pass --voice <id>; ELEVENLABS_VOICE_ID also accepted)
 *   TTS_MODEL_ID   optional, default eleven_multilingual_v2 (try eleven_v3 for Cantonese and compare)
 *
 * Rules from AUDIO_SETUP.md:
 *  - Audio needs permission_status = text_and_audio. Passages that lack it are skipped unless you pass --draft,
 *    which only makes a LOCAL file for listening. Nothing is uploaded or published by this script; the database
 *    still refuses to approve audio for a passage without text_and_audio.
 *  - Review every file, then upload it in /admin with Voice = "Synthetic (must be disclosed)", language zh-HK.
 *  - Existing files are never overwritten (and never re-billed) unless you pass --force.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import snapshot from '../content/import/cedar-devotions.json';
import { fail, flag, has, parseArgs } from './lib/cli';

interface Article {
  source_id: string;
  language: string;
  title: string;
  body: string;
  scripture_references: string[];
  scripture_passage?: string;
  reflection_questions: string[];
  practice?: string;
  permission_status: string;
}

const articles = (snapshot as { articles: Article[] }).articles;
const OUT_DIR = 'audio-out';
const CHUNK_MAX = 4500; // characters per request, well under the model limit
const API = 'https://api.elevenlabs.io/v1/text-to-speech';

/** Same order the reader shows: title, scripture, body, reflection questions, practice. */
export function narrationBlocks(a: Article): string[] {
  const blocks: string[] = [a.title];
  if (a.scripture_references.length) blocks.push(a.scripture_references.join('、'));
  if (a.scripture_passage) blocks.push(...a.scripture_passage.split('\n').map((l) => l.trim()).filter(Boolean));
  for (const b of a.body.replace(/\r\n/g, '\n').split(/\n{2,}/).map((s) => s.trim()).filter(Boolean)) {
    blocks.push(b.startsWith('## ') ? b.slice(3).trim() : b.replace(/\n/g, ' '));
  }
  blocks.push(...a.reflection_questions.map((q) => q.trim()).filter(Boolean));
  if (a.practice) blocks.push(...a.practice.split(/\n{2,}/).map((s) => s.trim()).filter(Boolean));
  return blocks;
}

/** Group blocks into requests of at most CHUNK_MAX characters, splitting only between blocks. */
export function chunk(blocks: string[]): string[] {
  const out: string[] = [];
  let cur = '';
  for (const b of blocks) {
    if (cur && cur.length + b.length + 2 > CHUNK_MAX) {
      out.push(cur);
      cur = '';
    }
    cur = cur ? `${cur}\n\n${b}` : b;
  }
  if (cur) out.push(cur);
  return out;
}

async function synth(text: string, voiceId: string, modelId: string, apiKey: string): Promise<Buffer> {
  const res = await fetch(`${API}/${encodeURIComponent(voiceId)}?output_format=mp3_44100_64`, {
    method: 'POST',
    headers: { 'xi-api-key': apiKey, 'content-type': 'application/json', accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: modelId }),
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 300);
    const hint =
      /payment_issue|payment_required/.test(detail) ? ' (ElevenLabs account billing problem: pay the outstanding invoice, then retry)'
      : res.status === 401 ?' (key rejected: check TTS_API_KEY and that it has Text to Speech access)'
      : res.status === 402 || res.status === 429 ? ' (plan/credit limit or rate limit reached)'
      : res.status === 404 || res.status === 422 ? ' (voice not found or not usable: add it to My Voices; library voices need a paid plan)'
      : '';
    throw new Error(`ElevenLabs HTTP ${res.status}${hint} ${detail}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  const args = parseArgs();
  const total = (a: Article) => narrationBlocks(a).join('\n\n').length;

  if (has(args, 'list')) {
    for (const a of articles) console.log(`${a.source_id.padEnd(30)} ${a.language.padEnd(7)} ${String(total(a)).padStart(5)} chars  ${a.permission_status.padEnd(14)} ${a.title}`);
    console.log(`\n${articles.reduce((n, a) => n + total(a), 0)} characters across ${articles.length} passages (roughly the credits one full run uses).`);
    return;
  }

  const id = flag(args, 'id');
  if (!id) fail('give --id <source_id> (one article per run), or --list');
  const picked = articles.filter((a) => a.source_id === id);
  if (!picked.length) fail(`no passage with id "${id}". Run with --list.`);

  const dry = has(args, 'dry-run');
  const draft = has(args, 'draft');
  const force = has(args, 'force');
  const apiKey = process.env.TTS_API_KEY;
  const voiceId = flag(args, 'voice') ?? process.env.TTS_VOICE_ID ?? process.env.ELEVENLABS_VOICE_ID;
  const modelId = flag(args, 'model') ?? process.env.TTS_MODEL_ID ?? 'eleven_multilingual_v2';

  if (!dry) {
    const missing = [!apiKey && 'TTS_API_KEY', !voiceId && 'TTS_VOICE_ID (or --voice)'].filter(Boolean);
    if (missing.length) fail(`missing: ${missing.join(', ')}. Set them in .env.local (values are never printed).`);
    if (process.env.TTS_PROVIDER && process.env.TTS_PROVIDER !== 'elevenlabs') fail(`TTS_PROVIDER is "${process.env.TTS_PROVIDER}", but this script only supports elevenlabs.`);
    console.log(`→ ElevenLabs, model ${modelId}, voice ${voiceId!.slice(0, 4)}…, key set (${apiKey!.length} chars)`);
    mkdirSync(OUT_DIR, { recursive: true });
  }

  for (const a of picked) {
    const blocks = narrationBlocks(a);
    const text = blocks.join('\n\n');
    const allowed = a.permission_status === 'text_and_audio';
    if (!allowed && !draft && !dry) {
      console.log(`- skip ${a.source_id}: permission is "${a.permission_status}", not text_and_audio. Add --draft to make a local review file only.`);
      continue;
    }
    if (dry) {
      console.log(`\n=== ${a.source_id} (${text.length} chars, ${chunk(blocks).length} request(s)) ===\n${text}`);
      continue;
    }
    const file = join(OUT_DIR, `${a.source_id}.zh-HK.mp3`);
    if (existsSync(file) && !force) {
      console.log(`- keep ${file} (exists; --force to regenerate and spend credits again)`);
      continue;
    }
    const parts: Buffer[] = [];
    for (const c of chunk(blocks)) parts.push(await synth(c, voiceId!, modelId, apiKey!));
    const mp3 = Buffer.concat(parts);
    writeFileSync(file, mp3);
    console.log(`✓ ${file}  ${(mp3.length / 1024).toFixed(0)} KB  ${text.length} chars${allowed ? '' : '  [DRAFT: no audio permission yet, do not upload/approve]'}`);
  }
  if (!dry) console.log('\nNext: listen to each file, then upload in /admin as Synthetic, language zh-HK. Approval stays a human step.');
}

main().catch((e) => {
  console.error('✗', e instanceof Error ? e.message : e);
  process.exit(1);
});
