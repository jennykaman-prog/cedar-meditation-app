'use client';
import { useRef, useState } from 'react';
import { createAudioUpload, registerAudio } from '@/app/admin/actions';
import { getBrowserClient } from '@/lib/supabase/browser';
import { btnCls, Field, inputCls } from './ui';

/** Uploads narration straight to Supabase Storage with a one-time signed URL (large files never pass through our server). */
export function AudioUploader({ meditationId, defaultLanguage }: { meditationId: string; defaultLanguage: string }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const file = fd.get('file') as File | null;
    if (!file || !file.size) return setMsg({ ok: false, text: 'Choose an audio file.' });
    setBusy(true);
    setMsg(null);
    try {
      const language = String(fd.get('language') || defaultLanguage);
      const up = await createAudioUpload({ meditationId, language, filename: file.name, size: file.size });
      if ('error' in up && up.error) throw new Error(up.error);
      const { bucket, path, token, mimeType } = up as { bucket: string; path: string; token: string; mimeType: string };
      const supabase = getBrowserClient();
      if (!supabase) throw new Error('Supabase is not configured.');
      const { error } = await supabase.storage.from(bucket).uploadToSignedUrl(path, token, file, { contentType: mimeType });
      if (error) throw new Error(error.message);
      const duration = await new Promise<number | null>((resolve) => {
        const a = new Audio(URL.createObjectURL(file));
        a.onloadedmetadata = () => resolve(isFinite(a.duration) ? a.duration : null);
        a.onerror = () => resolve(null);
      });
      const reg = await registerAudio({
        meditationId, language, bucket, path, mimeType, size: file.size, durationSeconds: duration,
        narrator: String(fd.get('narrator') || ''), voiceKind: fd.get('voice_kind') === 'synthetic' ? 'synthetic' : 'human',
        hasMusic: fd.get('music') === 'on', rightsNote: String(fd.get('rights') || ''),
      });
      if ('error' in reg && reg.error) throw new Error(reg.error);
      setMsg({ ok: true, text: 'Uploaded as PENDING. Approve it below once permission and quality are confirmed.' });
      form.current?.reset();
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form ref={form} onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <Field label="Audio file (mp3 / m4a, max 50 MB)"><input type="file" name="file" accept=".mp3,.m4a,.aac,.ogg,.wav,audio/*" className={inputCls} required /></Field>
      <Field label="Audio language" hint="zh-HK = Hong Kong Cantonese"><input name="language" defaultValue={defaultLanguage === 'zh-Hant' ? 'zh-HK' : defaultLanguage} className={inputCls} /></Field>
      <Field label="Narrator credit"><input name="narrator" className={inputCls} placeholder="Name of the human narrator" /></Field>
      <Field label="Rights / permission note"><input name="rights" className={inputCls} placeholder="e.g. recorded by CEDAR staff, 2026-11" /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="music" /> Pre-mixed with background music (rights-cleared)</label>
      <label className="flex items-center gap-2 text-sm"><input type="radio" name="voice_kind" value="human" defaultChecked /> Human <input type="radio" name="voice_kind" value="synthetic" className="ml-3" /> Synthetic (must be disclosed)</label>
      <div className="sm:col-span-2">
        <button disabled={busy} className={btnCls}>{busy ? 'Uploading…' : 'Upload audio'}</button>
        {msg && <p role="status" className={`mt-2 text-sm ${msg.ok ? 'text-primary' : 'text-destructive'}`}>{msg.text}</p>}
      </div>
    </form>
  );
}
