'use client';
import { useState } from 'react';
import { importArticles } from '@/app/admin/actions';
import type { ImportSummary } from '@/lib/import/run';
import { Badge, btn2Cls, btnCls, inputCls } from './ui';

export function ImportTool({ csvTemplate }: { csvTemplate: string }) {
  const [text, setText] = useState('');
  const [format, setFormat] = useState<'csv' | 'json'>('csv');
  const [force, setForce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ summary?: ImportSummary; warnings: string[]; error?: string } | null>(null);
  const [previewed, setPreviewed] = useState(false);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setText(await f.text());
    setFormat(f.name.toLowerCase().endsWith('.json') ? 'json' : 'csv');
    setPreviewed(false);
    setResult(null);
  };
  const run = async (dryRun: boolean) => {
    setBusy(true);
    setResult(await importArticles({ text, format, dryRun, force }));
    setPreviewed(dryRun);
    setBusy(false);
  };
  const s = result?.summary;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">File (.csv UTF-8 or .json)<input type="file" accept=".csv,.json,text/csv,application/json" onChange={(e) => onFile(e.target.files?.[0])} className={inputCls} /></label>
        <label className="text-sm">Format<select value={format} onChange={(e) => setFormat(e.target.value as 'csv' | 'json')} className={inputCls}><option value="csv">CSV</option><option value="json">JSON</option></select></label>
        <a className={btn2Cls} href={`data:text/csv;charset=utf-8,${encodeURIComponent('﻿' + csvTemplate)}`} download="cedar-import-template.csv">CSV template</a>
      </div>
      <textarea value={text} onChange={(e) => { setText(e.target.value); setPreviewed(false); }} rows={8} placeholder="…or paste CSV / JSON here" className={`${inputCls} font-mono text-xs`} />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} /> Overwrite passages edited in the admin since their last import (force)</label>
      <div className="flex gap-2">
        <button disabled={busy || !text.trim()} onClick={() => run(true)} className={btn2Cls}>1. Preview &amp; validate</button>
        <button disabled={busy || !text.trim() || !previewed || !!s?.failed} onClick={() => run(false)} className={btnCls}>2. Import</button>
      </div>
      {previewed && s?.failed ? <p className="text-sm text-destructive">Fix the rows marked ERROR, then preview again. Import is disabled until the preview is clean.</p> : null}
      {result?.error && <p role="alert" className="text-sm text-destructive">{result.error}</p>}
      {result?.warnings.map((w) => <p key={w} className="text-sm text-muted-foreground">⚠ {w}</p>)}
      {s && (
        <div className="rounded-xl border p-4" role="status">
          <p className="mb-3 font-medium">{s.dryRun ? 'Preview (nothing written)' : 'Import complete'}: created {s.created} · updated {s.updated} · unchanged {s.unchanged} · skipped (edited) {s.skipped} · failed {s.failed}</p>
          <ul className="space-y-2 text-sm">
            {s.items.map((i) => (
              <li key={i.index} className="flex flex-wrap items-baseline gap-2">
                <Badge tone={i.action === 'error' || i.action === 'invalid' ? 'bad' : i.action === 'unchanged' ? 'muted' : i.action === 'skipped_edited' ? 'warn' : 'ok'}>{i.action}</Badge>
                <span>{i.title ?? `row ${i.index + 1}`}</span>{i.slug && <span className="text-xs text-muted-foreground">/m/{i.slug}</span>}
                {i.warnings.map((w) => <span key={w} className="text-xs text-muted-foreground">⚠ {w}</span>)}
                {i.errors.map((w) => <span key={w} className="text-xs text-destructive">ERROR: {w}</span>)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
