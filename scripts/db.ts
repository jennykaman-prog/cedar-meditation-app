/**
 * CEDAR database operator CLI. Every command is scoped to the `cedar` schema.
 * It never drops, resets or dumps anything outside it, and never runs `supabase db reset`.
 *
 *   npm run db:status
 *   npm run db:migrate            # dry run: lists pending migrations
 *   npm run db:migrate -- --apply # applies them (each in its own transaction)
 *   npm run db:seed               # idempotent reference data
 *   npm run db:backup             # cedar schema only -> backups/<timestamp>/backup.json
 *   npm run db:restore -- --file backups/<dir>/backup.json [--apply] [--auth-map auth-map.json]
 *   npm run db:verify [-- --file backups/<dir>/backup.json]
 *   npm run db:fingerprint        # schema hash; --compare other.json proves two projects have the same schema
 *   npm run migration:check       # static safety lint (+ live verification when DATABASE_URL is set)
 *
 * Use --env SOURCE_DATABASE_URL / TARGET_DATABASE_URL to choose which connection string is used.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { connect, fail, flag, has, parseArgs } from './lib/cli';
import { applyMigrations, applySeeds, buildSetupBundle, migrationStatus, MIGRATIONS_DIR, readSqlDir, SEED_DIR } from './lib/migrate';
import { exportCedar, restoreCedar, verifyCedar, type BackupData } from './lib/backup';
import { lintSql } from './lib/lint';
import { schemaFingerprint, diffFingerprints } from './lib/fingerprint';

const args = parseArgs();
const cmd = args._[0];

async function main() {
  switch (cmd) {
    case 'check': {
      let bad = 0;
      for (const f of [...readSqlDir(MIGRATIONS_DIR), ...readSqlDir(SEED_DIR)]) {
        const findings = lintSql(f.sql);
        console.log(`${findings.length ? '✗' : '✓'} ${f.name}`);
        for (const x of findings) {
          bad++;
          console.log(`    line ${x.line} [${x.rule}] ${x.message}\n      ${x.excerpt}`);
        }
      }
      if (bad) fail(`${bad} unsafe statement(s) found`);
      console.log('✓ all CEDAR migrations and seeds are confined to the cedar schema');
      if (!process.env[flag(args, 'env') ?? 'DATABASE_URL']) {
        console.log('(no database URL set: skipped live checks)');
        return;
      }
      const db = await connect(args);
      try {
        const s = await migrationStatus(db);
        console.log(`applied: ${s.applied.length}, pending: ${s.pending.length}${s.checksumMismatch.length ? `, MODIFIED: ${s.checksumMismatch.join(', ')}` : ''}`);
        if (s.checksumMismatch.length) fail('applied migrations were modified');
        if (!s.pending.length) {
          const v = await verifyCedar(db);
          v.checks.forEach((c) => console.log(`${c.ok ? '✓' : '✗'} ${c.name}${c.ok ? '' : ` (${c.detail})`}`));
          if (!v.ok) fail('verification failed');
        }
      } finally {
        await db.close();
      }
      return;
    }

    case 'bundle': {
      const out = flag(args, 'out') ?? join('backups', 'cedar-setup.sql');
      mkdirSync(join(out, '..'), { recursive: true });
      writeFileSync(out, buildSetupBundle());
      console.log(`✓ wrote ${out}
  Paste it into the Supabase SQL editor of the TARGET project (it only touches the cedar schema and cedar-* buckets).`);
      return;
    }

    case 'status': {
      const db = await connect(args);
      try {
        const s = await migrationStatus(db);
        s.applied.forEach((n) => console.log(`  applied  ${n}`));
        s.pending.forEach((n) => console.log(`  PENDING  ${n}`));
        s.checksumMismatch.forEach((n) => console.log(`  MODIFIED ${n}`));
      } finally {
        await db.close();
      }
      return;
    }

    case 'migrate': {
      const db = await connect(args);
      try {
        const apply = has(args, 'apply');
        const s = await applyMigrations(db, { dryRun: !apply, log: console.log });
        if (!apply) console.log(s.pending.length ? `\n${s.pending.length} pending. Re-run with --apply to execute them.` : '\nNothing pending.');
        else console.log(`\n✓ applied. ${s.pending.length} pending.`);
      } finally {
        await db.close();
      }
      return;
    }

    case 'seed': {
      const db = await connect(args);
      try {
        await applySeeds(db, console.log);
        console.log('✓ seed complete (idempotent)');
      } finally {
        await db.close();
      }
      return;
    }

    case 'backup': {
      const db = await connect(args);
      try {
        const data = await exportCedar(db, { includeUserData: has(args, 'include-user-data'), includeAnalytics: has(args, 'include-analytics') });
        const dir = flag(args, 'out') ?? join('backups', `cedar-${new Date().toISOString().replace(/[:.]/g, '-')}`);
        mkdirSync(dir, { recursive: true });
        const file = join(dir, 'backup.json');
        writeFileSync(file, JSON.stringify(data));
        writeFileSync(join(dir, 'manifest.json'), JSON.stringify(data.manifest, null, 2));
        console.log(`✓ wrote ${file}`);
        for (const [t, m] of Object.entries(data.manifest.tables)) console.log(`   ${t.padEnd(28)} ${String(m.rows).padStart(7)}`);
        if (data.manifest.includes_user_data) console.warn('⚠ this backup contains personal data (profiles, favourites, progress). Protect it; do not commit it.');
      } finally {
        await db.close();
      }
      return;
    }

    case 'restore': {
      const file = flag(args, 'file') ?? fail('--file <backup.json> is required');
      const data = JSON.parse(readFileSync(file, 'utf8')) as BackupData;
      const authMap = flag(args, 'auth-map') ? (JSON.parse(readFileSync(flag(args, 'auth-map')!, 'utf8')) as Record<string, string>) : undefined;
      const db = await connect(args);
      try {
        const apply = has(args, 'apply');
        const r = await restoreCedar(db, data, { dryRun: !apply, allowNonEmpty: has(args, 'allow-non-empty'), authIdMap: authMap, log: console.log });
        console.log(apply ? '✓ restored' : '[dry-run] would restore:');
        console.table(r.inserted);
        if (!apply) console.log('Re-run with --apply to write.');
        else if (data.manifest.includes_user_data && !authMap) console.warn('⚠ user data restored WITHOUT --auth-map: profiles still point at the OLD auth user ids. See MIGRATION_RUNBOOK.md.');
      } finally {
        await db.close();
      }
      return;
    }

    case 'fingerprint': {
      // print this environment's fingerprint, optionally compare with another environment's (--env2)
      const db = await connect(args);
      try {
        const fp = await schemaFingerprint(db);
        console.log(JSON.stringify(fp, null, 2));
        if (flag(args, 'compare')) {
          const other = JSON.parse(readFileSync(flag(args, 'compare')!, 'utf8'));
          const d = diffFingerprints(fp, other);
          if (d.length) fail(`schema differs from ${flag(args, 'compare')}: ${d.join(', ')}`);
          console.log('✓ identical to', flag(args, 'compare'));
        }
      } finally {
        await db.close();
      }
      return;
    }

    case 'verify': {
      const db = await connect(args);
      try {
        const manifest = flag(args, 'file') ? (JSON.parse(readFileSync(flag(args, 'file')!, 'utf8')) as BackupData).manifest : undefined;
        const v = await verifyCedar(db, manifest);
        v.checks.forEach((c) => console.log(`${c.ok ? '✓' : '✗'} ${c.name}${c.ok ? '' : ` (${c.detail})`}`));
        if (!v.ok) process.exit(1);
        console.log('✓ verification passed');
      } finally {
        await db.close();
      }
      return;
    }

    default:
      console.log('usage: tsx scripts/db.ts <check|bundle|status|migrate|seed|backup|restore|verify|fingerprint> [flags]');
      process.exit(cmd ? 1 : 0);
  }
}

main().catch((e) => {
  console.error('✗', e instanceof Error ? e.message : e);
  process.exit(1);
});
