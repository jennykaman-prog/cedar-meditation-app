import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireEditor } from '@/lib/auth/guards';
import { MeditationForm } from '@/components/admin/meditation-form';
import { AudioUploader } from '@/components/admin/audio-manager';
import { Badge, btn2Cls, dangerCls, Notice, PageHeader, Panel } from '@/components/admin/ui';
import { approveTranslation, deleteAudio, deleteMeditation, setAudioStatus, setMeditationStatus } from '@/app/admin/actions';
import { publicEnv } from '@/lib/config/env';
import { resolveMediaUrl } from '@/lib/media/url';

/* eslint-disable @typescript-eslint/no-explicit-any */
export default async function EditMeditation({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase, access } = await requireEditor();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [{ data: med }, cats, tags, { data: trs }, { data: catLinks }, { data: tagLinks }, { data: audio }] = await Promise.all([
    supabase.from('meditations').select('*').eq('id', id).maybeSingle(),
    supabase.from('categories').select('*').order('sort_order'),
    supabase.from('tags').select('*').order('slug'),
    supabase.from('meditation_translations').select('*').eq('meditation_id', id).order('is_original', { ascending: false }),
    supabase.from('meditation_category_links').select('category_id').eq('meditation_id', id),
    supabase.from('meditation_tag_links').select('tag_id').eq('meditation_id', id),
    supabase.from('audio_assets').select('*').eq('meditation_id', id).order('created_at'),
  ]);
  if (!med) notFound();
  const language = sp.lang ?? trs?.find((t: any) => t.is_original)?.language ?? med.original_language;
  const tr = trs?.find((t: any) => t.language === language);

  return (
    <>
      <PageHeader title={tr?.title ?? med.slug}>
        <Link href={`/admin/meditations/${id}/preview`} className={btn2Cls}>Preview</Link>
        {med.status === 'published' && <a href={`${publicEnv.appUrl}/m/${med.slug}`} target="_blank" rel="noopener noreferrer" className={btn2Cls}>View live ↗</a>}
      </PageHeader>
      <Notice msg={sp.msg} error={sp.error} />

      <div className="mb-5 flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Versions:</span>
        {(trs ?? []).map((t: any) => (
          <Link key={t.language} href={`/admin/meditations/${id}?lang=${t.language}`} className={`rounded-full border px-3 py-1 text-sm ${t.language === language ? 'bg-accent' : 'hover:bg-muted'}`}>
            {t.language} {t.is_original && '(original)'} <Badge tone={t.status === 'published' ? 'ok' : 'warn'}>{t.status}</Badge>
          </Link>
        ))}
        <form className="flex items-center gap-1" action={`/admin/meditations/${id}`}>
          <input name="lang" placeholder="add language e.g. en" className="h-9 w-40 rounded-lg border bg-background px-2 text-sm" />
          <button className={btn2Cls}>Add</button>
        </form>
      </div>
      {!tr && <p className="mb-4 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">No {language} version yet. Fill the form to add one. Translations are never generated automatically; enter or paste an approved translation.</p>}

      <MeditationForm med={med} tr={tr} language={language} categories={cats.data ?? []} tags={tags.data ?? []} selectedCats={(catLinks ?? []).map((l: any) => l.category_id)} selectedTags={(tagLinks ?? []).map((l: any) => l.tag_id)} />

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Panel title="Publish controls">
          <div className="flex flex-wrap gap-2">
            {(['published', 'draft', 'archived'] as const).map((s) => (
              <form key={s} action={setMeditationStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={s} /><button className={btn2Cls} disabled={med.status === s}>{s === 'published' ? 'Publish' : s === 'draft' ? 'Unpublish (draft)' : 'Archive'}</button></form>
            ))}
          </div>
          {tr && (
            <form action={approveTranslation} className="mt-3 flex items-center gap-2 text-sm">
              <input type="hidden" name="meditation_id" value={id} /><input type="hidden" name="language" value={language} />
              <span>Approve this {language} version for readers:</span>
              <button name="status" value="published" className={btn2Cls}>Approve</button><button name="status" value="draft" className={btn2Cls}>Revert to draft</button>
            </form>
          )}
          {access.isAdmin && (
            <form action={deleteMeditation} className="mt-4"><input type="hidden" name="id" value={id} /><button className={dangerCls}>Delete meditation…</button><span className="ml-2 text-xs text-muted-foreground">Deletes all versions, audio records and links. Cannot be undone.</span></form>
          )}
        </Panel>

        <Panel title="Audio narration">
          {med.permission_status !== 'text_and_audio' && <p className="mb-3 rounded-lg bg-[oklch(0.94_0.06_85)] p-3 text-sm text-[oklch(0.35_0.07_70)] dark:bg-[oklch(0.33_0.05_85)] dark:text-[oklch(0.92_0.06_85)]">Audio adaptation permission is not confirmed. Set Permission to <b>text_and_audio</b> before approving audio.</p>}
          <ul className="mb-4 space-y-3">
            {(audio ?? []).map((a: any) => {
              const url = resolveMediaUrl(a.storage_bucket, a.object_key);
              return (
                <li key={a.id} className="rounded-lg border p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2"><Badge tone={a.status === 'approved' ? 'ok' : a.status === 'rejected' ? 'bad' : 'warn'}>{a.status}</Badge><span>{a.language}</span><span>{a.voice_kind}</span>{a.has_background_music && <span>+music</span>}{a.duration_seconds && <span>{Math.round(a.duration_seconds / 60 * 10) / 10} min</span>}</div>
                  {a.narrator_credit && <p className="mt-1 text-muted-foreground">{a.narrator_credit}</p>}
                  {url && <audio controls preload="none" src={url} className="mt-2 w-full" />}
                  <p className="mt-1 break-all text-xs text-muted-foreground">{a.storage_bucket}/{a.object_key}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(['approved', 'rejected', 'pending'] as const).filter((s) => s !== a.status).map((s) => (
                      <form key={s} action={setAudioStatus}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="meditation_id" value={id} /><input type="hidden" name="status" value={s} /><button className={btn2Cls}>{s === 'approved' ? 'Approve' : s === 'rejected' ? 'Reject' : 'Back to pending'}</button></form>
                    ))}
                    <form action={deleteAudio}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="meditation_id" value={id} /><button className={dangerCls}>Delete</button></form>
                  </div>
                </li>
              );
            })}
            {(audio ?? []).length === 0 && <li className="text-sm text-muted-foreground">No audio yet. Readers see an honest “Audio coming soon”.</li>}
          </ul>
          <AudioUploader meditationId={id} defaultLanguage={language} />
        </Panel>
      </div>
    </>
  );
}
