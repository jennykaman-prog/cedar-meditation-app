# Security and privacy

## Threat model in one paragraph
Public readers (anonymous), registered users with private favourites/history, CEDAR editors/admins, and a **shared Supabase project** that hosts other applications.
Goals: users cannot read each other's data or elevate privileges; the public sees only published content; CEDAR's setup cannot disturb the other applications; secrets never reach browsers.

## Controls
| Area | Control |
|---|---|
| Authentication | Supabase Auth (email+password, email verification, reset). Session cookie refreshed in `proxy.ts`; `auth.getUser()` (server-validated), not the unverified cookie, gates admin |
| Authorisation | `requireEditor/requireAdmin` in every admin page and action **and** RLS in the database (defence in depth). Non-editors get a 404 on `/admin` (existence not revealed) |
| Privilege escalation | no write policy on `user_roles`; `grant_role` is service/admin only; profile column grant excludes `auth_user_id`; last admin cannot be removed; tests cover each |
| RLS | enabled on all 22 tables; anonymous = published only; users = own rows; even admins cannot read others' favourites/progress |
| Secrets | service-role key only in server env (`server-only` module); `.env*` git-ignored; `.env.example` has placeholders only |
| Input validation | zod on API bodies and imports; DB `CHECK`s (URL schemes, status, language, sizes); parameterised queries; no raw HTML rendering except the escaped privacy markdown |
| Uploads | signed one-time upload URLs, extension/size allow-list (mp3/m4a/aac/ogg/wav, ≤50 MB), unguessable keys, DB rejects absolute URLs as keys; pending until an editor approves |
| Rate limiting | in-memory per-instance limits on `/api/events`, `/api/recommend`, account deletion (best effort on serverless). **Add Vercel Firewall rate-limit rules** for real protection (free) |
| Headers | `nosniff`, `X-Frame-Options: DENY`, strict referrer policy, restrictive Permissions-Policy, no `X-Powered-By`; `sw.js` served `no-cache` |
| Open redirects | `/auth/callback?next=` accepts same-site paths only |
| CSV export | formula-injection neutralised; aggregates only |
| Audit | admin changes logged by DB triggers (actor, change diff) → /admin/audit |
| Account deletion & export | Account page: download JSON (`export_my_data`), permanently delete CEDAR data (`delete_my_data`); optional auth-identity deletion (`CEDAR_DELETE_AUTH_USER=true`, off by default because `auth.users` is shared) |
| Privacy | mood selections never stored/logged/URL'd; analytics anonymous, DNT/GPC honoured; nothing shared with advertising platforms; editable privacy draft at `content/legal/` (**needs CEDAR/legal review**) |
| Offline cache | service worker never caches `/api`, `/admin`, `/account`, `/login`, cross-origin, or audio |

## Shared-project safety (important while on the shared Supabase project)
* CEDAR never alters `public`, `auth`, `storage.objects` policies, other schemas, global auth settings or roles. A lint (`npm run migration:check`, also run before every apply) rejects such SQL; tests assert it.
* One operator action touches project-level config: adding `cedar` to **Exposed schemas** (`db/cedar/operator/expose-schema.sql`): append-only.
* `auth.users` is shared: a person who registers in CEDAR Moments becomes a user of the whole project (same email = same identity as in another app). Email-confirmation and SMTP settings are project-wide. Deleting a CEDAR account therefore removes CEDAR data only, unless explicitly configured otherwise.
* Never run `supabase db reset`, whole-project dumps, or `DROP SCHEMA` on the shared project.

## Known gaps / to do before a public launch
1. Real-device testing (audio lock screen, iOS PWA install) — not done.
2. Vercel Firewall/WAF rate limits and bot protection; CAPTCHA on sign-up if abused (Supabase Auth supports Turnstile/hCaptcha).
3. Legal review of the privacy notice; confirm cross-border transfer disclosures (Supabase region, Vercel).
4. Supabase Auth hardening in the Dashboard: leaked-password protection and a stronger password policy (a paid-plan feature on some tiers), email rate limits, MFA for admins.
5. Penetration test / dependency audit (`npm audit`) before launch; enable Dependabot on the CEDAR repository.
6. The RLS policies were verified against a PGlite stand-in for Supabase (roles + JWT-claim emulation), **not** against a live Supabase project; run the post-migration verification in MIGRATION_RUNBOOK.md §8 on the real project.

## Reporting
Put CEDAR's security contact here: `[security@…]`. Rotate credentials per ORGANIZATION_HANDOFF.md.
