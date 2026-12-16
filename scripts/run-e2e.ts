/**
 * Builds the app in STATIC mode with the test app URL, then runs Playwright.
 * (NEXT_PUBLIC_* values are inlined at build time, so the URL must be set for the build, not just the server.)
 */
import { spawnSync } from 'node:child_process';

const env = {
  ...process.env,
  NEXT_PUBLIC_APP_URL: 'http://localhost:3101',
  NEXT_PUBLIC_SUPABASE_URL: '',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: '',
};
const run = (cmd: string, args: string[]) => spawnSync(cmd, args, { stdio: 'inherit', env, shell: true }).status ?? 1;

if (run('npx', ['next', 'build'])) process.exit(1);
process.exit(run('npx', ['playwright', 'test', ...process.argv.slice(2)]));
