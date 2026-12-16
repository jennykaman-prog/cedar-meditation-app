/**
 * Supabase Auth is NOT part of the cedar schema and does NOT migrate with it. What this module can and cannot do:
 *
 *  CAN:  export the identity facts (id, email, verification state, providers) of ONLY the auth users that have a
 *        CEDAR profile; re-create those users in a new project; optionally keep the same user ids; produce the
 *        old->new id map that `db:restore --auth-map` uses to re-link CEDAR data; produce password-reset links.
 *  CANNOT: transfer passwords (the Admin API exposes no password hashes), active sessions (all users must sign in
 *        again), or OAuth/social provider links (users re-link by signing in with the provider on the new project).
 *
 * The Supabase Admin API is injected so this logic is unit-testable without a live project.
 */
export interface AuthUserRecord {
  id: string;
  email: string | null;
  email_confirmed: boolean;
  providers: string[];
  created_at: string;
  last_sign_in_at: string | null;
}

export interface AdminApi {
  getUserById(id: string): Promise<{ user: { id: string; email?: string | null; email_confirmed_at?: string | null; created_at: string; last_sign_in_at?: string | null; app_metadata?: { providers?: string[] } } | null; error?: string | null }>;
  createUser(input: { id?: string; email: string; email_confirm: boolean; user_metadata?: Record<string, unknown> }): Promise<{ id: string | null; error?: string | null }>;
  generateRecoveryLink(email: string): Promise<{ link: string | null; error?: string | null }>;
}

export interface ExportResult {
  exported_at: string;
  users: AuthUserRecord[];
  missing: string[];
}

/** `profileAuthIds` must come from cedar.user_profiles so other applications' users are never exported. */
export async function exportAuthUsers(api: AdminApi, profileAuthIds: string[], now = new Date()): Promise<ExportResult> {
  const users: AuthUserRecord[] = [];
  const missing: string[] = [];
  for (const id of profileAuthIds) {
    const { user } = await api.getUserById(id);
    if (!user) {
      missing.push(id);
      continue;
    }
    users.push({
      id: user.id,
      email: user.email ?? null,
      email_confirmed: !!user.email_confirmed_at,
      providers: user.app_metadata?.providers ?? [],
      created_at: user.created_at,
      last_sign_in_at: user.last_sign_in_at ?? null,
    });
  }
  return { exported_at: now.toISOString(), users, missing };
}

export interface ImportOptions {
  dryRun: boolean;
  preserveIds: boolean;
  makeRecoveryLinks: boolean;
}

export interface ImportOutcome {
  map: Record<string, string>; // old auth id -> new auth id
  created: string[];
  skipped: { id: string; reason: string }[];
  recoveryLinks: { email: string; link: string }[];
}

export async function importAuthUsers(api: AdminApi, exported: ExportResult, opts: ImportOptions): Promise<ImportOutcome> {
  const out: ImportOutcome = { map: {}, created: [], skipped: [], recoveryLinks: [] };
  for (const u of exported.users) {
    if (!u.email) {
      out.skipped.push({ id: u.id, reason: 'no email (anonymous or phone-only user): cannot be re-created automatically' });
      continue;
    }
    if (opts.dryRun) {
      out.map[u.id] = opts.preserveIds ? u.id : '(new id assigned on apply)';
      continue;
    }
    const res = await api.createUser({
      ...(opts.preserveIds ? { id: u.id } : {}),
      email: u.email,
      email_confirm: u.email_confirmed, // keep verification status as it was
      user_metadata: { migrated_from_cedar_moments: true },
    });
    if (res.error || !res.id) {
      out.skipped.push({ id: u.id, reason: res.error ?? 'unknown error (already exists? map it manually)' });
      continue;
    }
    out.map[u.id] = res.id;
    out.created.push(res.id);
    if (opts.makeRecoveryLinks) {
      const l = await api.generateRecoveryLink(u.email);
      if (l.link) out.recoveryLinks.push({ email: u.email, link: l.link });
    }
  }
  return out;
}
