# Deployment

The app is a standard Next.js 16 app. It needs Node ≥ 20 (developed on 24), a Supabase project (optional for static mode) and any Next-compatible host (Vercel is documented).

## Environment variables
See `.env.example` (every variable is documented there). Minimum for a database-backed deployment:
`NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SUPABASE_DB_SCHEMA` (default `cedar`), `SUPABASE_SERVICE_ROLE_KEY`.
Branding (`NEXT_PUBLIC_APP_NAME`, `…ORG_NAME`, `…THEME_COLOR`) and donation fallback URL are optional. `NEXT_PUBLIC_*` are compiled in at build time: change → redeploy.
No domain, email address or account id is hard-coded; the first administrator is created with `npm run admin:grant`, never "the first user".

## A. Local development (no accounts needed)
```bash
npm install
npm run dev            # http://localhost:3000  (static mode: the 8 real articles, guest features)
npm test               # 149 unit/DB tests on an in-process Postgres (PGlite): no Docker, no network
npm run test:e2e       # builds, then Playwright (installed Google Chrome): desktop + Pixel 7 emulation
```

## B. Using the existing shared Supabase project (current plan)
**Status (checked 2026-12-21): steps 1–4 are already done on the shared project** (schema and tables, `cedar` exposed, buckets, the 8 articles imported and published) and the first admin has been granted. Remaining for a deployment: steps 5 and 7, and adding the redirect URL for each new domain. The steps below are the procedure for a fresh or additional project; CEDAR's scripts never auto-run against a shared project. To apply (≈5 minutes):

1. **Review**: `npm run migration:check` (lint: only `cedar.*` + `cedar-*` buckets) and read `db/cedar/migrations/*.sql`.
2. **Apply** (pick one):
   * CLI: put the project's Postgres connection string in `.env.local` as `DATABASE_URL`, then
     `npm run db:migrate` (dry run) → `npm run db:migrate -- --apply` → `npm run db:seed`.
   * SQL editor: `npm run db:bundle`, paste `backups/cedar-setup.sql` into Dashboard → SQL Editor → Run (includes seed; safe to re-run).
3. **Expose the schema**: run `db/cedar/operator/expose-schema.sql` (appends `cedar` to the exposed schemas; currently `public,memvoice,admissions,aicoach`). This is the only project-level setting.
4. **Import content**: `npm run content:import -- --file content/import/cedar-devotions.json --dry-run`, then without `--dry-run`.
5. **Auth settings (project-wide, so mind other apps)**: Site URL / redirect URLs must *include* `https://<cedar-domain>/auth/callback` (add, do not replace). Keep email confirmation on.
6. **First admin**: register in the app, then `npm run admin:grant -- --email you@example.org --role admin` (needs `DATABASE_URL`). Without a direct connection string, an operator with SQL access can instead run `select cedar.grant_role('<auth user id>'::uuid, 'admin'::cedar.app_role);`.
   Imported articles start as **draft**: publish them in /admin (or set status to `published` on both `meditations` and `meditation_translations`), otherwise Explore is empty.
7. Set the env vars in Vercel (or `.env.local`), deploy, run the checks in MIGRATION_RUNBOOK.md §8.

Rollback for this step: `DROP SCHEMA cedar CASCADE;` removes only CEDAR (a manual, reviewed statement) plus `delete from storage.buckets where id like 'cedar-%'`.

## C. Vercel
1. Import the repo → framework auto-detected (Next.js). Node 22/24.
2. Add environment variables (Production + Preview). Use a **separate Supabase project** (or the shared one with caution) for Preview so previews never write production data.
3. `NEXT_PUBLIC_APP_URL` = the production domain (used for share links, OG tags, auth redirects, sitemap).
4. Domain: add in Vercel, update DNS; add the domain to Supabase Auth redirect URLs.
5. Functions: default Node runtime (Fluid compute). Analytics ingest and admin actions are short-lived. No cron is required.
6. Recommended (free): Vercel Firewall rate-limit rule for `/api/events`, `/api/recommend`, `/login`.

## D. Other hosts
`npm run build && npm start` on any Node host. Provide the same env vars. Static assets and `sw.js` need no special config; the headers are set in `next.config.ts`.

## E. Free-tier fit
| Limit | Impact |
|---|---|
| Supabase 500 MB DB | content is KBs; events ≈ 0.3 KB each → millions of events fit; prune per retention |
| 1 GB storage, 50 MB/object | audio ≈ 0.6 MB/min |
| Projects pause after 1 week inactivity (Free) | the first visit after a pause is slow; consider a keep-alive or CEDAR's paid plan for launch |
| Auth email: built-in SMTP is rate-limited | configure CEDAR SMTP (Auth → SMTP) before inviting many users |
| API statement timeout (~8 s) | analytics queries are aggregates; fine at MVP scale |
No paid Supabase feature is required.

## F. Operating checklist
Weekly: glance at /admin analytics and audit log. Monthly: `npm audit`, review Supabase advisors (Security/Performance), prune events, take `npm run db:backup`.
Upgrades: `npm run migration:check` before and after; migrations are append-only.
