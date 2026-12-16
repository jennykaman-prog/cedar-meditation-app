# Migration runbook: shared Supabase project → CEDAR-owned project

Goal: move CEDAR Moments from the current **shared** Supabase project (CEDAR data lives in the `cedar` schema next to other
applications) to a **new CEDAR-owned** Supabase project and Vercel account, **without rewriting the app**.
Every step below is scoped to CEDAR: nothing exports, resets or drops anything outside the `cedar` schema.

> Never run `supabase db reset`, `supabase db dump` (whole project) or `DROP SCHEMA` against the shared project.
> The CLI (`scripts/db.ts`) refuses unsafe SQL and only reads/writes `cedar.*`.

## 0. What is portable and what needs care

| Item | Portability | How |
|---|---|---|
| Tables, constraints, indexes, functions, RLS policies | **Automatic** | `db/cedar/migrations/*.sql` recreate everything on an empty project |
| Content, categories, tags, rules, settings, donation links, impact stories | **Automatic** | `db:backup` → `db:restore` (UUIDs preserved) |
| Audio / images | **Copy objects** | storage buckets `cedar-audio`, `cedar-media`; DB stores bucket + key only (step 6) |
| Public share URLs `/m/<slug>` | **Automatic** if the app domain is kept | URLs never contain Supabase hosts |
| Analytics events | Optional | `--include-analytics`; aggregates export as CSV regardless |
| User favourites / progress / roles | **Needs the auth map** | CEDAR user ids are stable; only `user_profiles.auth_user_id` changes |
| **Supabase Auth users** | **Special handling, cannot be seamless** | step 5 |
| Passwords | **Cannot transfer** | users set a new password |
| Active sessions | **Cannot transfer** | everyone signs in again |
| Social/OAuth provider links | Re-link by signing in | provider apps need new redirect URLs |
| Email templates / SMTP / auth settings | Manual | Dashboard → Authentication |

Who does what: **CEDAR administrator** creates the accounts, owns billing, creates the Supabase project, pastes/approves credentials,
decides the notification wording. **Operator** (the current engineer) runs the scripts. Credentials are never emailed or committed.

## 1. Prepare CEDAR-owned accounts (CEDAR administrator)
1. Create/confirm a CEDAR **GitHub organisation**, **Vercel team** and **Supabase organisation** with ≥2 owners (no single-person dependency) and CEDAR's billing.
2. Create a **new Supabase project** (Free is fine; note its limits in DEPLOYMENT.md). Keep default region choice documented.
3. Dashboard → Settings → API: copy the project URL, publishable key and (secret) service-role key into a password manager.
4. Dashboard → Settings → Database: copy the connection string (**pooler** string works from anywhere).

## 2. Create the schema in the new project
```bash
# in .env.local on the operator machine
TARGET_DATABASE_URL=postgresql://...(new project)...
npm run migration:check                                  # static safety lint, no DB needed
npm run db:migrate -- --env TARGET_DATABASE_URL          # DRY RUN: lists the 8 pending migrations
npm run db:migrate -- --env TARGET_DATABASE_URL --apply
```
No CLI access? `npm run db:bundle` writes `backups/cedar-setup.sql`; paste it in the new project's SQL editor (safe to run twice).
Then expose the schema to the API: run `db/cedar/operator/expose-schema.sql` once (or add `cedar` under Settings → API → Exposed schemas).
**Do not** run `db:seed` before restoring data (restore brings CEDAR's own settings/categories; seeds would only add defaults).

## 3. Export CEDAR data from the shared project (read-only)
```bash
# SOURCE_DATABASE_URL = the shared project
npm run db:backup -- --env SOURCE_DATABASE_URL                       # content + config only (no personal data)
npm run db:backup -- --env SOURCE_DATABASE_URL --include-user-data   # + profiles, roles, favourites, progress
npm run db:backup -- --env SOURCE_DATABASE_URL --include-analytics   # + raw events (optional; large)
```
Output `backups/cedar-<timestamp>/backup.json` (+ `manifest.json` with per-table counts and hashes).
The backup only contains the 22 `cedar` tables (listed in `scripts/lib/backup.ts`; a test fails if a table is ever missing).
Personal data is only included with `--include-user-data`: **get CEDAR's authorisation first, tell users (step 9), and never restore real user data into a test environment.**
The `backups/` folder is git-ignored.

## 4. Restore content into the new project
```bash
npm run db:restore -- --env TARGET_DATABASE_URL --file backups/<dir>/backup.json            # dry run
npm run db:restore -- --env TARGET_DATABASE_URL --file backups/<dir>/backup.json --apply
npm run db:verify  -- --env TARGET_DATABASE_URL --file backups/<dir>/backup.json
npm run db:fingerprint -- --env SOURCE_DATABASE_URL  > source.json
npm run db:fingerprint -- --env TARGET_DATABASE_URL --compare source.json   # proves identical schema/policies/functions
```
Restore inserts rows verbatim (primary + foreign keys preserved), disables triggers during load so history is not rewritten,
refuses non-empty targets or tampered backups, and rolls back entirely on any error.

## 5. Authentication (the part that cannot be seamless)
`auth.users` is **not** in the `cedar` schema. CEDAR's link to it is one column: `cedar.user_profiles.auth_user_id`.
User-owned rows (favourites, progress, roles) point at `user_profiles.id` (a CEDAR-owned UUID), so they survive any auth change.

Options:
* **A (recommended): re-create users and map ids**
  ```bash
  npm run auth:export -- --env SOURCE_DATABASE_URL           # only auth users that HAVE a cedar profile (never other apps' users)
  npm run auth:import -- --file backups/auth-export.json                 # DRY RUN
  npm run auth:import -- --file backups/auth-export.json --recovery-links --apply   # writes backups/auth-map.json
  npm run db:restore -- --env TARGET_DATABASE_URL --file backups/<dir>/backup.json --auth-map backups/auth-map.json --apply
  ```
  `--preserve-ids` keeps identical auth ids (then the map is the identity). Email verification state is preserved.
  Users **must reset their password**: send the recovery links (or let users use "Forgot password"). Sessions are gone: everyone signs in again.
* **B: start fresh.** Users re-register; they lose favourites/progress unless you map them by email afterwards.
* Admins/editors: re-grant with `npm run admin:grant -- --env TARGET_DATABASE_URL --email <person> --role admin` (or rely on the restored roles + auth map).
* OAuth providers (if enabled later): register the new redirect URLs `https://<domain>/auth/callback` with each provider.
* Auth Dashboard settings to recreate by hand: Site URL, redirect URLs, email confirmation on, SMTP, email templates, password policy.

Wrong auth map = users seeing nobody's data (RLS), not other people's data; the rehearsal test covers this case.

## 6. Storage (audio and images)
Bucket names are fixed: `cedar-audio`, `cedar-media` (created by migration 0008). Object keys are stored in the DB, never URLs.
Copy the objects preserving keys, e.g. with the Supabase CLI or any S3 client (Storage → S3 connection settings):
```bash
# list keys on the source, then copy each to the same key on the target
supabase storage ls ss:///cedar-audio --recursive --linked           # (CLI against the SOURCE project)
supabase storage cp -r ss:///cedar-audio ./tmp-audio                 # download
supabase storage cp -r ./tmp-audio ss:///cedar-audio                 # upload (CLI linked to the TARGET project)
```
Verify: every `audio_assets.object_key` exists in the target bucket (compare `select storage_bucket, object_key from cedar.audio_assets`
with the bucket listing). Because only bucket + key are stored, **no database rewrite is needed**. If you later front storage with a CDN, set `NEXT_PUBLIC_MEDIA_BASE_URL`.
Free plan: 1 GB total storage, **50 MB per file**.

## 7. Deploy the app on CEDAR's hosting
1. Transfer or recreate the GitHub repository in CEDAR's organisation (GitHub → Settings → Transfer, or push a mirror: `git push --mirror`).
2. Vercel (CEDAR team) → Import the repo. Set the environment variables from `.env.example`:
   `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_SUPABASE_DB_SCHEMA=cedar`,
   `SUPABASE_SERVICE_ROLE_KEY`, branding, `CEDAR_DELETE_AUTH_USER=true` (now safe: the project is CEDAR's own).
   `NEXT_PUBLIC_*` values are compiled in at build time, so **changing one needs a redeploy**.
3. Deploy to a **preview URL** first.

## 8. Verify before changing any traffic
Checklist (all on the preview URL against the NEW project):
- [ ] `db:verify` passes; `db:fingerprint --compare` identical; counts match the manifest.
- [ ] Home, Explore, a passage (Chinese renders), search, categories, For Me, About, Privacy.
- [ ] A migrated user can sign in (after password reset) and sees their own favourites; a second user sees none of them.
- [ ] Audio plays for a migrated narration (if any); "Audio coming soon" shows where none is approved.
- [ ] `/admin` works for an admin, is 404 for a reader; analytics page loads; CSV export works.
- [ ] Reader events appear in analytics after browsing; no console errors.
- [ ] Share links use the **public domain**; `og:url` is correct.
- [ ] PWA installs; offline fallback works.
- [ ] RLS spot-check as anonymous: `curl "$URL/rest/v1/favorites?select=*" -H "Accept-Profile: cedar" -H "apikey: $ANON"` → permission error or empty.

## 9. Cut over
1. Announce the date and the **password-reset requirement** to users (draft: "We've moved CEDAR Moments to CEDAR's own infrastructure. Please reset your password at <link>. Your favourites and reading history are kept.").
2. Freeze edits in the old admin (tell editors) → take a **final** `db:backup` → `db:restore` the delta into the target (empty-target rule: restore into a fresh schema, or use `--allow-non-empty` to add only missing rows).
3. Point the production domain (DNS) to the CEDAR Vercel project; update Supabase Auth Site URL / redirect URLs and any OAuth redirect URIs.
4. Smoke-test production (section 8, quickly).

## 10. Roll back
Nothing destructive happens to the source until step 11. To roll back: point DNS back to the old deployment (or re-deploy the old Vercel project); the shared
project still has all CEDAR data untouched. Changes made on the new project after cut-over need to be exported (`db:backup`) and re-applied to the old one if you roll back late.

## 11. Retire the old infrastructure (only after a successful week)
* Keep the shared project's `cedar` schema read-only for 30 days as a safety copy, then — **with explicit CEDAR approval** — remove CEDAR data from it:
  `DROP SCHEMA cedar CASCADE;` (a manual, reviewed statement; it affects only CEDAR) and delete the `cedar-*` buckets.
  Also remove the `cedar` entry from the shared project's Exposed schemas.
* Delete CEDAR's Vercel project in the personal account and the personal GitHub repository.
* **Rotate/revoke**: service-role key and DB password of the *new* project (so the operator no longer holds them), personal access tokens, Vercel/GitHub tokens, any TTS/API keys that were in personal accounts. Remove the operator from every CEDAR account. Confirm ≥2 CEDAR owners on each.
* Delete local copies of `backups/` (they may contain emails/personal data).

## Rehearsal (do this before the real move)
The same procedure is exercised automatically by `tests/db/portability.test.ts` with **synthetic data** only: Project A → fresh Project B with *different* auth ids,
checking schema equality, counts, UUIDs, history, permissions and tamper/rollback behaviour. Repeat it manually on two throwaway Supabase projects before touching real users.
Never copy real donor/user data into a test environment without authorisation.
