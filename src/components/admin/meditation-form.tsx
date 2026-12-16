import { saveMeditation } from '@/app/admin/actions';
import { btnCls, Field, inputCls, Panel } from './ui';
import { pickLabel } from '@/lib/content/types';

/* eslint-disable @typescript-eslint/no-explicit-any */
interface Props {
  med?: any; // meditations row (edit) or undefined (new)
  tr?: any; // translation row being edited
  language: string;
  categories: any[];
  tags: any[];
  selectedCats: string[];
  selectedTags: string[];
}

export function MeditationForm({ med, tr, language, categories, tags, selectedCats, selectedTags }: Props) {
  const isNew = !med;
  const imported = med && med.source_system !== 'manual';
  return (
    <form action={saveMeditation} className="space-y-5">
      {med && <input type="hidden" name="id" value={med.id} />}
      <input type="hidden" name="original_language" value={med?.original_language ?? language} />
      <Panel title={`Text (${language})`}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Language code" hint="e.g. zh-Hant, en, zh-HK"><input name="language" defaultValue={language} className={inputCls} required pattern="[a-z]{2,3}(-[A-Za-z0-9]{2,8})*" readOnly={!!med} /></Field>
          <Field label="Public URL slug" hint="Lower-case letters, numbers, dashes. Stable: /m/<slug>"><input name="slug" defaultValue={med?.slug ?? ''} className={inputCls} readOnly={!!med} /></Field>
        </div>
        <div className="mt-4 grid gap-4">
          <Field label="Title"><input name="title" defaultValue={tr?.title ?? ''} className={inputCls} required /></Field>
          <Field label="Subtitle"><input name="subtitle" defaultValue={tr?.subtitle ?? ''} className={inputCls} /></Field>
          <Field label="Body" hint="Blank line between paragraphs. A line starting with “## ” becomes a heading."><textarea name="body" defaultValue={tr?.body ?? ''} rows={14} className={`${inputCls} font-serif leading-7`} required /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Author"><input name="author" defaultValue={tr?.author ?? ''} className={inputCls} /></Field>
            <Field label="Translator (translations only)"><input name="translator" defaultValue={tr?.translator ?? ''} className={inputCls} /></Field>
          </div>
          <Field label="Author bio"><textarea name="author_bio" defaultValue={tr?.author_bio ?? ''} rows={2} className={inputCls} /></Field>
          <Field label="Scripture references" hint="One per line, exactly as in the source."><textarea name="scripture_references" defaultValue={(tr?.scripture_references ?? []).join('\n')} rows={2} className={inputCls} /></Field>
          <Field label="Scripture passage text" hint="Only if the source includes the quoted passage. Never type scripture from memory."><textarea name="scripture_passage" defaultValue={tr?.scripture_passage ?? ''} rows={4} className={inputCls} /></Field>
          <Field label="Reflection questions" hint="One per line. Only questions present in the source."><textarea name="reflection_questions" defaultValue={(tr?.reflection_questions ?? []).join('\n')} rows={3} className={inputCls} /></Field>
          <Field label="Weekly practice (本週實踐)"><textarea name="practice" defaultValue={tr?.practice ?? ''} rows={3} className={inputCls} /></Field>
          <Field label="Closing reflection" hint="Optional; only if provided by CEDAR."><textarea name="closing_reflection" defaultValue={tr?.closing_reflection ?? ''} rows={2} className={inputCls} /></Field>
          <Field label="Summary"><textarea name="summary" defaultValue={tr?.summary ?? ''} rows={2} className={inputCls} /></Field>
        </div>
      </Panel>

      <Panel title="Publication, source and permission">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Meditation status"><select name="status" defaultValue={med?.status ?? 'draft'} className={inputCls}><option>draft</option><option>published</option><option>archived</option></select></Field>
          <Field label="This language version"><select name="translation_status" defaultValue={tr?.status ?? 'draft'} className={inputCls}><option>draft</option><option>published</option><option>archived</option></select></Field>
          <Field label="Permission" hint="Publishing requires text permission; audio approval requires text_and_audio.">
            <select name="permission_status" defaultValue={med?.permission_status ?? 'unconfirmed'} className={inputCls}><option>unconfirmed</option><option>text_only</option><option>text_and_audio</option><option>denied</option></select>
          </Field>
        </div>
        <div className="mt-4 grid gap-4">
          <Field label="Permission note / basis"><textarea name="permission_note" defaultValue={med?.permission_note ?? ''} rows={2} className={inputCls} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Original source URL"><input name="source_url" defaultValue={med?.source_url ?? ''} className={inputCls} /></Field>
            <Field label="Original publication date"><input type="date" name="original_published_at" defaultValue={med?.original_published_at ?? ''} className={inputCls} /></Field>
          </div>
          <Field label="Attribution"><input name="attribution" defaultValue={med?.attribution ?? ''} className={inputCls} /></Field>
        </div>
        {imported && <p className="mt-3 text-xs text-muted-foreground">Imported from {med.source_system} ({med.source_id}). Edits made here are protected from being overwritten by re-imports.</p>}
      </Panel>

      <Panel title="Categories and tags">
        <div className="grid gap-6 sm:grid-cols-2">
          <fieldset><legend className="mb-2 text-sm font-medium">Categories</legend>
            {categories.map((c) => <label key={c.id} className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" name="categories" value={c.id} defaultChecked={selectedCats.includes(c.id)} /> {pickLabel(c.name, 'zh-Hant')}{!c.is_active && ' (inactive)'}</label>)}
          </fieldset>
          <fieldset><legend className="mb-2 text-sm font-medium">Tags</legend>
            <div className="max-h-56 overflow-y-auto">{tags.map((t) => <label key={t.id} className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" name="tags" value={t.id} defaultChecked={selectedTags.includes(t.id)} /> {pickLabel(t.name, 'zh-Hant')}</label>)}</div>
          </fieldset>
        </div>
      </Panel>
      <button type="submit" className={btnCls}>{isNew ? 'Create meditation' : 'Save changes'}</button>
    </form>
  );
}
