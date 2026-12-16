# Organisation handoff: CEDAR Fund takes ownership

CEDAR Moments is designed so CEDAR can own and run it **without the original developer**. This is the checklist. The technical steps are in
[MIGRATION_RUNBOOK.md](MIGRATION_RUNBOOK.md) and [DEPLOYMENT.md](DEPLOYMENT.md); this page is about people, accounts and responsibility.

## 1. Accounts CEDAR should create (organisation-owned, ≥2 owners each)
| Service | Purpose | Cost note |
|---|---|---|
| GitHub organisation | source code | Free |
| Vercel team | hosting | Hobby is for non-commercial use; a nonprofit should check Vercel's terms/Pro or nonprofit programme |
| Supabase organisation + project | database, auth, storage | Free tier works for the MVP; Pro when traffic/audio grows |
| Domain registrar / DNS | public address (e.g. moments.cedarfund.org, a CEDAR decision) | |
| Email (SMTP) provider or CEDAR mail | Supabase Auth emails | |
| Password manager | shared vault for credentials | |
Use CEDAR role mailboxes (e.g. `digital@…`), not personal addresses. Turn on 2-factor authentication for every owner.

## 2. Transfer the code
GitHub → Settings → *Transfer repository* to the CEDAR organisation (keeps history), or create a new repo and `git push --mirror`. Add a CODEOWNERS file for CEDAR's maintainers; enable Dependabot.

## 3. Deploy on CEDAR hosting
Follow DEPLOYMENT.md §C with CEDAR's Vercel team and CEDAR's Supabase project. Environment variables are listed in `.env.example`; no code changes are needed.

## 4. Move the database, audio and users
Run MIGRATION_RUNBOOK.md steps 2–6. Existing user accounts **cannot** transfer passwords or sessions: plan the announcement (draft text in the runbook §9). Decide beforehand whether to use `--preserve-ids` (simpler) or id mapping.

## 5. Make CEDAR staff self-sufficient
* Create the first administrator: `npm run admin:grant -- --email <CEDAR person> --role admin` (needs the DB connection string; the person registers in the app first). Add a second admin immediately; the last admin cannot be removed.
* Editors (content staff) are added in /admin → Users & roles → *Make editor*.
* Day-to-day tasks need **no code**: add/edit passages, import CSV, set featured meditation, edit mood rules, upload/approve audio, change donation links and settings, publish verified impact stories, view analytics.
* Staff guide topics to train on: publishing rules (permission status), audio approval, impact-story verification, reading the analytics definitions (ANALYTICS.md), responding to a user's export/delete request.

## 5b. Decisions only CEDAR can make (please confirm in writing)
- [ ] Permission to republish the articles in this app (the site's notice allows republication with attribution; audio adaptation is separate).
- [ ] Which CEDAR categories/series to include next; who approves new content.
- [ ] Narration: human narrators/permissions for Cantonese audio; any music licence.
- [ ] Donation URLs: one-time, monthly (recurring), and who monitors them. Prompt frequency caps (Settings → `donation.prompt`).
- [ ] Impact stories: who verifies, wording, photo consent.
- [ ] Privacy notice (`content/legal/`) approved by counsel; named privacy contact; data retention (`analytics.retention_days`).
- [ ] Product name/logo (configurable: `NEXT_PUBLIC_APP_NAME`, icons are generated from `NEXT_PUBLIC_THEME_COLOR`; replace `src/app/icons/[name]/route.tsx` with CEDAR's logo artwork).

## 6. Rotate credentials (after the move)
1. New Supabase project: rotate the DB password and regenerate API keys if anyone outside CEDAR ever saw them.
2. Vercel: remove personal tokens; re-create `SUPABASE_SERVICE_ROLE_KEY` in CEDAR's vault only.
3. Revoke: personal GitHub/Vercel/Supabase access, personal API keys (TTS/LLM), any service-role key stored on the developer's machine. Delete local `backups/` and `.env.local` copies.
4. Review Supabase Auth → Users: remove the developer's test accounts; verify who holds `admin`.
5. DNS: update records; update OAuth redirect URIs and Supabase Site URL; remove old URLs.

## 7. Billing and operational responsibility
Name an owner for: hosting invoices, Supabase plan, domain renewal, SMTP, monitoring/uptime, security updates (monthly `npm audit`), backups (`npm run db:backup` monthly + before changes), and user-support requests (export/delete). Put these in CEDAR's operations calendar.

## 8. Verify and then retire the old setup
Run MIGRATION_RUNBOOK.md §8 on the new environment; keep the old one untouched for ≥1 week; then follow §11 (retire old infrastructure only after CEDAR signs off).

## 9. What the developer hands over
Repository + docs (README, ARCHITECTURE, DATABASE_SCHEMA, CONTENT_IMPORT, ANALYTICS, AUDIO_SETUP, DEPLOYMENT, SECURITY, this file, MIGRATION_RUNBOOK) · the tested migration/backup/restore/auth tooling · test suites (unit, DB/RLS, e2e) ·
a list of known limitations (README "Limitations" and SECURITY "Known gaps").
