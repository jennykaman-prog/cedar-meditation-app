/**
 * Secure administrator bootstrap for a NEW environment. No email address is hard-coded anywhere.
 *
 *   1. The future administrator registers normally in the app (or already has a Supabase Auth account).
 *   2. An operator with database access runs:
 *        npm run admin:grant -- --email person@cedarfund.example --role admin
 *      or, if the auth user id is known:
 *        npm run admin:grant -- --auth-user-id <uuid> --role admin
 *
 * Roles are granted through cedar.grant_role(), which only the service role / a direct operator connection can call
 * (or an existing admin from the app). It creates the CEDAR profile if needed. Nothing is ever granted to "the first user".
 */
import { connect, fail, flag, parseArgs } from './lib/cli';

async function main() {
  const args = parseArgs();
  const role = flag(args, 'role') ?? 'admin';
  if (!['admin', 'editor'].includes(role)) fail('--role must be admin or editor');
  const db = await connect(args);
  try {
    let authId = flag(args, 'auth-user-id');
    const email = flag(args, 'email');
    if (!authId) {
      if (!email) fail('give --email or --auth-user-id');
      // read-only lookup of ONE row by exact email
      const r = await db.query<{ id: string }>('select id from auth.users where lower(email) = lower($1) limit 1', [email]);
      if (!r.rows[0]) fail(`no Supabase Auth user with that email. Ask them to register first.`);
      authId = r.rows[0].id;
    }
    if (!/^[0-9a-f-]{36}$/i.test(authId!)) fail('invalid auth user id');
    await db.query('select cedar.grant_role($1::uuid, $2::cedar.app_role)', [authId, role]);
    console.log(`✓ granted ${role} to auth user ${authId!.slice(0, 8)}…  (recorded in cedar.audit_log)`);
  } finally {
    await db.close();
  }
}

main().catch((e) => {
  console.error('✗', e instanceof Error ? e.message : e);
  process.exit(1);
});
