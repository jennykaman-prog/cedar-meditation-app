/**
 * Minimal database abstraction shared by the CLI (node-postgres) and the tests (PGlite),
 * so the exact same migration / backup / restore code is exercised in both.
 */
export interface Db {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
  /** Run one or more statements without parameters. */
  exec(sql: string): Promise<void>;
}

export interface Closable {
  close(): Promise<void>;
}

/** node-postgres adapter. Imported lazily so tests don't need a server. */
export async function connectPg(connectionString: string): Promise<Db & Closable> {
  const { Client } = await import('pg');
  const client = new Client({
    connectionString,
    ssl: /localhost|127\.0\.0\.1/.test(connectionString) ? undefined : { rejectUnauthorized: false },
  });
  await client.connect();
  return {
    async query<T>(sql: string, params?: unknown[]) {
      const res = await client.query(sql, params as unknown[]);
      return { rows: res.rows as T[] };
    },
    async exec(sql: string) {
      await client.query(sql);
    },
    async close() {
      await client.end();
    },
  };
}

/** Describes the target without leaking credentials. */
export function describeConnection(url: string): string {
  try {
    const u = new URL(url);
    return `${u.hostname}:${u.port || '5432'}${u.pathname}`;
  } catch {
    return '(unparseable connection string)';
  }
}
