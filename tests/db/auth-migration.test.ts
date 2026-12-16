import { describe, it, expect } from 'vitest';
import { exportAuthUsers, importAuthUsers, type AdminApi } from '../../scripts/lib/auth-migration';

const SOURCE_USERS: Record<string, { email: string; confirmed: boolean }> = {
  'a1': { email: 'one@example.test', confirmed: true },
  'a2': { email: 'two@example.test', confirmed: false },
  'other-app-user': { email: 'someone-from-another-app@example.test', confirmed: true },
};

const source = (): AdminApi & { calls: string[] } => {
  const calls: string[] = [];
  return {
    calls,
    async getUserById(id) {
      calls.push(`get:${id}`);
      const u = SOURCE_USERS[id];
      return { user: u ? { id, email: u.email, email_confirmed_at: u.confirmed ? '2026-01-01T00:00:00Z' : null, created_at: '2026-01-01T00:00:00Z', app_metadata: { providers: ['email'] } } : null };
    },
    async createUser() { throw new Error('source is read-only'); },
    async generateRecoveryLink() { throw new Error('source is read-only'); },
  };
};

const target = () => {
  const created: { id?: string; email: string; email_confirm: boolean }[] = [];
  const api: AdminApi = {
    async getUserById() { throw new Error('not used'); },
    async createUser(input) {
      if (input.email === 'two@example.test' && created.some((c) => c.email === input.email)) return { id: null, error: 'already registered' };
      created.push(input);
      return { id: input.id ?? `new-${created.length}` };
    },
    async generateRecoveryLink(email) { return { link: `https://example.test/recover?e=${encodeURIComponent(email)}` }; },
  };
  return { api, created };
};

describe('auth migration (identity only; no passwords, no other apps)', () => {
  it('exports ONLY the auth users that have a CEDAR profile', async () => {
    const api = source();
    const r = await exportAuthUsers(api, ['a1', 'a2', 'ghost']);
    expect(r.users.map((u) => u.id)).toEqual(['a1', 'a2']);
    expect(r.missing).toEqual(['ghost']);
    expect(api.calls).not.toContain('get:other-app-user');
    expect(JSON.stringify(r)).not.toMatch(/password|hash|token/i);
  });

  it('records email verification state and providers', async () => {
    const r = await exportAuthUsers(source(), ['a1', 'a2']);
    expect(r.users.map((u) => u.email_confirmed)).toEqual([true, false]);
    expect(r.users[0].providers).toEqual(['email']);
  });

  it('dry-run creates nothing and never calls the admin API', async () => {
    const { api, created } = target();
    const ex = await exportAuthUsers(source(), ['a1', 'a2']);
    const out = await importAuthUsers(api, ex, { dryRun: true, preserveIds: false, makeRecoveryLinks: true });
    expect(created).toHaveLength(0);
    expect(out.recoveryLinks).toHaveLength(0);
  });

  it('re-creates users with new ids, keeps verification status and builds the id map', async () => {
    const { api, created } = target();
    const ex = await exportAuthUsers(source(), ['a1', 'a2']);
    const out = await importAuthUsers(api, ex, { dryRun: false, preserveIds: false, makeRecoveryLinks: true });
    expect(out.map).toEqual({ a1: 'new-1', a2: 'new-2' });
    expect(created.map((c) => c.email_confirm)).toEqual([true, false]);
    expect(created.every((c) => c.id === undefined)).toBe(true);
    expect(out.recoveryLinks.map((l) => l.email)).toEqual(['one@example.test', 'two@example.test']);
  });

  it('can preserve user ids so CEDAR links need no remapping', async () => {
    const { api, created } = target();
    const ex = await exportAuthUsers(source(), ['a1']);
    const out = await importAuthUsers(api, ex, { dryRun: false, preserveIds: true, makeRecoveryLinks: false });
    expect(created[0].id).toBe('a1');
    expect(out.map).toEqual({ a1: 'a1' });
  });

  it('reports users it cannot create instead of guessing', async () => {
    const { api } = target();
    const ex = await exportAuthUsers(source(), ['a2']);
    ex.users.push({ id: 'phone', email: null, email_confirmed: false, providers: ['phone'], created_at: '', last_sign_in_at: null });
    await importAuthUsers(api, ex, { dryRun: false, preserveIds: false, makeRecoveryLinks: false });
    const again = await importAuthUsers(api, ex, { dryRun: false, preserveIds: false, makeRecoveryLinks: false });
    expect(again.skipped.map((s) => s.id).sort()).toEqual(['a2', 'phone']);
  });
});
