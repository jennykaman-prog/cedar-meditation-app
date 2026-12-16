import { config as loadEnv } from 'dotenv';
import { connectPg, describeConnection, type Closable, type Db } from './db';

loadEnv({ path: '.env.local', quiet: true });
loadEnv({ path: '.env', quiet: true });

export interface Args {
  _: string[];
  flags: Record<string, string | boolean>;
}

export function parseArgs(argv = process.argv.slice(2)): Args {
  const out: Args = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=');
      if (v !== undefined) out.flags[k] = v;
      else if (argv[i + 1] && !argv[i + 1].startsWith('--')) out.flags[k] = argv[++i];
      else out.flags[k] = true;
    } else out._.push(a);
  }
  return out;
}

export const flag = (a: Args, k: string): string | undefined => (typeof a.flags[k] === 'string' ? (a.flags[k] as string) : undefined);
export const has = (a: Args, k: string): boolean => a.flags[k] !== undefined && a.flags[k] !== 'false';

/**
 * Connects using the env var named by --env (default DATABASE_URL), prints WHERE it is connecting
 * (host only, never credentials) and returns the handle.
 */
export async function connect(a: Args): Promise<Db & Closable> {
  const envName = flag(a, 'env') ?? 'DATABASE_URL';
  const url = process.env[envName];
  if (!url) {
    console.error(`✗ ${envName} is not set. Put it in .env.local (see .env.example).`);
    process.exit(2);
  }
  console.log(`→ target: ${describeConnection(url)}  (env ${envName})`);
  return connectPg(url);
}

export function fail(msg: string): never {
  console.error(`✗ ${msg}`);
  process.exit(1);
}
