/**
 * Auth migration helper (see MIGRATION_RUNBOOK.md, step "Authentication").
 *
 *   # 1. on the SOURCE project (reads cedar.user_profiles to find which auth users belong to CEDAR)
 *   npm run auth:export -- --env SOURCE_DATABASE_URL --out backups/auth-export.json
 *      needs SOURCE_SUPABASE_URL + SOURCE_SERVICE_ROLE_KEY
 *
 *   # 2. on the TARGET project (dry run first!)
 *   npm run auth:import -- --file backups/auth-export.json [--preserve-ids] [--recovery-links] [--apply]
 *      needs TARGET_SUPABASE_URL + TARGET_SERVICE_ROLE_KEY ; writes backups/auth-map.json
 *
 *   # 3. re-link CEDAR data to the new auth ids
 *   npm run db:restore -- --env TARGET_DATABASE_URL --file backups/<dir>/backup.json --auth-map backups/auth-map.json --apply
 *
 * Passwords and sessions CANNOT be transferred: users must reset their password (or sign in with a recovery link).
 * The files written here contain email addresses: personal data. Keep them private; delete after the migration.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { connect, fail, flag, has, parseArgs } from './lib/cli';
import { exportAuthUsers, importAuthUsers, type AdminApi, type ExportResult } from './lib/auth-migration';

function adminApi(urlEnv: string, keyEnv: string): AdminApi {
  const url = process.env[urlEnv];
  const key = process.env[keyEnv];
  if (!url || !key) fail(`${urlEnv} and ${keyEnv} must be set`);
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).auth.admin;
  return {
    async getUserById(id) {
      const { data, error } = await admin.getUserById(id);
      return { user: data.user as never, error: error?.message };
    },
    async createUser(input) {
      const { data, error } = await admin.createUser(input);
      return { id: data.user?.id ?? null, error: error?.message };
    },
    async generateRecoveryLink(email) {
      const { data, error } = await admin.generateLink({ type: 'recovery', email });
      return { link: data.properties?.action_link ?? null, error: error?.message };
    },
  };
}

async function main() {
  const args = parseArgs();
  const cmd = args._[0];
  if (cmd === 'export') {
    const db = await connect(args);
    try {
      const ids = (await db.query<{ auth_user_id: string }>('select auth_user_id from cedar.user_profiles order by created_at')).rows.map((r) => r.auth_user_id);
      console.log(`${ids.length} CEDAR profiles found (only these auth users will be exported)`);
      const res = await exportAuthUsers(adminApi('SOURCE_SUPABASE_URL', 'SOURCE_SERVICE_ROLE_KEY'), ids);
      const out = flag(args, 'out') ?? 'backups/auth-export.json';
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, JSON.stringify(res, null, 2));
      console.log(`✓ exported ${res.users.length} users to ${out}${res.missing.length ? `; ${res.missing.length} profile(s) have no auth user (orphans)` : ''}`);
      console.warn('⚠ this file contains email addresses. Keep it private and delete it after migration.');
    } finally {
      await db.close();
    }
  } else if (cmd === 'import') {
    const exported = JSON.parse(readFileSync(flag(args, 'file') ?? fail('--file is required'), 'utf8')) as ExportResult;
    const apply = has(args, 'apply');
    const res = await importAuthUsers(adminApi('TARGET_SUPABASE_URL', 'TARGET_SERVICE_ROLE_KEY'), exported, { dryRun: !apply, preserveIds: has(args, 'preserve-ids'), makeRecoveryLinks: has(args, 'recovery-links') });
    console.log(`${apply ? '✓ created' : '[dry-run] would create'} ${apply ? res.created.length : Object.keys(res.map).length} users; skipped ${res.skipped.length}`);
    res.skipped.forEach((s) => console.log(`   skipped ${s.id.slice(0, 8)}…: ${s.reason}`));
    if (apply) {
      writeFileSync('backups/auth-map.json', JSON.stringify(res.map, null, 2));
      console.log('✓ wrote backups/auth-map.json (use with db:restore --auth-map)');
      if (res.recoveryLinks.length) {
        writeFileSync('backups/recovery-links.json', JSON.stringify(res.recoveryLinks, null, 2));
        console.warn('⚠ backups/recovery-links.json contains one-time sign-in links: handle like passwords.');
      }
      console.log('Reminder: passwords and sessions did NOT transfer; every user must set a new password.');
    }
  } else {
    console.log('usage: tsx scripts/auth-migrate.ts <export|import> [flags]');
  }
}

main().catch((e) => {
  console.error('✗', e instanceof Error ? e.message : e);
  process.exit(1);
});
