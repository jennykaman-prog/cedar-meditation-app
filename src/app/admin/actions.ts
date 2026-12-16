'use server';
import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin, requireEditor } from '@/lib/auth/guards';
import { createServiceClient } from '@/lib/supabase/service';
import { estimateMinutes } from '@/lib/content/logic';
import { validateArticles, type ImportArticle } from '@/lib/import/schema';
import { runImport, type ImportSummary } from '@/lib/import/run';
import { parseArticlesCsv } from '@/lib/import/csv';

/* Every action re-checks the caller's role on the server; RLS enforces it again in the database. */
const str = (fd: FormData, k: string) => (fd.get(k)?.toString() ?? '').trim();
const opt = (fd: FormData, k: string) => str(fd, k) || null;
const lines = (fd: FormData, k: string) => str(fd, k).split('\n').map((l) => l.trim()).filter(Boolean);
const go = (path: string, p: { msg?: string; error?: string; lang?: string } = {}): never => {
  const q = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]);
  redirect(q.size ? `${path}?${q}` : path);
};
const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

// ------------------------------------------------------------------ meditations
export async function saveMeditation(fd: FormData) {
  const { supabase } = await requireEditor();
  let id = str(fd, 'id');
  const language = str(fd, 'language') || 'zh-Hant';
  const originalLanguage = str(fd, 'original_language') || language;
  const title = str(fd, 'title');
  const body = str(fd, 'body');
  if (!title || !body) return go(id ? `/admin/meditations/${id}` : '/admin/meditations/new', { error: 'Title and body are required.', lang: language });

  const med = {
    slug: slugify(str(fd, 'slug')) || undefined,
    original_language: originalLanguage,
    status: str(fd, 'status') || 'draft',
    permission_status: str(fd, 'permission_status') || 'unconfirmed',
    permission_note: opt(fd, 'permission_note'),
    source_url: opt(fd, 'source_url'),
    attribution: opt(fd, 'attribution'),
    original_published_at: opt(fd, 'original_published_at'),
  };
  if (language === originalLanguage) Object.assign(med, { estimated_reading_minutes: estimateMinutes(body, language) });

  if (!id) {
    const { data, error } = await supabase.from('meditations').insert({ ...med, slug: med.slug ?? `m-${randomUUID().slice(0, 8)}`, source_system: 'manual' }).select('id').single();
    if (error) return go('/admin/meditations/new', { error: error.message, lang: language });
    id = data.id;
  } else {
    const { error } = await supabase.from('meditations').update(med).eq('id', id);
    if (error) return go(`/admin/meditations/${id}`, { error: error.message, lang: language });
  }

  const tr = {
    meditation_id: id,
    language,
    is_original: language === originalLanguage,
    title,
    subtitle: opt(fd, 'subtitle'),
    summary: opt(fd, 'summary'),
    body,
    author: opt(fd, 'author'),
    author_bio: opt(fd, 'author_bio'),
    translator: opt(fd, 'translator'),
    scripture_references: lines(fd, 'scripture_references'),
    scripture_passage: opt(fd, 'scripture_passage'),
    reflection_questions: lines(fd, 'reflection_questions'),
    practice: opt(fd, 'practice'),
    closing_reflection: opt(fd, 'closing_reflection'),
    status: str(fd, 'translation_status') || 'draft',
  };
  const { error: trErr } = await supabase.from('meditation_translations').upsert(tr, { onConflict: 'meditation_id,language' });
  if (trErr) return go(`/admin/meditations/${id}`, { error: trErr.message, lang: language });

  await supabase.from('meditation_category_links').delete().eq('meditation_id', id);
  const cats = fd.getAll('categories').map(String).filter(Boolean);
  if (cats.length) await supabase.from('meditation_category_links').insert(cats.map((category_id) => ({ meditation_id: id, category_id })));
  await supabase.from('meditation_tag_links').delete().eq('meditation_id', id);
  const tags = fd.getAll('tags').map(String).filter(Boolean);
  if (tags.length) await supabase.from('meditation_tag_links').insert(tags.map((tag_id) => ({ meditation_id: id, tag_id })));

  revalidatePath('/', 'layout');
  return go(`/admin/meditations/${id}`, { msg: 'Saved.', lang: language });
}

export async function setMeditationStatus(fd: FormData) {
  const { supabase } = await requireEditor();
  const id = str(fd, 'id');
  const status = str(fd, 'status');
  const { error } = await supabase.from('meditations').update({ status }).eq('id', id);
  if (!error) await supabase.from('meditation_translations').update({ status: status === 'published' ? 'published' : status === 'archived' ? 'archived' : 'draft' }).eq('meditation_id', id).eq('is_original', true);
  revalidatePath('/', 'layout');
  return go(`/admin/meditations/${id}`, error ? { error: error.message } : { msg: `Status set to ${status}.` });
}

export async function deleteMeditation(fd: FormData) {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from('meditations').delete().eq('id', str(fd, 'id'));
  revalidatePath('/', 'layout');
  return go('/admin/meditations', error ? { error: error.message } : { msg: 'Meditation deleted.' });
}

export async function approveTranslation(fd: FormData) {
  const { supabase } = await requireEditor();
  const id = str(fd, 'meditation_id');
  const { error } = await supabase.from('meditation_translations').update({ status: str(fd, 'status'), reviewed_at: new Date().toISOString() }).eq('meditation_id', id).eq('language', str(fd, 'language'));
  revalidatePath('/', 'layout');
  return go(`/admin/meditations/${id}`, error ? { error: error.message, lang: str(fd, 'language') } : { msg: 'Translation updated.', lang: str(fd, 'language') });
}

// ------------------------------------------------------------------ audio (direct-to-storage; bypasses the 4.5MB function limit)
const AUDIO_TYPES: Record<string, string> = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', wav: 'audio/wav' };
const MAX_AUDIO = 50 * 1024 * 1024; // Supabase Free plan per-object limit

export async function createAudioUpload(input: { meditationId: string; language: string; filename: string; size: number }) {
  await requireEditor();
  const ext = input.filename.split('.').pop()?.toLowerCase() ?? '';
  if (!AUDIO_TYPES[ext]) return { error: 'Unsupported file type. Use mp3, m4a, aac, ogg or wav.' };
  if (input.size > MAX_AUDIO) return { error: 'File is larger than 50 MB (Supabase Free plan limit). Use a lower bitrate mp3/m4a.' };
  if (!/^[0-9a-f-]{36}$/.test(input.meditationId) || !/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(input.language)) return { error: 'Invalid request.' };
  const bucket = 'cedar-audio';
  const path = `meditations/${input.meditationId}/${input.language}/${randomUUID()}.${ext}`; // unguessable key
  const { data, error } = await createServiceClient().storage.from(bucket).createSignedUploadUrl(path);
  if (error) return { error: error.message };
  return { bucket, path, token: data.token, mimeType: AUDIO_TYPES[ext] };
}

export async function registerAudio(input: { meditationId: string; language: string; bucket: string; path: string; mimeType: string; size: number; durationSeconds: number | null; narrator: string; voiceKind: 'human' | 'synthetic'; hasMusic: boolean; rightsNote: string }) {
  const { supabase } = await requireEditor();
  if (!input.path.startsWith(`meditations/${input.meditationId}/`) || input.bucket !== 'cedar-audio') return { error: 'Invalid object key.' };
  const { error } = await supabase.from('audio_assets').insert({
    meditation_id: input.meditationId, language: input.language, storage_bucket: input.bucket, object_key: input.path, mime_type: input.mimeType,
    size_bytes: input.size, duration_seconds: input.durationSeconds && input.durationSeconds > 0 ? Math.round(input.durationSeconds) : null,
    narrator_credit: input.narrator || null, voice_kind: input.voiceKind, has_background_music: input.hasMusic, rights_note: input.rightsNote || null, status: 'pending',
  });
  if (error) return { error: error.message };
  revalidatePath(`/admin/meditations/${input.meditationId}`);
  return { ok: true };
}

export async function setAudioStatus(fd: FormData) {
  const { supabase } = await requireEditor();
  const meditationId = str(fd, 'meditation_id');
  const status = str(fd, 'status');
  const patch: Record<string, unknown> = { status };
  if (status === 'approved') patch.approved_at = new Date().toISOString();
  const { error } = await supabase.from('audio_assets').update(patch).eq('id', str(fd, 'id'));
  revalidatePath('/', 'layout');
  return go(`/admin/meditations/${meditationId}`, error ? { error: error.message } : { msg: `Audio ${status}.` });
}

export async function deleteAudio(fd: FormData) {
  const { supabase } = await requireEditor();
  const id = str(fd, 'id');
  const meditationId = str(fd, 'meditation_id');
  const { data } = await supabase.from('audio_assets').select('storage_bucket, object_key').eq('id', id).maybeSingle();
  const { error } = await supabase.from('audio_assets').delete().eq('id', id);
  if (!error && data) await createServiceClient().storage.from(data.storage_bucket).remove([data.object_key]);
  revalidatePath('/', 'layout');
  return go(`/admin/meditations/${meditationId}`, error ? { error: error.message } : { msg: 'Audio removed.' });
}

// ------------------------------------------------------------------ taxonomy, featured, rules
export async function saveTaxonomy(fd: FormData) {
  const { supabase } = await requireEditor();
  const table = str(fd, 'kind') === 'tag' ? 'tags' : 'categories';
  const name: Record<string, string> = {};
  for (const l of ['zh-Hant', 'en']) if (str(fd, `name_${l}`)) name[l] = str(fd, `name_${l}`);
  const slug = slugify(str(fd, 'slug'));
  if (!slug || !Object.keys(name).length) return go('/admin/taxonomy', { error: 'Slug and at least one name are required.' });
  const row: Record<string, unknown> = { slug, name, is_active: fd.get('is_active') === 'on' };
  if (table === 'categories') row.sort_order = Number(str(fd, 'sort_order')) || 0;
  const { error } = await supabase.from(table).upsert(row, { onConflict: 'slug' });
  revalidatePath('/', 'layout');
  return go('/admin/taxonomy', error ? { error: error.message } : { msg: 'Saved.' });
}

export async function setFeatured(fd: FormData) {
  const { supabase } = await requireEditor();
  const date = str(fd, 'feature_date');
  const meditation_id = str(fd, 'meditation_id');
  if (!date || !meditation_id) return go('/admin/recommendations', { error: 'Choose a date and a meditation.' });
  await supabase.from('featured_content').delete().eq('slot', 'daily').eq('feature_date', date);
  const { error } = await supabase.from('featured_content').insert({ meditation_id, slot: 'daily', feature_date: date });
  revalidatePath('/');
  return go('/admin/recommendations', error ? { error: error.message } : { msg: 'Daily meditation scheduled.' });
}
export async function removeFeatured(fd: FormData) {
  const { supabase } = await requireEditor();
  await supabase.from('featured_content').delete().eq('id', str(fd, 'id'));
  revalidatePath('/');
  return go('/admin/recommendations', { msg: 'Removed.' });
}

export async function saveRule(fd: FormData) {
  const { supabase } = await requireEditor();
  const type = str(fd, 'target_type');
  const row = {
    feeling_id: str(fd, 'feeling_id'),
    target_type: type,
    category_id: type === 'category' ? str(fd, 'category_id') || null : null,
    tag_id: type === 'tag' ? str(fd, 'tag_id') || null : null,
    meditation_id: type === 'meditation' ? str(fd, 'meditation_id') || null : null,
    weight: Math.min(10, Math.max(1, Number(str(fd, 'weight')) || 1)),
    is_active: true,
  };
  const { error } = await supabase.from('recommendation_rules').insert(row);
  return go('/admin/recommendations', error ? { error: error.message } : { msg: 'Rule added.' });
}
export async function toggleRule(fd: FormData) {
  const { supabase } = await requireEditor();
  if (str(fd, 'delete')) await supabase.from('recommendation_rules').delete().eq('id', str(fd, 'id'));
  else await supabase.from('recommendation_rules').update({ is_active: str(fd, 'active') === 'true' }).eq('id', str(fd, 'id'));
  return go('/admin/recommendations', { msg: 'Updated.' });
}

// ------------------------------------------------------------------ donations, settings, impact stories
export async function saveDonationLink(fd: FormData) {
  const { supabase } = await requireAdmin();
  const key = slugify(str(fd, 'key')).replace(/-/g, '_');
  const label: Record<string, string> = {};
  for (const l of ['zh-Hant', 'en']) if (str(fd, `label_${l}`)) label[l] = str(fd, `label_${l}`);
  const url = str(fd, 'url');
  if (!key || !Object.keys(label).length || !/^https:\/\//i.test(url)) return go('/admin/donations', { error: 'Key, a label and an https:// URL are required.' });
  const { error } = await supabase.from('donation_links').upsert({ key, kind: str(fd, 'kind') || 'general', label, url, is_active: fd.get('is_active') === 'on', sort_order: Number(str(fd, 'sort_order')) || 0 }, { onConflict: 'key' });
  revalidatePath('/', 'layout');
  return go('/admin/donations', error ? { error: error.message } : { msg: 'Saved.' });
}
export async function deleteDonationLink(fd: FormData) {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from('donation_links').delete().eq('id', str(fd, 'id'));
  revalidatePath('/', 'layout');
  return go('/admin/donations', error ? { error: error.message } : { msg: 'Deleted.' });
}

export async function saveSetting(fd: FormData) {
  const { supabase } = await requireAdmin();
  const key = str(fd, 'key');
  let value: unknown;
  try {
    value = JSON.parse(str(fd, 'value'));
  } catch {
    return go('/admin/settings', { error: `Invalid JSON for ${key}.` });
  }
  const { error } = await supabase.from('app_settings').update({ value }).eq('key', key);
  revalidatePath('/', 'layout');
  return go('/admin/settings', error ? { error: error.message } : { msg: `${key} saved.` });
}

export async function saveImpactStory(fd: FormData) {
  const { supabase, access } = await requireEditor();
  const id = str(fd, 'id');
  const row: Record<string, unknown> = {
    slug: slugify(str(fd, 'slug')) || `story-${randomUUID().slice(0, 8)}`,
    language: str(fd, 'language') || 'zh-Hant',
    title: str(fd, 'title'), summary: opt(fd, 'summary'), body: str(fd, 'body'),
    source_url: opt(fd, 'source_url'), verification_note: opt(fd, 'verification_note'),
    donation_link_id: opt(fd, 'donation_link_id'),
    status: str(fd, 'status') || 'draft',
  };
  if (access.isAdmin) row.verified = fd.get('verified') === 'on'; // only admins may verify (DB trigger enforces too)
  const q = id ? supabase.from('impact_stories').update(row).eq('id', id) : supabase.from('impact_stories').insert(row);
  const { error } = await q;
  revalidatePath('/about');
  return go('/admin/impact', error ? { error: error.message } : { msg: 'Saved.' });
}
export async function deleteImpactStory(fd: FormData) {
  const { supabase } = await requireAdmin();
  await supabase.from('impact_stories').delete().eq('id', str(fd, 'id'));
  revalidatePath('/about');
  return go('/admin/impact', { msg: 'Deleted.' });
}

// ------------------------------------------------------------------ roles
export async function grantRole(fd: FormData) {
  const { supabase } = await requireAdmin();
  const authId = str(fd, 'auth_user_id');
  if (!/^[0-9a-f-]{36}$/i.test(authId)) return go('/admin/users', { error: 'Invalid user id.' });
  const { error } = await supabase.rpc('grant_role', { p_auth_user_id: authId, p_role: str(fd, 'role') });
  return go('/admin/users', error ? { error: error.message } : { msg: 'Role granted.' });
}
export async function revokeRole(fd: FormData) {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc('revoke_role', { p_profile_id: str(fd, 'profile_id'), p_role: str(fd, 'role') });
  return go('/admin/users', error ? { error: error.message } : { msg: 'Role revoked.' });
}

// ------------------------------------------------------------------ bulk import (CSV / JSON) with preview
export async function importArticles(input: { text: string; format: 'csv' | 'json'; dryRun: boolean; force: boolean }): Promise<{ summary?: ImportSummary; warnings: string[]; error?: string }> {
  const { supabase } = await requireEditor();
  if (input.text.length > 2_000_000) return { warnings: [], error: 'File too large (2 MB max).' };
  let records: unknown[];
  const warnings: string[] = [];
  try {
    if (input.format === 'csv') {
      const r = parseArticlesCsv(input.text);
      records = r.records;
      warnings.push(...r.warnings);
    } else {
      const j = JSON.parse(input.text);
      records = Array.isArray(j) ? j : (j.articles ?? []);
    }
  } catch (e) {
    return { warnings, error: `Could not parse file: ${(e as Error).message}` };
  }
  if (records.length > 200) return { warnings, error: 'Import at most 200 articles at a time.' };
  const summary = await runImport(validateArticles(records), async (a: ImportArticle, o) => {
    const { data, error } = await supabase.rpc('import_meditation', { p: a, p_dry_run: o.dryRun, p_force: o.force });
    if (error) throw new Error(error.message);
    return data;
  }, { dryRun: input.dryRun, force: input.force });
  if (!input.dryRun) {
    await supabase.from('import_runs').insert({ source: `admin-${input.format}`, dry_run: false, finished_at: new Date().toISOString(), created: summary.created, updated: summary.updated, unchanged: summary.unchanged, skipped: summary.skipped, failed: summary.failed, report: summary.items });
    revalidatePath('/', 'layout');
  }
  return { summary, warnings };
}
