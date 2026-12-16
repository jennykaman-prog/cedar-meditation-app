import Link from 'next/link';
import type { ReactNode } from 'react';

export const inputCls = 'mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm';
export const btnCls = 'inline-flex h-10 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50';
export const btn2Cls = 'inline-flex h-10 items-center justify-center rounded-lg border px-4 text-sm hover:bg-muted';
export const dangerCls = 'inline-flex h-10 items-center justify-center rounded-lg border border-destructive/40 px-4 text-sm text-destructive hover:bg-destructive/10';

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <div className="ml-auto flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function Panel({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border bg-card p-5 ${className}`}>
      {title && <h2 className="mb-3 text-base font-semibold">{title}</h2>}
      {children}
    </section>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function Notice({ msg, error }: { msg?: string; error?: string }) {
  if (!msg && !error) return null;
  return (
    <p role={error ? 'alert' : 'status'} className={`mb-4 rounded-lg border px-4 py-3 text-sm ${error ? 'border-destructive/40 bg-destructive/10 text-destructive' : 'border-primary/30 bg-accent/60'}`}>
      {error ?? msg}
    </p>
  );
}

export function Badge({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'ok' | 'warn' | 'bad' }) {
  const t = { muted: 'bg-muted text-muted-foreground', ok: 'bg-accent text-accent-foreground', warn: 'bg-[oklch(0.93_0.07_85)] text-[oklch(0.4_0.08_70)] dark:bg-[oklch(0.35_0.06_85)] dark:text-[oklch(0.9_0.08_85)]', bad: 'bg-destructive/15 text-destructive' }[tone];
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs ${t}`}>{children}</span>;
}

export function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-xl border">
      <table className="w-full text-left text-sm">
        <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
          <tr>{head.map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y">{children}</tbody>
      </table>
    </div>
  );
}

export const Td = ({ children, className = '' }: { children?: ReactNode; className?: string }) => <td className={`px-4 py-2.5 align-top ${className}`}>{children}</td>;

export function Sidebar({ items, isAdmin }: { items: { href: string; label: string; adminOnly?: boolean }[]; isAdmin: boolean }) {
  return (
    <nav aria-label="Admin" className="flex gap-1 overflow-x-auto md:flex-col md:overflow-visible">
      {items.filter((i) => !i.adminOnly || isAdmin).map((i) => (
        <Link key={i.href} href={i.href} className="whitespace-nowrap rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">{i.label}</Link>
      ))}
    </nav>
  );
}
