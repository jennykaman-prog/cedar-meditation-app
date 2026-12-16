/**
 * Static safety lint for CEDAR migrations / seeds.
 * The CEDAR schema may live inside a SHARED Supabase project, so migrations must never touch
 * anything outside the `cedar` schema (or CEDAR-owned storage buckets).
 */
export interface LintFinding {
  rule: string;
  message: string;
  line: number;
  excerpt: string;
}

/** Strips -- line comments and block comments, and string literal contents (keeps line count). */
export function stripNoise(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/--[^\n]*/g, '')
    .replace(/\$\$[\s\S]*?\$\$/g, (m) => m); // function bodies ARE linted
}

const RULES: Array<{ rule: string; re: RegExp; message: string }> = [
  { rule: 'no-drop-foreign-schema', re: /\bdrop\s+schema\s+(if\s+exists\s+)?(?!cedar\b)\w+/i, message: 'DROP SCHEMA is only allowed for the cedar schema' },
  { rule: 'no-drop-cascade-schema', re: /\bdrop\s+schema\s+(if\s+exists\s+)?cedar\b/i, message: 'dropping the cedar schema must be a manual, explicit operator action' },
  { rule: 'no-alter-role', re: /\balter\s+(role|user|system|database)\b/i, message: 'altering roles, users, system or database settings is forbidden' },
  { rule: 'no-create-role', re: /\bcreate\s+(role|user)\b/i, message: 'creating roles is forbidden' },
  { rule: 'no-foreign-ddl', re: /\b(create|alter|drop)\s+(or\s+replace\s+)?(table|view|materialized\s+view|function|type|index|trigger|sequence|extension|domain)\s+(if\s+(not\s+)?exists\s+)?(?:public|auth|storage|extensions|realtime|vault|graphql|supabase_migrations)\./i, message: 'DDL against a Supabase/shared schema is forbidden' },
  { rule: 'no-unqualified-table-ddl', re: /\b(create|alter|drop)\s+table\s+(?:if\s+(?:not\s+)?exists\s+|(?!if\s))(?!cedar\.)(?!\w+\.)\w+/i, message: 'table DDL must be schema-qualified with cedar.' },
  { rule: 'no-writes-to-auth', re: /\b(insert\s+into|update|delete\s+from|truncate(\s+table)?)\s+auth\./i, message: 'writing to auth.* is forbidden' },
  { rule: 'no-auth-triggers', re: /\bon\s+auth\.\w+/i, message: 'triggers/policies on auth.* tables are forbidden' },
  { rule: 'no-storage-object-policies', re: /\b(create|alter|drop)\s+policy\b[^;]*\bon\s+storage\./i, message: 'policies on storage.* are shared; do not add them' },
  { rule: 'no-public-schema-policies', re: /\b(create|alter|drop)\s+policy\b[^;]*\bon\s+public\./i, message: 'policies on public.* are forbidden' },
  { rule: 'no-truncate-unscoped', re: /\btruncate\s+(?!(table\s+)?(only\s+)?cedar\.)/i, message: 'TRUNCATE must target cedar.* tables only' },
  { rule: 'no-db-reset', re: /\b(db\s+reset|drop\s+database)\b/i, message: 'resetting/dropping databases is forbidden' },
  { rule: 'no-search-path-global', re: /^\s*set\s+(session\s+)?search_path\b/im, message: 'do not change search_path for the session (use function-level SET)' },
];

export function lintSql(sql: string): LintFinding[] {
  const clean = stripNoise(sql);
  const findings: LintFinding[] = [];
  const lines = clean.split('\n');
  for (const { rule, re, message } of RULES) {
    // statement-level scan so multi-line statements are matched
    const flags = re.flags.includes('g') ? re.flags : re.flags + 'g';
    const g = new RegExp(re.source, flags);
    let m: RegExpExecArray | null;
    while ((m = g.exec(clean))) {
      const line = clean.slice(0, m.index).split('\n').length;
      findings.push({ rule, message, line, excerpt: (lines[line - 1] ?? '').trim().slice(0, 120) });
      if (m.index === g.lastIndex) g.lastIndex++;
    }
  }
  // storage.buckets: only cedar-* ids may be inserted
  const bucket = /insert\s+into\s+storage\.buckets[\s\S]*?(?:;|\$\$)/gi;
  let b: RegExpExecArray | null;
  while ((b = bucket.exec(clean))) {
    const ids = [...b[0].matchAll(/\(\s*'([^']+)'\s*,\s*'[^']+'\s*,\s*(?:true|false)/gi)].map((x) => x[1]);
    for (const id of ids) {
      if (!id.startsWith('cedar-')) {
        findings.push({ rule: 'storage-buckets-cedar-only', message: `bucket "${id}" must start with cedar-`, line: 0, excerpt: b[0].slice(0, 80) });
      }
    }
  }
  return findings;
}
