import Link from 'next/link';
import { requireAdmin } from '@/lib/auth/guards';
import { formatSeconds, parseRange } from '@/lib/analytics/range';
import { AnalyticsCharts } from '@/components/admin/analytics-charts';
import { btn2Cls, btnCls, inputCls, Notice, PageHeader, Panel, Table, Td } from '@/components/admin/ui';
import { pickLabel } from '@/lib/content/types';

/* eslint-disable @typescript-eslint/no-explicit-any */
type SP = Record<string, string | undefined>;

function Kpi({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const r = parseRange(sp);
  const category = sp.category || null;
  const language = sp.language || null;
  const mode = sp.mode === 'read' || sp.mode === 'listen' ? sp.mode : null;
  const args = { p_from: r.from, p_to: r.to, p_category: category, p_language: language, p_mode: mode };

  const [cats, ov, ts, bm, bc] = await Promise.all([
    supabase.from('categories').select('id, slug, name').order('sort_order'),
    supabase.rpc('analytics_overview', args),
    supabase.rpc('analytics_timeseries', args),
    supabase.rpc('analytics_by_meditation', args),
    supabase.rpc('analytics_by_category', { p_from: r.from, p_to: r.to, p_language: language, p_mode: mode }),
  ]);
  const error = ov.error?.message ?? ts.error?.message ?? bm.error?.message;
  const o: any = ov.data ?? {};
  const days = ((ts.data ?? []) as any[]).map((d) => ({ day: d.day, views: Number(d.views), unique_viewers: Number(d.unique_viewers), active_visitors: Number(d.active_visitors), reading_minutes: Math.round((Number(d.reading_seconds) / 60) * 10) / 10, listening_minutes: Math.round((Number(d.listening_seconds) / 60) * 10) / 10 }));
  const catRows = ((bc.data ?? []) as any[]).map((c) => ({ name: pickLabel(c.name, 'zh-Hant'), views: Number(c.views), unique_viewers: Number(c.unique_viewers) }));
  const qs = new URLSearchParams(Object.entries({ range: sp.range, from: sp.from, to: sp.to, category: sp.category, language: sp.language, mode: sp.mode }).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <>
      <PageHeader title="Analytics">
        <a className={btn2Cls} href={`/admin/analytics/export?type=daily&${qs}`}>Export daily CSV</a>
        <a className={btn2Cls} href={`/admin/analytics/export?type=articles&${qs}`}>Export per-article CSV</a>
      </PageHeader>
      <Notice error={error} />
      <form className="mb-6 grid items-end gap-3 rounded-xl border bg-card p-4 sm:grid-cols-3 lg:grid-cols-6" method="get">
        <label className="text-xs">Range<select name="range" defaultValue={r.preset} className={inputCls}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="custom">Custom…</option></select></label>
        <label className="text-xs">From<input type="date" name="from" defaultValue={r.fromDate} className={inputCls} /></label>
        <label className="text-xs">To<input type="date" name="to" defaultValue={r.toDate} className={inputCls} /></label>
        <label className="text-xs">Category<select name="category" defaultValue={category ?? ''} className={inputCls}><option value="">All</option>{cats.data?.map((c: any) => <option key={c.id} value={c.id}>{pickLabel(c.name, 'zh-Hant')}</option>)}</select></label>
        <label className="text-xs">Language<select name="language" defaultValue={language ?? ''} className={inputCls}><option value="">All</option><option value="zh-Hant">zh-Hant</option><option value="en">en</option><option value="zh-HK">zh-HK</option></select></label>
        <label className="text-xs">Reading / listening<select name="mode" defaultValue={mode ?? ''} className={inputCls}><option value="">Both</option><option value="read">Reading</option><option value="listen">Listening</option></select></label>
        <div className="flex gap-2 sm:col-span-3 lg:col-span-6"><button className={btnCls}>Apply</button><Link href="/admin" className={btn2Cls}>Reset</Link><span className="self-center text-xs text-muted-foreground">{r.label} · Hong Kong time</span></div>
      </form>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Active visitors" value={o.active_visitors ?? 0} hint="distinct anonymous visitor ids" />
        <Kpi label="New visitors" value={o.new_visitors ?? 0} hint="first-ever event in range" />
        <Kpi label="New accounts" value={o.new_registered_users ?? 0} hint="registered in range (not filtered)" />
        <Kpi label="Return visitors" value={o.return_visitors ?? 0} hint="active on 2+ days" />
        <Kpi label="Meditation sessions" value={o.meditation_sessions ?? 0} hint="passage opened per browser session" />
        <Kpi label="Content views" value={o.views ?? 0} />
        <Kpi label="Unique viewers" value={o.unique_viewers ?? 0} />
        <Kpi label="Avg engaged reading" value={formatSeconds(o.avg_engaged_reading_seconds ?? 0)} hint="active, visible time per reading session" />
        <Kpi label="Avg listening" value={formatSeconds(o.avg_listening_seconds ?? 0)} hint="seconds actually played" />
        <Kpi label="Reading completions" value={o.reading_completions ?? 0} />
        <Kpi label="Audio completions" value={o.audio_completions ?? 0} />
        <Kpi label="Favourite actions" value={o.favorite_actions ?? 0} />
        <Kpi label="Share actions" value={o.share_actions ?? 0} />
        <Kpi label="Donation-link clicks" value={o.donation_link_clicks ?? 0} hint="clicks, NOT confirmed donations" />
      </div>

      <div className="mt-6"><AnalyticsCharts days={days} cats={catRows} /></div>

      <h2 className="mb-3 mt-8 text-lg font-semibold">Per-article metrics</h2>
      <Table head={['Title', 'Views', 'Unique', 'Avg reading', 'Avg listening', 'Completion', 'Favourites', 'Shares']}>
        {((bm.data ?? []) as any[]).map((m) => (
          <tr key={m.meditation_id}>
            <Td><Link className="text-primary hover:underline" href={`/admin/meditations/${m.meditation_id}`}>{m.title}</Link></Td>
            <Td className="tabular-nums">{m.views}</Td><Td className="tabular-nums">{m.unique_viewers}</Td>
            <Td>{formatSeconds(Number(m.avg_reading_seconds))}</Td><Td>{formatSeconds(Number(m.avg_listening_seconds))}</Td>
            <Td>{Math.round(Number(m.completion_rate) * 100)}%</Td><Td className="tabular-nums">{m.favorite_actions}</Td><Td className="tabular-nums">{m.share_actions}</Td>
          </tr>
        ))}
      </Table>
      <Panel className="mt-6" title="Definitions">
        <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">
          <li><b>Engaged reading</b>: seconds the page was visible AND the reader interacted (scroll/touch/keys) within 30 s; paused tabs never count.</li>
          <li><b>Listening</b>: media seconds actually played; paused, buffering and seeked-over time are excluded.</li>
          <li><b>Completion</b>: reading = scrolled to the end with enough engaged time; audio = reached ≥95% / ended. Rate = sessions completing ÷ sessions viewing.</li>
          <li>No feeling/mood selections are ever recorded. Visitor ids are random and browser-local. See ANALYTICS.md.</li>
        </ul>
      </Panel>
    </>
  );
}
