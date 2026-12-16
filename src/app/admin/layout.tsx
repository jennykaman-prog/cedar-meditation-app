import Link from 'next/link';
import { requireEditor } from '@/lib/auth/guards';
import { Sidebar } from '@/components/admin/ui';
import { publicEnv } from '@/lib/config/env';

export const metadata = { title: 'Admin', robots: { index: false, follow: false } };

const ITEMS = [
  { href: '/admin', label: 'Analytics', adminOnly: true },
  { href: '/admin/meditations', label: 'Meditations' },
  { href: '/admin/import', label: 'Import' },
  { href: '/admin/taxonomy', label: 'Categories & tags' },
  { href: '/admin/recommendations', label: 'Recommendations & featured' },
  { href: '/admin/impact', label: 'Impact stories' },
  { href: '/admin/donations', label: 'Donation links', adminOnly: true },
  { href: '/admin/settings', label: 'Settings', adminOnly: true },
  { href: '/admin/users', label: 'Users & roles', adminOnly: true },
  { href: '/admin/audit', label: 'Audit log', adminOnly: true },
];

/** Every /admin page is gated here on the server; actions and RLS re-check independently. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { access } = await requireEditor();
  return (
    <div className="mx-auto min-h-dvh max-w-7xl gap-8 px-4 py-6 md:grid md:grid-cols-[14rem_1fr]">
      <aside className="mb-6 md:mb-0">
        <Link href="/" className="mb-4 block font-heading text-lg font-semibold text-primary">{publicEnv.appName}</Link>
        <p className="mb-3 truncate text-xs text-muted-foreground">{access.user?.email} · {access.isAdmin ? 'admin' : 'editor'}</p>
        <Sidebar items={ITEMS} isAdmin={access.isAdmin} />
        <Link href="/account" className="mt-4 inline-block text-sm text-muted-foreground underline underline-offset-4">← Account</Link>
      </aside>
      <div className="min-w-0 pb-16">{children}</div>
    </div>
  );
}
